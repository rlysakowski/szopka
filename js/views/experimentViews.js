// Eksperymentalne zakładki z * w nazwie do przetestowania w praktyce (Robert wybierze lepszą!):
// - Wersja 5.2: 🎯 *Dobierz — „Wybierasz sklep, do którego jedziesz -> stukasz rzeczy z Do kupienia”
// - Wersja 5.3: 🖌️ *Pędzel — „Wybierasz pędzel sklepu u góry -> malujesz produkty 1 tapnięciem”

import { store } from '../store.js';
import { sound } from '../audio.js';
import {
  ASSIGNEE_OPTIONS,
  getCategoryById,
  getDayLabelPl,
  getUpcomingDayOptions
} from '../data/stores.js';
import {
  esc,
  renderAuthorBadge,
  renderPriorityBadge,
  renderAgeBadge,
  renderTopHeader,
  openQuickQtyModal,
  openQuickAddStoreModal
} from '../ui.js';

// ============================================================================
// WERSJA 5.2: 🎯 *Dobierz (Od strony sklepu!)
// ============================================================================
export function renderPickForStoreView(container, app) {
  const ui = app.uiState.expPick;
  const stores = store.getActiveStores();
  const activeLists = store.getActiveLists();
  const backlogItems = store.getBacklogItems();
  const dayOpts = getUpcomingDayOptions(8);

  // Domyślny cel: jeśli wybrano otwartą listę i nadal istnieje -> zachowaj; inaczej pierwszy sklep lub otwarta lista
  if (ui.targetListId && !store.getList(ui.targetListId)) {
    ui.targetListId = null;
  }
  if (!ui.targetListId && !ui.storeId) {
    if (activeLists.length > 0) ui.targetListId = activeLists[0].id;
    else ui.storeId = stores[0]?.id || 'store-lidl';
  }

  // Oczyść zaznaczenia z usuniętych pozycji
  const validIds = new Set(backlogItems.map(i => i.id));
  ui.selectedIds = new Set([...ui.selectedIds].filter(id => validIds.has(id)));

  const activeTargetList = ui.targetListId ? store.getList(ui.targetListId) : null;
  const targetStore = activeTargetList
    ? store.getStore(activeTargetList.storeId)
    : store.getStore(ui.storeId);
  const targetLabel = activeTargetList
    ? `${targetStore ? targetStore.emoji : '🛒'} ${activeTargetList.title}`
    : (targetStore ? `${targetStore.emoji} ${targetStore.name}` : 'Wybrany sklep');

  const header = renderTopHeader(app, {
    eyebrow: 'EKSPERYMENT 5.2 • OD STRONY SKLEPU',
    title: '* Dobierz do sklepu',
    subtitle: 'Wybierz dokąd jedziesz i po prostu stuknij rzeczy z „Do kupienia”'
  });

  container.innerHTML = `
    ${header}

    <div class="card">
      ${activeLists.length > 0 ? `
        <div class="field">
          <label class="field-label">Do istniejącej otwartej listy</label>
          <div class="pills-row">
            ${activeLists.map(l => {
              const st = store.getStore(l.storeId);
              const isAct = ui.targetListId === l.id;
              return `
                <button type="button" class="pill pill-sm ${isAct ? 'active' : ''}" data-p52-list="${esc(l.id)}">
                  ${st ? st.emoji : '🛒'} ${esc(l.title)} (${l.items.filter(x => !x.deletedAt && !x.bought).length})
                </button>
              `;
            }).join('')}
          </div>
        </div>
      ` : ''}

      <div class="field" style="${activeTargetList ? 'margin-bottom:0' : ''}">
        <label class="field-label">${activeLists.length > 0 ? 'Lub nowa lista dla sklepu' : 'Wybierz sklep, do którego jedziesz'}</label>
        <div class="pills-row">
          ${stores.map(s => {
            const isAct = !ui.targetListId && ui.storeId === s.id;
            return `
              <button type="button" class="pill pill-sm ${isAct ? 'active' : ''}" data-p52-store="${esc(s.id)}">
                ${s.emoji} ${esc(s.name)}
              </button>
            `;
          }).join('')}
          <button type="button" class="pill pill-sm pill-new-store" id="p52AddStore">+ Nowy</button>
        </div>
      </div>

      ${!activeTargetList ? `
        <div class="field" style="margin-top:10px">
          <label class="field-label">Planowany dzień (opcjonalnie)</label>
          <div class="pills-scroll">
            <button type="button" class="pill pill-sm ${!ui.plannedDate ? 'active' : ''}" data-p52-day="">Bez daty</button>
            ${dayOpts.map(d => `
              <button type="button" class="pill pill-sm ${ui.plannedDate === d.iso ? 'active' : ''}" data-p52-day="${esc(d.iso)}">${esc(d.label)}</button>
            `).join('')}
          </div>
        </div>
        <div class="field" style="margin-bottom:0">
          <label class="field-label">Kto idzie na te zakupy?</label>
          <div class="pills-row">
            ${ASSIGNEE_OPTIONS.map(o => `
              <button type="button" class="pill pill-sm ${ui.assignedTo === o.id ? 'active' : ''}" data-p52-ass="${esc(o.id)}">${o.emoji} ${esc(o.label)}</button>
            `).join('')}
          </div>
        </div>
      ` : ''}
    </div>

    <div class="section-head">
      <span class="section-title">Do kupienia (${backlogItems.length}) • zaznaczono: ${ui.selectedIds.size}</span>
      ${backlogItems.length > 0 ? `
        <button class="btn btn-ghost btn-xs" id="p52ToggleAll">
          ${ui.selectedIds.size === backlogItems.length ? 'Odznacz' : 'Zaznacz wszystkie'}
        </button>
      ` : ''}
    </div>

    ${backlogItems.length === 0 ? `
      <div class="empty-state">
        <div class="empty-ico">🎉</div>
        <h3>Wszystko już rozdysponowane!</h3>
        <p class="muted small" style="margin-top:4px">Lista „Do kupienia” jest pusta — przejdź do zakładki Listy, żeby robić zakupy.</p>
        <button class="btn btn-primary btn-sm" style="margin-top:10px" id="p52GoLists">🛒 Idź do List</button>
      </div>
    ` : backlogItems.map(it => {
      const cat = getCategoryById(it.category);
      const checked = ui.selectedIds.has(it.id);
      const needsQty = !it.qty && !it.note;
      return `
        <div class="item-row ${checked ? 'selected' : ''}" style="${checked ? 'border-color:var(--accent);background:var(--accent-soft)' : ''};cursor:pointer" data-p52-row="${esc(it.id)}">
          <button type="button" class="check-circle ${checked ? 'checked' : ''}">✓</button>
          <div class="item-body">
            <div class="item-top">
              <span>${cat.emoji}</span>
              <span class="item-name">${esc(it.name)}</span>
              ${renderAuthorBadge(it.addedBy)}
              ${renderPriorityBadge(it.priority)}
            </div>
            ${it.note ? `<div class="item-note">📝 ${esc(it.note)}</div>` : ''}
            <div class="item-meta">
              ${it.qty
                ? `<button type="button" class="qty-tag" data-p52-qty="${esc(it.id)}">${esc(it.qty)}</button>`
                : (needsQty ? `<button type="button" class="qty-missing-tag" data-p52-qty="${esc(it.id)}">❓ Ile?</button>` : '')
              }
              ${renderAgeBadge(it.createdAt, it.priority)}
            </div>
          </div>
        </div>
      `;
    }).join('')}

    ${backlogItems.length > 0 ? `
      <div class="sticky-cta">
        <div class="btn-row">
          <button class="btn btn-primary" id="p52CommitStay" ${ui.selectedIds.size === 0 ? 'disabled' : ''}>
            ➕ Dodaj (${ui.selectedIds.size}) do ${esc(targetLabel)}
          </button>
          <button class="btn btn-emerald" id="p52CommitOpen" style="flex:0 0 auto" ${ui.selectedIds.size === 0 ? 'disabled' : ''}>
            Dodaj i otwórz 🛒
          </button>
        </div>
      </div>
    ` : ''}
  `;

  const commitSelection = (openAfter = false) => {
    const ids = [...ui.selectedIds];
    if (!ids.length) return;
    const res = store.moveBacklogItemsToList(ids, {
      targetListId: ui.targetListId,
      storeId: ui.targetListId ? null : ui.storeId,
      plannedDate: ui.plannedDate,
      assignedTo: ui.assignedTo || store.prefs.activeMemberId
    });
    if (!res) return;
    ui.selectedIds.clear();
    // Jeśli utworzono nową listę, ustaw ją jako wybraną lub przejdź do niej
    ui.targetListId = res.list.id;
    sound.playFinish();
    if (openAfter) {
      app.uiState.lists.openListId = res.list.id;
      app.toast(`🛒 Dodano ${res.count} poz. do: ${res.list.title}`);
      app.navigate('lists');
    } else {
      app.toast(`✅ Dodano ${res.count} poz. do ${res.list.title} — możesz dobrać kolejny sklep!`);
    }
  };

  container.onclick = (e) => {
    if (app.handleGlobalClick(e)) return;

    const lb = e.target.closest('[data-p52-list]');
    if (lb) {
      ui.targetListId = lb.dataset.p52List;
      ui.storeId = null;
      renderPickForStoreView(container, app);
      return;
    }

    const sb = e.target.closest('[data-p52-store]');
    if (sb) {
      ui.targetListId = null;
      ui.storeId = sb.dataset.p52Store;
      renderPickForStoreView(container, app);
      return;
    }

    if (e.target.closest('#p52AddStore')) {
      openQuickAddStoreModal(app, (newStore) => {
        ui.targetListId = null;
        ui.storeId = newStore.id;
      });
      return;
    }

    const db = e.target.closest('[data-p52-day]');
    if (db) {
      ui.plannedDate = db.dataset.p52Day;
      renderPickForStoreView(container, app);
      return;
    }

    const ab = e.target.closest('[data-p52-ass]');
    if (ab) {
      ui.assignedTo = ab.dataset.p52Ass;
      renderPickForStoreView(container, app);
      return;
    }

    if (e.target.closest('#p52ToggleAll')) {
      if (ui.selectedIds.size === backlogItems.length) ui.selectedIds.clear();
      else backlogItems.forEach(i => ui.selectedIds.add(i.id));
      renderPickForStoreView(container, app);
      return;
    }

    if (e.target.closest('#p52GoLists')) {
      app.navigate('lists');
      return;
    }

    const qb = e.target.closest('[data-p52-qty]');
    if (qb) {
      e.stopPropagation();
      const it = backlogItems.find(x => x.id === qb.dataset.p52Qty);
      if (!it) return;
      openQuickQtyModal(app, {
        item: it,
        title: it.name,
        currentQty: it.qty,
        currentNote: it.note,
        onSave: (qty, note) => store.updateBacklogItem(it.id, { qty, note })
      });
      return;
    }

    const row = e.target.closest('[data-p52-row]');
    if (row) {
      const id = row.dataset.p52Row;
      if (ui.selectedIds.has(id)) ui.selectedIds.delete(id);
      else ui.selectedIds.add(id);
      renderPickForStoreView(container, app);
      return;
    }

    if (e.target.closest('#p52CommitStay')) {
      commitSelection(false);
      return;
    }
    if (e.target.closest('#p52CommitOpen')) {
      commitSelection(true);
    }
  };
}

