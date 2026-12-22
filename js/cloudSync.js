// Wspólna synchronizacja Szopki przez prywatne repozytorium GitHub (100% za darmo, zero nowych kont!)
// Obsługuje równoczesną pracę Roberta (iPhone 15 Pro Max), Ewy (iPhone 12) i Agi (Link gościa):
// - Scalanie na poziomie pojedynczych wpisów (updatedAt + deletedAt) — brak nadpisywania się nawzajem!
// - Automatyczne ponawianie przy konflikcie SHA (409: pobierz -> scal -> wyślij)
// - 1-klikowe linki zaproszeniowe dla Ewy (#invite=...) i Agi (#guest=aga&invite=...)

const SYNC_CFG_KEY = 'szopka_github_sync_cfg_v1';

function utf8ToBase64(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function base64ToUtf8(b64) {
  const clean = String(b64 || '').replace(/\s+/g, '');
  const bin = atob(clean);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

function toBase64Url(str) {
  return utf8ToBase64(str).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(b64u) {
  let b64 = String(b64u || '').replace(/-/g, '+').replace(/_/g, '/');
  while (b64.length % 4) b64 += '=';
  return base64ToUtf8(b64);
}

// ============================================================================
// SCALANIE STANU NA POZIOMIE POJEDYNCZYCH REKORDÓW (CRDT-like by updatedAt)
// ============================================================================
function mergeById(localArr = [], remoteArr = [], customMergeItem = null) {
  const map = new Map();
  for (const r of (remoteArr || [])) {
    if (r && r.id) map.set(r.id, structuredClone(r));
  }
  for (const l of (localArr || [])) {
    if (!l || !l.id) continue;
    const existing = map.get(l.id);
    if (!existing) {
      map.set(l.id, structuredClone(l));
    } else if (customMergeItem) {
      map.set(l.id, customMergeItem(l, existing));
    } else {
      const lTs = Number(l.updatedAt || l.createdAt || 0);
      const rTs = Number(existing.updatedAt || existing.createdAt || 0);
      map.set(l.id, lTs >= rTs ? structuredClone(l) : existing);
    }
  }
  return Array.from(map.values());
}

export function mergeSharedStates(localState, remoteState) {
  if (!remoteState) return structuredClone(localState);
  if (!localState) return structuredClone(remoteState);

  const mergedLists = mergeById(localState.lists, remoteState.lists, (loc, rem) => {
    const lTs = Number(loc.updatedAt || loc.createdAt || 0);
    const rTs = Number(rem.updatedAt || rem.createdAt || 0);
    const base = lTs >= rTs ? structuredClone(loc) : structuredClone(rem);
    base.items = mergeById(loc.items, rem.items);
    base.updatedAt = Math.max(lTs, rTs);
    return base;
  });

  // Jeśli stan lokalny jest świeży (tylko początkowa lista bez modyfikacji) a zdalny ma już prawdziwe dane,
  // unikamy duplikowania początkowych rekordów jeśli w chmurze były już usunięte (tombstones obsługuje mergeById).
  return {
    schemaVersion: Math.max(localState.schemaVersion || 1, remoteState.schemaVersion || 1),
    members: mergeById(localState.members, remoteState.members),
    stores: mergeById(localState.stores, remoteState.stores),
    customCategories: mergeById(localState.customCategories, remoteState.customCategories),
    catalog: mergeById(localState.catalog, remoteState.catalog),
    backlog: mergeById(localState.backlog, remoteState.backlog),
    trips: mergeById(localState.trips, remoteState.trips),
    lists: mergedLists,
    history: mergeById(localState.history, remoteState.history),
    priceHistory: mergeById(localState.priceHistory, remoteState.priceHistory),
    lastModifiedAt: Math.max(Number(localState.lastModifiedAt || 0), Number(remoteState.lastModifiedAt || 0))
  };
}

class CloudSync {
  constructor() {
    this.config = this.loadConfig();
    this.isSyncing = false;
    this.pendingPush = false;
    this.statusListeners = new Set();
    this.lastRemoteSha = null;
  }

  subscribeStatus(fn) {
    this.statusListeners.add(fn);
    return () => this.statusListeners.delete(fn);
  }

  emitStatus() {
    this.statusListeners.forEach(fn => {
      try { fn(this.getStatus()); } catch {}
    });
  }

  getStatus() {
    return {
      configured: this.isConfigured(),
      syncing: this.isSyncing,
      lastSyncAt: this.config.lastSyncAt,
      lastError: this.config.lastError,
      owner: this.config.owner,
      repo: this.config.repo
    };
  }

  loadConfig() {
    const defaults = {
      enabled: false,
      owner: 'rlysakowski',
      repo: 'szopka-data',
      filePath: 'szopka-state.json',
      token: '',
      lastSyncAt: null,
      lastError: null
    };
    try {
      const raw = localStorage.getItem(SYNC_CFG_KEY);
      if (!raw) return defaults;
      return { ...defaults, ...JSON.parse(raw) };
    } catch {
      return defaults;
    }
  }

  saveConfig(patch) {
    this.config = { ...this.config, ...patch };
    try {
      localStorage.setItem(SYNC_CFG_KEY, JSON.stringify(this.config));
    } catch {}
    this.emitStatus();
    return this.config;
  }

  isConfigured() {
    return Boolean(this.config.enabled && this.config.owner && this.config.repo && this.config.token);
  }

  getApiUrl() {
    const { owner, repo, filePath } = this.config;
    return `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${filePath}`;
  }

  headers() {
    return {
      'Accept': 'application/vnd.github+json',
      'Authorization': `Bearer ${String(this.config.token || '').trim()}`,
      'Content-Type': 'application/json',
      'X-GitHub-Api-Version': '2022-11-28'
    };
  }

  // Generowanie 1-klikowego linku zaproszeniowego dla Ewy (pełna apka) lub Agi (tryb gościa)
  // Dane lecą w #hash — nigdy nie są wysyłane do serwera hostingowego!
  buildInviteUrl({ role = 'ewa', guest = false } = {}) {
    const base = window.location.origin + window.location.pathname;
    const params = new URLSearchParams();
    if (guest) {
      params.set('guest', role);
    } else {
      params.set('who', role);
    }
    if (this.config.owner && this.config.repo && this.config.token) {
      const packed = toBase64Url(JSON.stringify({
        o: this.config.owner,
        r: this.config.repo,
        f: this.config.filePath || 'szopka-state.json',
        t: this.config.token.trim()
      }));
      params.set('invite', packed);
    }
    return `${base}#${params.toString()}`;
  }

  // Odczytanie parametrów zaproszenia z URL (#invite=...&who=ewa lub #guest=aga&invite=...)
  consumeInviteFromHash() {
    const hash = (window.location.hash || '').replace(/^#/, '');
    if (!hash) return { applied: false, guest: null, who: null };
    const params = new URLSearchParams(hash);
    const invite = params.get('invite');
    const who = params.get('who');
    const guest = params.get('guest');

    let applied = false;
    if (invite) {
      try {
        const cfg = JSON.parse(fromBase64Url(invite));
        if (cfg && cfg.o && cfg.r && cfg.t) {
          this.saveConfig({
            enabled: true,
            owner: cfg.o,
            repo: cfg.r,
            filePath: cfg.f || 'szopka-state.json',
            token: cfg.t,
            lastError: null
          });
          applied = true;
        }
      } catch (e) {
        console.warn('Nie udało się odczytać linku zaproszeniowego:', e);
      }
    }

    // Wyczyść wrażliwy token z paska adresu po zapisaniu lokalnie (dla trybu pełnego),
    // dla trybu gościa zostaw czyste #guest=aga żeby po odświeżeniu nadal była w trybie gościa!
    if (invite) {
      try {
        const cleanUrl = window.location.pathname + (guest ? `#guest=${encodeURIComponent(guest)}` : '');
        window.history.replaceState(null, '', cleanUrl);
      } catch {}
    }

    return { applied, guest, who };
  }

  async testConnection() {
    const { repo, token } = this.config;
    const cleanToken = String(token || '').trim();
    if (!repo || !cleanToken) {
      throw new Error('Wpisz nazwę prywatnego repozytorium i token GitHub.');
    }

    const userRes = await fetch('https://api.github.com/user', {
      headers: this.headers(),
      cache: 'no-store'
    });
    if (userRes.status === 401) {
      throw new Error('Token GitHub jest nieprawidłowy lub wygasł.');
    }
    if (!userRes.ok) {
      throw new Error(`Nie udało się zweryfikować tokena GitHub (kod ${userRes.status}).`);
    }
    const userData = await userRes.json();
    const detectedOwner = userData.login || this.config.owner || 'rlysakowski';
    this.saveConfig({ owner: detectedOwner, token: cleanToken });

    const repoUrl = `https://api.github.com/repos/${encodeURIComponent(detectedOwner)}/${encodeURIComponent(repo)}`;
    const res = await fetch(repoUrl, { headers: this.headers(), cache: 'no-store' });

    if (res.status === 404) {
      const createRes = await fetch('https://api.github.com/user/repos', {
        method: 'POST',
        headers: this.headers(),
        body: JSON.stringify({
          name: repo,
          description: 'Prywatne dane rodzinnej aplikacji zakupowej Szopka',
          private: true,
          auto_init: false
        })
      });
      if (createRes.ok) {
        const created = await createRes.json();
        return { privateRepo: Boolean(created.private), fullName: created.full_name, autoCreated: true };
      }
      throw new Error(`Repozytorium ${detectedOwner}/${repo} nie istnieje i nie udało się go utworzyć automatycznie — utwórz prywatne repo ręcznie na GitHubie.`);
    }
    if (res.status === 403) {
      throw new Error('Token GitHub nie ma uprawnienia zapisu do tego prywatnego repozytorium.');
    }
    if (!res.ok) {
      throw new Error(`Błąd GitHub API (${res.status}).`);
    }
    const data = await res.json();
    return { privateRepo: Boolean(data.private), fullName: data.full_name, autoCreated: false };
  }

  async fetchRemoteRaw() {
    const res = await fetch(this.getApiUrl(), {
      headers: this.headers(),
      cache: 'no-store'
    });
    if (res.status === 404) return { exists: false, sha: null, state: null };
    if (!res.ok) throw new Error(`Błąd pobierania z GitHub (${res.status}).`);
    const data = await res.json();
    const rawJson = base64ToUtf8(data.content || '');
    const parsed = JSON.parse(rawJson);
    this.lastRemoteSha = data.sha || null;
    return { exists: true, sha: data.sha || null, state: parsed };
  }

  // Inteligentna synchronizacja dwukierunkowa: Pobierz -> Scal po updatedAt -> Wyślij jeśli trzeba
  async syncNow(getLocalState, applyMergedState, { pushLocal = true, reason = 'sync' } = {}) {
    if (!this.isConfigured()) return { skipped: true };
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return { skipped: true, offline: true };
    }
    if (this.isSyncing) {
      if (pushLocal) this.pendingPush = true;
      return { skipped: true, busy: true };
    }

    this.isSyncing = true;
    this.emitStatus();

    try {
      let attempt = 0;
      while (attempt < 2) {
        attempt += 1;
        const remote = await this.fetchRemoteRaw();
        const local = getLocalState();

        // Jeśli to tylko polling i zdalny plik nie istnieje jeszcze -> wyślij lokalny
        const merged = remote.exists ? mergeSharedStates(local, remote.state) : structuredClone(local);

        const localStr = JSON.stringify(local);
        const remoteStr = remote.exists ? JSON.stringify(remote.state) : '';
        const mergedStr = JSON.stringify(merged);

        if (mergedStr !== localStr) {
          applyMergedState(merged);
        }

        // Jeśli nie musimy wysyłać i chmura już jest identyczna ze scalonym stanem -> koniec!
        if (!pushLocal && remote.exists && mergedStr === remoteStr) {
          const nowIso = new Date().toISOString();
          this.saveConfig({ lastSyncAt: nowIso, lastError: null });
          return { ok: true, changed: mergedStr !== localStr, pushed: false };
        }

        if (remote.exists && mergedStr === remoteStr) {
          const nowIso = new Date().toISOString();
          this.saveConfig({ lastSyncAt: nowIso, lastError: null });
          return { ok: true, changed: mergedStr !== localStr, pushed: false };
        }

        // Wyślij scalony stan do GitHub
        const contentB64 = utf8ToBase64(JSON.stringify(merged, null, 2));
        const body = {
          message: `Szopka sync (${reason}) — ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`,
          content: contentB64
        };
        if (remote.sha) body.sha = remote.sha;

        const putRes = await fetch(this.getApiUrl(), {
          method: 'PUT',
          headers: this.headers(),
          body: JSON.stringify(body)
        });

        if (putRes.status === 409 && attempt < 2) {
          // Ktoś zapisał w dokładnie tej samej sekundzie — powtórz cykl pobierz -> scal -> wyślij!
          continue;
        }
        if (!putRes.ok) {
          const errTxt = await putRes.text().catch(() => '');
          throw new Error(`Błąd zapisu GitHub (${putRes.status}): ${errTxt.slice(0, 120)}`);
        }

        const putData = await putRes.json().catch(() => ({}));
        if (putData?.content?.sha) this.lastRemoteSha = putData.content.sha;
        const nowIso = new Date().toISOString();
        this.saveConfig({ lastSyncAt: nowIso, lastError: null });
        return { ok: true, changed: mergedStr !== localStr, pushed: true };
      }
      return { ok: true };
    } catch (err) {
      this.saveConfig({ lastError: err.message });
      throw err;
    } finally {
      this.isSyncing = false;
      this.emitStatus();
      if (this.pendingPush) {
        this.pendingPush = false;
        setTimeout(() => {
          this.syncNow(getLocalState, applyMergedState, { pushLocal: true, reason: 'queued-change' }).catch(() => {});
        }, 600);
      }
    }
  }
}

export const cloudSync = new CloudSync();
