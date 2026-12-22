// Silnik inteligencji zakupowej Szopki:
// - polska normalizacja + tolerancja literówek (np. "jakblka", "losos", "oplatek")
// - inteligentny parser naturalnych wpisów ("6 dużych jabłek na szarlotkę", "mleko 2l")
// - detektor duplikatów w Backlogu i otwartych listach
// - algorytm uczenia się nawyków (rytm zużycia, preferowany sklep, pary koszykowe, ostatnia ilość)
// - bezrywalizacyjne raporty domowe i wspólne odznaki Co-op

import { COOP_BADGES } from './data/humor.js';
import { CATEGORIES, getPriorityMeta, getItemAgeDays } from './data/stores.js';

// Waga sortowania na liście „Do kupienia”:
// „Na już” zawsze na samej górze, a produkty „Przy okazji” z każdym dniem leżakowania wspinają się wyżej!
export function computeItemUrgencyScore(item) {
  const meta = getPriorityMeta(item.priority || 'none');
  const ageDays = getItemAgeDays(item.createdAt);
  return meta.baseScore + ageDays * meta.ageBoostPerDay;
}

export function normalizePl(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l')
    .replace(/[^a-z0-9\s.,/-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Prosta odległość Levenshteina do wyłapywania literówek typu "jakblka" -> "jablka"
function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  if (Math.abs(a.length - b.length) > 3) return 4;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  const curr = new Array(b.length + 1);
  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j++) prev[j] = curr[j];
  }
  return prev[b.length];
}

export function matchCatalogScore(queryNorm, catalogItem) {
  if (!queryNorm) return 0;
  const nameNorm = normalizePl(catalogItem.name);
  const aliasesNorm = (catalogItem.aliases || []).map(normalizePl);
  const candidates = [nameNorm, ...aliasesNorm];

  for (const c of candidates) {
    if (!c) continue;
    if (c === queryNorm) return 100;
    if (c.startsWith(queryNorm)) return 88;
    if (queryNorm.startsWith(c) && c.length >= 4) return 82;
    if (c.includes(queryNorm) && queryNorm.length >= 3) return 72;
  }

  // Porównanie po słowach (z tolerancją 1-2 literówek, np. "jakblka" vs "jablka")
  const qWords = queryNorm.split(' ').filter(w => w.length >= 3);
  if (!qWords.length) return 0;

  let best = 0;
  for (const c of candidates) {
    const cWords = c.split(/[\s/]+/).filter(w => w.length >= 3);
    for (const qw of qWords) {
      for (const cw of cWords) {
        if (cw === qw) {
          best = Math.max(best, 78);
        } else if (cw.startsWith(qw) || qw.startsWith(cw)) {
          best = Math.max(best, 66);
        } else if (qw.length >= 4 && cw.length >= 4) {
          const dist = levenshtein(qw, cw);
          if (dist <= 1) best = Math.max(best, 64);
          else if (dist === 2 && Math.min(qw.length, cw.length) >= 6) best = Math.max(best, 52);
        }
      }
    }
  }
  return best;
}

export function searchCatalog(query, catalog, limit = 8) {
  const qNorm = normalizePl(query);
  if (!qNorm) return [];
  const scored = catalog
    .filter(c => !c.deletedAt)
    .map(c => ({ item: c, score: matchCatalogScore(qNorm, c) }))
    .filter(x => x.score >= 52)
    .sort((a, b) => b.score - a.score || a.item.name.localeCompare(b.item.name, 'pl'));
  return scored.slice(0, limit).map(x => x.item);
}

