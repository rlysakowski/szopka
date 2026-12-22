// Zakładka 1: 🛒 LISTY — przegląd zaplanowanych wypraw i list sklepowych + tryb zakupowy w sklepie
// (grupowanie po kategoriach, przenoszenie ⇄ między sklepami, przypisanie osoby, „Zakupy zakończone”!)

import { store } from '../store.js';
import { sound } from '../audio.js';
import {
  CATEGORIES,
  ASSIGNEE_OPTIONS,
  getCategoryById,
  getDayLabelPl,
  getUpcomingDayOptions
} from '../data/stores.js';
import {
  EMPTY_LISTS_QUOTES,
  getStoreCompleteQuote,
  getTimeGreeting,
  pickRandom
} from '../data/humor.js';
import { searchCatalog, findDuplicates, getItemLocationStatus, guessCategoryFromText, normalizePl } from '../smartEngine.js';
import {
  esc,
  renderAuthorBadge,
  renderPriorityBadge,
  renderAssigneeChip,
  renderTopHeader,
  openQuickQtyModal,
  openEditItemModal,
  openDuplicateGuardModal,
  openQuickAddStoreModal,
  openQuickAddCategoryModal
} from '../ui.js';
import { openReceiptModal } from './receiptView.js';

export function renderListsView(container, app) {
  const openListId = app.uiState.lists.openListId;
  if (openListId) {
    const list = store.getList(openListId);
    if (list && list.status === 'active') {
      renderSingleStoreList(container, app, list);
      return;
    }
    app.uiState.lists.openListId = null;
  }

  renderListsOverview(container, app);
}

// ============================================================================
// PRZEGLĄD AKTYWNYCH LIST I WYPRAW
// ============================================================================
function renderListsOverview(container, app) {
  const me = store.getActiveMember();
  const filter = store.prefs.listsFilter || 'all';
  const allLists = store.getActiveLists();
  const activeTrips = store.getActiveTrips();
  const backlogCount = store.getBacklogItems().length;

  const filteredLists = allLists.filter(l => {
    if (filter === 'mine') return l.assignedTo === me.id || l.assignedTo === 'together';
    if (filter === 'together') return l.assignedTo === 'together';
    return true;
  });

  // Podziel na grupy Wypraw (Trips) + pojedyncze listy
  const tripIdsWithLists = new Set();
  const groupedTrips = activeTrips.map(t => {
    const lists = filteredLists.filter(l => l.tripId === t.id);
    if (lists.length) tripIdsWithLists.add(t.id);
    return { trip: t, lists };
  }).filter(g => g.lists.length > 0);

  const standaloneLists = filteredLists.filter(l => !l.tripId || !tripIdsWithLists.has(l.tripId));

  const header = renderTopHeader(app, {
    eyebrow: 'SZOPKA • ZAKUPY',
    title: 'Listy zakupowe',
    subtitle: getTimeGreeting(me.name, store.prefs.humorMode)
  });

  const renderListCard = (l) => {
    const st = store.getStore(l.storeId);
    const items = (l.items || []).filter(i => !i.deletedAt);
    const bought = items.filter(i => i.bought).length;
    const total = items.length;
    const pct = total > 0 ? Math.round((bought / total) * 100) : 0;
    const missingQty = items.filter(i => !i.bought && !i.qty && !i.note).length;

    return `
      <div class="store-list-card" style="--store-color:${esc(st?.color || '#D97706')}" data-open-list="${esc(l.id)}">
        <div class="card-row">
          <div style="min-width:0">
            <div style="font-size:1.06rem;font-weight:800">
              ${st ? st.emoji : '🛒'} ${esc(l.title)}
            </div>
            <div class="item-meta" style="margin-top:5px">
              ${l.plannedDate ? `<span class="store-tag">📅 ${esc(getDayLabelPl(l.plannedDate))}</span>` : ''}
              ${renderAssigneeChip(l.assignedTo)}
              ${missingQty > 0 ? `<span class="qty-missing-tag">❓ ${missingQty} bez ilości</span>` : ''}
            </div>
          </div>
          <div style="text-align:right;flex-shrink:0">
            <div style="font-size:1.15rem;font-weight:800;color:${pct === 100 && total > 0 ? 'var(--emerald)' : 'var(--text)'}">
              ${bought}/${total}
            </div>
            <div class="xs muted">${total - bought === 0 && total > 0 ? 'Gotowe!' : `zostało ${total - bought}`}</div>
          </div>
        </div>
        <div class="progress-track">
          <div class="progress-fill" style="width:${pct}%"></div>
        </div>
      </div>
    `;
  };

  container.innerHTML = `
    ${header}

    ${!store.prefs.welcomeDismissed && allLists.length === 0 && backlogCount > 0 ? `
      <div class="card-accent">
        <div class="card-row" style="align-items:flex-start">
          <div>
            <div class="eyebrow">🎄 GOTOWE NA START</div>
            <h3>Wasza lista przedświąteczna już czeka!</h3>
            <p class="muted small" style="margin-top:5px">
              Wrzuciłem Wasze <strong>${backlogCount} pozycji</strong> do zakładki <strong>„Do kupienia”</strong> (bez zgadywanych sklepów i bez duplikatów 😉). Możecie tam ustawić priorytety, ilości i rozłożyć wszystko na sklepy!
            </p>
          </div>
          <button class="icon-btn icon-btn-sm" data-dismiss-welcome title="Zamknij">✕</button>
        </div>
        <div class="btn-row" style="margin-top:11px">
          <button class="btn btn-primary" data-goto-plan>🗓️ Rozplanuj na sklepy</button>
          <button class="btn btn-secondary" data-goto-backlog>📝 Zobacz Do kupienia</button>
        </div>
      </div>
    ` : ''}

    <div class="segmented">
      <button class="seg-btn ${filter === 'all' ? 'active' : ''}" data-list-filter="all">Wszystkie (${allLists.length})</button>
      <button class="seg-btn ${filter === 'mine' ? 'active' : ''}" data-list-filter="mine">Moje (${allLists.filter(l => l.assignedTo === me.id || l.assignedTo === 'together').length})</button>
      <button class="seg-btn ${filter === 'together' ? 'active' : ''}" data-list-filter="together">Razem (${allLists.filter(l => l.assignedTo === 'together').length})</button>
    </div>

    <div class="btn-row" style="margin-bottom:14px">
      <button class="btn btn-primary" data-action="new-store-list">+ Nowa lista sklepowa</button>
      ${backlogCount > 0 ? `
        <button class="btn btn-secondary" data-goto-plan>📝 Z „Do kupienia” (${backlogCount})</button>
      ` : ''}
    </div>

    ${filteredLists.length === 0 ? `
      <div class="empty-state">
        <div class="empty-ico">🛒</div>
        <h3>${allLists.length === 0 ? 'Brak aktywnych list' : 'Brak list w tym filtrze'}</h3>
        <p class="muted small" style="margin-top:6px">
          ${allLists.length === 0
            ? esc(store.prefs.humorMode === 'calm' ? 'Utwórz nową listę lub zaplanuj zakupy z „Do kupienia”.' : pickRandom(EMPTY_LISTS_QUOTES))
            : 'Przełącz filtr na „Wszystkie”, aby zobaczyć listy pozostałych domowników.'}
        </p>
      </div>
    ` : ''}

    ${groupedTrips.map(g => `
      <div class="trip-group">
        <div class="trip-group-head">
          <div>
            <div class="eyebrow" style="margin-bottom:1px">🗓️ WYPRAWA ZAKUPOWA</div>
            <h3>${esc(g.trip.title)}</h3>
          </div>
          ${g.trip.plannedDate ? `<span class="store-tag">📅 ${esc(getDayLabelPl(g.trip.plannedDate))}</span>` : ''}
        </div>
        ${g.lists.map(renderListCard).join('')}
      </div>
    `).join('')}

    ${standaloneLists.length > 0 ? `
      ${groupedTrips.length > 0 ? `<div class="section-head"><span class="section-title">Pojedyncze listy</span></div>` : ''}
      ${standaloneLists.map(renderListCard).join('')}
    ` : ''}
  `;

  container.onclick = (e) => {
    if (app.handleGlobalClick(e)) return;

    if (e.target.closest('[data-dismiss-welcome]')) {
      store.updatePrefs({ welcomeDismissed: true });
      return;
    }

    if (e.target.closest('[data-goto-backlog]')) {
      app.navigate('backlog');
      return;
    }

    if (e.target.closest('[data-goto-plan]')) {
      app.uiState.backlog.planMode = true;
      app.uiState.backlog.planner = null;
      app.navigate('backlog');
      return;
    }

    const fBtn = e.target.closest('[data-list-filter]');
    if (fBtn) {
      store.updatePrefs({ listsFilter: fBtn.dataset.listFilter });
      return;
    }

    if (e.target.closest('[data-action="new-store-list"]')) {
      openCreateStoreListModal(app);
      return;
    }

    const card = e.target.closest('[data-open-list]');
    if (card) {
      app.uiState.lists.openListId = card.dataset.openList;
      if (store.prefs.keepScreenAwake) sound.setWakeLock(true);
      window.scrollTo({ top: 0, behavior: 'instant' });
      renderListsView(container, app);
    }
  };
}

