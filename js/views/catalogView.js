// Zakładka 4: 📚 BAZA — katalog produktów (z elastycznymi jednostkami per produkt!) + baza miejsc (sklepów)

import { store } from '../store.js';
import { sound } from '../audio.js';
import { CATEGORIES, UNIT_PRESET_TEMPLATES, getCategoryById } from '../data/stores.js';
import { normalizePl, computeProductLearningMap } from '../smartEngine.js';
import { esc, renderTopHeader } from '../ui.js';

export function renderCatalogView(container, app) {
  const ui = app.uiState.catalog;
  const subTab = ui.subTab || 'products';
  const catalog = store.getActiveCatalog();
  const stores = store.getActiveStores();

  const header = renderTopHeader(app, {
    eyebrow: 'KATALOG I MIEJSCA',
    title: 'Baza Szopki',
    subtitle: `${catalog.length} produktów • ${stores.length} miejsc zakupów`
  });

  if (subTab === 'stores') {
    container.innerHTML = `
      ${header}
      <div class="segmented">
        <button class="seg-btn" data-cat-sub="products">📦 Produkty (${catalog.length})</button>
        <button class="seg-btn active" data-cat-sub="stores">🏪 Sklepy (${stores.length})</button>
      </div>
      <button class="btn btn-primary btn-block" style="margin-bottom:12px" id="addNewStoreBtn">+ Dodaj nowe miejsce zakupów</button>
      ${stores.map(s => `
        <div class="card" style="border-left:5px solid ${esc(s.color || '#D97706')}">
          <div class="card-row">
            <div style="min-width:0">
              <div style="font-size:1.05rem;font-weight:800">${s.emoji} ${esc(s.name)} ${s.isOnline ? `<span class="store-tag">Online</span>` : ''}</div>
              ${s.hint ? `<div class="xs muted" style="margin-top:3px">${esc(s.hint)}</div>` : ''}
            </div>
            <button class="icon-btn icon-btn-sm" data-edit-store="${esc(s.id)}" title="Edytuj sklep">✏️</button>
          </div>
        </div>
      `).join('')}
    `;

    container.onclick = (e) => {
      if (app.handleGlobalClick(e)) return;
      const st = e.target.closest('[data-cat-sub]');
      if (st) { ui.subTab = st.dataset.catSub; renderCatalogView(container, app); return; }
      if (e.target.closest('#addNewStoreBtn')) { openStoreFormModal(app, null); return; }
      const ed = e.target.closest('[data-edit-store]');
      if (ed) {
        const s = store.getStore(ed.dataset.editStore);
        if (s) openStoreFormModal(app, s);
      }
    };
    return;
  }

  // Podzakładka: Produkty wg kategorii
  const qNorm = normalizePl(ui.query || '');
  const learningMap = computeProductLearningMap(store.state);

  const filtered = catalog.filter(c => {
    if (ui.category !== 'all' && c.category !== ui.category) return false;
    if (qNorm) {
      const hay = normalizePl(c.name + ' ' + (c.aliases || []).join(' '));
      return hay.includes(qNorm);
    }
    return true;
  }).sort((a, b) => a.name.localeCompare(b.name, 'pl'));

  container.innerHTML = `
    ${header}
    <div class="segmented">
      <button class="seg-btn active" data-cat-sub="products">📦 Produkty (${catalog.length})</button>
      <button class="seg-btn" data-cat-sub="stores">🏪 Sklepy (${stores.length})</button>
    </div>

    <div class="quick-add-row" style="margin-bottom:10px">
      <input class="input" id="catSearchInput" placeholder="Szukaj w bazie produktów..." value="${esc(ui.query || '')}" />
      <button class="btn btn-primary" id="addCatalogProdBtn" style="flex-shrink:0">+ Nowy</button>
    </div>

    <div class="pills-scroll" style="margin-bottom:12px">
      <button class="pill pill-sm ${ui.category === 'all' ? 'active' : ''}" data-cat-filter="all">Wszystkie (${catalog.length})</button>
      ${CATEGORIES.map(c => {
        const cnt = catalog.filter(x => x.category === c.id).length;
        return `<button class="pill pill-sm ${ui.category === c.id ? 'active' : ''}" data-cat-filter="${esc(c.id)}">${c.emoji} ${esc(c.name)} (${cnt})</button>`;
      }).join('')}
    </div>

    <div id="catalogListContainer">
      ${renderCatalogListHtml(filtered, learningMap)}
    </div>
  `;

  const searchEl = container.querySelector('#catSearchInput');
  const listBox = container.querySelector('#catalogListContainer');
  searchEl.addEventListener('input', () => {
    ui.query = searchEl.value;
    const nq = normalizePl(ui.query);
    const nextFiltered = catalog.filter(c => {
      if (ui.category !== 'all' && c.category !== ui.category) return false;
      if (nq) return normalizePl(c.name + ' ' + (c.aliases || []).join(' ')).includes(nq);
      return true;
    }).sort((a, b) => a.name.localeCompare(b.name, 'pl'));
    listBox.innerHTML = renderCatalogListHtml(nextFiltered, learningMap);
  });

  container.onclick = (e) => {
    if (app.handleGlobalClick(e)) return;

    const st = e.target.closest('[data-cat-sub]');
    if (st) { ui.subTab = st.dataset.catSub; renderCatalogView(container, app); return; }

    const cf = e.target.closest('[data-cat-filter]');
    if (cf) { ui.category = cf.dataset.catFilter; renderCatalogView(container, app); return; }

    if (e.target.closest('#addCatalogProdBtn')) {
      openCatalogItemModal(app, null);
      return;
    }

    const addBl = e.target.closest('[data-cat-to-bl]');
    if (addBl) {
      e.stopPropagation();
      const item = store.getCatalogItem(addBl.dataset.catToBl);
      if (!item) return;
      store.addToBacklog({
        catalogId: item.id,
        name: item.name,
        category: item.category,
        qty: item.defaultUnit || '',
        suggestedStoreId: item.defaultStoreId || null
      });
      sound.playAdd();
      app.toast(`📝 Dodano „${item.name}” do „Do kupienia”!`);
      return;
    }

    const ed = e.target.closest('[data-edit-cat]');
    if (ed) {
      const item = store.getCatalogItem(ed.dataset.editCat);
      if (item) openCatalogItemModal(app, item);
    }
  };
}