// Inteligentny parser tekstu (np. "6 dużych jabłek na szarlotkę", "mleko 2l", "prezent dla Laury - herbata poziomkowa")
export function parseNaturalProductLine(rawLine, catalog) {
  // Usuń tylko punktory list ("- ", "• ", "1. ", "2) "), ale NIE zjadaj ilości typu "6 dużych jabłek"!
  const original = String(rawLine || '')
    .trim()
    .replace(/^(?:[-•*▪︎]+|\d+[.)])\s+/, '')
    .trim();
  if (!original) return null;

  let working = original;
  let qty = '';
  let note = '';

  // 1. Separacja notatki po myślniku " - " lub w nawiasie "(...)"
  const parenMatch = working.match(/\(([^)]+)\)/);
  if (parenMatch) {
    note = parenMatch[1].trim();
    working = working.replace(parenMatch[0], ' ').replace(/\s+/g, ' ').trim();
  }
  const dashIdx = working.indexOf(' - ');
  if (dashIdx > 2) {
    const extra = working.slice(dashIdx + 3).trim();
    note = note ? `${note}, ${extra}` : extra;
    working = working.slice(0, dashIdx).trim();
  }

  // 2. Wyciągnięcie ilości na początku lub końcu (np. "2 l", "500g", "6 szt", "2x", "1,5 kg")
  const unitRegexEnd = /\b(\d+(?:[.,]\d+)?\s*(?:kg|g|dag|dkg|l|ml|szt\.?|op\.?|opak\.?|but\.?|słoik(?:i|ów)?|puszk(?:a|i|ek)|kostk(?:a|i)|rolk(?:a|i)|pęczek|pęczki|bochenek|zgrzewk(?:a|i)|x))\s*$/i;
  const unitRegexStart = /^(\d+(?:[.,]\d+)?\s*(?:kg|g|dag|dkg|l|ml|szt\.?|op\.?|opak\.?|but\.?|słoik(?:i|ów)?|puszk(?:a|i|ek)|kostk(?:a|i)|rolk(?:a|i)|pęczek|pęczki|bochenek|zgrzewk(?:a|i)|x))\s+/i;
  const bareNumStart = /^(\d+)\s+(?!%)(.+)$/;

  let m = working.match(unitRegexEnd);
  if (m) {
    qty = m[1].trim();
    working = working.slice(0, m.index).trim();
  } else {
    m = working.match(unitRegexStart);
    if (m) {
      qty = m[1].trim();
      working = working.slice(m[0].length).trim();
    } else {
      m = working.match(bareNumStart);
      if (m && Number(m[1]) > 0 && Number(m[1]) <= 99) {
        qty = `${m[1]} szt.`;
        working = m[2].trim();
      }
    }
  }

  // 3. Frazy opisowe na końcu (np. "do jedzenia i na szarlotkę", "w kawałku", "na rosół") oraz przymiotniki na początku ("dużych")
  const leadAdjRegex = /^(dużych|duzych|duże|duze|małych|malych|małe|male|świeżych|swiezych)\s+/i;
  const adjM = working.match(leadAdjRegex);
  if (adjM) {
    note = note ? `${adjM[1].toLowerCase()}, ${note}` : adjM[1].toLowerCase();
    working = working.slice(adjM[0].length).trim();
  }

  const descRegex = /\b(do jedzeni.*|na szarlotk.*|w kawalk.*|w kawałk.*|na rosol.*|na rosół.*|do zupy.*|do pieczenia.*)/i;
  const dm = working.match(descRegex);
  if (dm && dm.index > 2) {
    const descPart = working.slice(dm.index).trim();
    note = note ? `${note}, ${descPart}` : descPart;
    working = working.slice(0, dm.index).trim();
  }

  // 4. Dopasowanie do katalogu:
  // ZASADA: NIGDY nie podmieniamy po cichu nazwy użytkownika na inny produkt (np. "kaszanka" -> "kasza")!
  // Automatycznie łączymy z bazą TYLKO przy dokładnym trafieniu nazwy (z ignorowaniem polskich znaków)
  // lub dokładnym trafieniu aliasu (np. literówka "jakblka" -> "Jabłka", "losos" -> "Łosoś").
  const workingNorm = normalizePl(working);
  let exactMatch = null;
  if (workingNorm && !normalizePl(original).startsWith('prezent')) {
    exactMatch = (catalog || []).find(c => {
      if (c.deletedAt) return false;
      if (normalizePl(c.name) === workingNorm) return true;
      return (c.aliases || []).some(a => normalizePl(a) === workingNorm);
    }) || null;
  }

  const isStrongMatch = Boolean(exactMatch);
  const matched = exactMatch;

  let finalName = isStrongMatch ? matched.name : (working.charAt(0).toUpperCase() + working.slice(1));
  const guessedCat = guessCategoryFromText(original);
  // Jeśli produkt NIE jest w bazie, ustawiamy 'uncategorized' (trafi do sekcji „❓ Brak kategorii”
  // z podpowiedzią suggestedCategory — użytkownik 1 klikiem 💾 zatwierdzi lub 📂 zmieni!)
  let finalCategory = isStrongMatch ? matched.category : 'uncategorized';
  let isOneOff = normalizePl(original).startsWith('prezent') || normalizePl(original).includes('oplatek');

  return {
    raw: original,
    name: finalName,
    catalogId: isStrongMatch ? matched.id : null,
    category: finalCategory,
    suggestedCategory: isStrongMatch ? matched.category : guessedCat,
    qty,
    note,
    suggestedStoreId: isStrongMatch ? matched.defaultStoreId : null,
    isOneOff,
    matchedCatalog: isStrongMatch ? matched : null
  };
}

