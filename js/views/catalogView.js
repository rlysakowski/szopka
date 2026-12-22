// Zakładka 4: 📚 BAZA — katalog produktów (z elastycznymi jednostkami per produkt!) + baza miejsc (sklepów)

import { store } from '../store.js';
import { sound } from '../audio.js';
import { UNIT_PRESET_TEMPLATES, COMPARE_MODES, getCategoryById, getDefaultCompareMode } from '../data/stores.js';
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

  // Podzakładka: Produkty wg kategorii (+ sekcja „🆕 Ostatnio dodane”)
  const qNorm = normalizePl(ui.query || '');
  const learningMap = computeProductLearningMap(store.state);
  const recentlyAddedCount = catalog.filter(c => c.recentlyAdded).length;

  const filterCatalog = (queryStr) => {
    const nq = normalizePl(queryStr || '');
    return catalog.filter(c => {
      if (ui.category === 'recent') {
        if (!c.recentlyAdded) return false;
      } else if (ui.category !== 'all' && c.category !== ui.category) {
        return false;
      }
      if (nq) {
        const hay = normalizePl(c.name + ' ' + (c.aliases || []).join(' '));
        return hay.includes(nq);
      }
      return true;
    }).sort((a, b) => ui.category === 'recent'
      ? (b.createdAt || 0) - (a.createdAt || 0)
      : a.name.localeCompare(b.name, 'pl'));
  };

  const filtered = filterCatalog(ui.query);

  container.innerHTML = `
    ${header}
    <div class="segmented">
      <button class="seg-btn active" data-cat-sub="products">📦 Produkty (${catalog.length})</button>
      <button class="seg-btn" data-cat-sub="stores">🏪 Sklepy (${stores.length})</button>
    </div>

    <div class="quick-add-row" style="margin-bottom:10px">
      <div style="position:relative;flex:1">
        <input class="input" id="catSearchInput" style="padding-right:34px" placeholder="Szukaj w bazie produktów..." value="${esc(ui.query || '')}" />
        <button type="button" id="catClearSearchBtn" style="position:absolute;right:8px;top:50%;transform:translateY(-50%);border:none;background:transparent;color:var(--text-dim);font-size:1rem;cursor:pointer;padding:4px;${ui.query ? '' : 'display:none'}" title="Wyczyść">✕</button>
      </div>
      <button class="btn btn-primary" id="addCatalogProdBtn" style="flex-shrink:0">+ Nowy</button>
    </div>

    <div class="pills-scroll" style="margin-bottom:12px">
      ${recentlyAddedCount > 0 ? `
        <button class="pill pill-sm ${ui.category === 'recent' ? 'active' : ''}" data-cat-filter="recent">🆕 Ostatnio dodane (${recentlyAddedCount})</button>
      ` : ''}
      <button class="pill pill-sm ${ui.category === 'all' ? 'active' : ''}" data-cat-filter="all">Wszystkie (${catalog.length})</button>
      ${store.getAllCategories().map(c => {
        const cnt = catalog.filter(x => x.category === c.id).length;
        return `<button class="pill pill-sm ${ui.category === c.id ? 'active' : ''}" data-cat-filter="${esc(c.id)}">${c.emoji} ${esc(c.name)} (${cnt})</button>`;
      }).join('')}
    </div>

    <div id="catalogListContainer">
      ${renderCatalogListHtml(filtered, learningMap)}
    </div>
  `;

  const searchEl = container.querySelector('#catSearchInput');
  const clearBtn = container.querySelector('#catClearSearchBtn');
  const listBox = container.querySelector('#catalogListContainer');

  const updateLiveSearch = () => {
    ui.query = searchEl.value;
    clearBtn.style.display = ui.query ? '' : 'none';
    listBox.innerHTML = renderCatalogListHtml(filterCatalog(ui.query), learningMap);
  };

  searchEl.addEventListener('input', updateLiveSearch);
  clearBtn.addEventListener('click', () => {
    searchEl.value = '';
    updateLiveSearch();
    searchEl.focus();
  });

  container.onclick = (e) => {
    if (app.handleGlobalClick(e)) return;

    const st = e.target.closest('[data-cat-sub]');
    if (st) { ui.subTab = st.dataset.catSub; renderCatalogView(container, app); return; }

    const cf = e.target.closest('[data-cat-filter]');
    if (cf) { ui.category = cf.dataset.catFilter; renderCatalogView(container, app); return; }

    if (e.target.closest('#addCatalogProdBtn')) {
      openCatalogItemModal(app, null, ui.query || '');
      return;
    }

    const revBtn = e.target.closest('[data-cat-review]');
    if (revBtn) {
      e.stopPropagation();
      store.markCatalogItemReviewed(revBtn.dataset.catReview);
      app.toast('✅ Zatwierdzono w bazie');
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
        suggestedStoreId: null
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
    const cat = getCategoryById(c.category, store.state.customCategories);
    const learned = learningMap.get(c.id);
    const presetsPreview = Array.isArray(c.unitPresets) && c.unitPresets.length
      ? c.unitPresets.slice(0, 3).join(', ')
      : '';
    return `
      <div class="item-row">
        <div class="item-body" data-edit-cat="${esc(c.id)}">
          <div class="item-top">
            <span>${cat.emoji}</span>
            <span class="item-name">${esc(c.name)}</span>
            ${c.recentlyAdded ? `<span class="moved-tag">🆕 Nowy</span>` : ''}
          </div>
          <div class="item-meta">
            ${c.defaultUnit ? `<span class="qty-tag">${esc(c.defaultUnit)}</span>` : ''}
            ${presetsPreview ? `<span class="xs dim">${esc(presetsPreview)}…</span>` : ''}
            ${learned && learned.count > 0 ? `<span class="xs dim">• kupione ${learned.count}×</span>` : ''}
          </div>
        </div>
        <div class="item-actions">
          ${c.recentlyAdded ? `<button class="btn btn-emerald btn-xs" data-cat-review="${esc(c.id)}" title="Zatwierdź">✓</button>` : ''}
          <button class="btn btn-secondary btn-xs" data-cat-to-bl="${esc(c.id)}" title="Dodaj do listy Do kupienia">+ Do kupienia</button>
        </div>
      </div>
    `;
  }).join('');
}

