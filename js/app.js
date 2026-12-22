// Główny kontroler aplikacji Szopka (PWA dla iPhone 15 Pro Max + iPhone 12 + Link dla Agi)

import { store } from './store.js';
import { sound } from './audio.js';
import { cloudSync } from './cloudSync.js';
import { renderListsView } from './views/listsView.js';
import { renderBacklogView } from './views/backlogView.js';
import { renderHistoryView } from './views/historyView.js';
import { renderCatalogView } from './views/catalogView.js';
import { renderReportsView, openSettingsModal } from './views/reportsView.js';
import { renderGuestView } from './views/guestView.js';
import { renderPickForStoreView, renderBrushPlannerView } from './views/experimentViews.js';

class SzopkaApp {
  constructor() {
    this.currentTab = 'lists';
    this.guestMemberId = null;
    this.toastTimer = null;
    this.pollInterval = null;

    this.uiState = {
      lists: { openListId: null, boughtCollapsed: false },
      backlog: { filter: 'all', draftText: '', draftQty: '', draftPriority: 'none', openPrioItemId: null, planMode: false, planner: null },
      expPick: { targetListId: null, storeId: null, plannedDate: '', assignedTo: store.prefs.activeMemberId || 'robert', selectedIds: new Set() },
      expBrush: { activeStoreId: null, paintMap: {}, tripTitle: '', plannedDate: '', assignedTo: store.prefs.activeMemberId || 'robert', showTripOpts: false },
      history: { storeFilter: 'all', expandedId: null },
      catalog: { subTab: 'products', category: 'all', query: '' }
    };

    this.viewEl = document.getElementById('appView');
    this.modalOverlayEl = document.getElementById('modalOverlay');
    this.toastEl = document.getElementById('toastBox');

    this.handleHashInvite();
    this.applyDevicePrefs();
    this.bindNav();
    this.bindModalClose();

    store.subscribe(() => {
      this.applyDevicePrefs();
      this.updateTabBadges();
      this.render();
    });

    cloudSync.subscribeStatus(() => {
      // Odśwież kropkę statusu synchronizacji w nagłówku (bez przerywania pisania w inputach)
      const activeTag = document.activeElement?.tagName;
      if (activeTag !== 'INPUT' && activeTag !== 'TEXTAREA') {
        this.render();
      }
    });

    this.registerServiceWorker();
    this.updateTabBadges();
    this.render();

    // Odzyskiwanie z lokalnego sejfu + start synchronizacji
    store.initVaultRecovery().then(res => {
      if (res?.recovered) this.toast('🛡️ Odzyskano dane Szopki z lokalnego sejfu!');
    }).catch(() => {});

    this.startAutoSync();
  }

  handleHashInvite() {
    const { applied, guest, who } = cloudSync.consumeInviteFromHash();
    if (who && !guest) {
      store.updatePrefs({ activeMemberId: who });
    }
    if (guest) {
      this.guestMemberId = guest;
      document.body.classList.add('guest-mode');
    }
    if (applied) {
      setTimeout(() => {
        const name = guest ? (store.getMember(guest)?.name || guest) : store.getActiveMember().name;
        this.toast(`☁️ Połączono z rodzinną Szopką! Witaj, ${name}!`, 4000);
        store.syncWithCloud({ pushLocal: false, reason: 'invite-join' }).catch(() => {});
      }, 300);
    }
  }

  enterGuestMode(memberId = 'aga') {
    this.guestMemberId = memberId;
    document.body.classList.add('guest-mode');
    window.scrollTo({ top: 0, behavior: 'instant' });
    this.render();
  }

  applyDevicePrefs() {
    const { theme, fontScale, soundEnabled } = store.prefs;
    const root = document.documentElement;
    root.classList.toggle('theme-dark', theme === 'dark');
    root.classList.remove('font-md', 'font-lg', 'font-xl');
    root.classList.add('font-' + (fontScale || 'lg'));
    sound.enabled = soundEnabled !== false;

    const metaTheme = document.getElementById('themeColorMeta');
    if (metaTheme) metaTheme.setAttribute('content', theme === 'dark' ? '#0D121B' : '#F7F5F0');
  }