export function guessCategoryFromText(text) {
  const n = normalizePl(text);
  if (/prezent|oplatek|papier do pakowania|wstazk|swieczk|choink/.test(n)) return 'gifts';
  if (/zmywark|domestos|toalet|szampon|mydl|pasta do zeb|papier toalet|proszek|plyn do|krem|dezodorant|rossmann|komink|szyb/.test(n)) return 'cleaning';
  if (/wino|prosecco|piwo|sok|woda|cola|tonik|szampan/.test(n)) return 'drinks';
  if (/jablk|jakblk|mandarynk|ziemniak|kapust|grzyb|pomidor(?!.*pusz)|ogor|banan|cebul|marchew|cytryn|salat|warzyw|owoc/.test(n)) return 'produce';
  if (/chleb|bulk|bagietk|tost|tortill|drozd/.test(n)) return 'bakery';
  if (/mlek|jajk|masl|ser|twarog|jogurt|smietan|mozzarell|kefir/.test(n)) return 'dairy';
  if (/losos|kurczak|kura|szynk|kielbas|kaszank|mies|boczek|sledz|ryb|indyk|wedlin|parowk|makrel/.test(n)) return 'meat_fish';
  if (/uszk|pierog|mrozon|lody|frytk|pizz/.test(n)) return 'frozen';
  if (/czekolad|ciastk|chips|baton|piernik|cukierk|slodycz/.test(n)) return 'snacks';
  return 'pantry';
}

// Sprawdza, gdzie dany produkt już aktualnie się znajduje (do inteligentnych podpowiedzi w liście!)
export function getItemLocationStatus(catalogId, name, currentListId, state) {
  const norm = normalizePl(name);
  const same = (it) => {
    if (catalogId && it.catalogId && it.catalogId === catalogId) return true;
    const inorm = normalizePl(it.name);
    return Boolean(norm && inorm && inorm === norm);
  };

  if (currentListId) {
    const curList = (state.lists || []).find(l => l.id === currentListId && !l.deletedAt);
    if (curList) {
      const hit = (curList.items || []).find(i => !i.deletedAt && !i.bought && same(i));
      if (hit) return { status: 'on_this_list', item: hit };
    }
  }

  const blHit = (state.backlog || []).find(i => !i.deletedAt && same(i));
  if (blHit) return { status: 'in_backlog', item: blHit };

  for (const l of (state.lists || [])) {
    if (l.deletedAt || l.status !== 'active' || l.id === currentListId) continue;
    const hit = (l.items || []).find(i => !i.deletedAt && !i.bought && same(i));
    if (hit) {
      const st = (state.stores || []).find(s => s.id === l.storeId);
      return { status: 'on_other_list', list: l, store: st, item: hit };
    }
  }
  return null;
}