function openCatalogItemModal(app, item, prefillName = '') {
  const stores = store.getActiveStores();
  const isEdit = Boolean(item);
  const currentPresetsStr = Array.isArray(item?.unitPresets) ? item.unitPresets.join(', ') : '';
  const initialName = isEdit ? item.name : (prefillName ? prefillName.trim() : '');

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
      <input class="input" id="ciName" placeholder="np. Makrela, Grzyby suszone" value="${esc(initialName)}" />
    </div>
    <div class="field">
      <label class="field-label">Kategoria (alejka w sklepie)</label>
      <select class="select" id="ciCat">
        ${store.getAllCategories().map(c => `<option value="${esc(c.id)}" ${(item?.category || 'pantry') === c.id ? 'selected' : ''}>${c.emoji} ${esc(c.name)}</option>`).join('')}
      </select>
    </div>
    <div class="field">
      <label class="field-label">Porównywanie cen w Raportach</label>
      <select class="select" id="ciCompare">
        ${COMPARE_MODES.map(m => {
          const curMode = item?.compareMode || getDefaultCompareMode(item?.category || 'pantry', item?.name || '');
          return `<option value="${esc(m.id)}" ${curMode === m.id ? 'selected' : ''}>${m.emoji} ${esc(m.label)}</option>`;
        }).join('')}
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
      <label class="field-label">Przypisany sklep (opcjonalnie — np. dla wyjątków)</label>
      <select class="select" id="ciStore">
        <option value="">Brak</option>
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
        compareMode: sheet.querySelector('#ciCompare').value,
        defaultUnit: unitIn.value.trim(),
        unitPresets: parsedPresets.length ? parsedPresets : null,
        defaultStoreId: sheet.querySelector('#ciStore').value || null,
        recentlyAdded: false
      });
      // Punkt 6: automatycznie wyczyść pole wyszukiwania po dodaniu produktu!
      app.uiState.catalog.query = '';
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