  bindNav() {
    document.querySelectorAll('.tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        this.navigate(btn.dataset.tab);
      });
    });
  }

  navigate(tab) {
    this.currentTab = tab;
    if (tab !== 'lists') {
      sound.setWakeLock(false);
    }
    document.querySelectorAll('.tab-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.tab === tab);
    });
    window.scrollTo({ top: 0, behavior: 'instant' });
    this.render();
  }

  updateTabBadges() {
    const activeListsCount = store.getActiveLists().length;
    const backlogCount = store.getBacklogItems().length;

    const bLists = document.getElementById('badgeLists');
    const bBacklog = document.getElementById('badgeBacklog');
    if (bLists) {
      bLists.hidden = activeListsCount === 0;
      bLists.textContent = activeListsCount > 99 ? '99+' : String(activeListsCount);
    }
    if (bBacklog) {
      bBacklog.hidden = backlogCount === 0;
      bBacklog.textContent = backlogCount > 99 ? '99+' : String(backlogCount);
    }
  }

  render() {
    this.viewEl.onclick = null;
    if (this.guestMemberId) {
      renderGuestView(this.viewEl, this, this.guestMemberId);
      return;
    }

    if (this.currentTab === 'lists') renderListsView(this.viewEl, this);
    else if (this.currentTab === 'backlog') renderBacklogView(this.viewEl, this);
    else if (this.currentTab === 'exp_pick') renderPickForStoreView(this.viewEl, this);
    else if (this.currentTab === 'exp_brush') renderBrushPlannerView(this.viewEl, this);
    else if (this.currentTab === 'history') renderHistoryView(this.viewEl, this);
    else if (this.currentTab === 'catalog') renderCatalogView(this.viewEl, this);
    else if (this.currentTab === 'reports') renderReportsView(this.viewEl, this);
  }

  handleGlobalClick(e) {
    if (e.target.closest('[data-action="open-settings"]')) {
      openSettingsModal(this);
      return true;
    }
    if (e.target.closest('[data-action="quick-sync-or-profile"]')) {
      if (cloudSync.isConfigured()) {
        store.syncWithCloud({ pushLocal: true, reason: 'header-tap' })
          .then(() => this.toast('☁️ Zsynchronizowano z chmurą!'))
          .catch(err => this.toast('⚠️ ' + err.message));
      } else {
        openSettingsModal(this);
      }
      return true;
    }
    return false;
  }

  // =========================================================================
  // BOTTOM SHEET MODAL & TOAST
  // =========================================================================
  bindModalClose() {
    this.modalOverlayEl.addEventListener('click', (e) => {
      if (e.target === this.modalOverlayEl || e.target.closest('[data-modal-close]')) {
        this.closeModal();
      }
    });
  }

  openModal(innerHtml, onMount = null) {
    this.modalOverlayEl.innerHTML = `<div class="modal-sheet"><div class="modal-handle"></div>${innerHtml}</div>`;
    this.modalOverlayEl.classList.add('open');
    const sheet = this.modalOverlayEl.querySelector('.modal-sheet');
    if (typeof onMount === 'function') onMount(sheet);
  }

  closeModal() {
    this.modalOverlayEl.classList.remove('open');
    this.modalOverlayEl.innerHTML = '';
  }

  toast(msg, durationMs = 2600) {
    this.toastEl.textContent = msg;
    this.toastEl.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.toastEl.classList.remove('show');
    }, durationMs);
  }

  // =========================================================================
  // AUTO-SYNC (co 15s gdy aplikacja jest otwarta + natychmiast po powrocie!)
  // =========================================================================
  startAutoSync() {
    if (cloudSync.isConfigured()) {
      store.syncWithCloud({ pushLocal: false, reason: 'startup' }).catch(() => {});
    }

    this.pollInterval = setInterval(() => {
      if (document.visibilityState === 'visible' && cloudSync.isConfigured() && navigator.onLine) {
        store.syncWithCloud({ pushLocal: false, reason: 'poll' }).catch(() => {});
      }
    }, 15000);

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && cloudSync.isConfigured() && navigator.onLine) {
        store.syncWithCloud({ pushLocal: false, reason: 'resume' }).catch(() => {});
      }
    });

    window.addEventListener('online', () => {
      if (cloudSync.isConfigured()) {
        store.syncWithCloud({ pushLocal: true, reason: 'back-online' })
          .then(() => this.toast('☁️ Zasięg wrócił — zsynchronizowano zmiany!'))
          .catch(() => {});
      }
    });
  }

  registerServiceWorker() {
    if ('serviceWorker' in navigator) {
      let refreshing = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (refreshing) return;
        refreshing = true;
        window.location.reload();
      });
      navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
        .then(reg => {
          document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') {
              reg.update().catch(() => {});
            }
          });
        })
        .catch(() => {});
    }
  }
}

window.szopkaApp = new SzopkaApp();
