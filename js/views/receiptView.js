// Moduł UI dla:
// 1. 🧾 Dodawania paragonu (📸 Zdjęcie AI / 📋 iOS Live Text / ✏️ Ręcznie)
// 2. 🎯 Raportu zgodności paragon <-> lista za konkretne zakupy
// 3. 💰 Kalkulatora Koszyka („Gdzie dziś najtaniej?”)

import { store } from '../store.js';
import { sound } from '../audio.js';
import { vault } from '../vault.js';
import {
  getSavedGeminiKey,
  parsePolishReceiptText,
  parseReceiptImageWithGemini,
  computeNormalizedUnitPrice,
  estimateBasketByStore,
  formatPln
} from '../receiptEngine.js';
import { searchCatalog, normalizePl } from '../smartEngine.js';
import { esc, formatShortDate } from '../ui.js';

// ============================================================================
// 1. MODAL: DODAJ / EDYTUJ PARAGON DLA UKOŃCZONEJ WYPRAWY
// Obsługuje: „📥 Zapisz na później” (offline kolejka) ORAZ „⚡ Analizuj teraz” (~3-5s)
// ============================================================================
export function openReceiptModal(app, historyId, { preloadedBase64 = null, pendingId = null, autoRunAi = false } = {}) {
  const hist = store.getHistoryEntry(historyId);
  if (!hist) return;

  const catalog = store.getActiveCatalog();
  const boughtItems = hist.boughtItems || [];

  let mode = (preloadedBase64 || getSavedGeminiKey()) ? 'photo' : 'livetext'; // 'photo' | 'livetext' | 'manual'
  let rawTextDraft = '';
  let stagedBase64 = preloadedBase64 || null;
  let activePendingId = pendingId || null;
  let isLoadingAi = false;
  let aiStatusText = '';
  let errorMsg = '';
  let autoSavedNotice = false;
  let editingProductIdx = null;
  let pickerSearchQuery = '';

  // Jeśli wyprawa ma już zapisany paragon, załaduj go; inaczej startowo pusty (lub dla trybu ręcznego pozycje z listy)
  let parsedItems = hist.receipt?.items?.length
    ? hist.receipt.items.map((it, idx) => ({
        id: `ri-ex-${idx}`,
        rawName: it.rawName || it.name,
        catalogId: it.catalogId || null,
        name: it.name,
        category: it.category || 'pantry',
        variantLabel: it.variantLabel || '',
        qtyStr: it.qtyStr || '1 szt.',
        totalPrice: Number(it.totalPrice) || 0,
        unitPrice: it.unitPrice,
        baseUnit: it.baseUnit || 'szt.',
        fromList: boughtItems.some(bi => (it.catalogId && bi.catalogId === it.catalogId) || bi.name === it.name),
        saveAlias: true,
        saveToCatalog: !it.catalogId,
        selected: true
      }))
    : [];

  const ensureManualSeed = () => {
    if (parsedItems.length === 0 && boughtItems.length > 0) {
      parsedItems = boughtItems.map((bi, idx) => ({
        id: `ri-man-${idx}`,
        rawName: bi.name,
        catalogId: bi.catalogId || null,
        name: bi.name,
        category: bi.category || 'pantry',
        variantLabel: '',
        qtyStr: bi.qty || '1 szt.',
        totalPrice: '',
        unitPrice: null,
        baseUnit: 'szt.',
        fromList: true,
        saveAlias: false,
        saveToCatalog: false,
        selected: true
      }));
    }
  };

  const renderSheet = (sheet) => {
    const validSum = parsedItems
      .filter(i => i.selected && Number(i.totalPrice) > 0)
      .reduce((s, x) => s + Number(x.totalPrice), 0);
    const validCount = parsedItems.filter(i => i.selected && Number(i.totalPrice) > 0).length;
    const hasGeminiKey = Boolean(getSavedGeminiKey());

    sheet.innerHTML = `
      <div class="modal-handle"></div>
      <div class="modal-head">
        <div>
          <div class="eyebrow">🧾 PARAGON & BAZA CEN</div>
          <h2>${esc(hist.storeEmoji || '🛒')} ${esc(hist.storeName)} • ${formatShortDate(hist.completedAt)}</h2>
        </div>
        <button class="icon-btn icon-btn-sm" data-modal-close>✕</button>
      </div>

      <div class="segmented">
        <button type="button" class="seg-btn ${mode === 'photo' ? 'active' : ''}" data-rm="photo">📸 Zdjęcie AI</button>
        <button type="button" class="seg-btn ${mode === 'livetext' ? 'active' : ''}" data-rm="livetext">📋 Live Text</button>
        <button type="button" class="seg-btn ${mode === 'manual' ? 'active' : ''}" data-rm="manual">✏️ Ręcznie</button>
      </div>

      ${errorMsg ? `
        <div class="banner-tip" style="border-color:var(--rose);background:var(--rose-soft);color:var(--rose)">
          <div>⚠️ ${esc(errorMsg)}</div>
          ${mode === 'photo' ? `<button type="button" class="btn btn-secondary btn-xs" style="margin-top:8px" data-rm="livetext">📋 Przełącz na Live Text (100% lokalnie, bez 503)</button>` : ''}
        </div>
      ` : ''}
      ${autoSavedNotice ? `<div class="banner-tip">📥 <strong>Zdjęcie zostało bezpiecznie zapisane w kolejce</strong> (w 🕰️ Historii) — nie musisz robić go drugi raz, możesz przetworzyć później!</div>` : ''}

      ${mode === 'photo' ? `
        <div class="card-soft" style="text-align:center">
          ${stagedBase64 ? `
            <div style="display:flex;align-items:center;gap:12px;text-align:left;margin-bottom:10px">
              <img src="data:image/jpeg;base64,${stagedBase64}" alt="Podgląd paragonu" style="width:62px;height:82px;object-fit:cover;border-radius:10px;border:1px solid var(--border);flex-shrink:0" />
              <div style="min-width:0">
                <div style="font-weight:800;font-size:0.92rem">📸 Zdjęcie paragonu gotowe!</div>
                <p class="xs muted" style="margin-top:3px">
                  Duży paragon lub śpieszysz się? Zapisz na później i schowaj telefon. Mały paragon? Analizuj od razu (~3–5 s).
                </p>
              </div>
            </div>
            <div class="btn-row">
              <button type="button" class="btn btn-secondary btn-sm" id="rcQueueLaterBtn" ${isLoadingAi ? 'disabled' : ''}>
                📥 Zapisz na później
              </button>
              <button type="button" class="btn btn-primary btn-sm" id="rcRunAiNowBtn" ${isLoadingAi || !hasGeminiKey ? 'disabled' : ''}>
                ${isLoadingAi ? `⏳ ${esc(aiStatusText || 'Analizuję…')}` : '⚡ Analizuj teraz'}
              </button>
            </div>
            ${!hasGeminiKey ? `<p class="xs muted" style="margin-top:7px">Aby użyć „Analizuj teraz”, dodaj darmowy klucz Gemini w ⚙️ Ustawieniach (albo zapisz zdjęcie na później).</p>` : ''}
            <label class="btn btn-ghost btn-xs" style="margin-top:8px;cursor:pointer">
              🔄 Zmień zdjęcie
              <input type="file" id="rcPhotoInput" accept="image/*" style="display:none" ${isLoadingAi ? 'disabled' : ''} />
            </label>
          ` : `
            <div style="font-size:1.8rem;margin-bottom:4px">📸</div>
            <div style="font-weight:750;font-size:0.9rem">Zrób zdjęcie lub wybierz paragon z Rolki</div>
            <p class="xs muted" style="margin:4px 0 10px">Po wybraniu zdjęcia zdecydujesz: <strong>Zapisz na później</strong> (offline, 1 sek.) albo <strong>Analizuj teraz</strong>.</p>
            <label class="btn btn-primary btn-sm" style="cursor:pointer">
              📷 Wybierz / zrób zdjęcie paragonu
              <input type="file" id="rcPhotoInput" accept="image/*" style="display:none" />
            </label>
          `}
        </div>
      ` : mode === 'livetext' ? `
        <div class="card-soft">
          <div class="field-label">Wklej tekst z paragonu (iPhone Zdjęcia → Live Text → Kopiuj, albo e-paragon)</div>
          <textarea class="textarea" id="rcRawText" style="min-height:90px" placeholder="MASŁO EKSTRA 200G  1x7,89  7,89A&#10;SER GOUDA PL 250G  8,99A&#10;OPUST -1,00&#10;ŁOSOŚ FILET 0,520x59,90 31,15A">${esc(rawTextDraft)}</textarea>
          <button type="button" class="btn btn-primary btn-sm btn-block" style="margin-top:8px" id="rcParseTextBtn">
            🔍 Analizuj tekst paragonu
          </button>
        </div>
      ` : `
        <div class="card-soft small muted" style="margin-bottom:10px">
          Wpisz kwoty przy kupionych produktach z tej listy — Szopka wyliczy ceny za kg/l i zapisze w bazie cen.
        </div>
      `}

      ${parsedItems.length > 0 ? `
        ${parsedItems.filter(i => i.selected && i.needsReview).length > 0 ? `
          <div class="banner-tip" style="margin-top:10px;margin-bottom:6px">
            ⚠️ <strong>${parsedItems.filter(i => i.selected && i.needsReview).length} poz. warto sprawdzić</strong> — kliknij <strong>✏️ Zmień</strong> przy produkcie, jeśli nazwa albo dopasowanie do listy wymaga korekty!
          </div>
        ` : ''}

        <div style="display:flex;align-items:center;justify-content:space-between;margin:10px 0 6px">
          <span class="xs muted">Pozycje (${validCount}/${parsedItems.length})</span>
          <strong class="small">Suma: ${formatPln(validSum)}</strong>
        </div>

        <div style="max-height:42dvh;overflow-y:auto;margin-bottom:12px">
          ${parsedItems.map((it, idx) => {
            const norm = computeNormalizedUnitPrice(it.totalPrice, it.qtyStr, it.rawName || it.name);
            const isEditingProd = editingProductIdx === idx;
            const searchHits = isEditingProd && pickerSearchQuery.trim().length >= 2
              ? searchCatalog(pickerSearchQuery, catalog, 5)
              : [];
            return `
              <div class="plan-item-row" style="padding:9px 10px;${!it.selected ? 'opacity:0.45;' : ''}${it.needsReview && it.selected ? 'border-color:var(--warn-border);' : ''}">
                <div style="display:flex;align-items:flex-start;gap:8px">
                  <button type="button" class="check-circle ${it.selected ? 'checked' : ''}" style="width:24px;height:24px;font-size:0.78rem" data-rc-chk="${idx}">✓</button>
                  <div style="flex:1;min-width:0">
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap">
                      <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                        <strong style="font-size:0.9rem">${esc(it.name)}</strong>
                        <button type="button" class="btn btn-secondary btn-xs" style="padding:3px 7px;font-size:0.72rem" data-rc-edit-prod="${idx}">
                          ${isEditingProd ? 'Zwiń' : '✏️ Zmień'}
                        </button>
                      </div>
                      <span class="xs" style="font-weight:800;color:${it.fromList ? 'var(--emerald)' : it.needsReview ? 'var(--warn-text)' : 'var(--accent-strong)'}">
                        ${it.fromList ? '✓ z listy' : it.needsReview ? '⚠️ Sprawdź' : '🛍️ spoza listy'}
                      </span>
                    </div>
                    ${it.rawName && it.rawName.toLowerCase() !== it.name.toLowerCase()
                      ? `<div class="xs dim" style="margin-top:2px">z paragonu: „${esc(it.rawName)}”</div>` : ''}

                    ${isEditingProd ? `
                      <div class="card-soft" style="margin:8px 0 4px;padding:9px 10px">
                        ${boughtItems.length > 0 ? `
                          <div class="xs muted" style="font-weight:700;margin-bottom:5px">Dopasuj do pozycji z tej listy zakupowej:</div>
                          <div class="pills-row" style="margin-bottom:8px">
                            ${boughtItems.map((bi, bIdx) => `
                              <button type="button" class="pill pill-sm ${normalizePl(bi.name) === normalizePl(it.name) ? 'active' : ''}" data-rc-link-list="${idx}|${bIdx}">
                                ✓ ${esc(bi.name)}
                              </button>
                            `).join('')}
                          </div>
                        ` : ''}
                        <div class="xs muted" style="font-weight:700;margin-bottom:4px">Lub wybierz z Bazy / wpisz własną nazwę:</div>
                        <div style="display:flex;gap:6px">
                          <input class="input" id="rcProdSearchIn" style="padding:7px 9px;font-size:0.82rem" placeholder="np. Herbata, Mięso mielone..." value="${esc(pickerSearchQuery)}" />
                          <button type="button" class="btn btn-primary btn-xs" id="rcProdCustomOk" style="flex-shrink:0">Ustaw</button>
                        </div>
                        ${searchHits.length > 0 ? `
                          <div class="pills-row" style="margin-top:6px">
                            ${searchHits.map(c => `
                              <button type="button" class="pill pill-sm" data-rc-link-cat="${idx}|${esc(c.id)}">${esc(c.name)}</button>
                            `).join('')}
                          </div>
                        ` : ''}
                        <label style="display:flex;align-items:center;gap:6px;margin-top:8px;font-size:0.76rem;color:var(--text-muted);cursor:pointer">
                          <input type="checkbox" data-rc-save-alias="${idx}" ${it.saveAlias ? 'checked' : ''} />
                          Zapamiętaj skrót z paragonu dla tego produktu na przyszłość
                        </label>
                      </div>
                    ` : ''}

                    <div style="display:grid;grid-template-columns:1fr 90px 84px;gap:6px;margin-top:6px">
                      <input class="input" style="padding:6px 8px;font-size:0.8rem" data-rc-var="${idx}" placeholder="Marka / wariant" value="${esc(it.variantLabel || '')}" />
                      <input class="input" style="padding:6px 8px;font-size:0.8rem" data-rc-qty="${idx}" placeholder="Ilość" value="${esc(it.qtyStr || '')}" />
                      <input class="input" style="padding:6px 8px;font-size:0.8rem;font-weight:700" data-rc-price="${idx}" inputmode="decimal" placeholder="zł" value="${it.totalPrice !== '' && it.totalPrice != null ? esc(String(it.totalPrice).replace('.', ',')) : ''}" />
                    </div>
                    ${norm.unitPrice ? `
                      <div class="xs muted" style="margin-top:4px">
                        Przeliczone: <strong>${formatPln(norm.unitPrice)}/${esc(norm.baseUnit)}</strong>
                      </div>
                    ` : ''}
                  </div>
                </div>
              </div>
            `;
          }).join('')}
        </div>

        <button type="button" class="btn btn-ghost btn-xs btn-block" id="rcAddManualRow" style="margin-bottom:10px">
          + Dopisz jeszcze pozycję z paragonu
        </button>

        <button type="button" class="btn btn-primary btn-lg btn-block" id="rcSaveBtn" ${validCount === 0 ? 'disabled' : ''}>
          ✅ Zapisz paragon (${formatPln(validSum)}) i zobacz raport
        </button>
      ` : ''}
    `;

    sheet.querySelectorAll('[data-rm]').forEach(b => b.addEventListener('click', () => {
      mode = b.dataset.rm;
      errorMsg = '';
      if (mode === 'manual') ensureManualSeed();
      renderSheet(sheet);
    }));

    const rawIn = sheet.querySelector('#rcRawText');
    if (rawIn) rawIn.addEventListener('input', () => { rawTextDraft = rawIn.value; });

    const parseBtn = sheet.querySelector('#rcParseTextBtn');
    if (parseBtn) {
      parseBtn.addEventListener('click', () => {
        errorMsg = '';
        const res = parsePolishReceiptText(rawTextDraft, catalog, boughtItems);
        if (!res.items.length) {
          errorMsg = 'Nie udało się odczytać pozycji z cenami. Sprawdź czy wklejony tekst zawiera ceny (np. 7,89).';
        } else {
          parsedItems = res.items;
          sound.playAdd();
        }
        renderSheet(sheet);
      });
    }

    const runAiAnalysis = async () => {
      if (!stagedBase64 || isLoadingAi) return;
      isLoadingAi = true;
      aiStatusText = 'Łączę z AI…';
      errorMsg = '';
      autoSavedNotice = false;
      sound.acquireWakeLock();
      renderSheet(sheet);
      try {
        const res = await parseReceiptImageWithGemini(
          stagedBase64,
          'image/jpeg',
          getSavedGeminiKey(),
          catalog,
          boughtItems,
          (msg) => {
            aiStatusText = msg;
            const btn = sheet.querySelector('#rcRunAiNowBtn');
            if (btn) btn.textContent = '⏳ ' + msg;
          }
        );
        parsedItems = res.items;
        sound.playFinish();
      } catch (err) {
        errorMsg = err.message || 'Nie udało się odczytać zdjęcia paragonu.';
        if (!activePendingId) {
          activePendingId = 'prc-' + Date.now().toString(36);
          await vault.savePendingReceipt({
            id: activePendingId,
            historyId,
            storeId: hist.storeId,
            storeName: hist.storeName,
            storeEmoji: hist.storeEmoji,
            base64: stagedBase64
          }).catch(() => {});
          autoSavedNotice = true;
        }
      } finally {
        isLoadingAi = false;
        aiStatusText = '';
        sound.releaseWakeLock();
        renderSheet(sheet);
      }
    };

    const photoIn = sheet.querySelector('#rcPhotoInput');
    if (photoIn) {
      photoIn.addEventListener('change', async () => {
        const file = photoIn.files?.[0];
        if (!file) return;
        errorMsg = '';
        autoSavedNotice = false;
        try {
          stagedBase64 = await fileToResizedBase64(file, 1280);
          sound.playAdd();
        } catch (err) {
          errorMsg = err.message || 'Nie udało się wczytać zdjęcia.';
        }
        renderSheet(sheet);
      });
    }

    const queueLaterBtn = sheet.querySelector('#rcQueueLaterBtn');
    if (queueLaterBtn) {
      queueLaterBtn.addEventListener('click', async () => {
        if (!stagedBase64) return;
        try {
          await vault.savePendingReceipt({
            id: activePendingId || ('prc-' + Date.now().toString(36)),
            historyId,
            storeId: hist.storeId,
            storeName: hist.storeName,
            storeEmoji: hist.storeEmoji,
            base64: stagedBase64
          });
          sound.playAdd();
          app.closeModal();
          app.toast('📥 Paragon zapisany na później w 🕰️ Historii — możesz schować telefon!', 3800);
          app.render();
        } catch (err) {
          errorMsg = err.message || 'Nie udało się zapisać paragonu offline.';
          renderSheet(sheet);
        }
      });
    }

    const runNowBtn = sheet.querySelector('#rcRunAiNowBtn');
    if (runNowBtn) {
      runNowBtn.addEventListener('click', runAiAnalysis);
    }

    if (autoRunAi && stagedBase64 && !isLoadingAi && parsedItems.length === 0) {
      autoRunAi = false;
      setTimeout(runAiAnalysis, 50);
    }

    sheet.querySelectorAll('[data-rc-chk]').forEach(b => b.addEventListener('click', () => {
      const idx = Number(b.dataset.rcChk);
      if (parsedItems[idx]) parsedItems[idx].selected = !parsedItems[idx].selected;
      renderSheet(sheet);
    }));

    // Otwarcie/zamknięcie korekty dopasowania produktu na paragonie
    sheet.querySelectorAll('[data-rc-edit-prod]').forEach(b => b.addEventListener('click', () => {
      const idx = Number(b.dataset.rcEditProd);
      if (editingProductIdx === idx) {
        editingProductIdx = null;
        pickerSearchQuery = '';
      } else {
        editingProductIdx = idx;
        pickerSearchQuery = '';
      }
      renderSheet(sheet);
    }));

    sheet.querySelectorAll('[data-rc-link-list]').forEach(b => b.addEventListener('click', () => {
      const [idxStr, bIdxStr] = b.dataset.rcLinkList.split('|');
      const idx = Number(idxStr);
      const bi = boughtItems[Number(bIdxStr)];
      if (parsedItems[idx] && bi) {
        parsedItems[idx].name = bi.name;
        parsedItems[idx].catalogId = bi.catalogId || null;
        parsedItems[idx].category = bi.category || parsedItems[idx].category;
        parsedItems[idx].fromList = true;
        parsedItems[idx].needsReview = false;
        editingProductIdx = null;
        pickerSearchQuery = '';
        sound.playAdd();
        renderSheet(sheet);
      }
    }));

    sheet.querySelectorAll('[data-rc-link-cat]').forEach(b => b.addEventListener('click', () => {
      const [idxStr, cid] = b.dataset.rcLinkCat.split('|');
      const idx = Number(idxStr);
      const c = store.getCatalogItem(cid);
      if (parsedItems[idx] && c) {
        parsedItems[idx].name = c.name;
        parsedItems[idx].catalogId = c.id;
        parsedItems[idx].category = c.category;
        parsedItems[idx].fromList = boughtItems.some(bi => bi.catalogId === c.id || normalizePl(bi.name) === normalizePl(c.name));
        parsedItems[idx].needsReview = false;
        parsedItems[idx].saveAlias = true;
        editingProductIdx = null;
        pickerSearchQuery = '';
        sound.playAdd();
        renderSheet(sheet);
      }
    }));

    sheet.querySelectorAll('[data-rc-save-alias]').forEach(cb => cb.addEventListener('change', () => {
      const idx = Number(cb.dataset.rcSaveAlias);
      if (parsedItems[idx]) parsedItems[idx].saveAlias = cb.checked;
    }));

    const prodSearchIn = sheet.querySelector('#rcProdSearchIn');
    if (prodSearchIn) {
      prodSearchIn.addEventListener('input', () => {
        pickerSearchQuery = prodSearchIn.value;
        const pos = prodSearchIn.selectionStart;
        renderSheet(sheet);
        const nextIn = sheet.querySelector('#rcProdSearchIn');
        if (nextIn) { nextIn.focus(); try { nextIn.setSelectionRange(pos, pos); } catch {} }
      });
    }

    const customOkBtn = sheet.querySelector('#rcProdCustomOk');
    if (customOkBtn && editingProductIdx !== null) {
      customOkBtn.addEventListener('click', () => {
        const val = (sheet.querySelector('#rcProdSearchIn')?.value || '').trim();
        if (!val) return;
        const it = parsedItems[editingProductIdx];
        if (it) {
          const exactCat = catalog.find(c => normalizePl(c.name) === normalizePl(val));
          it.name = exactCat ? exactCat.name : val;
          it.catalogId = exactCat ? exactCat.id : null;
          it.fromList = boughtItems.some(bi => (it.catalogId && bi.catalogId === it.catalogId) || normalizePl(bi.name) === normalizePl(it.name));
          it.needsReview = false;
          editingProductIdx = null;
          pickerSearchQuery = '';
          sound.playAdd();
          renderSheet(sheet);
        }
      });
    }

    sheet.querySelectorAll('[data-rc-var]').forEach(inp => inp.addEventListener('input', () => {
      const idx = Number(inp.dataset.rcVar);
      if (parsedItems[idx]) parsedItems[idx].variantLabel = inp.value;
    }));

    sheet.querySelectorAll('[data-rc-qty]').forEach(inp => inp.addEventListener('change', () => {
      const idx = Number(inp.dataset.rcQty);
      if (parsedItems[idx]) {
        parsedItems[idx].qtyStr = inp.value.trim();
        renderSheet(sheet);
      }
    }));

    sheet.querySelectorAll('[data-rc-price]').forEach(inp => inp.addEventListener('change', () => {
      const idx = Number(inp.dataset.rcPrice);
      const val = parseFloat(inp.value.replace(',', '.'));
      if (parsedItems[idx]) {
        parsedItems[idx].totalPrice = Number.isFinite(val) && val > 0 ? Math.round(val * 100) / 100 : '';
        renderSheet(sheet);
      }
    }));

    const addRowBtn = sheet.querySelector('#rcAddManualRow');
    if (addRowBtn) {
      addRowBtn.addEventListener('click', () => {
        const name = prompt('Nazwa produktu z paragonu:');
        if (!name || !name.trim()) return;
        parsedItems.push({
          id: `ri-extra-${Date.now()}`,
          rawName: name.trim(),
          catalogId: null,
          name: name.trim(),
          category: 'pantry',
          variantLabel: '',
          qtyStr: '1 szt.',
          totalPrice: '',
          unitPrice: null,
          baseUnit: 'szt.',
          fromList: false,
          saveAlias: false,
          saveToCatalog: true,
          selected: true
        });
        renderSheet(sheet);
      });
    }

    const saveBtn = sheet.querySelector('#rcSaveBtn');
    if (saveBtn) {
      saveBtn.addEventListener('click', async () => {
        const res = store.saveReceiptForHistory(historyId, {
          items: parsedItems,
          totalSum: validSum,
          storeId: hist.storeId
        });
        if (activePendingId) {
          await vault.deletePendingReceipt(activePendingId).catch(() => {});
        }
        sound.playFinish();
        app.toast('🧾 Paragon zapisany w bazie cen!');
        if (res?.historyEntry) {
          openTripMatchReportModal(app, res.historyEntry);
        } else {
          app.closeModal();
        }
      });
    }
  };

  app.openModal('', (sheet) => renderSheet(sheet));
}

