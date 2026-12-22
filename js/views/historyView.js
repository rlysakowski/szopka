// Zakładka 3: 🕰️ HISTORIA — zrealizowane wyprawy i łatwe pobieranie dawnych list / produktów do nowych zakupów

import { store } from '../store.js';
import { sound } from '../audio.js';
import { vault } from '../vault.js';
import { getCategoryById } from '../data/stores.js';
import { esc, formatShortDate, renderAuthorBadge, renderTopHeader } from '../ui.js';
import { openReceiptModal, openTripMatchReportModal } from './receiptView.js';
import { formatPln } from '../receiptEngine.js';

export function renderHistoryView(container, app) {
  const ui = app.uiState.history;
  const allHistory = store.getHistory();
  const stores = store.getActiveStores();

  const filtered = ui.storeFilter === 'all'
    ? allHistory
    : allHistory.filter(h => h.storeId === ui.storeFilter);

  const header = renderTopHeader(app, {
    eyebrow: 'ARCHIWUM WYPRAW',
    title: 'Historia zakupów',
    subtitle: allHistory.length
      ? `${allHistory.length} ${allHistory.length === 1 ? 'zrealizowana wyprawa' : 'zrealizowanych wypraw'} — pobieraj produkty do nowych list`
      : 'Tu pojawią się zakończone listy zakupowe'
  });

  container.innerHTML = `
    ${header}

    <!-- Kolejka zdjęć paragonów zapisanych na później (ładowana z IndexedDB) -->
    <div id="pendingReceiptsSlot"></div>

    ${allHistory.length > 0 ? `
      <div class="pills-scroll" style="margin-bottom:12px">
        <button class="pill pill-sm ${ui.storeFilter === 'all' ? 'active' : ''}" data-hist-store="all">Wszystkie (${allHistory.length})</button>
        ${stores.map(s => {
          const cnt = allHistory.filter(h => h.storeId === s.id).length;
          if (!cnt) return '';
          return `<button class="pill pill-sm ${ui.storeFilter === s.id ? 'active' : ''}" data-hist-store="${esc(s.id)}">${s.emoji} ${esc(s.name)} (${cnt})</button>`;
        }).join('')}
      </div>
    ` : ''}

    ${filtered.length === 0 ? `
      <div class="empty-state">
        <div class="empty-ico">🕰️</div>
        <h3>${allHistory.length === 0 ? 'Historia jest jeszcze pusta' : 'Brak wypraw w tym sklepie'}</h3>
        <p class="muted small" style="margin-top:6px">
          Gdy klikniesz <strong>„Zakupy zakończone”</strong> na dowolnej liście, zapisze się tutaj — będziesz mógł jednym kliknięciem odtworzyć całą listę albo wybrać z niej pojedyncze produkty!
        </p>
      </div>
    ` : filtered.map(h => {
      const expanded = ui.expandedId === h.id;
      const items = h.boughtItems || [];
      const rec = h.receipt;
      return `
        <div class="card">
          <div class="card-row" style="cursor:pointer" data-hist-toggle="${esc(h.id)}">
            <div>
              <div style="font-size:1.05rem;font-weight:800">${esc(h.storeEmoji || '🛒')} ${esc(h.storeName || h.title)}</div>
              <div class="xs muted" style="margin-top:3px">
                📅 ${formatShortDate(h.completedAt)} • <strong>${items.length}</strong> kupionych
                ${h.unboughtCount > 0 ? ` • ${h.unboughtCount} wróciło` : ' • 100%'}
              </div>
              ${rec ? `
                <div class="item-meta" style="margin-top:5px">
                  <span class="store-tag" style="background:var(--emerald-soft);color:var(--emerald);border-color:transparent">
                    🧾 ${formatPln(rec.totalAmount)} • 🎯 ${rec.matchReport?.compliancePct ?? 100}% zgodności
                  </span>
                </div>
              ` : ''}
            </div>
            <span class="muted">${expanded ? '▾' : '▸'}</span>
          </div>

          ${!expanded ? `
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:8px">
              <div class="xs muted" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:1;min-width:0">
                ${items.slice(0, 5).map(i => esc(i.name)).join(', ')}${items.length > 5 ? ` +${items.length - 5}...` : ''}
              </div>
              <button class="btn btn-secondary btn-xs" style="flex-shrink:0" data-hist-receipt="${esc(h.id)}">
                ${rec ? '🎯 Raport' : '🧾 Paragon'}
              </button>
            </div>
          ` : `
            <div style="margin-top:10px;border-top:1px solid var(--border);padding-top:10px">
              ${items.map(it => {
                const cat = getCategoryById(it.category, store.state.customCategories);
                return `
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:5px 0;border-bottom:1px dashed var(--border)">
                    <div style="min-width:0">
                      <span style="font-weight:650;font-size:0.9rem">${cat.emoji} ${esc(it.name)}</span>
                      ${it.qty ? `<span class="qty-tag" style="margin-left:5px">${esc(it.qty)}</span>` : ''}
                      ${it.note ? `<div class="xs muted">📝 ${esc(it.note)}</div>` : ''}
                    </div>
                    ${renderAuthorBadge(it.addedBy)}
                  </div>
                `;
              }).join('')}
              <div class="btn-row" style="margin-top:12px">
                <button class="btn btn-primary btn-sm" data-hist-receipt="${esc(h.id)}">
                  ${rec ? '🎯 Raport paragonu' : '🧾 Dodaj paragon'}
                </button>
                <button class="btn btn-secondary btn-sm" data-hist-reuse-pick="${esc(h.id)}">✅ Wybierz produkty</button>
                <button class="btn btn-secondary btn-sm" data-hist-reuse-all="${esc(h.id)}">🔄 Powtórz</button>
              </div>
            </div>
          `}
        </div>
      `;
    }).join('')}
  `;

  // Asynchronicznie załaduj kolejkę paragonów zapisanych na później (IndexedDB)
  const pendingSlot = container.querySelector('#pendingReceiptsSlot');
  if (pendingSlot) {
    vault.listPendingReceipts().then(pendingList => {
      if (!pendingList.length || !container.contains(pendingSlot)) return;
      pendingSlot.innerHTML = `
        <div class="card-accent" style="margin-bottom:12px">
          <div class="eyebrow">⏳ KOLEJKA PARAGONÓW (${pendingList.length})</div>
          <h3 style="margin-bottom:8px">Zapisane zdjęcia czekają na analizę</h3>
          ${pendingList.map(pr => `
            <div style="display:flex;align-items:center;gap:10px;padding:8px 0;border-top:1px dashed var(--border)">
              <img src="data:image/jpeg;base64,${pr.base64}" alt="Paragon" style="width:42px;height:56px;object-fit:cover;border-radius:8px;border:1px solid var(--border);flex-shrink:0" />
              <div style="flex:1;min-width:0">
                <div style="font-weight:750;font-size:0.9rem">${esc(pr.storeEmoji || '🧾')} ${esc(pr.storeName)}</div>
                <div class="xs muted">Zapisano: ${formatShortDate(pr.createdAt)}</div>
              </div>
              <div style="display:flex;gap:5px;flex-shrink:0">
                <button type="button" class="btn btn-primary btn-xs" data-run-pending="${esc(pr.id)}">⚡ Analizuj</button>
                <button type="button" class="icon-btn icon-btn-sm" data-del-pending="${esc(pr.id)}" title="Usuń z kolejki">🗑️</button>
              </div>
            </div>
          `).join('')}
        </div>
      `;
      pendingSlot.querySelectorAll('[data-run-pending]').forEach(btn => {
        btn.addEventListener('click', () => {
          const pr = pendingList.find(x => x.id === btn.dataset.runPending);
          if (pr) {
            openReceiptModal(app, pr.historyId, {
              preloadedBase64: pr.base64,
              pendingId: pr.id,
              autoRunAi: true
            });
          }
        });
      });
      pendingSlot.querySelectorAll('[data-del-pending]').forEach(btn => {
        btn.addEventListener('click', async () => {
          await vault.deletePendingReceipt(btn.dataset.delPending);
          app.toast('🗑️ Usunięto zdjęcie z kolejki');
          renderHistoryView(container, app);
        });
      });
    }).catch(() => {});
  }

  container.onclick = (e) => {
    if (app.handleGlobalClick(e)) return;

    const sf = e.target.closest('[data-hist-store]');
    if (sf) {
      ui.storeFilter = sf.dataset.histStore;
      renderHistoryView(container, app);
      return;
    }

    const tog = e.target.closest('[data-hist-toggle]');
    if (tog) {
      ui.expandedId = ui.expandedId === tog.dataset.histToggle ? null : tog.dataset.histToggle;
      renderHistoryView(container, app);
      return;
    }

    const reuseAll = e.target.closest('[data-hist-reuse-all]');
    if (reuseAll) {
      const res = store.reuseHistoryItems(reuseAll.dataset.histReuseAll, {
        target: 'list',
        assignedTo: store.prefs.activeMemberId
      });
      if (res?.list) {
        sound.playAdd();
        app.uiState.lists.openListId = res.list.id;
        app.toast(`🛒 Utworzono nową listę (${res.count} poz.)!`);
        app.navigate('lists');
      }
      return;
    }

    const rcBtn = e.target.closest('[data-hist-receipt]');
    if (rcBtn) {
      e.stopPropagation();
      const h = allHistory.find(x => x.id === rcBtn.dataset.histReceipt);
      if (h) {
        if (h.receipt?.matchReport) openTripMatchReportModal(app, h);
        else openReceiptModal(app, h.id);
      }
      return;
    }

    const reusePick = e.target.closest('[data-hist-reuse-pick]');
    if (reusePick) {
      const h = allHistory.find(x => x.id === reusePick.dataset.histReusePick);
      if (h) openHistoryPickModal(app, h);
    }
  };
}

