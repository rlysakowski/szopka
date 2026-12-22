// Zakładka 2: 📝 DO KUPIENIA — wspólna lista potrzeb z priorytetami, licznikiem dni,
// importerem z Messengera, podpowiedziami nawyków i Planerem z przyciskiem „+ Nowy” sklep!

import { store } from '../store.js';
import { sound } from '../audio.js';
import {
  PRIORITIES,
  ASSIGNEE_OPTIONS,
  getCategoryById,
  getUpcomingDayOptions
} from '../data/stores.js';
import { SAMPLE_MESSENGER_TEXT } from '../data/catalog.js';
import { EMPTY_BACKLOG_QUOTES, pickRandom } from '../data/humor.js';
import {
  searchCatalog,
  findDuplicates,
  getSmartSuggestions,
  predictBestStoreId,
  computeProductLearningMap,
  getItemLocationStatus,
  normalizePl
} from '../smartEngine.js';
import {
  esc,
  renderAuthorBadge,
  renderPriorityBadge,
  renderAgeBadge,
  renderTopHeader,
  openQuickQtyModal,
  openEditItemModal,
  openDuplicateGuardModal,
  openQuickAddStoreModal
} from '../ui.js';
import { openBasketEstimatorModal } from './receiptView.js';

export function renderBacklogView(container, app) {
  const ui = app.uiState.backlog;
  if (ui.planMode) {
    renderPlannerMode(container, app);
    return;
  }

  const allItems = store.getBacklogItems();
  const urgentCount = allItems.filter(i => i.priority === 'urgent' || i.priority === 'tomorrow').length;
  const missingQtyCount = allItems.filter(i => !i.qty && !i.note).length;
  const agaCount = allItems.filter(i => i.addedBy === 'aga').length;
  const suggestions = getSmartSuggestions(store.state, 6);
  const learningMap = computeProductLearningMap(store.state);

  let visibleItems = allItems;
  if (ui.filter === 'urgent') visibleItems = allItems.filter(i => i.priority === 'urgent' || i.priority === 'tomorrow');
  else if (ui.filter === 'missing_qty') visibleItems = allItems.filter(i => !i.qty && !i.note);
  else if (ui.filter === 'aga') visibleItems = allItems.filter(i => i.addedBy === 'aga');

  const draftPriority = ui.draftPriority || 'none';

  const header = renderTopHeader(app, {
    eyebrow: 'WSPÓLNA LISTA POTRZEB',
    title: 'Do kupienia',
    subtitle: allItems.length
      ? `${allItems.length} ${allItems.length === 1 ? 'rzecz czeka' : 'rzeczy czeka'} na zakupy`
      : 'Wrzucaj tu wszystko, co trzeba kupić'
  });

  container.innerHTML = `
    ${header}

    <!-- Szybkie dodawanie + wybór priorytetu -->
    <div class="quick-add-box">
      <div class="quick-add-row">
        <input class="input" id="blQuickInput" placeholder="Wpisz np. „6 jabłek na szarlotkę” lub „mleko 2l”..." value="${esc(ui.draftText || '')}" autocomplete="off" />
        <button class="btn btn-primary" id="blQuickAddBtn" style="flex-shrink:0;padding:11px 14px">+ Dodaj</button>
      </div>
      <div class="pills-scroll" style="margin-top:8px">
        ${PRIORITIES.filter(p => p.id !== 'none').map(p => `
          <button type="button" class="pill pill-sm ${draftPriority === p.id ? 'active' : ''}" data-draft-prio="${esc(p.id)}">
            ${p.emoji} ${esc(p.label)}
          </button>
        `).join('')}
        <span style="border-left:1px solid var(--border);margin:2px 2px"></span>
        ${['1 szt.', '10 szt.', '125 g', '500 g', '1 kg', '1 l', '2 l', '1 op.'].map(q => `
          <button type="button" class="pill pill-sm ${ui.draftQty === q ? 'active' : ''}" data-draft-qty="${esc(q)}">${esc(q)}</button>
        `).join('')}
      </div>
      <div id="blAutocomplete" class="autocomplete-list" style="display:none"></div>
    </div>

    <!-- Pasek głównych akcji -->
    <div class="btn-row" style="margin-bottom:12px">
      <button class="btn btn-emerald btn-sm" data-action="goto-exp-pick" ${allItems.length === 0 ? 'disabled' : ''}>
        🎯 *Dobierz
      </button>
      <button class="btn btn-secondary btn-sm" data-action="goto-exp-brush" ${allItems.length === 0 ? 'disabled' : ''}>
        🖌️ *Pędzel
      </button>
      <button class="btn btn-secondary btn-sm" data-action="open-basket-est" ${allItems.length === 0 ? 'disabled' : ''}>
        💰 Gdzie taniej?
      </button>
      <button class="btn btn-secondary btn-sm" data-action="open-messenger-import" style="flex:0 0 auto">
        📋 Z Messengera
      </button>
    </div>

    <!-- Podpowiedzi nawyków -->
    ${suggestions.length > 0 ? `
      <div class="section-head" style="margin-top:6px">
        <span class="section-title">🧠 Podpowiedzi dla Was</span>
        <span class="xs dim">1 klik → Do kupienia</span>
      </div>
      <div class="suggest-grid">
        ${suggestions.map((s, idx) => {
          const cat = getCategoryById(s.category);
          return `
            <div class="suggest-card">
              <div>
                <div style="font-weight:750;font-size:0.9rem">${cat.emoji} ${esc(s.name)}</div>
                <div class="xs muted" style="margin-top:3px">${esc(s.reason)}</div>
              </div>
              <button class="btn btn-secondary btn-xs btn-block" data-add-suggestion="${idx}">
                + Dorzuć ${s.qty ? `(${esc(s.qty)})` : ''}
              </button>
            </div>
          `;
        }).join('')}
      </div>
    ` : ''}

    <!-- Filtry listy „Do kupienia” -->
    <div class="pills-scroll" style="margin:10px 0">
      <button class="pill pill-sm ${ui.filter === 'all' ? 'active' : ''}" data-bl-filter="all">Wszystkie (${allItems.length})</button>
      ${urgentCount > 0 ? `
        <button class="pill pill-sm ${ui.filter === 'urgent' ? 'active' : ''}" data-bl-filter="urgent">🔥 Pilne (${urgentCount})</button>
      ` : ''}
      ${missingQtyCount > 0 ? `
        <button class="pill pill-sm ${ui.filter === 'missing_qty' ? 'active' : ''}" data-bl-filter="missing_qty">❓ Brak ilości (${missingQtyCount})</button>
      ` : ''}
      ${agaCount > 0 ? `
        <button class="pill pill-sm ${ui.filter === 'aga' ? 'active' : ''}" data-bl-filter="aga">👧 Od Agi (${agaCount})</button>
      ` : ''}
    </div>

    ${missingQtyCount > 0 && ui.filter === 'all' ? `
      <div class="banner-tip">
        <strong>${missingQtyCount} pozycji bez podanej ilości</strong> — kliknij żółte <code>❓ Ile?</code>, żeby ustalić przed wyjściem do sklepu.
      </div>
    ` : ''}

    <!-- Lista produktów „Do kupienia” -->
    ${visibleItems.length === 0 ? `
      <div class="empty-state">
        <div class="empty-ico">🧺</div>
        <h3>${allItems.length === 0 ? 'Lista „Do kupienia” jest pusta' : 'Brak pozycji w tym filtrze'}</h3>
        <p class="muted small" style="margin-top:6px">
          ${allItems.length === 0
            ? esc(store.prefs.humorMode === 'calm' ? 'Dodaj produkty powyżej lub wklej listę.' : pickRandom(EMPTY_BACKLOG_QUOTES))
            : 'Zmień filtr powyżej, aby zobaczyć pozostałe produkty.'}
        </p>
      </div>
    ` : visibleItems.map(item => {
      const cat = getCategoryById(item.category);
      const predStoreId = predictBestStoreId(item, store.state, learningMap);
      const predStore = predStoreId ? store.getStore(predStoreId) : null;
      const needsQty = !item.qty && !item.note;
      const isPrioOpen = ui.openPrioItemId === item.id;
      const borderStyle = item.priority === 'urgent'
        ? 'border-left:4px solid #DC2626;'
        : item.priority === 'tomorrow'
          ? 'border-left:4px solid #D97706;'
          : '';
      return `
        <div class="item-row" style="${borderStyle}flex-direction:column;gap:0">
          <div style="display:flex;align-items:flex-start;gap:10px;width:100%">
            <div class="item-body" data-edit-bl="${esc(item.id)}">
              <div class="item-top">
                <span title="${esc(cat.name)}">${cat.emoji}</span>
                <span class="item-name">${esc(item.name)}</span>
                ${renderAuthorBadge(item.addedBy)}
                ${renderAgeBadge(item.createdAt, item.priority)}
              </div>
              ${item.note ? `<div class="item-note">📝 ${esc(item.note)}</div>` : ''}
              <div class="item-meta">
                ${item.qty
                  ? `<button type="button" class="qty-tag" data-quick-qty-bl="${esc(item.id)}">${esc(item.qty)}</button>`
                  : (needsQty
                      ? `<button type="button" class="qty-missing-tag" data-quick-qty-bl="${esc(item.id)}">❓ Ile?</button>`
                      : `<button type="button" class="qty-tag" data-quick-qty-bl="${esc(item.id)}">+ ilość</button>`)
                }
                ${renderPriorityBadge(item.priority, `data-toggle-prio-picker="${esc(item.id)}"`, true)}
                ${item.isOneOff ? `<span class="store-tag">🏷️ Jednorazowy</span>` : ''}
                ${item.returnedFromStoreId ? `<span class="moved-tag">↩️ Z poprzednich zakupów</span>` : ''}
              </div>
            </div>
            <div class="item-actions">
              <button class="icon-btn icon-btn-sm" data-quick-send-bl="${esc(item.id)}" title="Wrzuć od razu do sklepu">🛒</button>
              <button class="icon-btn icon-btn-sm" data-del-bl="${esc(item.id)}" title="Usuń">✕</button>
            </div>
          </div>
          ${isPrioOpen ? `
            <div class="pills-row" style="margin-top:9px;padding-top:9px;border-top:1px dashed var(--border);width:100%">
              ${PRIORITIES.map(p => `
                <button type="button" class="pill pill-sm ${(item.priority || 'none') === p.id ? 'active' : ''}" data-set-item-prio="${esc(item.id)}|${esc(p.id)}">
                  ${p.emoji} ${esc(p.label)}
                </button>
              `).join('')}
            </div>
          ` : ''}
        </div>
      `;
    }).join('')}
  `;

  // Obsługa szybkiego dodawania z live podpowiedziami
  const input = container.querySelector('#blQuickInput');
  const acBox = container.querySelector('#blAutocomplete');

  const refreshAutocomplete = () => {
    const val = input.value.trim();
    ui.draftText = val;
    if (val.length < 2) {
      acBox.style.display = 'none';
      acBox.innerHTML = '';
      return;
    }
    const hits = searchCatalog(val, store.getActiveCatalog(), 5);
    const valNorm = normalizePl(val);
    const hasExact = hits.some(c => normalizePl(c.name) === valNorm);

    let rowsHtml = '';
    if (!hasExact) {
      rowsHtml += `
        <div style="display:flex;gap:6px">
          <button type="button" class="autocomplete-item" style="flex:1;background:var(--accent-soft);border:1px solid var(--border-strong)" data-bl-add-new="base">
            <span>✨ <strong>Dodaj nowy: „${esc(val)}”</strong></span>
            <span class="xs" style="color:var(--accent-strong);font-weight:800">+ Do kupienia</span>
          </button>
          <button type="button" class="autocomplete-item" style="flex:0 0 auto" data-bl-add-new="oneoff" title="Dodaj bez zapisu do stałej Bazy">
            <span>Bez bazy</span>
          </button>
        </div>
      `;
    }

    if (hits.length) {
      if (!hasExact) rowsHtml += `<div class="xs dim" style="padding:3px 4px 1px;font-weight:700">Podobne w bazie:</div>`;
      rowsHtml += hits.map(c => {
        const cat = getCategoryById(c.category);
        const loc = getItemLocationStatus(c.id, c.name, null, store.state);
        const rightBadge = loc?.status === 'in_backlog'
          ? `<span class="xs" style="color:var(--emerald);font-weight:800">✓ Już w „Do kupienia”</span>`
          : loc?.status === 'on_other_list'
            ? `<span class="xs muted">🛒 W: ${esc(loc.store?.name || loc.list.title)}</span>`
            : `<span class="xs muted">+ Dodaj</span>`;
        return `
          <button type="button" class="autocomplete-item" data-pick-cat="${esc(c.id)}">
            <span><strong>${cat.emoji} ${esc(c.name)}</strong> ${c.defaultUnit ? `<span class="dim small">(${esc(c.defaultUnit)})</span>` : ''}</span>
            ${rightBadge}
          </button>
        `;
      }).join('');
    }

    if (!rowsHtml) { acBox.style.display = 'none'; acBox.innerHTML = ''; return; }
    acBox.style.display = 'flex';
    acBox.innerHTML = rowsHtml;
  };

  input.addEventListener('input', refreshAutocomplete);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleQuickAdd(app, input.value, ui.draftQty, draftPriority, false);
    }
  });

  container.querySelector('#blQuickAddBtn').addEventListener('click', () => {
    handleQuickAdd(app, input.value, ui.draftQty, draftPriority, false);
  });

  acBox.addEventListener('click', (e) => {
    const newBtn = e.target.closest('[data-bl-add-new]');
    if (newBtn) {
      handleQuickAdd(app, input.value, ui.draftQty, draftPriority, newBtn.dataset.blAddNew === 'oneoff');
      return;
    }
    const btn = e.target.closest('[data-pick-cat]');
    if (!btn) return;
    const catItem = store.getCatalogItem(btn.dataset.pickCat);
    if (!catItem) return;
    const chosenQty = ui.draftQty || catItem.defaultUnit || '';
    commitAddToBacklogWithGuard(app, {
      name: catItem.name,
      catalogId: catItem.id,
      category: catItem.category,
      qty: chosenQty,
      note: '',
      suggestedStoreId: null,
      priority: draftPriority,
      isOneOff: false,
      saveToCatalog: false
    });
  });

  container.onclick = (e) => {
    if (app.handleGlobalClick(e)) return;

    const prioPill = e.target.closest('[data-draft-prio]');
    if (prioPill) {
      const p = prioPill.dataset.draftPrio;
      ui.draftPriority = ui.draftPriority === p ? 'none' : p;
      renderBacklogView(container, app);
      return;
    }

    const qtyPill = e.target.closest('[data-draft-qty]');
    if (qtyPill) {
      const q = qtyPill.dataset.draftQty;
      ui.draftQty = ui.draftQty === q ? '' : q;
      renderBacklogView(container, app);
      return;
    }

    const filterBtn = e.target.closest('[data-bl-filter]');
    if (filterBtn) {
      ui.filter = filterBtn.dataset.blFilter;
      renderBacklogView(container, app);
      return;
    }

    const togglePrioBtn = e.target.closest('[data-toggle-prio-picker]');
    if (togglePrioBtn) {
      e.stopPropagation();
      const id = togglePrioBtn.dataset.togglePrioPicker;
      ui.openPrioItemId = ui.openPrioItemId === id ? null : id;
      renderBacklogView(container, app);
      return;
    }

    const setPrioBtn = e.target.closest('[data-set-item-prio]');
    if (setPrioBtn) {
      e.stopPropagation();
      const [id, prio] = setPrioBtn.dataset.setItemPrio.split('|');
      ui.openPrioItemId = null;
      store.updateBacklogItem(id, { priority: prio });
      const meta = PRIORITIES.find(p => p.id === prio);
      app.toast(prio === 'none' ? '⚪ Ustawiono: Brak priorytetu' : `${meta.emoji} Priorytet: ${meta.label}`);
      return;
    }

    const sugBtn = e.target.closest('[data-add-suggestion]');
    if (sugBtn) {
      const s = suggestions[Number(sugBtn.dataset.addSuggestion)];
      if (s) {
        store.addToBacklog({
          name: s.name,
          catalogId: s.catalogId,
          category: s.category,
          qty: s.qty,
          suggestedStoreId: s.suggestedStoreId
        });
        sound.playAdd();
        app.toast(`📝 Dodano „${s.name}” do „Do kupienia”`);
      }
      return;
    }

    const qqBtn = e.target.closest('[data-quick-qty-bl]');
    if (qqBtn) {
      e.stopPropagation();
      const item = store.getBacklogItems().find(i => i.id === qqBtn.dataset.quickQtyBl);
      if (!item) return;
      openQuickQtyModal(app, {
        item,
        title: item.name,
        currentQty: item.qty,
        currentNote: item.note,
        onSave: (qty, note) => store.updateBacklogItem(item.id, { qty, note })
      });
      return;
    }

    const sendBtn = e.target.closest('[data-quick-send-bl]');
    if (sendBtn) {
      e.stopPropagation();
      const item = store.getBacklogItems().find(i => i.id === sendBtn.dataset.quickSendBl);
      if (item) openQuickSendToStoreModal(app, item);
      return;
    }

    const delBtn = e.target.closest('[data-del-bl]');
    if (delBtn) {
      e.stopPropagation();
      store.removeBacklogItem(delBtn.dataset.delBl);
      app.toast('🗑️ Usunięto z „Do kupienia”');
      return;
    }

    const editBody = e.target.closest('[data-edit-bl]');
    if (editBody) {
      const item = store.getBacklogItems().find(i => i.id === editBody.dataset.editBl);
      if (item) openEditItemModal(app, { mode: 'backlog', item });
      return;
    }

    if (e.target.closest('[data-action="goto-exp-pick"]')) {
      app.navigate('exp_pick');
      return;
    }

    if (e.target.closest('[data-action="goto-exp-brush"]')) {
      app.navigate('exp_brush');
      return;
    }

    if (e.target.closest('[data-action="open-basket-est"]')) {
      openBasketEstimatorModal(app);
      return;
    }

    if (e.target.closest('[data-action="enter-plan-mode"]')) {
      initPlannerDraft(app);
      ui.planMode = true;
      renderBacklogView(container, app);
      return;
    }

    if (e.target.closest('[data-action="open-messenger-import"]')) {
      openMessengerImportModal(app);
      return;
    }
  };
}