// Kompresja zdjęcia paragonu w pamięci (żeby wysyłka ze smartfona była błyskawiczna!)
function fileToResizedBase64(file, maxDim = 1600) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Nie udało się wczytać zdjęcia.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Nieprawidłowy format zdjęcia.'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        resolve(dataUrl.split(',')[1]);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

// ============================================================================
// 2. MODAL: RAPORT ZGODNOŚCI PARAGONU Z LISTĄ (za konkretne zakupy)
// ============================================================================
export function openTripMatchReportModal(app, hist) {
  const rep = hist?.receipt?.matchReport;
  if (!rep) {
    openReceiptModal(app, hist.id);
    return;
  }

  const html = `
    <div class="modal-head">
      <div>
        <div class="eyebrow">🎯 RAPORT ZAKUPÓW • ${esc(hist.storeName)}</div>
        <h2>Zgodność paragonu z listą</h2>
      </div>
      <button class="icon-btn icon-btn-sm" data-modal-close>✕</button>
    </div>

    <div class="card-soft" style="margin-bottom:12px">
      <div class="card-row">
        <div>
          <div class="xs muted" style="font-weight:700">Zgodność z listą</div>
          <div style="font-size:1.65rem;font-weight:800;color:var(--emerald)">
            ${rep.compliancePct}%
            <span class="small muted" style="font-weight:600">(${rep.matched.length}/${rep.matched.length + rep.extra.length} poz.)</span>
          </div>
        </div>
        <div style="text-align:right">
          <div class="xs muted" style="font-weight:700">Suma paragonu</div>
          <div style="font-size:1.25rem;font-weight:800">${formatPln(rep.totalReceiptSum)}</div>
        </div>
      </div>
      <div class="progress-track" style="display:flex;margin-top:8px">
        <div style="width:${rep.compliancePct}%;background:var(--emerald);height:100%"></div>
        <div style="width:${100 - rep.compliancePct}%;background:var(--accent);height:100%"></div>
      </div>
      ${rep.extra.length > 0 ? `
        <div class="xs muted" style="margin-top:7px">
          🛍️ ${rep.extra.length} ${rep.extra.length === 1 ? 'rzecz wpadła' : 'rzeczy wpadły'} spoza listy (<strong>${formatPln(rep.extraSum)}</strong>) — klasyka zakupów 😉
        </div>
      ` : `
        <div class="xs" style="margin-top:7px;color:var(--emerald);font-weight:700">
          🏆 100% dyscypliny — zero zakupów impulsowych!
        </div>
      `}
    </div>

    ${rep.matched.length > 0 ? `
      <div class="card" style="padding:12px">
        <div class="card-row" style="margin-bottom:6px">
          <strong class="small" style="color:var(--emerald)">✅ Zgodne z listą (${rep.matched.length})</strong>
          <strong class="small">${formatPln(rep.matchedSum)}</strong>
        </div>
        ${rep.matched.map(m => `
          <div style="display:flex;justify-content:space-between;gap:8px;padding:4px 0;border-bottom:1px dashed var(--border);font-size:0.84rem">
            <span>${esc(m.name)} ${m.variantLabel ? `<span class="dim">(${esc(m.variantLabel)})</span>` : ''}</span>
            <strong>${formatPln(m.totalPrice)}</strong>
          </div>
        `).join('')}
      </div>
    ` : ''}

    ${rep.extra.length > 0 ? `
      <div class="card" style="padding:12px;border-color:var(--border-strong)">
        <div class="card-row" style="margin-bottom:6px">
          <strong class="small" style="color:var(--accent-strong)">🛍️ Spoza listy — na paragonie (${rep.extra.length})</strong>
          <strong class="small">+${formatPln(rep.extraSum)}</strong>
        </div>
        ${rep.extra.map(x => `
          <div style="display:flex;justify-content:space-between;gap:8px;padding:4px 0;border-bottom:1px dashed var(--border);font-size:0.84rem">
            <span>${esc(x.name)} ${x.variantLabel ? `<span class="dim">(${esc(x.variantLabel)})</span>` : ''}</span>
            <strong>${formatPln(x.totalPrice)}</strong>
          </div>
        `).join('')}
      </div>
    ` : ''}

    ${rep.missingFromReceipt.length > 0 ? `
      <div class="card-soft" style="margin-bottom:10px">
        <div class="small" style="font-weight:750;margin-bottom:6px">🤔 Odhaczone na liście, brak na paragonie (${rep.missingFromReceipt.length})</div>
        ${rep.missingFromReceipt.map((ms, idx) => `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:4px 0">
            <span class="small">${esc(ms.name)} ${ms.qty ? `<span class="dim">(${esc(ms.qty)})</span>` : ''}</span>
            <button type="button" class="btn btn-secondary btn-xs" data-readd-miss="${idx}">+ Do kupienia</button>
          </div>
        `).join('')}
      </div>
    ` : ''}

    ${rep.unboughtReturnedCount > 0 ? `
      <div class="card-soft small muted" style="display:flex;justify-content:space-between;margin-bottom:12px">
        <span>📝 Niekupione z planu (wróciły do „Do kupienia”)</span>
        <strong>${rep.unboughtReturnedCount} poz.</strong>
      </div>
    ` : ''}

    <div class="btn-row">
      <button class="btn btn-secondary btn-sm" id="repEditReceiptBtn">✏️ Edytuj paragon</button>
      <button class="btn btn-primary btn-sm" data-modal-close>Zamknij</button>
    </div>
  `;

  app.openModal(html, (sheet) => {
    sheet.querySelectorAll('[data-readd-miss]').forEach(btn => {
      btn.addEventListener('click', () => {
        const ms = rep.missingFromReceipt[Number(btn.dataset.readdMiss)];
        if (!ms) return;
        store.addToBacklog({ name: ms.name, catalogId: ms.catalogId, category: ms.category, qty: ms.qty });
        sound.playAdd();
        btn.disabled = true;
        btn.textContent = '✓ Dodano';
      });
    });
    sheet.querySelector('#repEditReceiptBtn').addEventListener('click', () => {
      openReceiptModal(app, hist.id);
    });
  });
}

