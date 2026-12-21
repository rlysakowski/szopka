// Lekki 1-ekranowy widok gościa dla Agi (#guest=aga) — bez instalowania aplikacji i bez logowania!

import { store } from '../store.js';
import { sound } from '../audio.js';
import { cloudSync } from '../cloudSync.js';
import { QUICK_QTY_PILLS, PRIORITIES, getCategoryById } from '../data/stores.js';
import { searchCatalog } from '../smartEngine.js';
import { esc } from '../ui.js';

export function renderGuestView(container, app, memberId = 'aga') {
  const guestMember = store.getMember(memberId) || { id: 'aga', name: 'Aga', emoji: '👧' };
  const stores = store.getActiveStores();
  const requests = store.getMemberRequestsStatus(guestMember.id);
  const sync = cloudSync.getStatus();

  container.innerHTML = `
    <div class="guest-hero">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
        <span style="font-size:0.78rem;font-weight:800;letter-spacing:0.06em;text-transform:uppercase;opacity:0.9">✨ SZOPKA • LISTA ŻYCZEŃ</span>
        <button class="btn btn-xs" style="background:rgba(255,255,255,0.2);color:#fff" id="guestRefreshBtn">
          ${sync.syncing ? '🔄 ...' : '🔄 Odśwież'}
        </button>
      </div>
      <h1 style="margin-top:6px;color:#fff">Hej ${esc(guestMember.name)}! ${guestMember.emoji}</h1>
      <p>Czego Ci trzeba ze sklepu? Wpisz poniżej — od razu wpadnie na wspólną listę rodziców!</p>
    </div>

    <div class="card">
      <div class="field">
        <label class="field-label">Co potrzebujesz?</label>
        <input class="input" id="gName" placeholder="np. Płatki kukurydziane, szampon, sok..." autocomplete="off" />
        <div id="gAutocomplete" class="autocomplete-list" style="display:none"></div>
      </div>

      <div class="field">
        <label class="field-label">Ile / opis (żeby rodzice wiedzieli dokładnie co kupić!)</label>
        <input class="input" id="gQtyNote" placeholder="np. 1 op. te w niebieskim pudełku" />
        <div class="pills-scroll" style="margin-top:7px">
          ${QUICK_QTY_PILLS.slice(0, 7).map(q => `<button type="button" class="pill pill-sm" data-g-qty="${esc(q)}">${esc(q)}</button>`).join('')}
        </div>
      </div>

      <div class="field">
        <label class="field-label">Jak pilne to jest? (opcjonalnie)</label>
        <div class="pills-row">
          ${PRIORITIES.filter(p => p.id !== 'none').map(p => `
            <button type="button" class="pill pill-sm" data-g-prio="${esc(p.id)}">${p.emoji} ${esc(p.label)}</button>
          `).join('')}
        </div>
      </div>

      <div class="field">
        <label class="field-label">Gdzie to najlepiej kupić? (opcjonalnie)</label>
        <div class="pills-scroll">
          <button type="button" class="pill pill-sm active" data-g-store="">Obojętnie</button>
          ${stores.map(s => `<button type="button" class="pill pill-sm" data-g-store="${esc(s.id)}">${s.emoji} ${esc(s.name)}</button>`).join('')}
        </div>
      </div>

      <button class="btn btn-primary btn-lg btn-block" id="gSubmitBtn">
        🚀 Wrzuć na listę rodziców!
      </button>
      ${!sync.configured ? `
        <p class="xs muted" style="text-align:center;margin-top:8px">
          ⚠️ Tryb podglądu lokalnego — żeby prośby trafiały na telefony Roberta i Ewy, otwórz link zaproszeniowy po skonfigurowaniu synchronizacji GitHub.
        </p>
      ` : ''}
    </div>

    <div class="section-head">
      <span class="section-title">Twoje ostatnie prośby (${requests.length})</span>
    </div>

    ${requests.length === 0 ? `
      <div class="empty-state">
        <div class="empty-ico">🛍️</div>
        <h3>Nic jeszcze nie dorzuciłaś</h3>
        <p class="muted small" style="margin-top:4px">Gdy coś wpiszesz powyżej, tutaj zobaczysz status: czy czeka, czy jest już w sklepie, czy kupione!</p>
      </div>
    ` : requests.map(r => `
      <div class="item-row">
        <div class="item-body">
          <div class="item-top">
            <span class="item-name">${esc(r.name)}</span>
            ${r.qty ? `<span class="qty-tag">${esc(r.qty)}</span>` : ''}
          </div>
          ${r.note ? `<div class="item-note">📝 ${esc(r.note)}</div>` : ''}
          <div class="item-meta">
            <span class="store-tag" style="${r.status === 'done' || r.status === 'bought' ? 'background:var(--emerald-soft);color:var(--emerald);border-color:transparent' : ''}">
              ${esc(r.statusLabel)}
            </span>
          </div>
        </div>
      </div>
    `).join('')}

    <div style="text-align:center;margin-top:18px">
      <button class="btn btn-ghost btn-xs" id="exitGuestModeBtn">Przełącz na pełną aplikację Szopka</button>
    </div>
  `;

  let selectedStoreId = null;
  let selectedPriority = 'none';
  let pickedCatalogId = null;
  let pickedCategory = null;

  const nameIn = container.querySelector('#gName');
  const qtyNoteIn = container.querySelector('#gQtyNote');
  const acBox = container.querySelector('#gAutocomplete');

  nameIn.addEventListener('input', () => {
    pickedCatalogId = null;
    pickedCategory = null;
    const val = nameIn.value.trim();
    if (val.length < 2) { acBox.style.display = 'none'; acBox.innerHTML = ''; return; }
    const hits = searchCatalog(val, store.getActiveCatalog(), 4);
    if (!hits.length) { acBox.style.display = 'none'; acBox.innerHTML = ''; return; }
    acBox.style.display = 'flex';
    acBox.innerHTML = hits.map(c => {
      const cat = getCategoryById(c.category);
      return `<button type="button" class="autocomplete-item" data-g-cat="${esc(c.id)}"><span>${cat.emoji} <strong>${esc(c.name)}</strong></span><span class="xs muted">Wybierz</span></button>`;
    }).join('');
  });

  acBox.addEventListener('click', (e) => {
    const b = e.target.closest('[data-g-cat]');
    if (!b) return;
    const c = store.getCatalogItem(b.dataset.gCat);
    if (!c) return;
    pickedCatalogId = c.id;
    pickedCategory = c.category;
    nameIn.value = c.name;
    if (!qtyNoteIn.value && c.defaultUnit) qtyNoteIn.value = c.defaultUnit;
    acBox.style.display = 'none';
  });

  container.onclick = (e) => {
    const qb = e.target.closest('[data-g-qty]');
    if (qb) {
      qtyNoteIn.value = qb.dataset.gQty;
      return;
    }
    const pb = e.target.closest('[data-g-prio]');
    if (pb) {
      const p = pb.dataset.gPrio;
      selectedPriority = selectedPriority === p ? 'none' : p;
      container.querySelectorAll('[data-g-prio]').forEach(x => x.classList.toggle('active', x.dataset.gPrio === selectedPriority));
      return;
    }
    const sb = e.target.closest('[data-g-store]');
    if (sb) {
      selectedStoreId = sb.dataset.gStore || null;
      container.querySelectorAll('[data-g-store]').forEach(x => x.classList.toggle('active', x === sb));
      return;
    }
    if (e.target.closest('#guestRefreshBtn')) {
      if (cloudSync.isConfigured()) {
        store.syncWithCloud({ pushLocal: false, reason: 'guest-refresh' })
          .then(() => app.toast('☁️ Odświeżono statusy!'))
          .catch(err => app.toast('⚠️ ' + err.message));
      } else {
        app.toast('Brak połączenia z chmurą');
      }
      return;
    }
    if (e.target.closest('#gSubmitBtn')) {
      const rawName = nameIn.value.trim();
      if (!rawName) { app.toast('Wpisz najpierw czego potrzebujesz 😊'); nameIn.focus(); return; }
      const parsed = store.parseLine(rawName);
      const extraDesc = qtyNoteIn.value.trim();
      store.addToBacklog({
        name: pickedCatalogId ? rawName : (parsed?.name || rawName),
        catalogId: pickedCatalogId || parsed?.catalogId || null,
        category: pickedCategory || parsed?.category || 'pantry',
        qty: parsed?.qty || (extraDesc.length <= 16 ? extraDesc : ''),
        note: extraDesc.length > 16 ? extraDesc : (parsed?.note || ''),
        suggestedStoreId: selectedStoreId || parsed?.suggestedStoreId || null,
        priority: selectedPriority,
        addedBy: guestMember.id,
        saveToCatalog: false
      });
      sound.playFinish();
      app.toast(`✨ Wysłane! Rodzice już widzą „${rawName}”`);
      return;
    }
    if (e.target.closest('#exitGuestModeBtn')) {
      app.guestMemberId = null;
      document.body.classList.remove('guest-mode');
      try { window.history.replaceState(null, '', window.location.pathname); } catch {}
      app.render();
    }
  };
}