// ============================================================================
// DETEKTOR DUPLIKATÓW (w Backlogu i aktywnych Listach)
// ============================================================================
export function findDuplicates(name, catalogId, state) {
  const norm = normalizePl(name);
  if (!norm) return [];
  const hits = [];

  const isSame = (item) => {
    if (catalogId && item.catalogId && item.catalogId === catalogId) return true;
    const itemNorm = normalizePl(item.name);
    if (!itemNorm) return false;
    if (itemNorm === norm) return true;
    if (norm.length >= 4 && itemNorm.length >= 4) {
      if (itemNorm.includes(norm) || norm.includes(itemNorm)) return true;
      if (levenshtein(itemNorm, norm) <= 1) return true;
    }
    return false;
  };

  (state.backlog || []).filter(i => !i.deletedAt).forEach(item => {
    if (isSame(item)) {
      hits.push({ where: 'backlog', locationLabel: 'Do kupienia', item });
    }
  });

  (state.lists || []).filter(l => !l.deletedAt && l.status === 'active').forEach(list => {
    const store = (state.stores || []).find(s => s.id === list.storeId);
    (list.items || []).filter(i => !i.deletedAt && !i.bought).forEach(item => {
      if (isSame(item)) {
        hits.push({
          where: 'list',
          listId: list.id,
          locationLabel: store ? `${store.emoji} ${store.name}` : list.title,
          item
        });
      }
    });
  });

  return hits;
}

// ============================================================================
// STATYSTYKI PRODUKTÓW Z HISTORII (Uczenie się nawyków)
// ============================================================================
export function computeProductLearningMap(state) {
  const history = (state.history || []).filter(h => !h.deletedAt);
  const byKey = new Map();

  // Sortujemy chronologicznie (od najstarszych do najnowszych)
  const sorted = [...history].sort((a, b) => (a.completedAt || 0) - (b.completedAt || 0));

  for (const trip of sorted) {
    const ts = trip.completedAt || Date.now();
    for (const it of (trip.boughtItems || [])) {
      const key = it.catalogId || ('name:' + normalizePl(it.name));
      if (!byKey.has(key)) {
        byKey.set(key, {
          key,
          catalogId: it.catalogId || null,
          name: it.name,
          category: it.category || 'pantry',
          count: 0,
          timestamps: [],
          storeCounts: {},
          lastQty: '',
          lastNote: '',
          movedCount: 0
        });
      }
      const rec = byKey.get(key);
      rec.count += 1;
      rec.timestamps.push(ts);
      if (trip.storeId) {
        rec.storeCounts[trip.storeId] = (rec.storeCounts[trip.storeId] || 0) + 1;
        rec.lastStoreId = trip.storeId;
      }
      if (it.qty) rec.lastQty = it.qty;
      if (it.note) rec.lastNote = it.note;
      if (it.movedFromStoreId) rec.movedCount += 1;
    }
  }

  // Oblicz średni odstęp dni (EWMA — waga na nowsze zakupy) i ulubiony sklep
  const now = Date.now();
  for (const rec of byKey.values()) {
    rec.lastBoughtAt = rec.timestamps[rec.timestamps.length - 1] || 0;
    rec.daysSinceLast = rec.lastBoughtAt ? Math.max(0, Math.round((now - rec.lastBoughtAt) / 86400000)) : null;

    if (rec.timestamps.length >= 2) {
      const gaps = [];
      for (let i = 1; i < rec.timestamps.length; i++) {
        const d = (rec.timestamps[i] - rec.timestamps[i - 1]) / 86400000;
        if (d >= 0.5 && d <= 90) gaps.push(d);
      }
      if (gaps.length) {
        let ewma = gaps[0];
        for (let i = 1; i < gaps.length; i++) {
          ewma = ewma * 0.4 + gaps[i] * 0.6;
        }
        rec.avgCycleDays = Math.max(1, Math.round(ewma * 10) / 10);
      } else {
        rec.avgCycleDays = null;
      }
    } else {
      rec.avgCycleDays = null;
    }

    // Najczęstszy sklep
    let bestStore = null;
    let bestCount = 0;
    for (const [sid, cnt] of Object.entries(rec.storeCounts)) {
      if (cnt > bestCount) {
        bestCount = cnt;
        bestStore = sid;
      }
    }
    rec.learnedStoreId = bestStore;
  }

  return byKey;
}