// ============================================================================
// TRYB SKLEPOWY: POJEDYNCZA LISTA ZAKUPOWA
// ============================================================================
function renderSingleStoreList(container, app, list) {
  const st = store.getStore(list.storeId);
  const items = (list.items || []).filter(i => !i.deletedAt);
  const unbought = items.filter(i => !i.bought);
  const bought = items.filter(i => i.bought);
  const total = items.length;
  const pct = total > 0 ? Math.round((bought.length / total) * 100) : 0;
  const groupByCat = store.prefs.groupByCategory !== false;
  const boughtCollapsed = Boolean(app.uiState.lists.boughtCollapsed);
  const allCategories = store.getAllCategories();
  const openAislePickerId = app.uiState.lists.openAislePickerId || null;

  const renderAislePickerInline = (item) => `
    <div style="margin-top:9px;padding-top:9px;border-top:1px dashed var(--border);width:100%">
      <div class="pills-row">
        ${allCategories.map(c => `
          <button type="button" class="pill pill-sm ${item.category === c.id ? 'active' : ''}" data-assign-aisle="${esc(item.id)}|${esc(c.id)}">
            ${c.emoji} ${esc(c.name)}
          </button>
        `).join('')}
        <button type="button" class="pill pill-sm pill-new-store" data-new-aisle-for="${esc(item.id)}">+ Nowa</button>
      </div>
    </div>
  `;

  const renderUncatRow = (item) => {
    const sugId = item.suggestedCategory || guessCategoryFromText(item.name);
    const sugCat = getCategoryById(sugId, store.state.customCategories);
    const pickerOpen = openAislePickerId === item.id;
    const needsQty = !item.qty && !item.note;
    return `
      <div class="item-row" style="border-color:var(--warn-border);flex-direction:column;gap:0">
        <div style="display:flex;align-items:flex-start;gap:10px;width:100%">
          <button type="button" class="check-circle ${item.bought ? 'checked' : ''}" data-toggle-item="${esc(item.id)}" aria-label="Odznacz">✓</button>
          <div class="item-body" data-edit-li="${esc(item.id)}">
            <div class="item-top">
              <span class="item-name">${esc(item.name)}</span>
              ${renderAuthorBadge(item.addedBy)}
              ${renderPriorityBadge(item.priority)}
            </div>
            ${item.note ? `<div class="item-note">📝 ${esc(item.note)}</div>` : ''}
            <div class="item-meta">
              ${item.qty
                ? `<button type="button" class="qty-tag" data-quick-qty-li="${esc(item.id)}">${esc(item.qty)}</button>`
                : (needsQty ? `<button type="button" class="qty-missing-tag" data-quick-qty-li="${esc(item.id)}">❓ Ile?</button>` : '')
              }
              <span class="store-tag">${sugCat.emoji} ${esc(sugCat.name)}</span>
              <button type="button" class="icon-btn icon-btn-sm" style="background:var(--accent);color:var(--accent-text);border-color:var(--accent)" data-assign-aisle="${esc(item.id)}|${esc(sugCat.id)}" title="Przypisz: ${esc(sugCat.name)}">💾</button>
              <button type="button" class="icon-btn icon-btn-sm" data-toggle-aisle-picker="${esc(item.id)}" title="Wybierz inną alejkę">📂</button>
            </div>
          </div>
          <div class="item-actions">
            <button class="icon-btn icon-btn-sm" data-move-item="${esc(item.id)}" title="Przenieś do innego sklepu">⇄</button>
            <button class="icon-btn icon-btn-sm" data-trash-item="${esc(item.id)}" title="Przenieś do „Do kupienia”">🗑️</button>
          </div>
        </div>
        ${pickerOpen ? renderAislePickerInline(item) : ''}
      </div>
    `;
  };

  const renderItemRow = (item) => {
    const cat = getCategoryById(item.category, store.state.customCategories);
    const needsQty = !item.qty && !item.note;
    const pickerOpen = openAislePickerId === item.id;
    return `
      <div class="item-row ${item.bought ? 'bought' : ''}" style="flex-direction:column;gap:0">
        <div style="display:flex;align-items:flex-start;gap:10px;width:100%">
          <button type="button" class="check-circle ${item.bought ? 'checked' : ''}" data-toggle-item="${esc(item.id)}" aria-label="Odznacz">
            ✓
          </button>
          <div class="item-body" data-edit-li="${esc(item.id)}">
            <div class="item-top">
              ${!groupByCat ? `<span>${cat.emoji}</span>` : ''}
              <span class="item-name">${esc(item.name)}</span>
              ${renderAuthorBadge(item.addedBy)}
              ${renderPriorityBadge(item.priority)}
            </div>
            ${item.note ? `<div class="item-note">📝 ${esc(item.note)}</div>` : ''}
            <div class="item-meta">
              ${item.qty
                ? `<button type="button" class="qty-tag" data-quick-qty-li="${esc(item.id)}">${esc(item.qty)}</button>`
                : (needsQty && !item.bought
                    ? `<button type="button" class="qty-missing-tag" data-quick-qty-li="${esc(item.id)}">❓ Ile?</button>`
                    : '')
              }
              ${item.movedFromStoreId ? `<span class="moved-tag">⇄ Przeniesione</span>` : ''}
              ${item.link ? `<a href="${esc(item.link)}" target="_blank" rel="noopener" class="store-tag" style="text-decoration:none" data-stop-prop>🔗 Link</a>` : ''}
            </div>
          </div>
          ${!item.bought ? `
            <div class="item-actions">
              <button class="icon-btn icon-btn-sm" style="${pickerOpen ? 'border-color:var(--accent);color:var(--accent-strong)' : ''}" data-toggle-aisle-picker="${esc(item.id)}" title="Zmień alejkę">⇅</button>
              <button class="icon-btn icon-btn-sm" data-move-item="${esc(item.id)}" title="Przenieś do innego sklepu">⇄</button>
              <button class="icon-btn icon-btn-sm" data-trash-item="${esc(item.id)}" title="Przenieś z powrotem do „Do kupienia”">🗑️</button>
            </div>
          ` : ''}
        </div>
        ${pickerOpen && !item.bought ? renderAislePickerInline(item) : ''}
      </div>
    `;
  };

  // Grupowanie niekupionych: na samej górze TYLKO „❓ Brak kategorii”, a reszta prosto do swoich alejek!
  const uncatUnbought = unbought.filter(i => !i.category || i.category === 'uncategorized');
  const categorizedUnbought = unbought.filter(i => i.category && i.category !== 'uncategorized');

  let unboughtHtml = '';
  if (unbought.length === 0 && total > 0) {
    unboughtHtml = `
      <div class="empty-state" style="border-color:var(--emerald)">
        <div class="empty-ico">🎉</div>
        <h3>Wszystko w koszyku!</h3>
        <p class="muted small" style="margin-top:4px">Kliknij „Zakupy zakończone”, żeby zapisać wyprawę w historii.</p>
      </div>
    `;
  } else if (unbought.length === 0) {
    unboughtHtml = `
      <div class="empty-state">
        <div class="empty-ico">${st ? st.emoji : '🛒'}</div>
        <h3>Lista jest pusta</h3>
        <p class="muted small" style="margin-top:4px">Dopisz coś powyżej albo kliknij „🎯 *Dobierz”, aby wybrać rzeczy z „Do kupienia”.</p>
      </div>
    `;
  } else {
    if (uncatUnbought.length > 0) {
      unboughtHtml += `
        <div class="section-head" style="margin-top:10px">
          <span class="section-title" style="color:var(--warn-text)">❓ Brak kategorii (${uncatUnbought.length})</span>
          <span class="xs dim">💾 zatwierdź • 📂 zmień</span>
        </div>
        ${uncatUnbought.map(renderUncatRow).join('')}
      `;
    }
    if (groupByCat && categorizedUnbought.length > 0) {
      const groups = new Map();
      categorizedUnbought.forEach(it => {
        const cid = it.category || 'pantry';
        if (!groups.has(cid)) groups.set(cid, []);
        groups.get(cid).push(it);
      });
      const orderedCats = allCategories.filter(c => groups.has(c.id));
      unboughtHtml += orderedCats.map(c => `
        <div class="section-head" style="margin-top:12px">
          <span class="section-title">${c.emoji} ${esc(c.name)} (${groups.get(c.id).length})</span>
        </div>
        ${groups.get(c.id).map(renderItemRow).join('')}
      `).join('');
    } else if (categorizedUnbought.length > 0) {
      unboughtHtml += categorizedUnbought.map(renderItemRow).join('');
    }
  }

  container.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px">
      <button class="btn btn-secondary btn-sm" id="backToListsBtn">← Listy</button>
      <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end">
        <button class="btn btn-secondary btn-xs" id="refreshAislesBtn" title="Zaktualizuj alejki z Bazy">
          🔄 Sprawdź alejki
        </button>
        <button class="btn btn-secondary btn-xs" id="pickFromBacklogBtn" title="Dobierz produkty z Do kupienia">
          🎯 *Dobierz
        </button>
        <button class="btn btn-ghost btn-xs" id="toggleWakeBtn" title="Ekran nie gaśnie w sklepie">
          ${store.prefs.keepScreenAwake ? '☀️ ON' : '🌙 Auto'}
        </button>
        <button class="icon-btn icon-btn-sm" id="editListMetaBtn" title="Edytuj listę">✏️</button>
      </div>
    </div>

    <div class="card" style="border-left:5px solid ${esc(st?.color || '#D97706')}">
      <div class="card-row">
        <div>
          <h1 style="font-size:1.35rem">${st ? st.emoji : '🛒'} ${esc(list.title)}</h1>
          <div class="item-meta" style="margin-top:6px">
            ${list.plannedDate ? `<span class="store-tag">📅 ${esc(getDayLabelPl(list.plannedDate))}</span>` : ''}
            <button type="button" style="border:none;background:none;padding:0;cursor:pointer" id="quickAssigneeBtn" title="Zmień osobę kupującą">
              ${renderAssigneeChip(list.assignedTo)}
            </button>
          </div>
        </div>
        <div style="text-align:right">
          <div style="font-size:1.3rem;font-weight:800">${bought.length}/${total}</div>
          <div class="xs muted">${pct}%</div>
        </div>
      </div>
      <div class="progress-track">
        <div class="progress-fill" style="width:${pct}%"></div>
      </div>
    </div>

    <!-- Szybkie dodawanie bezpośrednio do tej listy (również NOWE produkty przy straganie!) -->
    <div class="quick-add-box">
      <div class="quick-add-row">
        <input class="input" id="liQuickInput" placeholder="Dopisz np. „kaszanka 0,5 kg” lub „chrzan”..." autocomplete="off" />
        <button class="btn btn-primary" id="liQuickAddBtn" style="flex-shrink:0;padding:11px 14px">+ Dodaj</button>
      </div>
      <div id="liAutocomplete" class="autocomplete-list" style="display:none"></div>
    </div>

    <!-- Przełącznik grupowania -->
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px">
      <span class="xs muted">Do kupienia: <strong>${unbought.length}</strong> • ⇅ alejka • ⇄ sklep • 🗑️ cofnij</span>
      <button class="pill pill-sm ${groupByCat ? 'active' : ''}" id="toggleGroupCatBtn">
        ${groupByCat ? '🗂️ Alejki ON' : '🗂️ Alejki OFF'}
      </button>
    </div>

    ${unboughtHtml}

    <!-- Sekcja W koszyku -->
    ${bought.length > 0 ? `
      <div class="section-head" style="margin-top:16px">
        <button class="btn btn-ghost btn-xs" id="toggleBoughtCollapse">
          ${boughtCollapsed ? '▸' : '▾'} ✅ W koszyku (${bought.length})
        </button>
      </div>
      ${boughtCollapsed ? '' : bought.map(renderItemRow).join('')}
    ` : ''}

    <!-- Przycisk Zakupy zakończone -->
    ${total > 0 ? `
      <div class="sticky-cta">
        <button class="btn btn-emerald btn-lg btn-block" id="finishShoppingBtn">
          ✅ Zakupy zakończone ${unbought.length > 0 ? `(${bought.length}/${total})` : '— 100%!'}
        </button>
      </div>
    ` : ''}
  `;

  // Inteligentny autocomplete w trybie sklepowym:
  // - pokazuje „✨ Dodaj nowy” na samej górze (ZERO podmiany kaszanki na kaszę!)
  // - przy produktach z bazy od razu pokazuje „✓ Już na tej liście” albo „📝 W Do kupienia -> przenieś”
  const input = container.querySelector('#liQuickInput');
  const acBox = container.querySelector('#liAutocomplete');

  const clearLiInput = () => {
    input.value = '';
    acBox.style.display = 'none';
    acBox.innerHTML = '';
  };

  input.addEventListener('input', () => {
    const val = input.value.trim();
    if (val.length < 2) { acBox.style.display = 'none'; acBox.innerHTML = ''; return; }
    const hits = searchCatalog(val, store.getActiveCatalog(), 5);
    const valNorm = normalizePl(val);
    const hasExactCatalog = hits.some(c => normalizePl(c.name) === valNorm);

    let rowsHtml = '';
    if (!hasExactCatalog) {
      rowsHtml += `
        <div style="display:flex;gap:6px">
          <button type="button" class="autocomplete-item" style="flex:1;background:var(--accent-soft);border:1px solid var(--border-strong)" data-li-add-new="base">
            <span>✨ <strong>Dodaj nowy: „${esc(val)}”</strong></span>
            <span class="xs" style="color:var(--accent-strong);font-weight:800">+ Lista i Baza</span>
          </button>
          <button type="button" class="autocomplete-item" style="flex:0 0 auto" data-li-add-new="oneoff" title="Dodaj tylko na tę listę (bez zapisu do stałej Bazy)">
            <span>Bez bazy</span>
          </button>
        </div>
      `;
    }

    if (hits.length) {
      if (!hasExactCatalog) {
        rowsHtml += `<div class="xs dim" style="padding:3px 4px 1px;font-weight:700">Podobne w bazie:</div>`;
      }
      rowsHtml += hits.map(c => {
        const cat = getCategoryById(c.category, store.state.customCategories);
        const loc = getItemLocationStatus(c.id, c.name, list.id, store.state);
        let rightBadge = `<span class="xs muted">+ Dodaj</span>`;
        let actionAttr = `data-li-pick-cat="${esc(c.id)}"`;
        let extraStyle = '';
        if (loc?.status === 'on_this_list') {
          rightBadge = `<span class="xs" style="color:var(--emerald);font-weight:800">✓ Już na tej liście</span>`;
          actionAttr = `data-li-existing-here="${esc(loc.item.id)}"`;
          extraStyle = 'border:1px solid var(--emerald);background:var(--emerald-soft)';
        } else if (loc?.status === 'in_backlog') {
          rightBadge = `<span class="xs" style="color:var(--accent-strong);font-weight:800">📝 Z „Do kupienia” → tu</span>`;
          actionAttr = `data-li-pull-backlog="${esc(loc.item.id)}"`;
        } else if (loc?.status === 'on_other_list') {
          rightBadge = `<span class="xs muted">🛒 Już w: ${esc(loc.store?.name || loc.list.title)}</span>`;
        }
        return `
          <button type="button" class="autocomplete-item" style="${extraStyle}" ${actionAttr}>
            <span><strong>${cat.emoji} ${esc(c.name)}</strong> ${c.defaultUnit ? `<span class="dim small">(${esc(c.defaultUnit)})</span>` : ''}</span>
            ${rightBadge}
          </button>
        `;
      }).join('');
    }

    if (!rowsHtml) { acBox.style.display = 'none'; acBox.innerHTML = ''; return; }
    acBox.style.display = 'flex';
    acBox.innerHTML = rowsHtml;
  });

  const submitQuickListAdd = (forceOneOff = false) => {
    const raw = input.value.trim();
    if (!raw) return;
    const p = store.parseLine(raw);
    if (!p) return;
    const isOneOff = forceOneOff || p.isOneOff;
    const data = {
      name: p.name,
      catalogId: forceOneOff ? null : p.catalogId,
      category: p.category,
      suggestedCategory: p.suggestedCategory,
      qty: p.qty || p.matchedCatalog?.defaultUnit || '',
      note: p.note,
      isOneOff,
      saveToCatalog: !p.catalogId && !isOneOff
    };

    const loc = getItemLocationStatus(data.catalogId, data.name, list.id, store.state);
    if (loc?.status === 'on_this_list') {
      clearLiInput();
      openQuickQtyModal(app, {
        item: loc.item,
        title: `${loc.item.name} (już na tej liście)`,
        currentQty: loc.item.qty,
        currentNote: loc.item.note,
        onSave: (qty, note) => store.updateListItem(list.id, loc.item.id, { qty, note })
      });
      return;
    }
    if (loc?.status === 'in_backlog') {
      clearLiInput();
      store.moveBacklogItemsToList([loc.item.id], { targetListId: list.id });
      sound.playMove();
      app.toast(`📝 Przeniesiono „${loc.item.name}” z „Do kupienia” na tę listę!`);
      return;
    }

    const dups = findDuplicates(data.name, data.catalogId, store.state);
    const go = () => {
      clearLiInput();
      store.addItemToList(list.id, data);
      sound.playAdd();
      app.toast(data.saveToCatalog
        ? `🆕 Dodano „${data.name}” (też w Bazie → Ostatnio dodane)`
        : `🛒 Dodano „${data.name}”`);
    };
    if (dups.length) openDuplicateGuardModal(app, { name: data.name, duplicates: dups, onAddAnyway: go });
    else go();
  };

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); submitQuickListAdd(false); }
  });
  container.querySelector('#liQuickAddBtn').addEventListener('click', () => submitQuickListAdd(false));

  acBox.addEventListener('click', (e) => {
    const newBtn = e.target.closest('[data-li-add-new]');
    if (newBtn) {
      submitQuickListAdd(newBtn.dataset.liAddNew === 'oneoff');
      return;
    }

    const hereBtn = e.target.closest('[data-li-existing-here]');
    if (hereBtn) {
      const existing = items.find(i => i.id === hereBtn.dataset.liExistingHere);
      clearLiInput();
      if (existing) {
        openQuickQtyModal(app, {
          item: existing,
          title: `${existing.name} (już na tej liście)`,
          currentQty: existing.qty,
          currentNote: existing.note,
          onSave: (qty, note) => store.updateListItem(list.id, existing.id, { qty, note })
        });
      }
      return;
    }

    const pullBtn = e.target.closest('[data-li-pull-backlog]');
    if (pullBtn) {
      clearLiInput();
      store.moveBacklogItemsToList([pullBtn.dataset.liPullBacklog], { targetListId: list.id });
      sound.playMove();
      app.toast('📝 Przeniesiono z „Do kupienia” na tę listę!');
      return;
    }

    const btn = e.target.closest('[data-li-pick-cat]');
    if (!btn) return;
    const c = store.getCatalogItem(btn.dataset.liPickCat);
    if (!c) return;
    const dups = findDuplicates(c.name, c.id, store.state);
    const go = () => {
      clearLiInput();
      store.addItemToList(list.id, {
        name: c.name, catalogId: c.id, category: c.category, qty: c.defaultUnit || ''
      });
      sound.playAdd();
    };
    if (dups.length) openDuplicateGuardModal(app, { name: c.name, duplicates: dups, onAddAnyway: go });
    else go();
  });

  container.onclick = (e) => {
    if (e.target.closest('[data-stop-prop]')) return;

    if (e.target.closest('#backToListsBtn')) {
      store.cleanupEmptyListIfNeeded(list.id);
      app.uiState.lists.openListId = null;
      app.uiState.lists.openAislePickerId = null;
      sound.setWakeLock(false);
      renderListsView(container, app);
      return;
    }

    if (e.target.closest('#refreshAislesBtn')) {
      const moved = store.refreshListAislesFromCatalog(list.id);
      app.toast(moved > 0 ? `🔄 Uporządkowano alejki (${moved} poz.)` : '✅ Wszystkie alejki są już aktualne!');
      return;
    }

    if (e.target.closest('#pickFromBacklogBtn')) {
      app.uiState.expPick.targetListId = list.id;
      app.uiState.expPick.storeId = null;
      app.navigate('exp_pick');
      return;
    }

    const togAisle = e.target.closest('[data-toggle-aisle-picker]');
    if (togAisle) {
      e.stopPropagation();
      const id = togAisle.dataset.toggleAislePicker;
      app.uiState.lists.openAislePickerId = openAislePickerId === id ? null : id;
      renderSingleStoreList(container, app, list);
      return;
    }

    const assignAisle = e.target.closest('[data-assign-aisle]');
    if (assignAisle) {
      e.stopPropagation();
      const [itemId, catId] = assignAisle.dataset.assignAisle.split('|');
      app.uiState.lists.openAislePickerId = null;
      store.assignItemCategory(list.id, itemId, catId);
      const c = getCategoryById(catId, store.state.customCategories);
      sound.playAdd();
      app.toast(`${c.emoji} Przypisano do: ${c.name}`);
      return;
    }

    const newAisle = e.target.closest('[data-new-aisle-for]');
    if (newAisle) {
      e.stopPropagation();
      const itemId = newAisle.dataset.newAisleFor;
      openQuickAddCategoryModal(app, (createdCat) => {
        app.uiState.lists.openAislePickerId = null;
        store.assignItemCategory(list.id, itemId, createdCat.id);
      });
      return;
    }

    const trashBtn = e.target.closest('[data-trash-item]');
    if (trashBtn) {
      e.stopPropagation();
      const item = items.find(i => i.id === trashBtn.dataset.trashItem);
      const itemName = item ? item.name : 'Produkt';
      store.trashListItemToBacklog(list.id, trashBtn.dataset.trashItem);
      sound.playMove();
      if (!store.getList(list.id)) {
        app.uiState.lists.openListId = null;
      }
      app.toast(`↩️ Przeniesiono „${itemName}” do „Do kupienia”`);
      return;
    }

    if (e.target.closest('#toggleWakeBtn')) {
      const next = !store.prefs.keepScreenAwake;
      store.updatePrefs({ keepScreenAwake: next });
      sound.setWakeLock(next);
      app.toast(next ? '☀️ Ekran nie będzie gasł podczas zakupów' : '🌙 Standardowe wygaszanie ekranu');
      return;
    }

    if (e.target.closest('#toggleGroupCatBtn')) {
      store.updatePrefs({ groupByCategory: !groupByCat });
      return;
    }

    if (e.target.closest('#toggleBoughtCollapse')) {
      app.uiState.lists.boughtCollapsed = !boughtCollapsed;
      renderSingleStoreList(container, app, list);
      return;
    }

    if (e.target.closest('#editListMetaBtn') || e.target.closest('#quickAssigneeBtn')) {
      openEditListMetaModal(app, list);
      return;
    }

    const chk = e.target.closest('[data-toggle-item]');
    if (chk) {
      const toggled = store.toggleListItemBought(list.id, chk.dataset.toggleItem);
      if (toggled && toggled.bought) sound.playCheck();
      return;
    }

    const mv = e.target.closest('[data-move-item]');
    if (mv) {
      e.stopPropagation();
      const item = items.find(i => i.id === mv.dataset.moveItem);
      if (item) openMoveItemModal(app, list, item);
      return;
    }

    const qq = e.target.closest('[data-quick-qty-li]');
    if (qq) {
      e.stopPropagation();
      const item = items.find(i => i.id === qq.dataset.quickQtyLi);
      if (!item) return;
      openQuickQtyModal(app, {
        item,
        title: item.name,
        currentQty: item.qty,
        currentNote: item.note,
        onSave: (qty, note) => store.updateListItem(list.id, item.id, { qty, note })
      });
      return;
    }

    const ed = e.target.closest('[data-edit-li]');
    if (ed) {
      const item = items.find(i => i.id === ed.dataset.editLi);
      if (item) openEditItemModal(app, { mode: 'list', item, listId: list.id });
      return;
    }

    if (e.target.closest('#finishShoppingBtn')) {
      openFinishShoppingModal(app, list);
    }
  };
}

// ============================================================================
// MODAL: PRZENOSZENIE PRODUKTU MIĘDZY SKLEPAMI (⇄)
// ============================================================================
function openMoveItemModal(app, sourceList, item) {
  const stores = store.getActiveStores().filter(s => s.id !== sourceList.storeId);
  const otherLists = store.getActiveLists().filter(l => l.id !== sourceList.id);
  const srcStore = store.getStore(sourceList.storeId);

  const html = `
    <div class="modal-head">
      <div>
        <div class="eyebrow">⇄ PRZENIEŚ PRODUKT</div>
        <h2>${esc(item.name)}</h2>
      </div>
      <button class="icon-btn icon-btn-sm" data-modal-close>✕</button>
    </div>
    <p class="muted small" style="margin-bottom:10px">
      Nie znalazłeś w <strong>${esc(srcStore?.name || sourceList.title)}</strong>? Przerzuć 1 kliknięciem do innego sklepu lub „Do kupienia”!
    </p>
    <div class="field">
      <label class="field-label">Opcjonalna dopiska</label>
      <input class="input" id="mvNote" placeholder="np. nie było w ${esc(srcStore?.name || 'sklepie')}" />
    </div>
    ${otherLists.length > 0 ? `
      <div class="field">
        <label class="field-label">Do innej otwartej listy</label>
        <div style="display:flex;flex-direction:column;gap:6px">
          ${otherLists.map(l => {
            const st = store.getStore(l.storeId);
            return `
              <button class="btn btn-secondary" style="justify-content:space-between" data-mv-list="${esc(l.id)}">
                <span>${st ? st.emoji : '🛒'} ${esc(l.title)}</span>
                <span class="xs muted">Przenieś →</span>
              </button>
            `;
          }).join('')}
        </div>
      </div>
    ` : ''}
    <div class="field">
      <label class="field-label">Do innego sklepu (utworzy lub dopisze do listy)</label>
      <div class="pills-row">
        ${stores.map(s => `
          <button class="pill" data-mv-store="${esc(s.id)}">${s.emoji} ${esc(s.name)}</button>
        `).join('')}
        <button class="pill pill-new-store" id="mvNewStoreBtn">+ Nowy</button>
      </div>
    </div>
    <button class="btn btn-ghost btn-block" id="mvToBacklogBtn" style="margin-top:8px">
      📝 Odeślij z powrotem do „Do kupienia”
    </button>
  `;

  app.openModal(html, (sheet) => {
    const getNote = () => sheet.querySelector('#mvNote').value.trim();

    sheet.querySelectorAll('[data-mv-list]').forEach(btn => {
      btn.addEventListener('click', () => {
        const res = store.moveListItemToStore(sourceList.id, item.id, {
          targetListId: btn.dataset.mvList,
          noteAppend: getNote()
        });
        sound.playMove();
        app.closeModal();
        app.toast(`⇄ Przeniesiono do: ${res?.list?.title || 'innej listy'}`);
      });
    });

    sheet.querySelectorAll('[data-mv-store]').forEach(btn => {
      btn.addEventListener('click', () => {
        const sid = btn.dataset.mvStore;
        const st = store.getStore(sid);
        store.moveListItemToStore(sourceList.id, item.id, {
          targetStoreId: sid,
          noteAppend: getNote()
        });
        sound.playMove();
        app.closeModal();
        app.toast(`⇄ Przeniesiono do: ${st ? st.name : 'innego sklepu'}`);
      });
    });

    sheet.querySelector('#mvNewStoreBtn').addEventListener('click', () => {
      const noteAppend = getNote();
      openQuickAddStoreModal(app, (newStore) => {
        store.moveListItemToStore(sourceList.id, item.id, {
          targetStoreId: newStore.id,
          noteAppend
        });
        app.toast(`⇄ Przeniesiono do nowego sklepu: ${newStore.name}`);
      });
    });

    sheet.querySelector('#mvToBacklogBtn').addEventListener('click', () => {
      store.moveListItemToStore(sourceList.id, item.id, {
        toBacklog: true,
        noteAppend: getNote()
      });
      sound.playMove();
      app.closeModal();
      app.toast('📝 Odesłano do „Do kupienia”');
    });
  });
}

// ============================================================================
// 1-KLIKOWE „ZAKUPY ZAKOŃCZONE” (niekupione automatycznie wracają do „Do kupienia” bez pytania!)
// ============================================================================
function openFinishShoppingModal(app, list) {
  const st = store.getStore(list.storeId);
  const res = store.finishShoppingList(list.id, { toNewListItemIds: [] });
  sound.playFinish();
  sound.setWakeLock(false);
  app.uiState.lists.openListId = null;
  app.uiState.lists.openAislePickerId = null;

  const quote = getStoreCompleteQuote(list.storeId, store.prefs.humorMode);
  const boughtCount = res?.boughtCount || 0;
  const toBacklogCount = res?.toBacklogCount || 0;
  const histId = res?.historyEntry?.id || null;

  app.openModal(`
    <div style="text-align:center;padding:6px 0">
      <div style="font-size:2.8rem;margin-bottom:6px">${st ? st.emoji : '🛒'}🎉</div>
      <h2>${esc(list.title)} zakończony!</h2>
      <p class="muted small" style="margin:8px 0 12px">${esc(quote)}</p>
      <div class="card-soft small" style="text-align:left;margin-bottom:14px">
        <div style="display:flex;justify-content:space-between;padding:3px 0">
          <span>✅ Kupione (zapisane w Historii)</span>
          <strong>${boughtCount} poz.</strong>
        </div>
        ${toBacklogCount > 0 ? `
          <div style="display:flex;justify-content:space-between;padding:3px 0;border-top:1px dashed var(--border);margin-top:4px;padding-top:6px">
            <span>📝 Niekupione (automat. → Do kupienia)</span>
            <strong>${toBacklogCount} poz.</strong>
          </div>
        ` : ''}
      </div>
      ${histId ? `
        <button class="btn btn-primary btn-lg btn-block" id="finAddReceiptBtn" style="margin-bottom:8px">
          🧾 Dodaj paragon (ceny i zgodność z listą)
        </button>
      ` : ''}
      <button class="btn btn-secondary btn-block" data-modal-close>
        Gotowe ${histId ? '(paragon dodam później w Historii)' : ''}
      </button>
    </div>
  `, (sheet) => {
    const rcBtn = sheet.querySelector('#finAddReceiptBtn');
    if (rcBtn && histId) {
      rcBtn.addEventListener('click', () => {
        openReceiptModal(app, histId);
      });
    }
  });
}

// ============================================================================
// MODAL: TWORZENIE NOWEJ LISTY / EDYCJA METADANYCH LISTY
// ============================================================================
function openCreateStoreListModal(app) {
  const dayOpts = getUpcomingDayOptions(8);
  let storeId = store.getActiveStores()[0]?.id || 'store-lidl';
  let plannedDate = '';
  let assignedTo = store.prefs.activeMemberId || 'robert';
  let customTitle = '';

  const renderSheet = (sheet) => {
    const stores = store.getActiveStores();
    sheet.innerHTML = `
      <div class="modal-handle"></div>
      <div class="modal-head">
        <div>
          <div class="eyebrow">NOWA LISTA ZAKUPOWA</div>
          <h2>Wybierz sklep i osobę</h2>
        </div>
        <button class="icon-btn icon-btn-sm" data-modal-close>✕</button>
      </div>
      <div class="field">
        <label class="field-label">Miejsce zakupów</label>
        <div class="pills-row" id="nlStores">
          ${stores.map(s => `<button type="button" class="pill ${s.id === storeId ? 'active' : ''}" data-nl-store="${esc(s.id)}">${s.emoji} ${esc(s.name)}</button>`).join('')}
          <button type="button" class="pill pill-new-store" id="nlAddStoreBtn">+ Nowy</button>
        </div>
      </div>
      <div class="field">
        <label class="field-label">Planowany dzień (opcjonalnie)</label>
        <div class="pills-scroll" id="nlDays">
          <button type="button" class="pill pill-sm ${!plannedDate ? 'active' : ''}" data-nl-day="">Bez daty</button>
          ${dayOpts.map(d => `<button type="button" class="pill pill-sm ${plannedDate === d.iso ? 'active' : ''}" data-nl-day="${esc(d.iso)}">${esc(d.label)}</button>`).join('')}
        </div>
      </div>
      <div class="field">
        <label class="field-label">Kto idzie na te zakupy?</label>
        <div class="pills-row" id="nlAssignees">
          ${ASSIGNEE_OPTIONS.map(o => `<button type="button" class="pill pill-sm ${o.id === assignedTo ? 'active' : ''}" data-nl-ass="${esc(o.id)}">${o.emoji} ${esc(o.label)}</button>`).join('')}
        </div>
      </div>
      <div class="field">
        <label class="field-label">Własna nazwa listy (opcjonalnie)</label>
        <input class="input" id="nlTitle" placeholder="Zostaw puste, by użyć nazwy sklepu" value="${esc(customTitle)}" />
      </div>
      <button class="btn btn-primary btn-lg btn-block" id="nlCreateBtn">Utwórz i otwórz listę</button>
    `;

    sheet.querySelector('#nlTitle').addEventListener('input', (e) => { customTitle = e.target.value; });
    sheet.querySelectorAll('[data-nl-store]').forEach(b => b.addEventListener('click', () => {
      storeId = b.dataset.nlStore;
      renderSheet(sheet);
    }));
    sheet.querySelector('#nlAddStoreBtn').addEventListener('click', () => {
      openQuickAddStoreModal(app, (newStore) => {
        storeId = newStore.id;
        app.openModal('', (s2) => renderSheet(s2));
      });
    });
    sheet.querySelectorAll('[data-nl-day]').forEach(b => b.addEventListener('click', () => {
      plannedDate = b.dataset.nlDay;
      renderSheet(sheet);
    }));
    sheet.querySelectorAll('[data-nl-ass]').forEach(b => b.addEventListener('click', () => {
      assignedTo = b.dataset.nlAss;
      renderSheet(sheet);
    }));
    sheet.querySelector('#nlCreateBtn').addEventListener('click', () => {
      const created = store.createList({ storeId, title: customTitle.trim(), plannedDate, assignedTo });
      app.uiState.lists.openListId = created.id;
      app.closeModal();
      sound.playAdd();
    });
  };

  app.openModal('', (sheet) => renderSheet(sheet));
}

function openEditListMetaModal(app, list) {
  const stores = store.getActiveStores();
  const dayOpts = getUpcomingDayOptions(8);
  let storeId = list.storeId;
  let plannedDate = list.plannedDate || '';
  let assignedTo = list.assignedTo || 'anyone';

  const html = `
    <div class="modal-head">
      <div>
        <div class="eyebrow">USTAWIENIA LISTY</div>
        <h2>${esc(list.title)}</h2>
      </div>
      <button class="icon-btn icon-btn-sm" data-modal-close>✕</button>
    </div>
    <div class="field">
      <label class="field-label">Nazwa listy</label>
      <input class="input" id="elTitle" value="${esc(list.title)}" />
    </div>
    <div class="field">
      <label class="field-label">Sklep</label>
      <select class="select" id="elStore">
        ${stores.map(s => `<option value="${esc(s.id)}" ${s.id === storeId ? 'selected' : ''}>${s.emoji} ${esc(s.name)}</option>`).join('')}
      </select>
    </div>
    <div class="field">
      <label class="field-label">Planowany dzień</label>
      <div class="pills-scroll">
        <button type="button" class="pill pill-sm ${!plannedDate ? 'active' : ''}" data-el-day="">Bez daty</button>
        ${dayOpts.map(d => `<button type="button" class="pill pill-sm ${plannedDate === d.iso ? 'active' : ''}" data-el-day="${esc(d.iso)}">${esc(d.label)}</button>`).join('')}
      </div>
    </div>
    <div class="field">
      <label class="field-label">Kto kupuje?</label>
      <div class="pills-row">
        ${ASSIGNEE_OPTIONS.map(o => `<button type="button" class="pill pill-sm ${assignedTo === o.id ? 'active' : ''}" data-el-ass="${esc(o.id)}">${o.emoji} ${esc(o.label)}</button>`).join('')}
      </div>
    </div>
    <div class="btn-row" style="margin-top:14px">
      <button class="btn btn-danger-ghost" id="elDeleteBtn">🗑️ Usuń listę</button>
      <button class="btn btn-primary" id="elSaveBtn">Zapisz</button>
    </div>
  `;

  app.openModal(html, (sheet) => {
    sheet.querySelectorAll('[data-el-day]').forEach(b => b.addEventListener('click', () => {
      plannedDate = b.dataset.elDay;
      sheet.querySelectorAll('[data-el-day]').forEach(x => x.classList.toggle('active', x === b));
    }));
    sheet.querySelectorAll('[data-el-ass]').forEach(b => b.addEventListener('click', () => {
      assignedTo = b.dataset.elAss;
      sheet.querySelectorAll('[data-el-ass]').forEach(x => x.classList.toggle('active', x === b));
    }));
    sheet.querySelector('#elSaveBtn').addEventListener('click', () => {
      const newStoreId = sheet.querySelector('#elStore').value;
      const newTitle = sheet.querySelector('#elTitle').value.trim() || store.getStore(newStoreId)?.name || list.title;
      store.updateListMeta(list.id, { title: newTitle, storeId: newStoreId, plannedDate, assignedTo });
      app.closeModal();
      app.toast('✅ Zaktualizowano listę');
    });
    sheet.querySelector('#elDeleteBtn').addEventListener('click', () => {
      store.deleteList(list.id);
      app.uiState.lists.openListId = null;
      app.closeModal();
      app.toast('🗑️ Usunięto listę');
    });
  });
}