function renderCatalogListHtml(items, learningMap) {
  if (!items.length) {
    return `<div class="empty-state"><div class="empty-ico">🔍</div><h3>Nic nie znaleziono</h3><p class="muted small">Kliknij „+ Nowy”, aby dodać własny produkt do bazy.</p></div>`;
  }
  return items.map(c => {
    const cat = getCategoryById(c.category);
    const learned = learningMap.get(c.id);
    const st = store.getStore(learned?.lastStoreId || learned?.learnedStoreId || c.defaultStoreId);
    const presetsPreview = Array.isArray(c.unitPresets) && c.unitPresets.length
      ? c.unitPresets.slice(0, 3).join(', ')
      : '';
    return `
      <div class="item-row">
        <div class="item-body" data-edit-cat="${esc(c.id)}">
          <div class="item-top">
            <span>${cat.emoji}</span>
            <span class="item-name">${esc(c.name)}</span>
          </div>
          <div class="item-meta">
            ${c.defaultUnit ? `<span class="qty-tag">${esc(c.defaultUnit)}</span>` : ''}
            ${st ? `<span class="store-tag">${st.emoji} ${esc(st.name)}</span>` : ''}
            ${presetsPreview ? `<span class="xs dim">${esc(presetsPreview)}…</span>` : ''}
            ${learned && learned.count > 0 ? `<span class="xs dim">• kupione ${learned.count}×</span>` : ''}
          </div>
        </div>
        <div class="item-actions">
          <button class="btn btn-secondary btn-xs" data-cat-to-bl="${esc(c.id)}" title="Dodaj do listy Do kupienia">+ Do kupienia</button>
        </div>
      </div>
    `;
  }).join('');
}