// Podpowiedź sklepu WYŁĄCZNIE na bazie ostatnich zrobionych zakupów lub jawnego przypisania w bazie (ZERO zgadywania!)
export function predictBestStoreId(itemOrCatalog, state, learningMap = null) {
  const map = learningMap || computeProductLearningMap(state);
  const key = itemOrCatalog.catalogId || itemOrCatalog.id || ('name:' + normalizePl(itemOrCatalog.name));
  const learned = map.get(key) || map.get('name:' + normalizePl(itemOrCatalog.name));

  // 1. Ostatni realnie zrealizowany sklep z historii (lub najczęstszy)
  if (learned && (learned.lastStoreId || learned.learnedStoreId)) {
    return learned.lastStoreId || learned.learnedStoreId;
  }

  // 2. Jawnie przypisany sklep na elemencie lub w bazie produktów (np. Bagietka -> Piekarnia Piętka, Makrela -> Lewiatan, Papier -> Pepco)
  if (itemOrCatalog.suggestedStoreId) return itemOrCatalog.suggestedStoreId;
  if (itemOrCatalog.defaultStoreId) return itemOrCatalog.defaultStoreId;

  if (itemOrCatalog.catalogId) {
    const catEntry = (state.catalog || []).find(c => c.id === itemOrCatalog.catalogId && !c.deletedAt);
    if (catEntry && catEntry.defaultStoreId) return catEntry.defaultStoreId;
  }

  // 3. Brak historii i brak jawnego przypisania -> zostaw puste (null), nie zgadujemy!
  return null;
}