function handleQuickAdd(app, rawText, fallbackQty = '', priority = 'none', forceOneOff = false) {
  const txt = String(rawText || '').trim();
  if (!txt) return;
  const parsed = store.parseLine(txt);
  if (!parsed) return;
  const isOneOff = forceOneOff || parsed.isOneOff;
  const qty = parsed.qty || fallbackQty || (parsed.matchedCatalog?.defaultUnit || '');
  commitAddToBacklogWithGuard(app, {
    name: parsed.name,
    catalogId: forceOneOff ? null : parsed.catalogId,
    category: parsed.category,
    qty,
    note: parsed.note,
    suggestedStoreId: null,
    priority,
    isOneOff,
    saveToCatalog: !parsed.catalogId && !isOneOff
  });
}

function commitAddToBacklogWithGuard(app, data) {
  const dups = findDuplicates(data.name, data.catalogId, store.state);
  const doAdd = () => {
    store.addToBacklog(data);
    app.uiState.backlog.draftText = '';
    app.uiState.backlog.draftQty = '';
    app.uiState.backlog.draftPriority = 'none';
    sound.playAdd();
    app.toast(`📝 Dodano „${data.name}”${data.qty ? ` (${data.qty})` : ''}`);
  };
  if (dups.length > 0) {
    openDuplicateGuardModal(app, { name: data.name, duplicates: dups, onAddAnyway: doAdd });
  } else {
    doAdd();
  }
}

