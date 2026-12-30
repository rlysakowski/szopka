// Centralny Store aplikacji Szopka (Stan współdzielony + Preferencje lokalne urządzenia)

import { DEFAULT_MEMBERS, DEFAULT_STORES, CATEGORIES, QUICK_QTY_PILLS, getDefaultCompareMode } from './data/stores.js';
import { DEFAULT_CATALOG, createInitialBacklog } from './data/catalog.js';
import { vault } from './vault.js';
import { cloudSync } from './cloudSync.js';
import { parseNaturalProductLine, predictBestStoreId, normalizePl, computeItemUrgencyScore } from './smartEngine.js';
import { buildReceiptMatchReport, computeNormalizedUnitPrice } from './receiptEngine.js';

export const APP_VERSION = '2.2.0';
const STATE_KEY = 'szopka_shared_state_v1';
const PREFS_KEY = 'szopka_device_prefs_v1';

function uid(prefix = 'id') {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function createInitialSharedState() {
  const now = Date.now();
  return {
    schemaVersion: 4,
    migrations: { v2_feedback_update: true, v3_field_fixes: true, v4_v2_upgrade: true },
    members: DEFAULT_MEMBERS.map(m => ({ ...m, updatedAt: now })),
    stores: DEFAULT_STORES.map(s => ({ ...s, updatedAt: now, deletedAt: null })),
    customCategories: [],
    catalog: structuredClone(DEFAULT_CATALOG).map(c => ({
      ...c,
      compareMode: c.compareMode || getDefaultCompareMode(c.category, c.name),
      receiptAliases: c.receiptAliases || []
    })),
    backlog: createInitialBacklog(),
    trips: [],
    lists: [],
    history: [],
    priceHistory: [],
    lastModifiedAt: now
  };
}

function createDefaultDevicePrefs() {
  return {
    activeMemberId: 'robert',
    theme: 'light',          // 'light' | 'dark'
    fontScale: 'lg',         // 'md' | 'lg' | 'xl'
    humorMode: 'fun',        // 'fun' | 'calm'
    soundEnabled: true,
    keepScreenAwake: true,
    listsFilter: 'all',      // 'all' | 'mine' | 'together'
    groupByCategory: true,
    welcomeDismissed: false
  };
}

class SzopkaStore {
  constructor() {
    this.listeners = new Set();
    this.prefs = this.loadPrefs();
    this.state = this.loadState();
    this.syncDebounce = null;
  }

  // =========================================================================
  // PREFERENCJE LOKALNE (niezależne na iPhone 15 Pro Max i iPhone 12!)
  // =========================================================================
  loadPrefs() {
    try {
      const raw = localStorage.getItem(PREFS_KEY);
      return raw ? { ...createDefaultDevicePrefs(), ...JSON.parse(raw) } : createDefaultDevicePrefs();
    } catch {
      return createDefaultDevicePrefs();
    }
  }

  updatePrefs(patch) {
    this.prefs = { ...this.prefs, ...patch };
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(this.prefs));
    } catch {}
    this.notify();
  }

  // =========================================================================
  // STAN WSPÓŁDZIELONY + SEJF + AUTO-SYNC
  // =========================================================================
  hydrateState(parsed) {
    const base = createInitialSharedState();
    const merged = {
      ...base,
      ...parsed,
      migrations: { ...(parsed.migrations || {}) },
      members: Array.isArray(parsed.members) && parsed.members.length ? parsed.members : base.members,
      stores: Array.isArray(parsed.stores) && parsed.stores.length ? parsed.stores : base.stores,
      customCategories: Array.isArray(parsed.customCategories) ? parsed.customCategories : [],
      catalog: Array.isArray(parsed.catalog) && parsed.catalog.length ? parsed.catalog : base.catalog,
      backlog: Array.isArray(parsed.backlog) ? parsed.backlog : base.backlog,
      trips: Array.isArray(parsed.trips) ? parsed.trips : [],
      lists: Array.isArray(parsed.lists) ? parsed.lists : [],
      history: Array.isArray(parsed.history) ? parsed.history : [],
      priceHistory: Array.isArray(parsed.priceHistory) ? parsed.priceHistory : []
    };

    // Upewnij się, że domyślne sklepy i produkty istnieją
    const existingStoreIds = new Set(merged.stores.map(s => s.id));
    base.stores.forEach(s => { if (!existingStoreIds.has(s.id)) merged.stores.push(s); });
    const existingCatIds = new Set(merged.catalog.map(c => c.id));
    base.catalog.forEach(c => { if (!existingCatIds.has(c.id)) merged.catalog.push(c); });

    // Jednorazowa migracja v2 (uwagi Roberta):
    // - wyczyszczenie zgadywanych sklepów (zostają tylko jawne: Bagietka->Piętka, Makrela->Lewiatan, Papier->Pepco)
    // - usunięcie Chleba z bazy domyślnej (Ewa piecze w domu!)
    // - elastyczne presety jednostek (Grzyby suszone w g/dag, Jajka w dziesiątkach 10/20/30 itd.)
    if (!merged.migrations.v2_feedback_update) {
      const now = Date.now();
      const defCatMap = new Map(DEFAULT_CATALOG.map(c => [c.id, c]));

      // Usuń domyślny Chleb
      merged.catalog = merged.catalog.filter(c => c.id !== 'cat-chleb');

      // Zaktualizuj presety jednostek i wyczyść zgadywane sklepy w domyślnych produktach
      merged.catalog.forEach(c => {
        const def = defCatMap.get(c.id);
        if (def) {
          c.defaultStoreId = def.defaultStoreId; // null oprócz jawnych (Bagietka, Makrela, Papier)
          c.unitPresets = def.unitPresets;
          if (c.id === 'cat-grzyby') {
            c.name = def.name;
            c.defaultUnit = def.defaultUnit;
          }
          if (c.id === 'cat-jajka') {
            c.defaultUnit = def.defaultUnit;
          }
          c.updatedAt = now;
        }
      });

      // Wyczyść zgadywane sklepy ze startowych pozycji „Do kupienia” (poza Papier -> Pepco)
      merged.backlog.forEach(item => {
        if (!item.priority) item.priority = 'none';
        if (String(item.id || '').startsWith('bl-init-')) {
          if (item.catalogId === 'cat-papier-prezenty') {
            item.suggestedStoreId = 'store-pepco';
          } else {
            item.suggestedStoreId = null;
          }
          if (item.catalogId === 'cat-grzyby' && item.name === 'Grzyby') {
            item.name = 'Grzyby suszone';
          }
          item.updatedAt = now;
        }
      });

      // Wyczyść preferredCategories w sklepach, żeby nie zgadywać automatycznie
      merged.stores.forEach(s => { s.preferredCategories = []; });

      merged.migrations.v2_feedback_update = true;
      merged.schemaVersion = 2;
      try { localStorage.setItem(STATE_KEY, JSON.stringify(merged)); } catch {}
    }

    // Migracja v3 (uwagi po pierwszych zakupach na Placu Imbramowskim):
    // - wyczyszczenie mylących zbiorczych aliasów (chrzan w ketchupie, sól w sosie sojowym)
    // - aktualizacja Prezentu dla Laury na kategorię 'one_off' (Jednorazowy)
    if (!merged.migrations.v3_field_fixes) {
      const now = Date.now();
      const ketch = merged.catalog.find(c => c.id === 'cat-ketchup');
      if (ketch && Array.isArray(ketch.aliases)) {
        ketch.aliases = ketch.aliases.filter(a => a !== 'chrzan');
        ketch.updatedAt = now;
      }
      const soy = merged.catalog.find(c => c.id === 'cat-sos-sojowy');
      if (soy) {
        soy.name = 'Sos sojowy';
        soy.aliases = [];
        soy.updatedAt = now;
      }
      merged.backlog.forEach(item => {
        if (item.id === 'bl-init-1' && item.category === 'gifts') {
          item.category = 'one_off';
          item.isOneOff = true;
          item.updatedAt = now;
        }
      });
      merged.migrations.v3_field_fixes = true;
      merged.schemaVersion = 3;
      try { localStorage.setItem(STATE_KEY, JSON.stringify(merged)); } catch {}
    }

    // Migracja v4 (Szopka v2 — po zakupach w Auchan):
    // - usunięcie kategorii 'one_off' z alejek (przeniesienie na 'gifts' z zachowaniem isOneOff)
    // - ustawienie domyślnych compareMode na produktach w bazie
    // - wyczyszczenie ewentualnych pustych aktywnych list (0 produktów)
    if (!merged.migrations.v4_v2_upgrade) {
      const now = Date.now();
      merged.catalog.forEach(c => {
        if (c.category === 'one_off') c.category = 'gifts';
        if (!c.compareMode) c.compareMode = getDefaultCompareMode(c.category, c.name);
        if (!Array.isArray(c.receiptAliases)) c.receiptAliases = [];
      });
      merged.backlog.forEach(i => {
        if (i.category === 'one_off') { i.category = 'gifts'; i.isOneOff = true; }
      });
      merged.lists.forEach(l => {
        if (!l.deletedAt && l.status === 'active') {
          (l.items || []).forEach(it => {
            if (it.category === 'one_off') { it.category = 'gifts'; it.isOneOff = true; }
          });
          const activeCnt = (l.items || []).filter(i => !i.deletedAt).length;
          if (activeCnt === 0) {
            l.deletedAt = now;
            l.updatedAt = now;
          }
        }
      });
      merged.migrations.v4_v2_upgrade = true;
      merged.schemaVersion = 4;
      try { localStorage.setItem(STATE_KEY, JSON.stringify(merged)); } catch {}
    }

    return merged;
  }

  loadState() {
    try {
      const raw = localStorage.getItem(STATE_KEY);
      if (raw) return this.hydrateState(JSON.parse(raw));
      const shadow = vault.readShadowSync();
      if (shadow && Array.isArray(shadow.stores)) return this.hydrateState(shadow);
      return createInitialSharedState();
    } catch {
      return createInitialSharedState();
    }
  }

  async initVaultRecovery() {
    await vault.requestPersistentStorage();
    const idb = await vault.readLatestFromIdb();
    const curCount = (this.state.history?.length || 0) + (this.state.lists?.length || 0);
    const idbCount = (idb?.history?.length || 0) + (idb?.lists?.length || 0);
    if (idb && curCount === 0 && idbCount > 0) {
      this.state = this.hydrateState(idb);
      this.save({ skipCloud: true });
      return { recovered: true };
    }
    await vault.mirrorSave(this.state);
    return { recovered: false };
  }

  save({ skipCloud = false, reason = 'edit' } = {}) {
    this.state.lastModifiedAt = Date.now();
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify(this.state));
    } catch (e) {
      console.warn('localStorage error:', e);
    }
    vault.mirrorSave(this.state);
    this.notify();

    if (!skipCloud && cloudSync.isConfigured()) {
      clearTimeout(this.syncDebounce);
      this.syncDebounce = setTimeout(() => {
        this.syncWithCloud({ pushLocal: true, reason }).catch(() => {});
      }, 900);
    }
  }

  applyMergedFromCloud(merged) {
    this.state = this.hydrateState(merged);
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify(this.state));
    } catch {}
    vault.mirrorSave(this.state);
    this.notify();
  }

  async syncWithCloud({ pushLocal = true, reason = 'sync' } = {}) {
    return cloudSync.syncNow(
      () => this.state,
      (merged) => this.applyMergedFromCloud(merged),
      { pushLocal, reason }
    );
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  notify() {
    this.listeners.forEach(fn => {
      try { fn(this.state, this.prefs); } catch (e) { console.error(e); }
    });
  }

  // =========================================================================
  // DOMOWNICY (Robert, Ewa, Aga)
  // =========================================================================
  getMembers() {
    return this.state.members;
  }

  getMember(id) {
    return this.state.members.find(m => m.id === id) || this.state.members[0];
  }

  getActiveMember() {
    return this.getMember(this.prefs.activeMemberId);
  }

  updateMemberName(id, newName) {
    const m = this.state.members.find(x => x.id === id);
    if (!m || !newName.trim()) return;
    m.name = newName.trim();
    m.short = m.name.charAt(0).toUpperCase();
    m.updatedAt = Date.now();
    this.save({ reason: 'member-rename' });
  }

  // =========================================================================
  // KATEGORIE (ALEJKI) — wbudowane + własne (+ Nowa!)
  // =========================================================================
  getAllCategories() {
    const custom = (this.state.customCategories || []).filter(c => !c.deletedAt);
    return [...CATEGORIES, ...custom].sort((a, b) => (a.order || 99) - (b.order || 99));
  }

  addCustomCategory({ name, emoji = '🏷️' }) {
    const clean = String(name || '').trim();
    if (!clean) return null;
    const norm = normalizePl(clean);
    const existing = this.getAllCategories().find(c => normalizePl(c.name) === norm);
    if (existing) return existing;

    const now = Date.now();
    const cat = {
      id: uid('catgrp'),
      name: clean,
      emoji: emoji || '🏷️',
      order: 20 + (this.state.customCategories?.length || 0),
      color: '#D97706',
      createdAt: now,
      updatedAt: now,
      deletedAt: null
    };
    if (!Array.isArray(this.state.customCategories)) this.state.customCategories = [];
    this.state.customCategories.push(cat);
    this.save({ reason: 'category-add' });
    return cat;
  }

  // =========================================================================
  // SKLEPY I KATALOG PRODUKTÓW
  // =========================================================================
  getActiveStores() {
    return this.state.stores
      .filter(s => !s.deletedAt)
      .sort((a, b) => (a.order || 99) - (b.order || 99));
  }

  getStore(id) {
    return this.state.stores.find(s => s.id === id) || null;
  }

  saveStore(data) {
    const now = Date.now();
    if (data.id) {
      const idx = this.state.stores.findIndex(s => s.id === data.id);
      if (idx !== -1) {
        this.state.stores[idx] = { ...this.state.stores[idx], ...data, updatedAt: now };
        this.save({ reason: 'store-edit' });
        return this.state.stores[idx];
      }
    }
    const newStore = {
      id: uid('store'),
      name: data.name.trim(),
      emoji: data.emoji || '🏪',
      color: data.color || '#D97706',
      hint: data.hint || '',
      preferredCategories: data.preferredCategories || [],
      isOnline: Boolean(data.isOnline),
      order: this.state.stores.length + 1,
      createdAt: now,
      updatedAt: now,
      deletedAt: null
    };
    this.state.stores.push(newStore);
    this.save({ reason: 'store-add' });
    return newStore;
  }

  deleteStore(id) {
    const st = this.getStore(id);
    if (!st) return;
    st.deletedAt = Date.now();
    st.updatedAt = Date.now();
    this.save({ reason: 'store-delete' });
  }

  getActiveCatalog() {
    return this.state.catalog.filter(c => !c.deletedAt);
  }

  getCatalogItem(id) {
    return this.state.catalog.find(c => c.id === id && !c.deletedAt) || null;
  }

  saveCatalogItem(data) {
    const now = Date.now();
    if (data.id) {
      const idx = this.state.catalog.findIndex(c => c.id === data.id);
      if (idx !== -1) {
        this.state.catalog[idx] = { ...this.state.catalog[idx], ...data, updatedAt: now };
        this.save({ reason: 'catalog-edit' });
        return this.state.catalog[idx];
      }
    }
    // Sprawdź czy już istnieje o tej samej nazwie
    const norm = normalizePl(data.name);
    const existing = this.state.catalog.find(c => !c.deletedAt && normalizePl(c.name) === norm);
    if (existing) {
      Object.assign(existing, {
        category: data.category || existing.category,
        defaultUnit: data.defaultUnit ?? existing.defaultUnit,
        defaultStoreId: data.defaultStoreId ?? existing.defaultStoreId,
        unitPresets: data.unitPresets !== undefined ? data.unitPresets : existing.unitPresets,
        updatedAt: now
      });
      this.save({ reason: 'catalog-update' });
      return existing;
    }

    const entry = {
      id: uid('cat'),
      name: data.name.trim(),
      category: (data.category && data.category !== 'uncategorized') ? data.category : 'uncategorized',
      defaultUnit: (data.defaultUnit || '').trim(),
      defaultStoreId: data.defaultStoreId || null,
      unitPresets: Array.isArray(data.unitPresets) && data.unitPresets.length ? data.unitPresets : null,
      compareMode: data.compareMode || getDefaultCompareMode(data.category, data.name),
      aliases: Array.isArray(data.aliases) ? data.aliases : [],
      receiptAliases: Array.isArray(data.receiptAliases) ? data.receiptAliases : [],
      recentlyAdded: Boolean(data.recentlyAdded),
      createdAt: now,
      updatedAt: now,
      deletedAt: null
    };
    this.state.catalog.unshift(entry);
    this.save({ reason: 'catalog-add' });
    return entry;
  }

  markCatalogItemReviewed(id) {
    const c = this.getCatalogItem(id);
    if (!c) return;
    c.recentlyAdded = false;
    c.updatedAt = Date.now();
    this.save({ reason: 'catalog-review' });
  }

  getUnitPresetsForItem(item) {
    if (item && item.catalogId) {
      const cat = this.getCatalogItem(item.catalogId);
      if (cat && Array.isArray(cat.unitPresets) && cat.unitPresets.length) {
        return cat.unitPresets;
      }
    }
    if (item && item.name) {
      const norm = normalizePl(item.name);
      const cat = this.getActiveCatalog().find(c => normalizePl(c.name) === norm);
      if (cat && Array.isArray(cat.unitPresets) && cat.unitPresets.length) {
        return cat.unitPresets;
      }
    }
    return QUICK_QTY_PILLS;
  }

  deleteCatalogItem(id) {
    const c = this.state.catalog.find(x => x.id === id);
    if (!c) return;
    c.deletedAt = Date.now();
    c.updatedAt = Date.now();
    this.save({ reason: 'catalog-delete' });
  }

  // =========================================================================
  // DO KUPIENIA (dawniej Backlog — z priorytetami i podbijaniem starszych!)
  // =========================================================================
  getBacklogItems() {
    return this.state.backlog
      .filter(i => !i.deletedAt)
      .sort((a, b) => {
        const diff = computeItemUrgencyScore(b) - computeItemUrgencyScore(a);
        if (diff !== 0) return diff;
        return (b.createdAt || 0) - (a.createdAt || 0);
      });
  }

  addToBacklog({
    name,
    catalogId = null,
    category = 'pantry',
    qty = '',
    note = '',
    suggestedStoreId = null,
    priority = 'none',
    addedBy = null,
    isOneOff = false,
    saveToCatalog = false,
    link = ''
  }) {
    const cleanName = String(name || '').trim();
    if (!cleanName) return null;
    const now = Date.now();

    const isOneOffFlag = Boolean(isOneOff || category === 'one_off');
    let resolvedCatalogId = catalogId;
    if (!resolvedCatalogId && saveToCatalog && !isOneOffFlag) {
      const created = this.saveCatalogItem({
        name: cleanName,
        category,
        defaultUnit: qty,
        defaultStoreId: suggestedStoreId,
        recentlyAdded: true
      });
      resolvedCatalogId = created?.id || null;
    } else if (resolvedCatalogId && qty) {
      const catItem = this.getCatalogItem(resolvedCatalogId);
      if (catItem && !catItem.defaultUnit) {
        catItem.defaultUnit = qty;
        catItem.updatedAt = now;
      }
    }

    const item = {
      id: uid('bl'),
      catalogId: resolvedCatalogId,
      name: cleanName,
      category: category || 'pantry',
      qty: String(qty || '').trim(),
      note: String(note || '').trim(),
      link: String(link || '').trim(),
      suggestedStoreId: suggestedStoreId || null,
      priority: priority || 'none',
      addedBy: addedBy || this.prefs.activeMemberId || 'robert',
      isOneOff: isOneOffFlag,
      createdAt: now,
      updatedAt: now,
      deletedAt: null
    };
    this.state.backlog.unshift(item);
    this.save({ reason: 'backlog-add' });
    return item;
  }

  updateBacklogItem(id, patch) {
    const item = this.state.backlog.find(i => i.id === id && !i.deletedAt);
    if (!item) return null;
    Object.assign(item, patch, { updatedAt: Date.now() });
    this.save({ reason: 'backlog-edit' });
    return item;
  }

  removeBacklogItem(id) {
    const item = this.state.backlog.find(i => i.id === id);
    if (!item) return;
    item.deletedAt = Date.now();
    item.updatedAt = Date.now();
    this.save({ reason: 'backlog-remove' });
  }

  // Import zbiorczy z Messengera (linia po linii) z rozbijaniem "sól i tabletki" i pomijaniem duplikatów
  importMessengerLines(itemsToImport, addedBy = null) {
    const added = [];
    for (const row of itemsToImport) {
      if (!row || !row.selected || !row.name?.trim()) continue;
      const it = this.addToBacklog({
        name: row.name,
        catalogId: row.catalogId || null,
        category: row.category || 'pantry',
        qty: row.qty || '',
        note: row.note || '',
        suggestedStoreId: row.suggestedStoreId || null,
        addedBy: addedBy || this.prefs.activeMemberId,
        isOneOff: Boolean(row.isOneOff),
        saveToCatalog: Boolean(!row.catalogId && !row.isOneOff)
      });
      if (it) added.push(it);
    }
    return added;
  }

  // =========================================================================
  // WYPRAWY (TRIPS) I LISTY ZAKUPOWE (LISTS)
  // =========================================================================
  getActiveTrips() {
    return this.state.trips
      .filter(t => !t.deletedAt && t.status !== 'archived')
      .sort((a, b) => (a.plannedDate || '9999').localeCompare(b.plannedDate || '9999') || (b.createdAt - a.createdAt));
  }

  getActiveLists({ includeEmpty = false } = {}) {
    return this.state.lists
      .filter(l => {
        if (l.deletedAt || l.status !== 'active') return false;
        if (!includeEmpty) {
          const activeItems = (l.items || []).filter(i => !i.deletedAt).length;
          if (activeItems === 0) return false;
        }
        return true;
      })
      .sort((a, b) => (a.plannedDate || '9999').localeCompare(b.plannedDate || '9999') || (b.createdAt - a.createdAt));
  }

  cleanupEmptyListIfNeeded(listId) {
    const list = this.getList(listId);
    if (!list || list.status !== 'active') return false;
    const remaining = (list.items || []).filter(i => !i.deletedAt).length;
    if (remaining === 0) {
      list.deletedAt = Date.now();
      list.updatedAt = Date.now();
      return true;
    }
    return false;
  }

  getList(id) {
    return this.state.lists.find(l => l.id === id && !l.deletedAt) || null;
  }

  createTrip({ title, plannedDate = '' }) {
    const now = Date.now();
    const trip = {
      id: uid('trip'),
      title: String(title || 'Planowana wyprawa').trim(),
      plannedDate,
      status: 'active',
      createdAt: now,
      updatedAt: now,
      deletedAt: null
    };
    this.state.trips.unshift(trip);
    this.save({ reason: 'trip-create' });
    return trip;
  }

  createList({ storeId, title = '', plannedDate = '', assignedTo = 'anyone', tripId = null, items = [] }) {
    const now = Date.now();
    const store = this.getStore(storeId);
    const list = {
      id: uid('list'),
      storeId: storeId || (this.getActiveStores()[0]?.id || 'store-lidl'),
      title: title.trim() || (store ? store.name : 'Lista zakupów'),
      plannedDate: plannedDate || '',
      assignedTo: assignedTo || 'anyone',
      tripId: tripId || null,
      status: 'active',
      items: items.map(it => this.normalizeListItem(it, now)),
      createdAt: now,
      updatedAt: now,
      deletedAt: null
    };
    this.state.lists.unshift(list);
    this.save({ reason: 'list-create' });
    return list;
  }

  normalizeListItem(it, now = Date.now()) {
    return {
      id: it.id && String(it.id).startsWith('li-') ? it.id : uid('li'),
      catalogId: it.catalogId || null,
      name: String(it.name || '').trim(),
      category: it.category || 'uncategorized',
      suggestedCategory: it.suggestedCategory || null,
      qty: String(it.qty || '').trim(),
      note: String(it.note || '').trim(),
      link: String(it.link || '').trim(),
      priority: it.priority || 'none',
      addedBy: it.addedBy || this.prefs.activeMemberId || 'robert',
      bought: Boolean(it.bought),
      boughtAt: it.boughtAt || null,
      boughtBy: it.boughtBy || null,
      movedFromStoreId: it.movedFromStoreId || null,
      isOneOff: Boolean(it.isOneOff),
      createdAt: it.createdAt || now,
      updatedAt: now,
      deletedAt: null
    };
  }

  updateListMeta(listId, patch) {
    const list = this.getList(listId);
    if (!list) return null;
    Object.assign(list, patch, { updatedAt: Date.now() });
    this.save({ reason: 'list-meta' });
    return list;
  }

  deleteList(listId) {
    const list = this.getList(listId);
    if (!list) return;
    list.deletedAt = Date.now();
    list.updatedAt = Date.now();
    this.save({ reason: 'list-delete' });
  }

  addItemToList(listId, itemData) {
    const list = this.getList(listId);
    if (!list) return null;
    const now = Date.now();
    const isOneOffFlag = Boolean(itemData.isOneOff);

    let catalogId = itemData.catalogId || null;
    if (!catalogId && itemData.saveToCatalog && !isOneOffFlag) {
      const created = this.saveCatalogItem({
        name: itemData.name,
        category: itemData.category || 'uncategorized',
        defaultUnit: itemData.qty || '',
        defaultStoreId: null,
        recentlyAdded: true
      });
      catalogId = created?.id || null;
    }

    const li = this.normalizeListItem({ ...itemData, catalogId, isOneOff: isOneOffFlag }, now);
    list.items.unshift(li);
    list.updatedAt = now;
    this.save({ reason: 'list-item-add' });
    return li;
  }

  // Przeniesienie wybranych pozycji z „Do kupienia” prosto do konkretnego sklepu / listy (Wersja 5.2 *Dobierz!)
  moveBacklogItemsToList(backlogIds, { targetListId = null, storeId = null, plannedDate = '', assignedTo = 'anyone' } = {}) {
    if (!Array.isArray(backlogIds) || !backlogIds.length) return null;
    const now = Date.now();
    let list = targetListId ? this.getList(targetListId) : null;
    if (!list && storeId) {
      list = this.createList({ storeId, plannedDate, assignedTo });
    }
    if (!list) return null;

    let count = 0;
    for (const bid of backlogIds) {
      const bl = this.state.backlog.find(b => b.id === bid && !b.deletedAt);
      if (!bl) continue;
      const li = this.normalizeListItem({
        catalogId: bl.catalogId,
        name: bl.name,
        category: bl.category,
        qty: bl.qty,
        note: bl.note,
        link: bl.link || '',
        priority: bl.priority || 'none',
        addedBy: bl.addedBy,
        isOneOff: bl.isOneOff,
        createdAt: bl.createdAt
      }, now);
      list.items.unshift(li);
      bl.deletedAt = now;
      bl.updatedAt = now;
      count += 1;
    }
    list.updatedAt = now;
    this.save({ reason: 'pick-for-store' });
    return { list, count };
  }

  toggleListItemBought(listId, itemId) {
    const list = this.getList(listId);
    if (!list) return null;
    const item = list.items.find(i => i.id === itemId && !i.deletedAt);
    if (!item) return null;
    const now = Date.now();
    item.bought = !item.bought;
    item.boughtAt = item.bought ? now : null;
    item.boughtBy = item.bought ? (this.prefs.activeMemberId || 'robert') : null;
    item.updatedAt = now;
    list.updatedAt = now;
    this.save({ reason: 'item-toggle' });
    return item;
  }

  updateListItem(listId, itemId, patch) {
    const list = this.getList(listId);
    if (!list) return null;
    const item = list.items.find(i => i.id === itemId && !i.deletedAt);
    if (!item) return null;
    const now = Date.now();
    Object.assign(item, patch, { updatedAt: now });
    list.updatedAt = now;
    this.save({ reason: 'item-edit' });
    return item;
  }

  removeListItem(listId, itemId) {
    const list = this.getList(listId);
    if (!list) return;
    const item = list.items.find(i => i.id === itemId);
    if (!item) return;
    const now = Date.now();
    item.deletedAt = now;
    item.updatedAt = now;
    list.updatedAt = now;
    this.cleanupEmptyListIfNeeded(listId);
    this.save({ reason: 'item-remove' });
  }

  // Kosz 🗑️ na liście sklepu: NIE usuwa na stałe, tylko przenosi z powrotem do „Do kupienia”!
  trashListItemToBacklog(listId, itemId) {
    const res = this.moveListItemToStore(listId, itemId, { toBacklog: true });
    this.cleanupEmptyListIfNeeded(listId);
    this.save({ reason: 'trash-to-backlog' });
    return res;
  }

  // Przypisanie / zmiana kategorii (alejki) na liście sklepowej + automatyczny zapis w Bazie produktów!
  assignItemCategory(listId, itemId, categoryId) {
    const list = this.getList(listId);
    if (!list || !categoryId) return null;
    const item = list.items.find(i => i.id === itemId && !i.deletedAt);
    if (!item) return null;
    const now = Date.now();
    item.category = categoryId;
    item.suggestedCategory = categoryId;
    item.updatedAt = now;
    list.updatedAt = now;

    // Zapisz też na stałe w Bazie produktów (jeśli nie jest jednorazowy)
    if (!item.isOneOff) {
      if (item.catalogId) {
        const cat = this.getCatalogItem(item.catalogId);
        if (cat) {
          cat.category = categoryId;
          cat.recentlyAdded = false;
          cat.updatedAt = now;
        }
      } else {
        const created = this.saveCatalogItem({
          name: item.name,
          category: categoryId,
          defaultUnit: item.qty || '',
          recentlyAdded: false
        });
        if (created) item.catalogId = created.id;
      }
    }

    this.save({ reason: 'assign-aisle' });
    return item;
  }

  // Przycisk „🔄 Sprawdź alejki”: synchronizuje kategorie wszystkich pozycji z aktualną Bazą
  refreshListAislesFromCatalog(listId) {
    const list = this.getList(listId);
    if (!list) return 0;
    const now = Date.now();
    let updatedCount = 0;
    const catalog = this.getActiveCatalog();

    (list.items || []).filter(i => !i.deletedAt).forEach(item => {
      const cat = (item.catalogId && this.getCatalogItem(item.catalogId))
        || catalog.find(c => normalizePl(c.name) === normalizePl(item.name));
      if (cat && cat.category && cat.category !== 'uncategorized' && item.category !== cat.category) {
        item.category = cat.category;
        item.catalogId = cat.id;
        item.updatedAt = now;
        updatedCount += 1;
      }
    });

    if (updatedCount > 0) {
      list.updatedAt = now;
      this.save({ reason: 'refresh-aisles' });
    }
    return updatedCount;
  }

  // =========================================================================
  // PRZENOSZENIE PRODUKTU MIĘDZY SKLEPAMI (⇄) LUB Z POWROTEM DO BACKLOGU
  // =========================================================================
  moveListItemToStore(sourceListId, itemId, { targetListId = null, targetStoreId = null, toBacklog = false, noteAppend = '' }) {
    const srcList = this.getList(sourceListId);
    if (!srcList) return null;
    const srcItem = srcList.items.find(i => i.id === itemId && !i.deletedAt);
    if (!srcItem) return null;

    const now = Date.now();
    const srcStore = this.getStore(srcList.storeId);
    const mergedNote = noteAppend
      ? (srcItem.note ? `${srcItem.note} • ${noteAppend}` : noteAppend)
      : srcItem.note;

    // Usuń z dotychczasowej listy (tombstone)
    srcItem.deletedAt = now;
    srcItem.updatedAt = now;
    srcList.updatedAt = now;

    if (toBacklog) {
      const bl = this.addToBacklog({
        name: srcItem.name,
        catalogId: srcItem.catalogId,
        category: srcItem.category,
        qty: srcItem.qty,
        note: mergedNote,
        link: srcItem.link,
        priority: srcItem.priority || 'none',
        suggestedStoreId: targetStoreId || null,
        addedBy: srcItem.addedBy,
        isOneOff: srcItem.isOneOff
      });
      this.cleanupEmptyListIfNeeded(sourceListId);
      this.save({ reason: 'item-to-backlog' });
      return { destination: 'backlog', item: bl };
    }

    let destList = targetListId ? this.getList(targetListId) : null;
    if (!destList && targetStoreId) {
      // Znajdź istniejącą aktywną listę tego sklepu w tej samej wyprawie lub ogólnie, albo utwórz nową
      destList = this.getActiveLists().find(l => l.storeId === targetStoreId && l.id !== sourceListId && l.tripId === srcList.tripId)
        || this.getActiveLists().find(l => l.storeId === targetStoreId && l.id !== sourceListId);
      if (!destList) {
        destList = this.createList({
          storeId: targetStoreId,
          plannedDate: srcList.plannedDate || '',
          assignedTo: srcList.assignedTo || 'anyone',
          tripId: srcList.tripId || null
        });
      }
    }
    if (!destList) return null;

    const moved = this.normalizeListItem({
      ...srcItem,
      id: uid('li'),
      bought: false,
      boughtAt: null,
      boughtBy: null,
      note: mergedNote,
      movedFromStoreId: srcList.storeId,
      movedFromStoreName: srcStore ? srcStore.name : ''
    }, now);

    destList.items.unshift(moved);
    destList.updatedAt = now;
    this.cleanupEmptyListIfNeeded(sourceListId);
    this.save({ reason: 'item-move-store' });
    return { destination: 'list', list: destList, item: moved };
  }

  // =========================================================================
  // PLANER: ROZŁOŻENIE BACKLOGU NA SKLEPY I DNI (WYPRAWĘ)
  // assignments: [{ backlogId, storeId, qty?, note? }]
  // =========================================================================
  planBacklogItems({ assignments, tripTitle = '', plannedDate = '', assignedByStore = {}, defaultAssignedTo = 'anyone' }) {
    if (!assignments || !assignments.length) return [];
    const now = Date.now();

    // Utwórz Wyprawę jeśli podano nazwę lub jest ≥ 2 sklepy
    const uniqueStoreIds = [...new Set(assignments.map(a => a.storeId).filter(Boolean))];
    let tripId = null;
    if (tripTitle.trim() || uniqueStoreIds.length >= 2) {
      const trip = this.createTrip({
        title: tripTitle.trim() || (plannedDate ? `Wyprawa zakupowa (${plannedDate})` : 'Planowane zakupy'),
        plannedDate
      });
      tripId = trip.id;
    }

    const createdOrUpdatedLists = [];

    for (const sid of uniqueStoreIds) {
      const storeAssignments = assignments.filter(a => a.storeId === sid);
      // Szukaj otwartej listy dla tego samego sklepu i daty/wyprawy (żeby powoli gromadzić listę!)
      let targetList = this.getActiveLists().find(l =>
        l.storeId === sid &&
        ((tripId && l.tripId === tripId) || (!tripId && l.plannedDate === plannedDate))
      );

      if (!targetList) {
        targetList = this.createList({
          storeId: sid,
          plannedDate,
          assignedTo: assignedByStore[sid] || defaultAssignedTo,
          tripId
        });
      } else if (assignedByStore[sid]) {
        targetList.assignedTo = assignedByStore[sid];
      }

      for (const a of storeAssignments) {
        const bl = this.state.backlog.find(b => b.id === a.backlogId && !b.deletedAt);
        if (!bl) continue;

        const li = this.normalizeListItem({
          catalogId: bl.catalogId,
          name: bl.name,
          category: bl.category,
          qty: a.qty !== undefined ? a.qty : bl.qty,
          note: a.note !== undefined ? a.note : bl.note,
          link: bl.link || '',
          priority: bl.priority || 'none',
          addedBy: bl.addedBy,
          isOneOff: bl.isOneOff,
          createdAt: bl.createdAt
        }, now);

        targetList.items.push(li);
        targetList.updatedAt = now;

        // Zapamiętaj przypisany sklep w bazie, jeśli produkt jeszcze go nie miał
        if (bl.catalogId) {
          const cat = this.getCatalogItem(bl.catalogId);
          if (cat && !cat.defaultStoreId) {
            cat.defaultStoreId = sid;
            cat.updatedAt = now;
          }
        }

        // Zdejmij z „Do kupienia”
        bl.deletedAt = now;
        bl.updatedAt = now;
      }

      createdOrUpdatedLists.push(targetList);
    }

    this.save({ reason: 'backlog-plan' });
    return createdOrUpdatedLists;
  }

  // =========================================================================
  // PRZYCISK „ZAKUPY ZAKOŃCZONE” (z pełną obsługą niekupionych rzeczy!)
  // =========================================================================
  finishShoppingList(listId, {
    toNewListItemIds = [],
    newListStoreId = null,
    newListAssignedTo = 'anyone',
    targetExistingListId = null,
    discardItemIds = [],
    completedBy = null
  } = {}) {
    const list = this.getList(listId);
    if (!list) return null;
    const now = Date.now();
    const activeItems = (list.items || []).filter(i => !i.deletedAt);
    const boughtItems = activeItems.filter(i => i.bought);
    const unboughtItems = activeItems.filter(i => !i.bought);

    const store = this.getStore(list.storeId);
    const buyer = completedBy || (list.assignedTo !== 'anyone' ? list.assignedTo : this.prefs.activeMemberId);

    // 1. Zapisz wyprawę w Historii (cicho zapisuje też boughtBy zgodnie z wymaganiem!)
    let historyEntry = null;
    if (boughtItems.length > 0) {
      historyEntry = {
        id: uid('hist'),
        storeId: list.storeId,
        storeName: store ? store.name : list.title,
        storeEmoji: store ? store.emoji : '🛒',
        title: list.title,
        plannedDate: list.plannedDate || '',
        completedAt: now,
        boughtBy: buyer, // Zapisywane w historii, NIE pokazywane jako rywalizacja!
        boughtItems: boughtItems.map(i => ({
          catalogId: i.catalogId,
          name: i.name,
          category: i.category,
          qty: i.qty,
          note: i.note,
          addedBy: i.addedBy,
          boughtBy: i.boughtBy || buyer,
          movedFromStoreId: i.movedFromStoreId || null
        })),
        unboughtCount: unboughtItems.length,
        updatedAt: now,
        deletedAt: null
      };
      this.state.history.unshift(historyEntry);

      // Zaktualizuj w katalogu domyślną jednostkę i ostatni realny sklep (uczenie na bazie ostatnich zakupów!)
      for (const bi of boughtItems) {
        if (bi.catalogId) {
          const cat = this.getCatalogItem(bi.catalogId);
          if (cat) {
            if (bi.qty) cat.defaultUnit = bi.qty;
            if (list.storeId) cat.defaultStoreId = list.storeId;
            cat.updatedAt = now;
          }
        }
      }
    }

    // 2. Obsłuż niekupione produkty:
    //    - zaznaczone w toNewListItemIds -> do nowej listy lub wskazanej otwartej listy
    //    - oznaczone w discardItemIds -> odrzucone
    //    - wszystkie pozostałe -> wracają do BACKLOGU!
    const toNewSet = new Set(toNewListItemIds);
    const discardSet = new Set(discardItemIds);
    const forNewList = unboughtItems.filter(i => toNewSet.has(i.id));
    const forBacklog = unboughtItems.filter(i => !toNewSet.has(i.id) && !discardSet.has(i.id));

    let createdFollowUpList = null;
    if (forNewList.length > 0) {
      if (targetExistingListId) {
        const dest = this.getList(targetExistingListId);
        if (dest) {
          forNewList.forEach(item => {
            dest.items.unshift(this.normalizeListItem({
              ...item,
              id: uid('li'),
              bought: false,
              movedFromStoreId: list.storeId
            }, now));
          });
          dest.updatedAt = now;
          createdFollowUpList = dest;
        }
      }
      if (!createdFollowUpList) {
        const destStoreId = newListStoreId || list.storeId;
        const destStore = this.getStore(destStoreId);
        createdFollowUpList = this.createList({
          storeId: destStoreId,
          title: destStore ? `${destStore.name} (dokończenie)` : 'Dokończenie zakupów',
          plannedDate: '',
          assignedTo: newListAssignedTo || list.assignedTo || 'anyone',
          items: forNewList.map(item => ({
            ...item,
            id: uid('li'),
            bought: false,
            movedFromStoreId: destStoreId !== list.storeId ? list.storeId : item.movedFromStoreId
          }))
        });
      }
    }

    for (const item of forBacklog) {
      this.state.backlog.unshift({
        id: uid('bl'),
        catalogId: item.catalogId,
        name: item.name,
        category: item.category,
        qty: item.qty,
        note: item.note,
        link: item.link || '',
        priority: item.priority || 'none',
        suggestedStoreId: null,
        addedBy: item.addedBy,
        isOneOff: item.isOneOff,
        returnedFromStoreId: list.storeId,
        createdAt: item.createdAt || now,
        updatedAt: now,
        deletedAt: null
      });
    }

    // 3. Oznacz zakończoną listę jako completed
    list.status = 'completed';
    list.completedAt = now;
    list.updatedAt = now;

    // Jeśli wszystkie listy w tej samej Wyprawie są zakończone -> zarchiwizuj Wyprawę
    if (list.tripId) {
      const stillOpen = this.getActiveLists().some(l => l.tripId === list.tripId && l.id !== list.id);
      if (!stillOpen) {
        const trip = this.state.trips.find(t => t.id === list.tripId);
        if (trip) {
          trip.status = 'archived';
          trip.updatedAt = now;
        }
      }
    }

    this.save({ reason: 'finish-shopping' });
    return {
      historyEntry,
      boughtCount: boughtItems.length,
      toNewListCount: forNewList.length,
      toBacklogCount: forBacklog.length,
      createdFollowUpList
    };
  }

  // =========================================================================
  // PARAGONY, BAZA CEN I RAPORT ZGODNOŚCI Z LISTĄ
  // =========================================================================
  getHistoryEntry(historyId) {
    return this.state.history.find(h => h.id === historyId && !h.deletedAt) || null;
  }

  saveReceiptForHistory(historyId, { items = [], totalSum = 0, storeId = null } = {}) {
    const hist = this.getHistoryEntry(historyId);
    if (!hist) return null;
    const now = Date.now();
    const resolvedStoreId = storeId || hist.storeId;
    const validItems = items.filter(i => i.selected !== false && Number(i.totalPrice) > 0);

    // 1. Zbuduj raport zgodności paragon <-> lista z tej wyprawy
    const matchReport = buildReceiptMatchReport(validItems, hist);
    const finalTotal = Number(totalSum) > 0 ? Math.round(Number(totalSum) * 100) / 100 : matchReport.totalReceiptSum;

    // 2. Zapisz wpisy w bazie cen (priceHistory) + naucz skróty paragonowe (receiptAliases) w Bazie!
    if (!Array.isArray(this.state.priceHistory)) this.state.priceHistory = [];
    // Usuń ewentualne poprzednie wpisy cenowe z tej samej wyprawy (gdy użytkownik edytuje paragon)
    this.state.priceHistory.forEach(ph => {
      if (ph.historyId === historyId && !ph.deletedAt) {
        ph.deletedAt = now;
        ph.updatedAt = now;
      }
    });

    for (const ri of validItems) {
      let catalogId = ri.catalogId || null;

      // Jeśli produkt z paragonu nie istniał w Bazie a użytkownik go zostawił -> opcjonalnie naucz bazę!
      if (!catalogId && ri.saveToCatalog) {
        const created = this.saveCatalogItem({
          name: ri.name,
          category: ri.category || 'pantry',
          defaultUnit: ri.qtyStr || '',
          recentlyAdded: true
        });
        catalogId = created?.id || null;
      }

      // Naucz skrót paragonowy w Bazie (np. "MASŁO EKSTRA 200G" -> Masło)
      // i usuń ewentualny wcześniejszy błędny alias z innego produktu!
      if (ri.rawName) {
        const normRaw = normalizePl(ri.rawName);
        if (normRaw.length >= 3) {
          for (const other of this.state.catalog) {
            if (other.id === catalogId || !Array.isArray(other.receiptAliases)) continue;
            const beforeLen = other.receiptAliases.length;
            other.receiptAliases = other.receiptAliases.filter(a => normalizePl(a) !== normRaw);
            if (other.receiptAliases.length !== beforeLen) other.updatedAt = now;
          }
          if (catalogId && ri.saveAlias) {
            const cat = this.getCatalogItem(catalogId);
            if (cat) {
              if (!Array.isArray(cat.receiptAliases)) cat.receiptAliases = [];
              if (!cat.receiptAliases.some(a => normalizePl(a) === normRaw)) {
                cat.receiptAliases.push(ri.rawName.trim());
                cat.updatedAt = now;
              }
            }
          }
        }
      }

      const norm = computeNormalizedUnitPrice(ri.totalPrice, ri.qtyStr, ri.rawName || ri.name);
      this.state.priceHistory.unshift({
        id: uid('ph'),
        historyId,
        storeId: resolvedStoreId,
        catalogId,
        name: ri.name,
        category: ri.category || 'pantry',
        rawName: ri.rawName || ri.name,
        ean: ri.ean || '',
        variantLabel: String(ri.variantLabel || '').trim(),
        qtyStr: ri.qtyStr || '',
        totalPrice: Math.round(Number(ri.totalPrice) * 100) / 100,
        unitPrice: norm.unitPrice,
        baseUnit: norm.baseUnit,
        baseQty: norm.baseQty,
        date: hist.completedAt || now,
        createdAt: now,
        updatedAt: now,
        deletedAt: null
      });
    }

    hist.receipt = {
      savedAt: now,
      totalAmount: finalTotal,
      items: validItems.map(ri => ({
        rawName: ri.rawName || ri.name,
        name: ri.name,
        catalogId: ri.catalogId || null,
        category: ri.category || 'pantry',
        variantLabel: ri.variantLabel || '',
        qtyStr: ri.qtyStr || '',
        totalPrice: Math.round(Number(ri.totalPrice) * 100) / 100,
        unitPrice: ri.unitPrice,
        baseUnit: ri.baseUnit
      })),
      matchReport
    };
    hist.updatedAt = now;

    this.save({ reason: 'receipt-save' });
    return { historyEntry: hist, matchReport };
  }

  // =========================================================================
  // HISTORIA -> POBIERANIE DO NOWEJ LISTY LUB BACKLOGU
  // =========================================================================
  getHistory() {
    return this.state.history
      .filter(h => !h.deletedAt)
      .sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0));
  }

  reuseHistoryItems(historyId, { itemIndices = null, target = 'backlog', storeId = null, assignedTo = 'anyone' } = {}) {
    const hist = this.state.history.find(h => h.id === historyId && !h.deletedAt);
    if (!hist) return null;
    const chosen = Array.isArray(itemIndices)
      ? hist.boughtItems.filter((_, idx) => itemIndices.includes(idx))
      : hist.boughtItems;

    if (!chosen.length) return null;

    if (target === 'list') {
      const destStoreId = storeId || hist.storeId;
      const list = this.createList({
        storeId: destStoreId,
        assignedTo,
        items: chosen.map(it => ({
          catalogId: it.catalogId,
          name: it.name,
          category: it.category,
          qty: it.qty,
          note: it.note,
          addedBy: this.prefs.activeMemberId
        }))
      });
      return { target: 'list', list, count: chosen.length };
    }

    chosen.forEach(it => {
      this.addToBacklog({
        catalogId: it.catalogId,
        name: it.name,
        category: it.category,
        qty: it.qty,
        note: it.note,
        suggestedStoreId: hist.storeId,
        addedBy: this.prefs.activeMemberId
      });
    });
    return { target: 'backlog', count: chosen.length };
  }

  // =========================================================================
  // STATUS PROŚB AGI (dla lekkiego widoku gościa)
  // =========================================================================
  getMemberRequestsStatus(memberId = 'aga') {
    const out = [];
    // 1. W Backlogu
    this.getBacklogItems()
      .filter(i => i.addedBy === memberId)
      .forEach(i => {
        out.push({
          id: i.id,
          name: i.name,
          qty: i.qty,
          note: i.note,
          status: 'backlog',
          statusLabel: '⏳ W kolejce (Do kupienia)',
          createdAt: i.createdAt
        });
      });
    // 2. Na aktywnych listach
    this.getActiveLists().forEach(list => {
      const st = this.getStore(list.storeId);
      (list.items || []).filter(i => !i.deletedAt && i.addedBy === memberId).forEach(i => {
        out.push({
          id: i.id,
          name: i.name,
          qty: i.qty,
          note: i.note,
          status: i.bought ? 'bought' : 'planned',
          statusLabel: i.bought
            ? `✅ W koszyku (${st ? st.name : list.title})`
            : `📅 Zaplanowane: ${st ? `${st.emoji} ${st.name}` : list.title}`,
          createdAt: i.createdAt
        });
      });
    });
    // 3. Ostatnio kupione (z ostatnich 14 dni)
    const cutoff = Date.now() - 14 * 86400000;
    this.getHistory()
      .filter(h => (h.completedAt || 0) >= cutoff)
      .forEach(h => {
        (h.boughtItems || []).filter(i => i.addedBy === memberId).forEach((i, idx) => {
          out.push({
            id: `${h.id}-${idx}`,
            name: i.name,
            qty: i.qty,
            note: i.note,
            status: 'done',
            statusLabel: `🎉 Kupione! (${h.storeName})`,
            createdAt: h.completedAt
          });
        });
      });
    return out.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 20);
  }

  // =========================================================================
  // EKSPORT / IMPORT KOPII ZAPASOWEJ
  // =========================================================================
  exportJsonString() {
    return JSON.stringify(this.state, null, 2);
  }

  importFromCodeOrJson(raw) {
    const parsed = vault.decodeSaveCode(raw);
    if (!parsed || (!Array.isArray(parsed.stores) && !Array.isArray(parsed.backlog))) {
      throw new Error('Ten plik/kod nie wygląda jak kopia zapasowa Szopki.');
    }
    this.state = this.hydrateState(parsed);
    this.save({ reason: 'manual-import' });
    return this.state;
  }

  // Pomocnicze: szybkie parsowanie i podpowiedź sklepu dla widoku
  parseLine(rawLine) {
    const parsed = parseNaturalProductLine(rawLine, this.getActiveCatalog());
    if (parsed && !parsed.suggestedStoreId) {
      parsed.suggestedStoreId = predictBestStoreId(parsed, this.state);
    }
    return parsed;
  }
}

export const store = new SzopkaStore();