// ============================================================================
// WERSJA 5.3: 🖌️ *Pędzel (Malowanie produktów aktywnym sklepem!)
// ============================================================================
export function renderBrushPlannerView(container, app) {
  const ui = app.uiState.expBrush;
  const stores = store.getActiveStores();
  const backlogItems = store.getBacklogItems();
  const dayOpts = getUpcomingDayOptions(8);

  if (!ui.activeStoreId || !store.getStore(ui.activeStoreId)) {
    ui.activeStoreId = stores[0]?.id || 'store-lidl';
  }
  const activeBrushStore = store.getStore(ui.activeStoreId);

  // Oczyść mapę przypisań z usuniętych pozycji
  const validIds = new Set(backlogItems.map(i => i.id));
  for (const k of Object.keys(ui.paintMap)) {
    if (!validIds.has(k)) delete ui.paintMap[k];
  }

  const paintedEntries = Object.entries(ui.paintMap).filter(([, sid]) => Boolean(sid));
  const countsByStore = {};
  paintedEntries.forEach(([, sid]) => {
    countsByStore[sid] = (countsByStore[sid] || 0) + 1;
  });
  const storesUsedCount = Object.keys(countsByStore).length;

  const header = renderTopHeader(app, {
    eyebrow: 'EKSPERYMENT 5.3 • PĘDZEL SKLEPÓW',
    title: '* Pędzel sklepów',
    subtitle: 'Wybierz sklep na pasku poniżej, a potem po prostu stukaj produkty'
  });

  container.innerHTML = `
    ${header}

    <!-- Przyklejony pasek pędzla sklepów -->
    <div class="sticky-brush-bar">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:7px">
        <span class="xs" style="font-weight:800;color:var(--text-muted)">
          🖌️ AKTYWNY PĘDZEL: <strong style="color:${esc(activeBrushStore?.color || 'var(--accent)')}">${activeBrushStore ? `${activeBrushStore.emoji} ${esc(activeBrushStore.name)}` : ''}</strong>
        </span>
        <button type="button" class="btn btn-ghost btn-xs" id="p53ToggleOptions">
          ${ui.showTripOpts ? '▾ Ukryj opcje' : '⚙️ Dzień / Kto'}
        </button>
      </div>
      <div class="pills-scroll">
        ${stores.map(s => {
          const cnt = countsByStore[s.id] || 0;
          const isAct = ui.activeStoreId === s.id;
          return `
            <button type="button" class="pill pill-sm ${isAct ? 'active' : ''}" style="${isAct ? `background:${esc(s.color)};border-color:${esc(s.color)};color:#fff` : ''}" data-p53-brush="${esc(s.id)}">
              ${s.emoji} ${esc(s.name)}${cnt ? ` (${cnt})` : ''}
            </button>
          `;
        }).join('')}
        <button type="button" class="pill pill-sm pill-new-store" id="p53AddStore">+ Nowy</button>
      </div>

      ${ui.showTripOpts ? `
        <div style="margin-top:10px;padding-top:10px;border-top:1px solid var(--border)">
          <div class="field" style="margin-bottom:8px">
            <input class="input" id="p53TripTitle" placeholder="Nazwa wyprawy (np. Wtorek przed świętami)" value="${esc(ui.tripTitle)}" />
          </div>
          <div class="pills-scroll" style="margin-bottom:8px">
            <button type="button" class="pill pill-sm ${!ui.plannedDate ? 'active' : ''}" data-p53-day="">Bez daty</button>
            ${dayOpts.map(d => `<button type="button" class="pill pill-sm ${ui.plannedDate === d.iso ? 'active' : ''}" data-p53-day="${esc(d.iso)}">${esc(d.label)}</button>`).join('')}
          </div>
          <div class="pills-row">
            ${ASSIGNEE_OPTIONS.map(o => `<button type="button" class="pill pill-sm ${ui.assignedTo === o.id ? 'active' : ''}" data-p53-ass="${esc(o.id)}">${o.emoji} ${esc(o.label)}</button>`).join('')}
          </div>
        </div>
      ` : ''}
    </div>

    <div class="section-head">
      <span class="section-title">Stuknij produkt, żeby przypisać (${paintedEntries.length}/${backlogItems.length})</span>
      ${paintedEntries.length > 0 ? `<button class="btn btn-ghost btn-xs" id="p53ClearAll">Wyczyść</button>` : ''}
    </div>

    ${backlogItems.length === 0 ? `
      <div class="empty-state">
        <div class="empty-ico">🖌️</div>
        <h3>Brak produktów w „Do kupienia”</h3>
        <p class="muted small" style="margin-top:4px">Wszystko już zaplanowane na listach!</p>
      </div>
    ` : backlogItems.map(it => {
      const cat = getCategoryById(it.category);
      const assignedStoreId = ui.paintMap[it.id] || null;
      const assignedStore = assignedStoreId ? store.getStore(assignedStoreId) : null;
      const needsQty = !it.qty && !it.note;
      return `
        <div class="item-row" style="cursor:pointer;${assignedStore ? `border-left:5px solid ${esc(assignedStore.color)};border-color:${esc(assignedStore.color)}` : ''}" data-p53-paint="${esc(it.id)}">
          <div class="item-body">
            <div class="item-top">
              <span>${cat.emoji}</span>
              <span class="item-name">${esc(it.name)}</span>
              ${renderPriorityBadge(it.priority)}
            </div>
            <div class="item-meta">
              ${it.qty
                ? `<button type="button" class="qty-tag" data-p53-qty="${esc(it.id)}">${esc(it.qty)}</button>`
                : (needsQty ? `<button type="button" class="qty-missing-tag" data-p53-qty="${esc(it.id)}">❓ Ile?</button>` : '')
              }
              ${it.note ? `<span class="xs muted">📝 ${esc(it.note)}</span>` : ''}
            </div>
          </div>
          <div style="flex-shrink:0;align-self:center">
            ${assignedStore
              ? `<span class="pill pill-sm" style="background:${esc(assignedStore.color)};border-color:${esc(assignedStore.color)};color:#fff">${assignedStore.emoji} ${esc(assignedStore.name)}</span>`
              : `<span class="xs dim">+ ${activeBrushStore ? activeBrushStore.emoji : 'sklep'}</span>`
            }
          </div>
        </div>
      `;
    }).join('')}

    ${backlogItems.length > 0 ? `
      <div class="sticky-cta">
        <button class="btn btn-primary btn-lg btn-block" id="p53CommitBtn" ${paintedEntries.length === 0 ? 'disabled' : ''}>
          🚀 Utwórz listy (${storesUsedCount} ${storesUsedCount === 1 ? 'sklep' : 'sklepy'} • ${paintedEntries.length} poz.)
        </button>
      </div>
    ` : ''}
  `;

  const tripIn = container.querySelector('#p53TripTitle');
  if (tripIn) tripIn.addEventListener('input', (e) => { ui.tripTitle = e.target.value; });

  container.onclick = (e) => {
    if (app.handleGlobalClick(e)) return;

    const br = e.target.closest('[data-p53-brush]');
    if (br) {
      ui.activeStoreId = br.dataset.p53Brush;
      renderBrushPlannerView(container, app);
      return;
    }

    if (e.target.closest('#p53AddStore')) {
      openQuickAddStoreModal(app, (newStore) => {
        ui.activeStoreId = newStore.id;
      });
      return;
    }

    if (e.target.closest('#p53ToggleOptions')) {
      ui.showTripOpts = !ui.showTripOpts;
      renderBrushPlannerView(container, app);
      return;
    }

    const db = e.target.closest('[data-p53-day]');
    if (db) { ui.plannedDate = db.dataset.p53Day; renderBrushPlannerView(container, app); return; }

    const ab = e.target.closest('[data-p53-ass]');
    if (ab) { ui.assignedTo = ab.dataset.p53Ass; renderBrushPlannerView(container, app); return; }

    if (e.target.closest('#p53ClearAll')) {
      ui.paintMap = {};
      renderBrushPlannerView(container, app);
      return;
    }

    const qb = e.target.closest('[data-p53-qty]');
    if (qb) {
      e.stopPropagation();
      const it = backlogItems.find(x => x.id === qb.dataset.p53Qty);
      if (!it) return;
      openQuickQtyModal(app, {
        item: it,
        title: it.name,
        currentQty: it.qty,
        currentNote: it.note,
        onSave: (qty, note) => store.updateBacklogItem(it.id, { qty, note })
      });
      return;
    }

    const paintRow = e.target.closest('[data-p53-paint]');
    if (paintRow) {
      const id = paintRow.dataset.p53Paint;
      if (ui.paintMap[id] === ui.activeStoreId) {
        delete ui.paintMap[id];
      } else {
        ui.paintMap[id] = ui.activeStoreId;
        sound.playAdd();
      }
      renderBrushPlannerView(container, app);
      return;
    }

    if (e.target.closest('#p53CommitBtn')) {
      const assignments = Object.entries(ui.paintMap)
        .filter(([, sid]) => Boolean(sid))
        .map(([backlogId, storeId]) => ({ backlogId, storeId }));
      if (!assignments.length) return;
      const lists = store.planBacklogItems({
        assignments,
        tripTitle: ui.tripTitle,
        plannedDate: ui.plannedDate,
        defaultAssignedTo: ui.assignedTo || store.prefs.activeMemberId
      });
      ui.paintMap = {};
      sound.playFinish();
      app.toast(`🖌️ Utworzono ${lists.length} ${lists.length === 1 ? 'listę' : 'listy'}!`);
      app.navigate('lists');
    }
  };
}