// Szybkie wrzucenie 1 produktu z „Do kupienia” na konkretną listę sklepową (z opcją „+ Nowy” sklep!)
function openQuickSendToStoreModal(app, item) {
  const renderSheet = (sheet) => {
    const stores = store.getActiveStores();
    const activeLists = store.getActiveLists();
    const predStoreId = predictBestStoreId(item, store.state);

    sheet.innerHTML = `
      <div class="modal-handle"></div>
      <div class="modal-head">
        <div>
          <div class="eyebrow">WRZUĆ NA LISTĘ ZAKUPOWĄ</div>
          <h2>${esc(item.name)}</h2>
        </div>
        <button class="icon-btn icon-btn-sm" data-modal-close>✕</button>
      </div>
      ${activeLists.length > 0 ? `
        <div class="field">
          <label class="field-label">Do istniejącej otwartej listy</label>
          <div style="display:flex;flex-direction:column;gap:6px">
            ${activeLists.map(l => {
              const st = store.getStore(l.storeId);
              return `
                <button class="btn btn-secondary" style="justify-content:space-between" data-send-existing="${esc(l.id)}">
                  <span>${st ? st.emoji : '🛒'} ${esc(l.title)}</span>
                  <span class="xs muted">${l.items.filter(x => !x.deletedAt && !x.bought).length} poz.</span>
                </button>
              `;
            }).join('')}
          </div>
        </div>
      ` : ''}
      <div class="field">
        <label class="field-label">Lub utwórz / dopisz do sklepu</label>
        <div class="pills-row">
          ${stores.map(s => `
            <button class="pill ${s.id === predStoreId ? 'active' : ''}" data-send-store="${esc(s.id)}">
              ${s.emoji} ${esc(s.name)}
            </button>
          `).join('')}
          <button class="pill pill-new-store" id="qsSendNewStore">+ Nowy</button>
        </div>
      </div>
    `;

    sheet.querySelectorAll('[data-send-existing]').forEach(btn => {
      btn.addEventListener('click', () => {
        const list = store.getList(btn.dataset.sendExisting);
        if (!list) return;
        store.addItemToList(list.id, {
          catalogId: item.catalogId,
          name: item.name,
          category: item.category,
          qty: item.qty,
          note: item.note,
          link: item.link,
          priority: item.priority || 'none',
          addedBy: item.addedBy,
          isOneOff: item.isOneOff
        });
        store.removeBacklogItem(item.id);
        sound.playMove();
        app.closeModal();
        app.toast(`🛒 Przeniesiono do: ${list.title}`);
      });
    });

    sheet.querySelectorAll('[data-send-store]').forEach(btn => {
      btn.addEventListener('click', () => {
        const sid = btn.dataset.sendStore;
        const st = store.getStore(sid);
        store.planBacklogItems({
          assignments: [{ backlogId: item.id, storeId: sid }],
          defaultAssignedTo: store.prefs.activeMemberId
        });
        sound.playMove();
        app.closeModal();
        app.toast(`🛒 Dodano do listy: ${st ? st.name : 'Sklep'}`);
      });
    });

    sheet.querySelector('#qsSendNewStore').addEventListener('click', () => {
      openQuickAddStoreModal(app, (newStore) => {
        store.planBacklogItems({
          assignments: [{ backlogId: item.id, storeId: newStore.id }],
          defaultAssignedTo: store.prefs.activeMemberId
        });
        app.toast(`🛒 Dodano „${item.name}” do nowego sklepu: ${newStore.name}`);
      });
    });
  };

  app.openModal('', (sheet) => renderSheet(sheet));
}