// ============================================================================
// 3. MODAL: 💰 KALKULATOR KOSZYKA („GDZIE DZIŚ NAJTANIEJ?”)
// ============================================================================
export function openBasketEstimatorModal(app) {
  const items = store.getBacklogItems();
  const estimates = estimateBasketByStore(items, store.state);
  let expandedStoreId = estimates[0]?.storeId || null;

  const renderSheet = (sheet) => {
    const cheapestComparable = estimates.length ? Math.min(...estimates.map(e => e.totalEst)) : 0;

    sheet.innerHTML = `
      <div class="modal-handle"></div>
      <div class="modal-head">
        <div>
          <div class="eyebrow">💰 KALKULATOR KOSZYKA</div>
          <h2>Gdzie dziś najtaniej?</h2>
        </div>
        <button class="icon-btn icon-btn-sm" data-modal-close>✕</button>
      </div>
      <p class="muted small" style="margin-bottom:12px">
        Szacunek dla Twoich <strong>${items.length} produktów</strong> z „Do kupienia” na podstawie zapisanych paragonów.
      </p>

      ${estimates.length === 0 ? `
        <div class="empty-state">
          <div class="empty-ico">🧾</div>
          <h3>Brak jeszcze danych o cenach</h3>
          <p class="muted small" style="margin-top:6px">
            Dodaj swój pierwszy paragon (po zakończeniu zakupów albo w zakładce <strong>🕰️ Historia</strong>), a Szopka zacznie szacować koszt Twojej listy w każdym sklepie!
          </p>
        </div>
      ` : estimates.map((e, idx) => {
        const isBest = idx === 0 && estimates.length > 1 && e.totalEst <= cheapestComparable;
        const open = expandedStoreId === e.storeId;
        const diff = Math.round((e.totalEst - cheapestComparable) * 100) / 100;
        return `
          <div class="card" style="${isBest ? 'border-color:var(--emerald);border-width:1.5px' : ''};padding:13px">
            <div class="card-row" style="cursor:pointer" data-est-open="${esc(e.storeId)}">
              <div>
                <div style="font-weight:800;font-size:1rem">
                  ${e.emoji} ${esc(e.name)}
                  ${isBest ? `<span class="store-tag" style="background:var(--emerald-soft);color:var(--emerald);border-color:transparent">BEST</span>` : ''}
                </div>
                <div class="xs muted" style="margin-top:2px">
                  Ceny znane dla <strong>${e.knownCount}/${e.totalItems}</strong> poz.
                  ${diff > 0 ? ` • +${formatPln(diff)}` : ''}
                </div>
              </div>
              <div style="text-align:right">
                <div style="font-weight:800;font-size:1.1rem">${formatPln(e.totalEst)}</div>
                <div class="xs dim">${open ? '▾ ukryj' : '▸ szczegóły'}</div>
              </div>
            </div>
            ${open ? `
              <div style="margin-top:10px;padding-top:8px;border-top:1px solid var(--border)">
                ${e.breakdown.map(b => `
                  <div style="display:flex;justify-content:space-between;gap:8px;padding:3px 0;font-size:0.83rem">
                    <span>
                      ${esc(b.name)}
                      ${b.variantLabel ? `<span class="dim">(${esc(b.variantLabel)})</span>` : ''}
                      ${b.compareMode === 'no_compare' ? `<span class="xs dim">⚪</span>` : ''}
                    </span>
                    <strong>${formatPln(b.estPrice)}</strong>
                  </div>
                `).join('')}
                <button type="button" class="btn btn-primary btn-sm btn-block" style="margin-top:10px" data-est-create="${esc(e.storeId)}">
                  🛒 Dobierz produkty do ${esc(e.name)}
                </button>
              </div>
            ` : ''}
          </div>
        `;
      }).join('')}
    `;

    sheet.querySelectorAll('[data-est-open]').forEach(row => {
      row.addEventListener('click', () => {
        const sid = row.dataset.estOpen;
        expandedStoreId = expandedStoreId === sid ? null : sid;
        renderSheet(sheet);
      });
    });

    sheet.querySelectorAll('[data-est-create]').forEach(btn => {
      btn.addEventListener('click', () => {
        const sid = btn.dataset.estCreate;
        app.uiState.expPick.targetListId = null;
        app.uiState.expPick.storeId = sid;
        app.closeModal();
        app.navigate('exp_pick');
      });
    });
  };

  app.openModal('', (sheet) => renderSheet(sheet));
}