function openCatalogItemModal(app, item) {
  const stores = store.getActiveStores();
  const isEdit = Boolean(item);
  const currentPresetsStr = Array.isArray(item?.unitPresets) ? item.unitPresets.join(', ') : '';

  const html = `
    <div class="modal-head">
      <div>
        <div class="eyebrow">${isEdit ? 'EDYCJA W BAZIE' : 'NOWY PRODUKT W BAZIE'}</div>
        <h2>${isEdit ? esc(item.name) : 'Dodaj produkt'}</h2>
      </div>
      <button class="icon-btn icon-btn-sm" data-modal-close>✕</button>
    </div>
    <div class="field">
      <label class="field-label">Nazwa produktu</label>
      <input class="input" id="ciName" placeholder="np. Makrela, Grzyby suszone" value="${esc(item?.name || '')}" />
    </div>
    <div class="field">
      <label class="field-label">Kategoria</label>
      <select class="select" id="ciCat">
        ${CATEGORIES.map(c => `<option value="${esc(c.id)}" ${(item?.category || 'pantry') === c.id ? 'selected' : ''}>${c.emoji} ${esc(c.name)}</option>`).join('')}
      </select>
    </div>
    <div class="field">
      <label class="field-label">Szablon jednostek dla tego produktu (1 klik ustawia szybkie przyciski)</label>
      <select class="select" id="ciUnitTemplate">
        <option value="">— Wybierz szablon (opcjonalnie) —</option>
        ${UNIT_PRESET_TEMPLATES.map(t => `<option value="${esc(t.id)}">${esc(t.label)}</option>`).join('')}
      </select>
    </div>
    <div class="field">
      <label class="field-label">Domyślna ilość / jednostka</label>
      <input class="input" id="ciUnit" placeholder="np. 10 szt., 125 g, 10 dag, 2 l" value="${esc(item?.defaultUnit || '')}" />
    </div>
    <div class="field">
      <label class="field-label">Szybkie warianty ilości (po przecinku — pokażą się w „❓ Ile?”)</label>
      <input class="input" id="ciPresets" placeholder="np. 10 szt., 20 szt., 30 szt. lub 50 g, 125 g, 10 dag" value="${esc(currentPresetsStr)}" />
    </div>
    <div class="field">
      <label class="field-label">Przypisany sklep (opcjonalnie — inaczej nauczy się z zakupów)</label>
      <select class="select" id="ciStore">
        <option value="">Brak (nauczy się z ostatnich zakupów)</option>
        ${stores.map(s => `<option value="${esc(s.id)}" ${item?.defaultStoreId === s.id ? 'selected' : ''}>${s.emoji} ${esc(s.name)}</option>`).join('')}
      </select>
    </div>
    <div class="btn-row" style="margin-top:14px">
      ${isEdit ? `<button class="btn btn-danger-ghost" id="ciDelBtn">🗑️ Usuń</button>` : `<button class="btn btn-secondary" data-modal-close>Anuluj</button>`}
      <button class="btn btn-primary" id="ciSaveBtn">Zapisz</button>
    </div>
  `;

  app.openModal(html, (sheet) => {
    const tplSel = sheet.querySelector('#ciUnitTemplate');
    const unitIn = sheet.querySelector('#ciUnit');
    const presetsIn = sheet.querySelector('#ciPresets');

    tplSel.addEventListener('change', () => {
      const tpl = UNIT_PRESET_TEMPLATES.find(t => t.id === tplSel.value);
      if (!tpl) return;
      presetsIn.value = tpl.presets.join(', ');
      if (!unitIn.value.trim()) unitIn.value = tpl.presets[0];
    });

    sheet.querySelector('#ciSaveBtn').addEventListener('click', () => {
      const name = sheet.querySelector('#ciName').value.trim();
      if (!name) { app.toast('Wpisz nazwę produktu.'); return; }
      const parsedPresets = presetsIn.value
        .split(',')
        .map(s => s.trim())
        .filter(Boolean);
      store.saveCatalogItem({
        id: item?.id,
        name,
        category: sheet.querySelector('#ciCat').value,
        defaultUnit: unitIn.value.trim(),
        unitPresets: parsedPresets.length ? parsedPresets : null,
        defaultStoreId: sheet.querySelector('#ciStore').value || null
      });
      app.closeModal();
      app.toast('✅ Zapisano w bazie produktów');
    });
    const delBtn = sheet.querySelector('#ciDelBtn');
    if (delBtn) {
      delBtn.addEventListener('click', () => {
        store.deleteCatalogItem(item.id);
        app.closeModal();
        app.toast('🗑️ Usunięto z bazy');
      });
    }
  });
}

