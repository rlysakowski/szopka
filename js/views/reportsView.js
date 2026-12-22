// Zakładka 5: ✨ RAPORTY (wspólne trendy, nawyki, odznaki Co-op — ZERO rywalizacji!)
// + Modal Ustawień (Profil, Motyw Jasny/Ciemny, Synchronizacja GitHub, 1-klikowe linki dla Ewy i Agi)

import { store, APP_VERSION } from '../store.js';
import { cloudSync } from '../cloudSync.js';
import { vault } from '../vault.js';
import { computeHomeReports } from '../smartEngine.js';
import {
  computePriceComparisonReport,
  formatPln,
  getSavedGeminiKey,
  saveGeminiKey
} from '../receiptEngine.js';
import { openBasketEstimatorModal } from './receiptView.js';
import { esc, renderTopHeader } from '../ui.js';

export function renderReportsView(container, app) {
  const rep = computeHomeReports(store.state);
  const priceRep = computePriceComparisonReport(store.state);

  const header = renderTopHeader(app, {
    eyebrow: 'WSPÓLNE ODKRYCIA DOMU',
    title: 'Raporty i trendy',
    subtitle: 'Wspólne nawyki Waszej spiżarni — bez rankingów i rywalizacji 🤝'
  });

  container.innerHTML = `
    ${header}

    <!-- KPI domu -->
    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-val">${rep.totalTrips}</div>
        <div class="kpi-label">🛒 Zrealizowanych wypraw</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-val">${rep.totalBoughtItems}</div>
        <div class="kpi-label">🧺 Kupionych produktów</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-val">${rep.tripsLast30Days}</div>
        <div class="kpi-label">📅 Wypraw (ost. 30 dni)</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-val">${rep.planSuccessPct}%</div>
        <div class="kpi-label">🎯 Skuteczność planów</div>
      </div>
    </div>

    ${rep.totalTrips === 0 ? `
      <div class="card-accent">
        <h3>🌱 Silnik trendów właśnie się rozgrzewa!</h3>
        <p class="muted small" style="margin-top:6px">
          Po pierwszych zakończonych zakupach (przycisk <strong>„Zakupy zakończone”</strong>) pojawią się tu Wasze ulubione sklepy, Złota Dziesiątka produktów z rytmem zużycia w dniach, rozkład kategorii i dni zakupowych!
        </p>
      </div>
    ` : `
      <!-- Mapa ulubionych sklepów -->
      <div class="card">
        <h2 style="margin-bottom:10px">🗺️ Gdzie kupujecie najczęściej</h2>
        ${rep.storeStats.map(s => `
          <div class="bar-row">
            <div class="bar-row-top">
              <span>${s.emoji} ${esc(s.name)}</span>
              <span class="muted">${s.trips}× (${s.pct}%)</span>
            </div>
            <div class="bar-track">
              <div class="bar-fill" style="width:${Math.max(6, s.pct)}%;background:${esc(s.color)}"></div>
            </div>
          </div>
        `).join('')}
      </div>

      <!-- Złota Dziesiątka produktów -->
      <div class="card">
        <h2 style="margin-bottom:10px">⭐ Złota Dziesiątka domu</h2>
        ${rep.topProducts.map((p, idx) => `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 0;border-bottom:1px dashed var(--border)">
            <div style="min-width:0">
              <span class="dim small" style="margin-right:5px">${idx + 1}.</span>
              <strong>${esc(p.name)}</strong>
              ${p.avgCycleDays ? `<div class="xs muted">⏱️ Średnio co ok. <strong>${Math.round(p.avgCycleDays)} dni</strong></div>` : ''}
            </div>
            <span class="qty-tag">${p.count}×</span>
          </div>
        `).join('')}
      </div>

      <!-- Dni tygodnia -->
      <div class="card">
        <h2 style="margin-bottom:6px">📅 Wasz rytm tygodnia</h2>
        <p class="xs muted" style="margin-bottom:6px">W które dni najczęściej kończycie zakupy</p>
        <div class="weekday-bars">
          ${rep.weekdayStats.map(w => `
            <div class="weekday-col">
              <div class="xs muted" style="font-weight:700">${w.trips || ''}</div>
              <div class="weekday-bar-wrap">
                <div class="weekday-bar-fill" style="height:${w.trips ? Math.max(14, w.pct) : 4}%;opacity:${w.trips ? 1 : 0.2}"></div>
              </div>
              <div class="xs" style="font-weight:700">${w.label}</div>
            </div>
          `).join('')}
        </div>
      </div>

      <!-- Rozkład kategorii -->
      ${rep.categoryStats.length > 0 ? `
        <div class="card">
          <h2 style="margin-bottom:10px">🧺 Co najczęściej ląduje w koszyku</h2>
          ${rep.categoryStats.slice(0, 6).map(c => `
            <div class="bar-row">
              <div class="bar-row-top">
                <span>${c.emoji} ${esc(c.name)}</span>
                <span class="muted">${c.count} (${c.pct}%)</span>
              </div>
              <div class="bar-track">
                <div class="bar-fill" style="width:${Math.max(6, c.pct)}%;background:${esc(c.color)}"></div>
              </div>
            </div>
          `).join('')}
        </div>
      ` : ''}

      <!-- Produkty wędrowniczki -->
      ${rep.wanderingProducts.length > 0 ? `
        <div class="card">
          <h2 style="margin-bottom:6px">🧭 Produkty-wędrowniczki</h2>
          <p class="xs muted" style="margin-bottom:10px">Rzeczy najczęściej przenoszone ⇄ między sklepami — może warto zmienić ich domyślny sklep w Bazie?</p>
          ${rep.wanderingProducts.map(w => `
            <div style="display:flex;justify-content:space-between;padding:5px 0;border-bottom:1px dashed var(--border)">
              <strong>${esc(w.name)}</strong>
              <span class="moved-tag">⇄ ${w.count}×</span>
            </div>
          `).join('')}
        </div>
      ` : ''}
    `}

    <!-- Sekcja: 💰 Porównanie cen między sklepami (na bazie paragonów, z poszanowaniem marek!) -->
    <div class="section-head">
      <span class="section-title">💰 Ceny i porównanie sklepów</span>
      <button class="btn btn-secondary btn-xs" id="repOpenEstimatorBtn">💰 Kalkulator koszyka</button>
    </div>

    ${!priceRep.hasData ? `
      <div class="card">
        <h3>🧾 Brak jeszcze paragonów w bazie cen</h3>
        <p class="muted small" style="margin-top:5px">
          Dodaj paragon po zakończeniu zakupów (albo w zakładce <strong>🕰️ Historia</strong>), a pojawi się tu indeks cenowy sklepów, uczciwe porównanie 1:1 tych samych produktów i Kalkulator Koszyka!
        </p>
      </div>
    ` : `
      ${priceRep.storeIndex.length > 0 ? `
        <div class="card">
          <h2 style="margin-bottom:4px">🏷️ Średni poziom cen sklepów (pary 1:1)</h2>
          <p class="xs muted" style="margin-bottom:10px">Liczone wyłącznie na towarach prostych i tych samych markach/wariantach</p>
          ${priceRep.storeIndex.map(s => {
            const pctTxt = s.avgDiffPct === 0 ? 'w punkt średniej' : s.avgDiffPct < 0 ? `${s.avgDiffPct}% taniej` : `+${s.avgDiffPct}% drożej`;
            const color = s.avgDiffPct <= -2 ? 'var(--emerald)' : s.avgDiffPct >= 4 ? 'var(--rose)' : 'var(--accent)';
            const barW = Math.max(15, Math.min(100, 75 + s.avgDiffPct * 2));
            return `
              <div class="bar-row">
                <div class="bar-row-top">
                  <span>${s.emoji} ${esc(s.name)} <span class="xs dim">(${s.pairsCount} por.)</span></span>
                  <strong style="color:${color}">${pctTxt}</strong>
                </div>
                <div class="bar-track">
                  <div class="bar-fill" style="width:${barW}%;background:${color}"></div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      ` : ''}

      ${priceRep.comparisons.length > 0 ? `
        <div class="card">
          <h2 style="margin-bottom:10px">⚖️ Ten sam produkt w różnych sklepach</h2>
          ${priceRep.comparisons.slice(0, 10).map(c => `
            <div style="padding:9px 0;border-bottom:1px dashed var(--border)">
              <div class="card-row" style="margin-bottom:6px">
                <strong style="font-size:0.9rem">
                  ${esc(c.name)}${c.variantLabel ? ` • ${esc(c.variantLabel)}` : ''}
                  <span class="xs dim">(za 1 ${esc(c.baseUnit)})</span>
                </strong>
                ${c.matchType === 'exact_1to1'
                  ? `<span class="xs" style="color:var(--emerald);font-weight:800">✅ 1:1 • różn. ${formatPln(c.diff)}</span>`
                  : `<span class="xs" style="color:var(--warn-text);font-weight:800">⚠️ różne marki</span>`
                }
              </div>
              <div style="display:grid;grid-template-columns:repeat(${Math.min(3, c.stores.length)},1fr);gap:6px">
                ${c.stores.slice(0, 3).map(st => `
                  <div class="card-soft" style="margin:0;padding:7px 8px;text-align:center;${st.isBest ? 'border-color:var(--emerald)' : ''}">
                    <div class="xs muted">${st.storeEmoji} ${esc(st.storeName)}</div>
                    ${st.variantLabel && c.matchType !== 'exact_1to1' ? `<div class="xs dim">${esc(st.variantLabel)}</div>` : ''}
                    <strong style="font-size:0.86rem;${st.isBest ? 'color:var(--emerald)' : ''}">${formatPln(st.unitPrice)}</strong>
                  </div>
                `).join('')}
              </div>
            </div>
          `).join('')}
        </div>
      ` : `
        <div class="card-soft small muted">
          🧾 Zapisano już <strong>${priceRep.totalRecords}</strong> cen z paragonów. Gdy ten sam produkt (i wariant) pojawi się na paragonie z drugiego sklepu, pokażemy tu porównanie cen!
        </div>
      `}

      ${priceRep.excludedNames.length > 0 ? `
        <div class="card-soft xs muted" style="display:flex;justify-content:space-between;gap:8px;align-items:center">
          <span>⚪ Poza rankingiem sklepów (różne jakości): <strong>${esc(priceRep.excludedNames.slice(0, 4).join(', '))}${priceRep.excludedNames.length > 4 ? '…' : ''}</strong></span>
        </div>
      ` : ''}
    `}

    <!-- Wspólne odznaki Co-op -->
    <div class="section-head">
      <span class="section-title">🏅 Wspólne odznaki domu (${rep.unlockedBadgesCount}/${rep.badges.length})</span>
    </div>
    <div class="badges-grid" style="margin-bottom:14px">
      ${rep.badges.map(b => `
        <div class="badge-tile ${b.unlocked ? 'unlocked' : ''}">
          <div style="font-size:1.5rem;margin-bottom:4px">${b.emoji} ${b.unlocked ? '<span style="font-size:0.75rem;color:var(--emerald)">✓</span>' : ''}</div>
          <div style="font-weight:800;font-size:0.86rem">${esc(b.name)}</div>
          <div class="xs muted" style="margin-top:3px">${esc(b.desc)}</div>
        </div>
      `).join('')}
    </div>

    <!-- Szybki dostęp do Ustawień i Zaproszeń dla Ewy i Agi -->
    <div class="card-soft">
      <div class="card-row">
        <div>
          <strong>☁️ Współdzielenie i Link dla Agi</strong>
          <div class="xs muted">Konfiguracja GitHub, link dla Ewy i tryb gościa dla Agi</div>
        </div>
        <button class="btn btn-primary btn-sm" data-action="open-settings">⚙️ Otwórz</button>
      </div>
    </div>
  `;

  container.onclick = (e) => {
    if (app.handleGlobalClick(e)) return;
    if (e.target.closest('#repOpenEstimatorBtn')) {
      openBasketEstimatorModal(app);
    }
  };
}

// ============================================================================
// MODAL USTAWIEŃ (Profil, Wygląd, Synchronizacja GitHub, Linki dla Ewy i Agi, Kopia)
// ============================================================================
export function openSettingsModal(app) {
  const renderSheet = (sheet) => {
    const members = store.getMembers();
    const prefs = store.prefs;
    const sync = cloudSync.config;
    const isSyncReady = cloudSync.isConfigured();

    sheet.innerHTML = `
      <div class="modal-handle"></div>
      <div class="modal-head">
        <div>
          <div class="eyebrow">USTAWIENIA • SZOPKA v${APP_VERSION}</div>
          <h2>Profil, wygląd i chmura</h2>
        </div>
        <button class="icon-btn icon-btn-sm" data-modal-close>✕</button>
      </div>

      <!-- 0. Wersja aplikacji i wymuszenie aktualizacji (1 klik — jak w Training app!) -->
      <div class="card-soft" style="display:flex;align-items:center;justify-content:space-between;gap:10px">
        <div>
          <div style="font-weight:800;font-size:0.92rem">Szopka <span class="store-tag" style="background:var(--emerald-soft);color:var(--emerald);border-color:transparent">v${APP_VERSION}</span></div>
          <div class="xs muted" style="margin-top:2px">Twoje listy, historia i klucze są w pełni bezpieczne</div>
        </div>
        <button type="button" class="btn btn-primary btn-sm" id="forceUpdateAppBtn" style="flex-shrink:0">
          🔄 Pobierz nową wersję
        </button>
      </div>

      <!-- 1. Kim jesteś na tym iPhonie? -->
      <div class="card-soft">
        <div class="field-label">Kim jesteś na tym telefonie?</div>
        <div class="pills-row" style="margin-bottom:8px">
          ${members.map(m => `
            <button type="button" class="pill ${prefs.activeMemberId === m.id ? 'active' : ''}" data-set-me="${esc(m.id)}">
              ${m.emoji} ${esc(m.name)}
            </button>
          `).join('')}
        </div>
        <p class="xs muted">Każdy iPhone zapamiętuje swój profil osobno (np. Robert na 15 Pro Max, Ewa na 12).</p>
      </div>

      <!-- 2. Wygląd i humor (lokalne na tym telefonie) -->
      <div class="card-soft">
        <div class="field">
          <label class="field-label">Motyw kolorów (niezależny na każdym telefonie)</label>
          <div class="segmented" style="margin-bottom:0">
            <button type="button" class="seg-btn ${prefs.theme === 'light' ? 'active' : ''}" data-set-theme="light">☀️ Jasny (sklep)</button>
            <button type="button" class="seg-btn ${prefs.theme === 'dark' ? 'active' : ''}" data-set-theme="dark">🌙 Ciemny</button>
          </div>
        </div>
        <div class="field">
          <label class="field-label">Rozmiar czcionki</label>
          <div class="segmented" style="margin-bottom:0">
            <button type="button" class="seg-btn ${prefs.fontScale === 'md' ? 'active' : ''}" data-set-font="md">Średni</button>
            <button type="button" class="seg-btn ${prefs.fontScale === 'lg' ? 'active' : ''}" data-set-font="lg">Duży</button>
            <button type="button" class="seg-btn ${prefs.fontScale === 'xl' ? 'active' : ''}" data-set-font="xl">Bardzo duży</button>
          </div>
        </div>
        <div class="field" style="margin-bottom:0">
          <label class="field-label">Humor i dźwięki</label>
          <div class="btn-row">
            <button type="button" class="btn btn-secondary btn-sm" id="toggleHumorBtn">
              ${prefs.humorMode === 'fun' ? '😄 Humor: Wesoły' : '🙂 Humor: Spokojny'}
            </button>
            <button type="button" class="btn btn-secondary btn-sm" id="toggleSoundBtn">
              ${prefs.soundEnabled ? '🔔 Dźwięki: ON' : '🔕 Dźwięki: OFF'}
            </button>
          </div>
        </div>
      </div>

      <!-- 3. Synchronizacja przez prywatne repo GitHub (jak w Training app!) -->
      <div class="card" style="border-color:var(--border-strong)">
        <div class="eyebrow">☁️ WSPÓŁDZIELENIE (GITHUB)</div>
        <h3 style="margin-bottom:6px">Synchronizacja Robert ↔ Ewa ↔ Aga</h3>
        <p class="xs muted" style="margin-bottom:10px">
          Działa tak jak w <strong>Training app</strong> (darmowe prywatne repozytorium GitHub) + inteligentne scalanie, żebyście nigdy nie nadpisali swoich zmian!
        </p>

        <div class="field">
          <label class="field-label">Nazwa prywatnego repozytorium</label>
          <input class="input" id="ghRepo" value="${esc(sync.repo || 'szopka-data')}" placeholder="szopka-data" />
        </div>
        <div class="field">
          <label class="field-label">GitHub Token (Classic z uprawnieniem „repo” lub Fine-Grained dla tego repo)</label>
          <input class="input" id="ghToken" type="password" value="${esc(sync.token || '')}" placeholder="ghp_... lub github_pat_..." autocomplete="off" />
        </div>
        <div class="btn-row" style="margin-bottom:8px">
          <button class="btn btn-primary btn-sm" id="ghTestSaveBtn">🔌 Połącz i przetestuj</button>
          <button class="btn btn-secondary btn-sm" id="ghSyncNowBtn" ${!isSyncReady ? 'disabled' : ''}>🔄 Synchronizuj teraz</button>
        </div>
        <div class="xs muted" id="ghStatusMsg">
          ${sync.lastError
            ? `<span style="color:var(--rose)">⚠️ ${esc(sync.lastError)}</span>`
            : isSyncReady
              ? `✅ Połączono z <strong>${esc(sync.owner)}/${esc(sync.repo)}</strong>${sync.lastSyncAt ? ` • ost. sync: ${new Date(sync.lastSyncAt).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' })}` : ''}`
              : 'Wpisz token GitHub, aby włączyć wspólne listy między telefonami.'}
        </div>
      </div>

      <!-- 4. 1-klikowe linki zaproszeniowe dla Ewy i Agi -->
      <div class="card">
        <div class="eyebrow">🔗 ZAPROSZENIA 1 KLIKNIĘCIEM</div>
        <h3 style="margin-bottom:6px">Wyślij link na Messengerze</h3>
        <p class="xs muted" style="margin-bottom:10px">
          ${isSyncReady
            ? 'Link zawiera bezpieczną konfigurację synchronizacji (w części #hash) — Ewa i Aga nic nie muszą wpisywać!'
            : 'Skonfiguruj najpierw token GitHub powyżej, żeby linki automatycznie podłączyły wspólną chmurę (możesz też już podejrzeć widok Agi).'}
        </p>
        <div style="display:flex;flex-direction:column;gap:8px">
          <button class="btn btn-secondary btn-block" id="copyEwaLinkBtn">👩 Kopiuj link zaproszenia dla Ewy (iPhone 12)</button>
          <button class="btn btn-secondary btn-block" id="copyAgaLinkBtn">👧 Kopiuj link „Lista życzeń” dla Agi</button>
          <button class="btn btn-ghost btn-sm btn-block" id="previewAgaBtn">👁️ Podejrzyj jak wygląda ekran Agi</button>
        </div>
      </div>

      <!-- 4b. Skaner paragonów AI (opcjonalny klucz Gemini API — tylko lokalnie!) -->
      <div class="card-soft">
        <div class="eyebrow">📸 SKANER PARAGONÓW AI (OPCJONALNIE)</div>
        <div class="field" style="margin-bottom:8px">
          <label class="field-label">Darmowy klucz Gemini API (z Google AI Studio — zapisany TYLKO na tym telefonie)</label>
          <input class="input" id="geminiKeyInput" type="password" value="${esc(getSavedGeminiKey())}" placeholder="AIza..." autocomplete="off" />
        </div>
        <button class="btn btn-secondary btn-sm" id="saveGeminiKeyBtn">💾 Zapisz klucz Gemini</button>
        <p class="xs muted" style="margin-top:6px">Bez klucza zawsze działa wklejanie tekstu z Apple Live Text (100% lokalnie).</p>
      </div>

      <!-- 5. Kopia zapasowa JSON / SZ1 -->
      <div class="card-soft">
        <div class="field-label">Kopia zapasowa i eksport danych (w tym pełna historia)</div>
        <div class="btn-row">
          <button class="btn btn-secondary btn-sm" id="exportJsonBtn">⬇️ Pobierz JSON</button>
          <button class="btn btn-secondary btn-sm" id="copyCodeBtn">📋 Kopiuj kod SZ1</button>
          <button class="btn btn-secondary btn-sm" id="importCodeBtn">⬆️ Wczytaj kopię</button>
        </div>
      </div>
    `;

    // Wymuszenie natychmiastowego pobrania nowej wersji z GitHub Pages (jak w Training app)
    sheet.querySelector('#forceUpdateAppBtn').addEventListener('click', async () => {
      app.toast('🔄 Pobieram najnowszą wersję Szopki (dane są bezpieczne)...', 4000);
      try {
        if ('caches' in window) {
          const keys = await caches.keys();
          await Promise.all(keys.map(k => caches.delete(k)));
        }
        if ('serviceWorker' in navigator) {
          const regs = await navigator.serviceWorker.getRegistrations();
          await Promise.all(regs.map(r => r.update().catch(() => {})));
          await Promise.all(regs.map(r => r.unregister().catch(() => {})));
        }
      } catch {}
      const cleanUrl = window.location.origin + window.location.pathname + '?v=' + Date.now();
      window.location.replace(cleanUrl);
    });

    // Zdarzenia profilu i wyglądu
    sheet.querySelectorAll('[data-set-me]').forEach(b => b.addEventListener('click', () => {
      store.updatePrefs({ activeMemberId: b.dataset.setMe });
      app.toast(`👤 Aktywny profil: ${store.getActiveMember().name}`);
      renderSheet(sheet);
    }));
    sheet.querySelectorAll('[data-set-theme]').forEach(b => b.addEventListener('click', () => {
      store.updatePrefs({ theme: b.dataset.setTheme });
      renderSheet(sheet);
    }));
    sheet.querySelectorAll('[data-set-font]').forEach(b => b.addEventListener('click', () => {
      store.updatePrefs({ fontScale: b.dataset.setFont });
      renderSheet(sheet);
    }));
    sheet.querySelector('#toggleHumorBtn').addEventListener('click', () => {
      store.updatePrefs({ humorMode: store.prefs.humorMode === 'fun' ? 'calm' : 'fun' });
      renderSheet(sheet);
    });
    sheet.querySelector('#toggleSoundBtn').addEventListener('click', () => {
      store.updatePrefs({ soundEnabled: !store.prefs.soundEnabled });
      renderSheet(sheet);
    });

    // GitHub Sync
    sheet.querySelector('#ghTestSaveBtn').addEventListener('click', async () => {
      const repo = sheet.querySelector('#ghRepo').value.trim() || 'szopka-data';
      const token = sheet.querySelector('#ghToken').value.trim();
      const statusEl = sheet.querySelector('#ghStatusMsg');
      cloudSync.saveConfig({ repo, token, enabled: Boolean(token) });
      statusEl.textContent = '⏳ Łączę z GitHubem...';
      try {
        const res = await cloudSync.testConnection();
        cloudSync.saveConfig({ enabled: true, lastError: null });
        await store.syncWithCloud({ pushLocal: true, reason: 'initial-setup' });
        app.toast(res.autoCreated
          ? `✅ Utworzono prywatne repo ${res.fullName} i zsynchronizowano!`
          : `✅ Połączono z ${res.fullName}!`);
        renderSheet(sheet);
      } catch (err) {
        statusEl.innerHTML = `<span style="color:var(--rose)">⚠️ ${esc(err.message)}</span>`;
      }
    });

    sheet.querySelector('#ghSyncNowBtn').addEventListener('click', async () => {
      const statusEl = sheet.querySelector('#ghStatusMsg');
      statusEl.textContent = '🔄 Synchronizuję...';
      try {
        await store.syncWithCloud({ pushLocal: true, reason: 'manual' });
        app.toast('☁️ Zsynchronizowano!');
        renderSheet(sheet);
      } catch (err) {
        statusEl.innerHTML = `<span style="color:var(--rose)">⚠️ ${esc(err.message)}</span>`;
      }
    });

    // Linki zaproszeniowe
    sheet.querySelector('#copyEwaLinkBtn').addEventListener('click', () => {
      const url = cloudSync.buildInviteUrl({ role: 'ewa', guest: false });
      copyTextWithFallback(app, url, '👩 Skopiowano link dla Ewy! Wyślij go na Messengerze.');
    });
    sheet.querySelector('#copyAgaLinkBtn').addEventListener('click', () => {
      const url = cloudSync.buildInviteUrl({ role: 'aga', guest: true });
      copyTextWithFallback(app, url, '👧 Skopiowano link „Lista życzeń” dla Agi!');
    });
    sheet.querySelector('#previewAgaBtn').addEventListener('click', () => {
      app.closeModal();
      app.enterGuestMode('aga');
    });

    // Klucz Gemini API (lokalny)
    sheet.querySelector('#saveGeminiKeyBtn').addEventListener('click', () => {
      const k = sheet.querySelector('#geminiKeyInput').value.trim();
      saveGeminiKey(k);
      app.toast(k ? '🔑 Zapisano klucz Gemini API (tylko lokalnie)' : 'Usunięto klucz Gemini API');
    });

    // Backup
    sheet.querySelector('#exportJsonBtn').addEventListener('click', () => {
      const blob = new Blob([store.exportJsonString()], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `szopka-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      app.toast('⬇️ Pobrano plik kopii zapasowej JSON');
    });
    sheet.querySelector('#copyCodeBtn').addEventListener('click', () => {
      const code = vault.encodeSaveCode(store.state);
      copyTextWithFallback(app, code, '📋 Skopiowano kod kopii zapasowej SZ1!');
    });
    sheet.querySelector('#importCodeBtn').addEventListener('click', () => {
      const pasted = prompt('Wklej kod SZ1:... lub zawartość pliku JSON:');
      if (!pasted) return;
      try {
        store.importFromCodeOrJson(pasted);
        app.toast('✅ Wczytano kopię zapasową!');
        renderSheet(sheet);
      } catch (err) {
        app.toast('⚠️ ' + err.message);
      }
    });
  };

  app.openModal('', (sheet) => renderSheet(sheet));
}

function copyTextWithFallback(app, text, okMsg) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text)
      .then(() => app.toast(okMsg, 3500))
      .catch(() => { prompt('Skopiuj ręcznie poniższy link/kod:', text); });
  } else {
    prompt('Skopiuj ręcznie poniższy link/kod:', text);
  }
}