function openHistoryPickModal(app, hist) {
  const items = hist.boughtItems || [];
  const selected = new Set(items.map((_, i) => i));
  let target = 'backlog'; // 'backlog' | 'list'
  let destStoreId = hist.storeId || store.getActiveStores()[0]?.id;
  const stores = store.getActiveStores();

  const renderSheet = (sheet) => {
    sheet.innerHTML = `
      <div class="modal-handle"></div>
      <div class="modal-head">
        <div>
          <div class="eyebrow">POBIERZ Z HISTORII</div>
          <h2>${esc(hist.storeEmoji || '🛒')} ${esc(hist.storeName)}</h2>
        </div>
        <button class="icon-btn icon-btn-sm" data-modal-close>✕</button>
      </div>
      <div class="segmented">
        <button type="button" class="seg-btn ${target === 'backlog' ? 'active' : ''}" data-hp-target="backlog">📝 Do „Do kupienia”</button>
        <button type="button" class="seg-btn ${target === 'list' ? 'active' : ''}" data-hp-target="list">🛒 Nowa lista</button>
      </div>
      ${target === 'list' ? `
        <div class="field">
          <label class="field-label">Sklep dla nowej listy</label>
          <select class="select" id="hpStoreSel">
            ${stores.map(s => `<option value="${esc(s.id)}" ${s.id === destStoreId ? 'selected' : ''}>${s.emoji} ${esc(s.name)}</option>`).join('')}
          </select>
        </div>
      ` : ''}
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
        <span class="xs muted">Zaznaczono: <strong>${selected.size}/${items.length}</strong></span>
        <button type="button" class="btn btn-ghost btn-xs" id="hpToggleAll">
          ${selected.size === items.length ? 'Odznacz wszystko' : 'Zaznacz wszystko'}
        </button>
      </div>
      <div style="max-height:40dvh;overflow-y:auto;margin-bottom:12px">
        ${items.map((it, idx) => `
          <div class="item-row" style="padding:8px 10px">
            <button type="button" class="check-circle ${selected.has(idx) ? 'checked' : ''}" data-hp-idx="${idx}">✓</button>
            <div style="flex:1;min-width:0">
              <strong>${esc(it.name)}</strong>
              ${it.qty ? `<span class="qty-tag" style="margin-left:5px">${esc(it.qty)}</span>` : ''}
              ${it.note ? `<div class="xs muted">📝 ${esc(it.note)}</div>` : ''}
            </div>
          </div>
        `).join('')}
      </div>
      <button class="btn btn-primary btn-lg btn-block" id="hpCommitBtn" ${selected.size === 0 ? 'disabled' : ''}>
        Pobierz (${selected.size}) ${target === 'backlog' ? 'do „Do kupienia”' : 'do nowej listy'}
      </button>
    `;

    sheet.querySelectorAll('[data-hp-target]').forEach(b => b.addEventListener('click', () => {
      target = b.dataset.hpTarget;
      renderSheet(sheet);
    }));
    const sel = sheet.querySelector('#hpStoreSel');
    if (sel) sel.addEventListener('change', () => { destStoreId = sel.value; });
    sheet.querySelector('#hpToggleAll').addEventListener('click', () => {
      if (selected.size === items.length) selected.clear();
      else items.forEach((_, i) => selected.add(i));
      renderSheet(sheet);
    });
    sheet.querySelectorAll('[data-hp-idx]').forEach(b => b.addEventListener('click', () => {
      const idx = Number(b.dataset.hpIdx);
      if (selected.has(idx)) selected.delete(idx);
      else selected.add(idx);
      renderSheet(sheet);
    }));
    sheet.querySelector('#hpCommitBtn').addEventListener('click', () => {
      const res = store.reuseHistoryItems(hist.id, {
        itemIndices: [...selected],
        target,
        storeId: destStoreId,
        assignedTo: store.prefs.activeMemberId
      });
      sound.playAdd();
      app.closeModal();
      if (res?.target === 'list' && res.list) {
        app.uiState.lists.openListId = res.list.id;
        app.toast(`🛒 Utworzono listę z ${res.count} produktami!`);
        app.navigate('lists');
      } else {
        app.toast(`📝 Wrzucono ${res?.count || 0} produktów do „Do kupienia”!`);
        app.navigate('backlog');
      }
    });
  };

  app.openModal('', (sheet) => renderSheet(sheet));
}