function openStoreFormModal(app, st) {
  const isEdit = Boolean(st);
  const emojiPool = ['🏪', '🏡', '🛒', '🛍️', '🟡', '🐸', '🌸', '🥕', '📦', '🥖', '🎀', '💊', '🔨', '🐟'];
  let chosenEmoji = st?.emoji || '🏪';

  const html = `
    <div class="modal-head">
      <div>
        <div class="eyebrow">${isEdit ? 'EDYCJA MIEJSCA' : 'NOWE MIEJSCE ZAKUPÓW'}</div>
        <h2>${isEdit ? esc(st.name) : 'Dodaj sklep'}</h2>
      </div>
      <button class="icon-btn icon-btn-sm" data-modal-close>✕</button>
    </div>
    <div class="field">
      <label class="field-label">Nazwa sklepu / miejsca</label>
      <input class="input" id="stName" placeholder="np. Piekarnia Piętka, Pepco, Apteka" value="${esc(st?.name || '')}" />
    </div>
    <div class="field">
      <label class="field-label">Ikona</label>
      <div class="pills-row" id="stEmojis">
        ${emojiPool.map(em => `<button type="button" class="pill pill-sm ${em === chosenEmoji ? 'active' : ''}" data-st-em="${em}">${em}</button>`).join('')}
      </div>
    </div>
    <div class="field">
      <label class="field-label">Krótki opis / co tu zwykle kupujecie</label>
      <input class="input" id="stHint" placeholder="np. Bagietki, papier prezentowy..." value="${esc(st?.hint || '')}" />
    </div>
    <div class="field">
      <label style="display:flex;align-items:center;gap:8px;font-size:0.9rem;font-weight:650;cursor:pointer">
        <input type="checkbox" id="stOnline" ${st?.isOnline ? 'checked' : ''} />
        Sklep internetowy (jak Allegro)
      </label>
    </div>
    <div class="btn-row" style="margin-top:14px">
      ${isEdit ? `<button class="btn btn-danger-ghost" id="stDelBtn">🗑️ Usuń</button>` : `<button class="btn btn-secondary" data-modal-close>Anuluj</button>`}
      <button class="btn btn-primary" id="stSaveBtn">Zapisz sklep</button>
    </div>
  `;

  app.openModal(html, (sheet) => {
    sheet.querySelectorAll('[data-st-em]').forEach(b => b.addEventListener('click', () => {
      chosenEmoji = b.dataset.stEm;
      sheet.querySelectorAll('[data-st-em]').forEach(x => x.classList.toggle('active', x === b));
    }));
    sheet.querySelector('#stSaveBtn').addEventListener('click', () => {
      const name = sheet.querySelector('#stName').value.trim();
      if (!name) { app.toast('Wpisz nazwę sklepu.'); return; }
      store.saveStore({
        id: st?.id,
        name,
        emoji: chosenEmoji,
        hint: sheet.querySelector('#stHint').value.trim(),
        isOnline: sheet.querySelector('#stOnline').checked
      });
      app.closeModal();
      app.toast('✅ Zapisano sklep');
    });
    const delBtn = sheet.querySelector('#stDelBtn');
    if (delBtn) {
      delBtn.addEventListener('click', () => {
        store.deleteStore(st.id);
        app.closeModal();
        app.toast('🗑️ Usunięto sklep');
      });
    }
  });
}
