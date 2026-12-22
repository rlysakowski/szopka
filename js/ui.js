// Wspólne helpery UI, bezpieczne escapowanie HTML i reużywalne modale Szopki

import { store } from './store.js';
import { cloudSync } from './cloudSync.js';
import {
  CATEGORIES,
  PRIORITIES,
  getPriorityMeta,
  getItemAgeDays,
  formatAgeBadgePl
} from './data/stores.js';
import { sound } from './audio.js';

export function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatShortDate(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${dd}.${mm}, ${hh}:${mi}`;
}

export function renderAuthorBadge(memberId, showFullName = false) {
  const m = store.getMember(memberId);
  if (!m) return '';
  const text = showFullName ? `${m.short} ${m.name}` : m.short;
  return `<span class="author-badge" title="Dodał(a): ${esc(m.name)}" style="background:${esc(m.softBg)};color:${esc(m.color)}">${esc(text)}</span>`;
}

export function renderPriorityBadge(priority, itemIdAttr = '', showNone = false) {
  const effective = priority || 'none';
  if (effective === 'none' && !showNone) return '';
  const p = getPriorityMeta(effective);
  const label = effective === 'none' ? 'Brak priorytetu' : p.label;
  if (itemIdAttr) {
    return `<button type="button" class="priority-badge" ${itemIdAttr} style="background:${esc(p.softBg)};color:${esc(p.color)}" title="Wybierz priorytet">${p.emoji} ${esc(label)} ▾</button>`;
  }
  return `<span class="priority-badge" style="background:${esc(p.softBg)};color:${esc(p.color)}">${p.emoji} ${esc(label)}</span>`;
}

export function renderAgeBadge(createdAt, priority = 'none') {
  const days = getItemAgeDays(createdAt);
  if (days <= 0) {
    return `<span class="xs dim" title="Dodano dzisiaj">• dodano dziś</span>`;
  }
  const label = formatAgeBadgePl(days);
  const isStale = days >= 4;
  const climbing = priority === 'whenever' && days >= 3;
  const cls = isStale ? 'age-badge stale' : 'age-badge';
  const title = climbing
    ? `Leży na liście już ${label} — automatycznie przesuwa się w górę!`
    : `Leży na liście od: ${label}`;
  return `<span class="${cls}" title="${esc(title)}">⏳ leży ${esc(label)}${climbing ? ' ↑' : ''}</span>`;
}

export function renderAssigneeChip(assignedTo) {
  if (assignedTo === 'together') {
    return `<span class="store-tag" style="background:var(--emerald-soft);color:var(--emerald);border-color:transparent">🤝 Razem</span>`;
  }
  if (assignedTo === 'anyone' || !assignedTo) {
    return `<span class="store-tag">🤷 Do ustalenia</span>`;
  }
  const m = store.getMember(assignedTo);
  if (!m) return '';
  return `<span class="store-tag" style="background:${esc(m.softBg)};color:${esc(m.color)};border-color:transparent">${esc(m.emoji)} ${esc(m.name)}</span>`;
}

export function renderTopHeader(app, { eyebrow = 'SZOPKA', title = '', subtitle = '', rightHtml = '' }) {
  const me = store.getActiveMember();
  const sync = cloudSync.getStatus();
  const dotClass = !sync.configured ? '' : sync.syncing ? 'syncing' : sync.lastError ? 'err' : 'ok';
  const syncTitle = !sync.configured
    ? 'Tryb lokalny (skonfiguruj chmurę w Ustawieniach)'
    : sync.syncing
      ? 'Synchronizuję...'
      : sync.lastError
        ? `Błąd sync: ${sync.lastError}`
        : 'Zsynchronizowano z chmurą';

  return `
    <header class="top-bar">
      <div style="min-width:0">
        <div class="eyebrow">${esc(eyebrow)}</div>
        <h1>${esc(title)}</h1>
        ${subtitle ? `<p class="muted small" style="margin-top:3px">${esc(subtitle)}</p>` : ''}
      </div>
      <div class="top-bar-actions">
        ${rightHtml}
        <button class="profile-chip" data-action="quick-sync-or-profile" title="${esc(syncTitle)}">
          <span class="sync-dot ${dotClass}"></span>
          <span>${esc(me.name)}</span>
        </button>
        <button class="icon-btn" data-action="open-settings" title="Ustawienia">⚙️</button>
      </div>
    </header>
  `;
}

// Szybki modal dodawania NOWEJ kategorii / alejki (+ Nowa)
export function openQuickAddCategoryModal(app, onCreated) {
  const emojiPool = ['🏷️', '🧴', '🏠', '🔥', '🐾', '🌱', '👶', '💊', '🔧', '🍷', '🍰', '🐟'];
  let chosenEmoji = '🏷️';

  const html = `
    <div class="modal-head">
      <div>
        <div class="eyebrow">NOWA ALEJKA / KATEGORIA</div>
        <h2>Dodaj nową kategorię</h2>
      </div>
      <button class="icon-btn icon-btn-sm" data-modal-close>✕</button>
    </div>
    <div class="field">
      <label class="field-label">Nazwa kategorii / alejki</label>
      <input class="input" id="qcName" placeholder="np. Dla zwierzaków, Apteka, Dom i kominek..." />
    </div>
    <div class="field">
      <label class="field-label">Ikona</label>
      <div class="pills-row">
        ${emojiPool.map(em => `<button type="button" class="pill pill-sm ${em === chosenEmoji ? 'active' : ''}" data-qc-em="${em}">${em}</button>`).join('')}
      </div>
    </div>
    <div class="btn-row" style="margin-top:12px">
      <button class="btn btn-secondary" data-modal-close>Anuluj</button>
      <button class="btn btn-primary" id="qcSaveBtn">Dodaj i przypisz</button>
    </div>
  `;

  app.openModal(html, (sheet) => {
    const nameIn = sheet.querySelector('#qcName');
    sheet.querySelectorAll('[data-qc-em]').forEach(b => b.addEventListener('click', () => {
      chosenEmoji = b.dataset.qcEm;
      sheet.querySelectorAll('[data-qc-em]').forEach(x => x.classList.toggle('active', x === b));
    }));
    const commit = () => {
      const name = nameIn.value.trim();
      if (!name) { app.toast('Wpisz nazwę kategorii.'); nameIn.focus(); return; }
      const created = store.addCustomCategory({ name, emoji: chosenEmoji });
      sound.playAdd();
      app.closeModal();
      app.toast(`${created.emoji} Dodano alejkę „${created.name}”!`);
      if (typeof onCreated === 'function') onCreated(created);
    };
    sheet.querySelector('#qcSaveBtn').addEventListener('click', commit);
    nameIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); commit(); } });
    setTimeout(() => nameIn.focus(), 60);
  });
}

// Szybki modal dodawania NOWEGO sklepu podczas planowania lub przenoszenia — bez utraty przypisań!
export function openQuickAddStoreModal(app, onCreated) {
  const emojiPool = ['🏪', '🥖', '🎀', '🏡', '🛒', '🛍️', '🥕', '💊', '🐟', '📦', '🔨', '🧁'];
  let chosenEmoji = '🏪';

  const html = `
    <div class="modal-head">
      <div>
        <div class="eyebrow">NOWE MIEJSCE ZAKUPÓW</div>
        <h2>Dodaj nowy sklep do bazy</h2>
      </div>
      <button class="icon-btn icon-btn-sm" data-modal-close>✕</button>
    </div>
    <p class="muted small" style="margin-bottom:10px">
      Sklep zapisze się od razu w bazie, a wszystkie Twoje dotychczasowe przypisania na liście zostaną zachowane!
    </p>
    <div class="field">
      <label class="field-label">Nazwa sklepu / punktu</label>
      <input class="input" id="qsName" placeholder="np. Piekarnia Piętka, Pepco, Warzywniak..." />
    </div>
    <div class="field">
      <label class="field-label">Ikona</label>
      <div class="pills-row">
        ${emojiPool.map(em => `<button type="button" class="pill pill-sm ${em === chosenEmoji ? 'active' : ''}" data-qs-em="${em}">${em}</button>`).join('')}
      </div>
    </div>
    <div class="btn-row" style="margin-top:12px">
      <button class="btn btn-secondary" data-modal-close>Anuluj</button>
      <button class="btn btn-primary" id="qsSaveBtn">Dodaj i wybierz</button>
    </div>
  `;

  app.openModal(html, (sheet) => {
    const nameIn = sheet.querySelector('#qsName');
    sheet.querySelectorAll('[data-qs-em]').forEach(b => b.addEventListener('click', () => {
      chosenEmoji = b.dataset.qsEm;
      sheet.querySelectorAll('[data-qs-em]').forEach(x => x.classList.toggle('active', x === b));
    }));
    const commit = () => {
      const name = nameIn.value.trim();
      if (!name) { app.toast('Wpisz nazwę sklepu.'); nameIn.focus(); return; }
      const created = store.saveStore({ name, emoji: chosenEmoji });
      sound.playAdd();
      app.closeModal();
      app.toast(`🏪 Dodano „${created.name}” do bazy sklepów!`);
      if (typeof onCreated === 'function') onCreated(created);
    };
    sheet.querySelector('#qsSaveBtn').addEventListener('click', commit);
    nameIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); commit(); } });
    setTimeout(() => nameIn.focus(), 60);
  });
}

// Szybki modal doprecyzowania ilości (klik na "❓ Ile?") — używa dedykowanych jednostek danego produktu!
export function openQuickQtyModal(app, { item = null, title, currentQty = '', currentNote = '', onSave }) {
  const presets = store.getUnitPresetsForItem(item || { name: title });
  const flexUnits = ['g', 'dag', 'kg', 'ml', 'l', 'szt.', 'op.', 'rolki'];

  const html = `
    <div class="modal-head">
      <div>
        <div class="eyebrow">DOPRECYZUJ ILOŚĆ</div>
        <h2>${esc(title)}</h2>
      </div>
      <button class="icon-btn icon-btn-sm" data-modal-close>✕</button>
    </div>
    <div class="field">
      <label class="field-label">Szybki wybór dla tego produktu</label>
      <div class="pills-row" id="quickQtyPills">
        ${presets.map(q => `
          <button type="button" class="pill pill-sm ${currentQty === q ? 'active' : ''}" data-pick-qty="${esc(q)}">${esc(q)}</button>
        `).join('')}
      </div>
    </div>
    <div class="field">
      <label class="field-label">Lub wpisz dokładną ilość / jednostkę</label>
      <input class="input" id="qqQtyInput" placeholder="np. 125 g, 15 dag, 20 szt., 2 litry 3,2%" value="${esc(currentQty)}" />
      <div class="pills-scroll" style="margin-top:6px">
        ${flexUnits.map(u => `<button type="button" class="pill pill-sm" data-append-unit="${esc(u)}">+ ${esc(u)}</button>`).join('')}
      </div>
    </div>
    <div class="field">
      <label class="field-label">Dodatkowy opis / uwaga (opcjonalnie)</label>
      <input class="input" id="qqNoteInput" placeholder="np. suszone, na szarlotkę, bez laktozy, w kawałku" value="${esc(currentNote)}" />
    </div>
    <div class="btn-row">
      <button class="btn btn-secondary" data-modal-close>Anuluj</button>
      <button class="btn btn-primary" id="qqSaveBtn">Zapisz</button>
    </div>
  `;

  app.openModal(html, (sheet) => {
    const qtyIn = sheet.querySelector('#qqQtyInput');
    const noteIn = sheet.querySelector('#qqNoteInput');
    sheet.querySelectorAll('[data-pick-qty]').forEach(btn => {
      btn.addEventListener('click', () => {
        qtyIn.value = btn.dataset.pickQty;
        sheet.querySelectorAll('[data-pick-qty]').forEach(b => b.classList.toggle('active', b === btn));
      });
    });
    sheet.querySelectorAll('[data-append-unit]').forEach(btn => {
      btn.addEventListener('click', () => {
        const u = btn.dataset.appendUnit;
        const raw = qtyIn.value.trim().replace(/\s*[a-zA-Ząćęłńóśźż.]+\s*$/, '').trim();
        qtyIn.value = raw ? `${raw} ${u}` : `1 ${u}`;
        qtyIn.focus();
      });
    });
    sheet.querySelector('#qqSaveBtn').addEventListener('click', () => {
      onSave(qtyIn.value.trim(), noteIn.value.trim());
      sound.playAdd();
      app.closeModal();
    });
    setTimeout(() => qtyIn.focus(), 60);
  });
}

// Pełna edycja produktu (z „Do kupienia” lub Listy) — z priorytetem i elastycznymi jednostkami!
export function openEditItemModal(app, { mode, item, listId = null }) {
  const stores = store.getActiveStores();
  const me = store.getMember(item.addedBy);
  const presets = store.getUnitPresetsForItem(item);
  let chosenPriority = item.priority || 'none';

  const html = `
    <div class="modal-head">
      <div>
        <div class="eyebrow">EDYCJA PRODUKTU</div>
        <h2>${esc(item.name)}</h2>
      </div>
      <button class="icon-btn icon-btn-sm" data-modal-close>✕</button>
    </div>
    <div class="card-soft small" style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px">
      <span>Dodał(a): <strong>${esc(me ? me.name : 'Domownik')}</strong> • ${renderAgeBadge(item.createdAt, item.priority)}</span>
      <span class="dim">${formatShortDate(item.createdAt)}</span>
    </div>
    <div class="field">
      <label class="field-label">Nazwa produktu</label>
      <input class="input" id="edName" value="${esc(item.name)}" />
    </div>
    <div class="field">
      <label class="field-label">Priorytet</label>
      <div class="pills-row">
        ${PRIORITIES.map(p => `
          <button type="button" class="pill pill-sm ${chosenPriority === p.id ? 'active' : ''}" data-ed-prio="${esc(p.id)}">
            ${p.emoji} ${esc(p.label)}
          </button>
        `).join('')}
      </div>
    </div>
    <div class="field">
      <label class="field-label">Ilość / jednostka</label>
      <input class="input" id="edQty" placeholder="np. 125 g, 10 szt., 2 l" value="${esc(item.qty || '')}" />
      <div class="pills-scroll" style="margin-top:7px">
        ${presets.map(q => `<button type="button" class="pill pill-sm" data-pick-qty="${esc(q)}">${esc(q)}</button>`).join('')}
      </div>
    </div>
    <div class="field">
      <label class="field-label">Opis / szczegóły (np. na szarlotkę, konkretna marka)</label>
      <input class="input" id="edNote" placeholder="np. 6 dużych jabłek na szarlotkę" value="${esc(item.note || '')}" />
    </div>
    <div class="field">
      <label class="field-label">Kategoria (alejka w sklepie)</label>
      <select class="select" id="edCat">
        ${item.category === 'uncategorized' ? `<option value="uncategorized" selected>❓ Brak kategorii</option>` : ''}
        ${store.getAllCategories().map(c => `<option value="${esc(c.id)}" ${item.category === c.id ? 'selected' : ''}>${c.emoji} ${esc(c.name)}</option>`).join('')}
      </select>
    </div>
    ${mode === 'backlog' ? `
      <div class="field">
        <label class="field-label">Przypisany sklep (opcjonalnie)</label>
        <select class="select" id="edStore">
          <option value="">Brak (zdecydujesz przy planowaniu)</option>
          ${stores.map(s => `<option value="${esc(s.id)}" ${item.suggestedStoreId === s.id ? 'selected' : ''}>${s.emoji} ${esc(s.name)}</option>`).join('')}
        </select>
      </div>
    ` : ''}
    <div class="field">
      <label class="field-label">Link (np. oferta na Allegro — opcjonalnie)</label>
      <input class="input" id="edLink" type="url" placeholder="https://allegro.pl/..." value="${esc(item.link || '')}" />
    </div>
    <div class="btn-row" style="margin-top:14px">
      <button class="btn btn-danger-ghost" id="edDeleteBtn">🗑️ Usuń</button>
      <button class="btn btn-primary" id="edSaveBtn">Zapisz zmiany</button>
    </div>
  `;

  app.openModal(html, (sheet) => {
    const qtyIn = sheet.querySelector('#edQty');
    sheet.querySelectorAll('[data-pick-qty]').forEach(btn => {
      btn.addEventListener('click', () => { qtyIn.value = btn.dataset.pickQty; });
    });
    sheet.querySelectorAll('[data-ed-prio]').forEach(btn => {
      btn.addEventListener('click', () => {
        chosenPriority = btn.dataset.edPrio;
        sheet.querySelectorAll('[data-ed-prio]').forEach(x => x.classList.toggle('active', x === btn));
      });
    });
    sheet.querySelector('#edSaveBtn').addEventListener('click', () => {
      const name = sheet.querySelector('#edName').value.trim();
      if (!name) { app.toast('Wpisz nazwę produktu.'); return; }
      const patch = {
        name,
        priority: chosenPriority,
        qty: qtyIn.value.trim(),
        note: sheet.querySelector('#edNote').value.trim(),
        category: sheet.querySelector('#edCat').value,
        link: sheet.querySelector('#edLink').value.trim()
      };
      if (mode === 'backlog') {
        const stEl = sheet.querySelector('#edStore');
        patch.suggestedStoreId = stEl ? (stEl.value || null) : item.suggestedStoreId;
        store.updateBacklogItem(item.id, patch);
      } else {
        store.updateListItem(listId, item.id, patch);
        if (patch.category && patch.category !== 'uncategorized') {
          store.assignItemCategory(listId, item.id, patch.category);
        }
      }
      app.closeModal();
      app.toast('✅ Zaktualizowano produkt');
    });

    sheet.querySelector('#edDeleteBtn').addEventListener('click', () => {
      if (mode === 'backlog') store.removeBacklogItem(item.id);
      else store.removeListItem(listId, item.id);
      app.closeModal();
      app.toast('🗑️ Usunięto z listy');
    });
  });
}

// Modal wykrycia duplikatu
export function openDuplicateGuardModal(app, { name, duplicates, onAddAnyway }) {
  const html = `
    <div class="modal-head">
      <div>
        <div class="eyebrow">🛡️ DETEKTOR DUPLIKATÓW</div>
        <h2>„${esc(name)}” już tu jest!</h2>
      </div>
      <button class="icon-btn icon-btn-sm" data-modal-close>✕</button>
    </div>
    <p class="muted small" style="margin-bottom:10px">
      Koniec z podwójnymi zakupami jak na Messengerze 😉 Ten produkt jest już dopisany:
    </p>
    ${duplicates.map(d => {
      const author = store.getMember(d.item.addedBy);
      return `
        <div class="card-soft" style="margin-bottom:8px">
          <div class="card-row">
            <strong>${esc(d.item.name)}</strong>
            <span class="store-tag">${esc(d.locationLabel)}</span>
          </div>
          <div class="small muted" style="margin-top:4px">
            Ilość: <strong>${esc(d.item.qty || 'nie podano')}</strong>
            ${d.item.note ? ` • ${esc(d.item.note)}` : ''}
            • dodał(a): <strong>${esc(author?.name || '')}</strong>
          </div>
        </div>
      `;
    }).join('')}
    <div class="btn-row" style="margin-top:12px">
      <button class="btn btn-secondary" data-modal-close>Zostaw jak jest</button>
      <button class="btn btn-primary" id="dupAddAnyway">Dodaj mimo to</button>
    </div>
  `;

  app.openModal(html, (sheet) => {
    sheet.querySelector('#dupAddAnyway').addEventListener('click', () => {
      app.closeModal();
      onAddAnyway();
    });
  });
}