// Inteligentne podpowiedzi produktów do dodania (rytm zużycia + pary koszykowe + klasyki)
export function getSmartSuggestions(state, limit = 8) {
  const map = computeProductLearningMap(state);
  const activeKeys = new Set();

  (state.backlog || []).filter(i => !i.deletedAt).forEach(i => {
    if (i.catalogId) activeKeys.add(i.catalogId);
    activeKeys.add('name:' + normalizePl(i.name));
  });
  (state.lists || []).filter(l => !l.deletedAt && l.status === 'active').forEach(l => {
    (l.items || []).filter(i => !i.deletedAt && !i.bought).forEach(i => {
      if (i.catalogId) activeKeys.add(i.catalogId);
      activeKeys.add('name:' + normalizePl(i.name));
    });
  });

  const suggestions = [];

  // 1. Produkty, którym zbliża się cykl zużycia (z historii — pomijamy jednorazowe!)
  for (const rec of map.values()) {
    if (rec.category === 'one_off') continue;
    if (activeKeys.has(rec.key) || (rec.catalogId && activeKeys.has(rec.catalogId))) continue;
    let score = 0;
    let reason = '';

    if (rec.avgCycleDays && rec.daysSinceLast !== null) {
      const ratio = rec.daysSinceLast / rec.avgCycleDays;
      if (ratio >= 0.75) {
        score = 60 + Math.min(40, ratio * 25) + Math.min(15, rec.count * 2);
        reason = rec.daysSinceLast === 0
          ? `Częsty hit (co ok. ${Math.round(rec.avgCycleDays)} dni)`
          : `Zwykle co ${Math.round(rec.avgCycleDays)} dni • ostatnio ${rec.daysSinceLast} dni temu`;
      }
    } else if (rec.count >= 2 && rec.daysSinceLast >= 5) {
      score = 45 + Math.min(20, rec.count * 3);
      reason = `Kupowane ${rec.count}× • ostatnio ${rec.daysSinceLast} dni temu`;
    }

    if (score > 0) {
      const catEntry = rec.catalogId ? (state.catalog || []).find(c => c.id === rec.catalogId) : null;
      suggestions.push({
        catalogId: rec.catalogId,
        name: catEntry ? catEntry.name : rec.name,
        category: catEntry ? catEntry.category : rec.category,
        qty: rec.lastQty || catEntry?.defaultUnit || '',
        suggestedStoreId: rec.learnedStoreId || catEntry?.defaultStoreId || null,
        reason,
        score,
        type: 'rhythm'
      });
    }
  }

  // 2. Pary koszykowe (współwystępowanie w historii z tym, co jest już w Backlogu)
  const history = (state.history || []).filter(h => !h.deletedAt);
  if (history.length >= 2 && activeKeys.size > 0) {
    const pairScores = new Map();
    for (const trip of history) {
      const items = trip.boughtItems || [];
      const hasOverlap = items.some(it => activeKeys.has(it.catalogId) || activeKeys.has('name:' + normalizePl(it.name)));
      if (!hasOverlap) continue;
      for (const it of items) {
        const key = it.catalogId || ('name:' + normalizePl(it.name));
        if (activeKeys.has(key)) continue;
        const cur = pairScores.get(key) || { count: 0, item: it };
        cur.count += 1;
        pairScores.set(key, cur);
      }
    }
    for (const [key, data] of pairScores.entries()) {
      if (data.count >= 2 && !suggestions.some(s => (s.catalogId || 'name:' + normalizePl(s.name)) === key)) {
        const rec = map.get(key);
        suggestions.push({
          catalogId: data.item.catalogId || null,
          name: data.item.name,
          category: data.item.category || 'pantry',
          qty: rec?.lastQty || data.item.qty || '',
          suggestedStoreId: rec?.learnedStoreId || null,
          reason: `Często kupujecie razem z innymi rzeczami z listy`,
          score: 52 + data.count * 6,
          type: 'pair'
        });
      }
    }
  }

  // 3. Jeśli historia jest jeszcze pusta (początek korzystania), zaproponuj codzienne klasyki (bez chleba — Ewa piecze w domu!)
  if (suggestions.length < 4 && history.length === 0) {
    const starterStaples = ['cat-maslo', 'cat-banany', 'cat-pomidory', 'cat-ser-zolty', 'cat-jogurt', 'cat-woda', 'cat-papier-toaletowy', 'cat-makrela'];
    for (const cid of starterStaples) {
      if (activeKeys.has(cid)) continue;
      const c = (state.catalog || []).find(x => x.id === cid);
      if (!c) continue;
      suggestions.push({
        catalogId: c.id,
        name: c.name,
        category: c.category,
        qty: c.defaultUnit || '',
        suggestedStoreId: c.defaultStoreId,
        reason: 'Codzienny klasyk — może się kończy?',
        score: 20,
        type: 'starter'
      });
    }
  }

  return suggestions
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

// ============================================================================
// BEZRYWALIZACYJNE RAPORTY DOMOWE & WSPÓLNE ODZNAKI CO-OP
// ============================================================================
export function computeHomeReports(state) {
  const history = (state.history || []).filter(h => !h.deletedAt);
  const learningMap = computeProductLearningMap(state);

  const tripsByStore = {};
  const itemsByCategory = {};
  const tripsByWeekday = [0, 0, 0, 0, 0, 0, 0]; // 0=Nd .. 6=Sb
  const movedProducts = {};
  let totalBoughtItems = 0;
  let totalPlannedItems = 0;
  let totalMovedItems = 0;
  let perfectBigTrips = 0;
  let agaFulfilledItems = 0;

  const now = Date.now();
  let tripsLast30Days = 0;
  let tripsLast7Days = 0;

  for (const trip of history) {
    const sid = trip.storeId || 'other';
    tripsByStore[sid] = (tripsByStore[sid] || 0) + 1;

    const dt = new Date(trip.completedAt || now);
    tripsByWeekday[dt.getDay()] += 1;

    const ageDays = (now - (trip.completedAt || now)) / 86400000;
    if (ageDays <= 30) tripsLast30Days += 1;
    if (ageDays <= 7) tripsLast7Days += 1;

    const bought = trip.boughtItems || [];
    const unboughtCount = Number(trip.unboughtCount || 0);
    totalBoughtItems += bought.length;
    totalPlannedItems += bought.length + unboughtCount;

    if (bought.length >= 5 && unboughtCount === 0) {
      perfectBigTrips += 1;
    }

    for (const it of bought) {
      const cat = it.category || 'pantry';
      itemsByCategory[cat] = (itemsByCategory[cat] || 0) + 1;
      if (it.addedBy === 'aga') agaFulfilledItems += 1;
      if (it.movedFromStoreId) {
        totalMovedItems += 1;
        const pname = it.name || 'Produkt';
        movedProducts[pname] = (movedProducts[pname] || 0) + 1;
      }
    }
  }

  // Ranking sklepów (wspólny domowy — zero porównywania osób!)
  const storeStats = Object.entries(tripsByStore)
    .map(([storeId, trips]) => {
      const st = (state.stores || []).find(s => s.id === storeId);
      return {
        storeId,
        name: st ? st.name : 'Inny sklep',
        emoji: st ? st.emoji : '🏪',
        color: st ? st.color : '#64748B',
        trips,
        pct: history.length ? Math.round((trips / history.length) * 100) : 0
      };
    })
    .sort((a, b) => b.trips - a.trips);

  // Złota Dziesiątka produktów
  const topProducts = [...learningMap.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);

  // Rozkład kategorii
  const categoryStats = Object.entries(itemsByCategory)
    .map(([catId, count]) => {
      const c = CATEGORIES.find(x => x.id === catId) || CATEGORIES[CATEGORIES.length - 1];
      return {
        ...c,
        count,
        pct: totalBoughtItems ? Math.round((count / totalBoughtItems) * 100) : 0
      };
    })
    .sort((a, b) => b.count - a.count);

  // Produkty wędrowniczki (przenoszone między sklepami)
  const wanderingProducts = Object.entries(movedProducts)
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  const planSuccessPct = totalPlannedItems > 0
    ? Math.round((totalBoughtItems / totalPlannedItems) * 100)
    : 100;

  // Odznaki Co-op
  const badgeCtx = {
    totalTrips: history.length,
    tripsByStore,
    totalMovedItems,
    perfectBigTrips,
    agaFulfilledItems,
    totalBoughtItems
  };
  const badges = COOP_BADGES.map(b => ({
    ...b,
    unlocked: Boolean(b.check(badgeCtx))
  }));

  // Dni tygodnia (Pn..Nd)
  const weekdayOrder = [1, 2, 3, 4, 5, 6, 0];
  const weekdayNames = ['Nd', 'Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'Sb'];
  const maxDayTrips = Math.max(1, ...tripsByWeekday);
  const weekdayStats = weekdayOrder.map(idx => ({
    dayIdx: idx,
    label: weekdayNames[idx],
    trips: tripsByWeekday[idx],
    pct: Math.round((tripsByWeekday[idx] / maxDayTrips) * 100)
  }));

  return {
    totalTrips: history.length,
    tripsLast7Days,
    tripsLast30Days,
    totalBoughtItems,
    planSuccessPct,
    storeStats,
    topProducts,
    categoryStats,
    wanderingProducts,
    weekdayStats,
    badges,
    unlockedBadgesCount: badges.filter(b => b.unlocked).length
  };
}