// ============================================================================
// TRYB PLANOWANIA: Rozłożenie „Do kupienia” na sklepy i dni (BEZ zgadywania + „+ Nowy” sklep!)
// ============================================================================
function initPlannerDraft(app) {
  const items = store.getBacklogItems();
  const learningMap = computeProductLearningMap(store.state);
  const draft = {
    tripTitle: 'Zakupy przedświąteczne',
    plannedDate: getUpcomingDayOptions(4)[1]?.iso || '',
    defaultAssignedTo: store.prefs.activeMemberId || 'robert',
    rows: items.map(it => {
      const knownStore = predictBestStoreId(it, store.state, learningMap); // null jeśli nie było w historii / bazie!
      return {
        backlogId: it.id,
        storeId: knownStore,
        editingStore: false
      };
    })
  };
  app.uiState.backlog.planner = draft;
}

function renderPlannerMode(container, app) {
  const ui = app.uiState.backlog;
  if (!ui.planner) initPlannerDraft(app);
  const p = ui.planner;
  const stores = store.getActiveStores();
  const dayOptions = getUpcomingDayOptions(10);
  const backlogItems = store.getBacklogItems();
  const backlogMap = new Map(backlogItems.map(i => [i.id, i]));

  // Zachowaj dotychczasowe przypisania, odrzuć usunięte, dopisz ewentualne nowe pozycje
  p.rows = p.rows.filter(r => backlogMap.has(r.backlogId));
  const rowIds = new Set(p.rows.map(r => r.backlogId));
  backlogItems.forEach(it => {
    if (!rowIds.has(it.id)) {
      p.rows.push({ backlogId: it.id, storeId: predictBestStoreId(it, store.state), editingStore: false });
    }
  });

  const assignedRows = p.rows.filter(r => Boolean(r.storeId));
  const unassignedCount = p.rows.length - assignedRows.length;
  const storeCounts = {};
  assignedRows.forEach(r => {
    storeCounts[r.storeId] = (storeCounts[r.storeId] || 0) + 1;
  });
  const chosenStoresCount = Object.keys(storeCounts).length;
  const missingQtyAssigned = assignedRows.filter(r => {
    const it = backlogMap.get(r.backlogId);
    return it && !it.qty && !it.note;
  }).length;

  container.innerHTML = `
    <header class="top-bar">
      <div>
        <div class="eyebrow">PLANER ZAKUPÓW</div>
        <h1>Rozłóż na sklepy</h1>
        <p class="muted small">Kliknij sklep przy produkcie (nieprzypisane zostaną w „Do kupienia”)</p>
      </div>
      <button class="btn btn-secondary btn-sm" id="planCancelBtn">Wróć</button>
    </header>

    <div class="card">
      <div class="field">
        <label class="field-label">Nazwa wyprawy (opcjonalna, np. na zakupy w 3–4 sklepach)</label>
        <input class="input" id="planTripTitle" placeholder="np. Wtorek — zakupy przedświąteczne" value="${esc(p.tripTitle)}" />
      </div>
      <div class="field">
        <label class="field-label">Planowany dzień</label>
        <div class="pills-scroll">
          <button type="button" class="pill pill-sm ${!p.plannedDate ? 'active' : ''}" data-plan-date="">Bez daty</button>
          ${dayOptions.map(d => `
            <button type="button" class="pill pill-sm ${p.plannedDate === d.iso ? 'active' : ''}" data-plan-date="${esc(d.iso)}">${esc(d.label)}</button>
          `).join('')}
        </div>
      </div>
      <div class="field" style="margin-bottom:0">
        <label class="field-label">Kto domyślnie robi te zakupy?</label>
        <div class="pills-row">
          ${ASSIGNEE_OPTIONS.map(o => `
            <button type="button" class="pill pill-sm ${p.defaultAssignedTo === o.id ? 'active' : ''}" data-plan-assignee="${esc(o.id)}">${o.emoji} ${esc(o.label)}</button>
          `).join('')}
        </div>
      </div>
    </div>

    ${chosenStoresCount > 0 ? `
      <div class="card-soft">
        <div class="small" style="font-weight:750;margin-bottom:6px">
          Przypisane do sklepów: <strong>${assignedRows.length}</strong> (w „Do kupienia” zostanie: ${unassignedCount})
        </div>
        <div class="pills-row">
          ${Object.entries(storeCounts).map(([sid, cnt]) => {
            const st = store.getStore(sid);
            return `<span class="store-tag">${st ? st.emoji : '🏪'} ${esc(st ? st.name : sid)}: <strong>${cnt}</strong></span>`;
          }).join('')}
        </div>
      </div>
    ` : `
      <div class="card-soft small muted">
        💡 Wybierz sklepy przy produktach poniżej — zapamiętamy Twój wybór na przyszłość! Jeśli brakuje jakiegoś sklepu, kliknij <strong>+ Nowy</strong> na końcu paska.
      </div>
    `}

    ${missingQtyAssigned > 0 ? `
      <div class="banner-tip">
        ⚠️ <strong>${missingQtyAssigned} przypisanych pozycji nie ma ilości</strong> — kliknij <code>❓ Ile?</code>, żeby nie zgadywać przed półką!
      </div>
    ` : ''}

    <div class="section-head">
      <span class="section-title">Produkty (${assignedRows.length}/${p.rows.length} z wybranym sklepem)</span>
      ${assignedRows.length > 0 ? `<button class="btn btn-ghost btn-xs" id="planClearStoresBtn">Wyczyść wybory</button>` : ''}
    </div>

    ${p.rows.map((r, idx) => {
      const it = backlogMap.get(r.backlogId);
      if (!it) return '';
      const cat = getCategoryById(it.category);
      const selectedStore = r.storeId ? store.getStore(r.storeId) : null;
      const showStorePicker = !selectedStore || Boolean(r.editingStore);
      return `
        <div class="plan-item-row ${selectedStore ? 'selected' : ''}">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
            <div style="flex:1;min-width:0">
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                <span>${cat.emoji}</span>
                <strong>${esc(it.name)}</strong>
                ${renderPriorityBadge(it.priority)}
                ${it.qty
                  ? `<button type="button" class="qty-tag" data-plan-qty="${esc(it.id)}">${esc(it.qty)}</button>`
                  : `<button type="button" class="qty-missing-tag" data-plan-qty="${esc(it.id)}">❓ Ile?</button>`
                }
                ${renderAgeBadge(it.createdAt, it.priority)}
              </div>
              ${it.note ? `<div class="xs muted" style="margin-top:2px">📝 ${esc(it.note)}</div>` : ''}
            </div>
            ${selectedStore ? `<button type="button" class="icon-btn icon-btn-sm" data-plan-unset="${idx}" title="Odznacz sklep">✕</button>` : ''}
          </div>

          ${selectedStore && !showStorePicker ? `
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:9px">
              <span class="pill pill-sm active" style="cursor:default;background:${esc(selectedStore.color || 'var(--accent)')};border-color:${esc(selectedStore.color || 'var(--accent)')};color:#fff">
                ✓ ${selectedStore.emoji} ${esc(selectedStore.name)}
              </span>
              <button type="button" class="btn btn-secondary btn-xs" data-plan-change-store="${idx}">
                Zmień sklep
              </button>
            </div>
          ` : `
            <div class="pills-row" style="margin-top:9px">
              ${stores.map(s => `
                <button type="button" class="pill pill-sm ${r.storeId === s.id ? 'active' : ''}" data-plan-row-store="${idx}|${esc(s.id)}">
                  ${s.emoji} ${esc(s.name)}
                </button>
              `).join('')}
              <button type="button" class="pill pill-sm pill-new-store" data-plan-add-store="${idx}">+ Nowy</button>
              ${selectedStore && r.editingStore ? `
                <button type="button" class="btn btn-ghost btn-xs" data-plan-cancel-change="${idx}">Zwiń</button>
              ` : ''}
            </div>
          `}
        </div>
      `;
    }).join('')}

    <div class="sticky-cta">
      <button class="btn btn-primary btn-lg btn-block" id="planCommitBtn" ${assignedRows.length === 0 ? 'disabled' : ''}>
        🚀 Utwórz listy (${chosenStoresCount} ${chosenStoresCount === 1 ? 'sklep' : 'sklepy'} • ${assignedRows.length} poz.)
      </button>
    </div>
  `;

  container.querySelector('#planTripTitle').addEventListener('input', (e) => {
    p.tripTitle = e.target.value;
  });

  container.onclick = (e) => {
    if (e.target.closest('#planCancelBtn')) {
      ui.planMode = false;
      renderBacklogView(container, app);
      return;
    }

    const dBtn = e.target.closest('[data-plan-date]');
    if (dBtn) {
      p.plannedDate = dBtn.dataset.planDate;
      renderPlannerMode(container, app);
      return;
    }

    const aBtn = e.target.closest('[data-plan-assignee]');
    if (aBtn) {
      p.defaultAssignedTo = aBtn.dataset.planAssignee;
      renderPlannerMode(container, app);
      return;
    }

    if (e.target.closest('#planClearStoresBtn')) {
      p.rows.forEach(r => { r.storeId = null; r.editingStore = false; });
      renderPlannerMode(container, app);
      return;
    }

    const unsetBtn = e.target.closest('[data-plan-unset]');
    if (unsetBtn) {
      const idx = Number(unsetBtn.dataset.planUnset);
      if (p.rows[idx]) {
        p.rows[idx].storeId = null;
        p.rows[idx].editingStore = false;
      }
      renderPlannerMode(container, app);
      return;
    }

    const changeBtn = e.target.closest('[data-plan-change-store]');
    if (changeBtn) {
      const idx = Number(changeBtn.dataset.planChangeStore);
      if (p.rows[idx]) p.rows[idx].editingStore = true;
      renderPlannerMode(container, app);
      return;
    }

    const cancelChangeBtn = e.target.closest('[data-plan-cancel-change]');
    if (cancelChangeBtn) {
      const idx = Number(cancelChangeBtn.dataset.planCancelChange);
      if (p.rows[idx]) p.rows[idx].editingStore = false;
      renderPlannerMode(container, app);
      return;
    }

    const rs = e.target.closest('[data-plan-row-store]');
    if (rs) {
      const [idxStr, sid] = rs.dataset.planRowStore.split('|');
      const idx = Number(idxStr);
      if (p.rows[idx]) {
        p.rows[idx].storeId = sid;
        p.rows[idx].editingStore = false;
      }
      renderPlannerMode(container, app);
      return;
    }

    // "+ Nowy" sklep w trakcie planowania — zapisuje w bazie, zachowuje WSZYSTKIE przypisania i odświeża listę!
    const addStoreBtn = e.target.closest('[data-plan-add-store]');
    if (addStoreBtn) {
      const idx = Number(addStoreBtn.dataset.planAddStore);
      openQuickAddStoreModal(app, (newStore) => {
        if (p.rows[idx]) {
          p.rows[idx].storeId = newStore.id;
          p.rows[idx].editingStore = false;
        }
      });
      return;
    }

    const qq = e.target.closest('[data-plan-qty]');
    if (qq) {
      const it = backlogMap.get(qq.dataset.planQty);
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

    if (e.target.closest('#planCommitBtn')) {
      const assignments = p.rows
        .filter(r => Boolean(r.storeId))
        .map(r => ({ backlogId: r.backlogId, storeId: r.storeId }));
      if (!assignments.length) return;
      const lists = store.planBacklogItems({
        assignments,
        tripTitle: p.tripTitle,
        plannedDate: p.plannedDate,
        defaultAssignedTo: p.defaultAssignedTo
      });
      ui.planMode = false;
      ui.planner = null;
      sound.playFinish();
      app.toast(`🗓️ Zaplanowano ${lists.length} ${lists.length === 1 ? 'listę' : 'listy'}!`);
      app.navigate('lists');
    }
  };
}

// ============================================================================
// IMPORTER LISTY Z MESSENGERA (linia po linii + detekcja duplikatów!)
// ============================================================================
function openMessengerImportModal(app) {
  let step = 'input';
  let parsedRows = [];

  const renderStep = (sheet) => {
    if (step === 'input') {
      sheet.innerHTML = `
        <div class="modal-handle"></div>
        <div class="modal-head">
          <div>
            <div class="eyebrow">IMPORT Z MESSENGERA</div>
            <h2>Wklej luźną listę zakupów</h2>
          </div>
          <button class="icon-btn icon-btn-sm" data-modal-close>✕</button>
        </div>
        <p class="muted small" style="margin-bottom:10px">
          Wklej wiadomość z Messengera (jedna rzecz w linijce). Szopka rozpozna produkty, wyłapie duplikaty i dopisze kategorie!
        </p>
        <div class="field">
          <textarea class="textarea" id="msgImportText" placeholder="mleko 2l&#10;jabłka na szarlotkę&#10;łosoś&#10;tabletki do zmywarki..."></textarea>
        </div>
        <div style="margin-bottom:12px">
          <button type="button" class="btn btn-ghost btn-xs" id="fillSampleMsg">🎄 Wklej przykład (Wasza lista przedświąteczna)</button>
        </div>
        <div class="btn-row">
          <button class="btn btn-secondary" data-modal-close>Anuluj</button>
          <button class="btn btn-primary" id="parseMsgBtn">Analizuj listę →</button>
        </div>
      `;

      sheet.querySelector('#fillSampleMsg').addEventListener('click', () => {
        sheet.querySelector('#msgImportText').value = SAMPLE_MESSENGER_TEXT;
      });
      sheet.querySelector('#parseMsgBtn').addEventListener('click', () => {
        const raw = sheet.querySelector('#msgImportText').value;
        const rawLines = raw.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
        if (!rawLines.length) {
          app.toast('Wklej najpierw listę produktów.');
          return;
        }
        const expanded = [];
        for (const line of rawLines) {
          const n = normalizePl(line);
          if (n === 'sol i tabletki do zmywarki') {
            expanded.push('Sól do zmywarki', 'Tabletki do zmywarki');
          } else {
            expanded.push(line);
          }
        }

        const seenInBatch = new Set();
        parsedRows = expanded.map(line => {
          const p = store.parseLine(line);
          if (!p) return null;
          const key = p.catalogId || ('name:' + normalizePl(p.name));
          const inBatchDup = seenInBatch.has(key);
          seenInBatch.add(key);
          const existingDups = findDuplicates(p.name, p.catalogId, store.state);
          const isDup = inBatchDup || existingDups.length > 0;
          return {
            ...p,
            isDup,
            dupReason: inBatchDup ? 'Powtórzone w tekście' : (existingDups[0] ? `Już w: ${existingDups[0].locationLabel}` : ''),
            selected: !isDup
          };
        }).filter(Boolean);

        step = 'preview';
        renderStep(sheet);
      });
      return;
    }

    const selectedCount = parsedRows.filter(r => r.selected).length;
    const dupCount = parsedRows.filter(r => r.isDup).length;
    sheet.innerHTML = `
      <div class="modal-handle"></div>
      <div class="modal-head">
        <div>
          <div class="eyebrow">PODGLĄD IMPORTU</div>
          <h2>Znaleziono ${parsedRows.length} pozycji</h2>
        </div>
        <button class="icon-btn icon-btn-sm" data-modal-close>✕</button>
      </div>
      ${dupCount > 0 ? `
        <div class="banner-tip">
          🛡️ Wykryto i automatycznie odznaczono <strong>${dupCount} duplikat(y)</strong>! Możesz je mimo to zaznaczyć, jeśli chcesz.
        </div>
      ` : ''}
      <div style="max-height:48dvh;overflow-y:auto;margin-bottom:12px">
        ${parsedRows.map((r, idx) => {
          const cat = getCategoryById(r.category);
          return `
            <div class="item-row" style="padding:9px 10px;${r.isDup ? 'opacity:0.7' : ''}">
              <button type="button" class="check-circle ${r.selected ? 'checked' : ''}" data-imp-chk="${idx}">✓</button>
              <div style="flex:1;min-width:0">
                <div style="font-weight:700;font-size:0.9rem">${cat.emoji} ${esc(r.name)} ${r.qty ? `<span class="qty-tag">${esc(r.qty)}</span>` : ''}</div>
                ${r.note ? `<div class="xs muted">📝 ${esc(r.note)}</div>` : ''}
                ${r.dupReason ? `<div class="xs" style="color:var(--rose);font-weight:700">🛡️ ${esc(r.dupReason)}</div>` : ''}
              </div>
            </div>
          `;
        }).join('')}
      </div>
      <div class="btn-row">
        <button class="btn btn-secondary" id="impBackBtn">← Wstecz</button>
        <button class="btn btn-primary" id="impCommitBtn" ${selectedCount === 0 ? 'disabled' : ''}>
          Dodaj do „Do kupienia” (${selectedCount})
        </button>
      </div>
    `;

    sheet.querySelector('#impBackBtn').addEventListener('click', () => {
      step = 'input';
      renderStep(sheet);
    });
    sheet.querySelectorAll('[data-imp-chk]').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.impChk);
        parsedRows[idx].selected = !parsedRows[idx].selected;
        renderStep(sheet);
      });
    });
    sheet.querySelector('#impCommitBtn').addEventListener('click', () => {
      const added = store.importMessengerLines(parsedRows);
      sound.playAdd();
      app.closeModal();
      app.toast(`📝 Dodano ${added.length} pozycji do „Do kupienia”!`);
    });
  };

  app.openModal('', (sheet) => renderStep(sheet));
}
