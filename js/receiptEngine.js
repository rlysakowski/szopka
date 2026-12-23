// Silnik paragonów, dopasowania (matching paragon <-> lista), bazy cen (z wariantami/markami)
// oraz Kalkulatora Koszyka („Gdzie dziś najtaniej?”) dla aplikacji Szopka v2

import { normalizePl, searchCatalog, guessCategoryFromText } from './smartEngine.js';
import { getDefaultCompareMode } from './data/stores.js';

const GEMINI_KEY_STORAGE = 'szopka_gemini_api_key_v1';

export function getSavedGeminiKey() {
  try { return localStorage.getItem(GEMINI_KEY_STORAGE) || ''; } catch { return ''; }
}

export function saveGeminiKey(key) {
  try {
    const clean = String(key || '').trim();
    if (clean) localStorage.setItem(GEMINI_KEY_STORAGE, clean);
    else localStorage.removeItem(GEMINI_KEY_STORAGE);
  } catch {}
}

// ============================================================================
// NORMALIZACJA ILOŚCI I CENY JEDNOSTKOWEJ (zł/kg, zł/l, zł/szt.)
// ============================================================================
export function parseQtyAndUnit(qtyStr = '', fallbackName = '') {
  const combined = `${qtyStr || ''} ${fallbackName || ''}`.toLowerCase().replace(/,/g, '.');

  // Szukaj konkretnej wagi / objętości / sztuk
  const patterns = [
    { re: /(\d+(?:\.\d+)?)\s*kg\b/,     toBase: (v) => ({ baseQty: v, baseUnit: 'kg', qtyNum: v, unitLabel: 'kg' }) },
    { re: /(\d+(?:\.\d+)?)\s*(?:dag|dkg)\b/, toBase: (v) => ({ baseQty: v * 0.01, baseUnit: 'kg', qtyNum: v, unitLabel: 'dag' }) },
    { re: /(\d+(?:\.\d+)?)\s*g\b/,      toBase: (v) => ({ baseQty: v * 0.001, baseUnit: 'kg', qtyNum: v, unitLabel: 'g' }) },
    { re: /(\d+(?:\.\d+)?)\s*ml\b/,     toBase: (v) => ({ baseQty: v * 0.001, baseUnit: 'l', qtyNum: v, unitLabel: 'ml' }) },
    { re: /(\d+(?:\.\d+)?)\s*l\b/,      toBase: (v) => ({ baseQty: v, baseUnit: 'l', qtyNum: v, unitLabel: 'l' }) },
    { re: /(\d+(?:\.\d+)?)\s*(?:szt\.?|x)\b/, toBase: (v) => ({ baseQty: v, baseUnit: 'szt.', qtyNum: v, unitLabel: 'szt.' }) },
    { re: /(\d+(?:\.\d+)?)\s*(?:op\.?|opak\.?)\b/, toBase: (v) => ({ baseQty: v, baseUnit: 'op.', qtyNum: v, unitLabel: 'op.' }) },
    { re: /(\d+(?:\.\d+)?)\s*(?:but\.?|słoik|puszk|kostk|rolk)/, toBase: (v) => ({ baseQty: v, baseUnit: 'szt.', qtyNum: v, unitLabel: 'szt.' }) }
  ];

  for (const p of patterns) {
    const m = combined.match(p.re);
    if (m) {
      const val = parseFloat(m[1]);
      if (val > 0) return p.toBase(val);
    }
  }

  return { baseQty: 1, baseUnit: 'szt.', qtyNum: 1, unitLabel: 'szt.' };
}

export function computeNormalizedUnitPrice(totalPrice, qtyStr = '', rawName = '') {
  const price = Number(totalPrice);
  if (!Number.isFinite(price) || price <= 0) {
    return { unitPrice: null, baseUnit: 'szt.', baseQty: 1 };
  }
  const parsed = parseQtyAndUnit(qtyStr, rawName);
  const baseQty = parsed.baseQty > 0 ? parsed.baseQty : 1;
  const unitPrice = Math.round((price / baseQty) * 100) / 100;
  return {
    unitPrice,
    baseUnit: parsed.baseUnit,
    baseQty: Math.round(baseQty * 1000) / 1000
  };
}

export function formatPln(val) {
  const n = Number(val);
  if (!Number.isFinite(n)) return '—';
  return n.toFixed(2).replace('.', ',') + ' zł';
}

// ============================================================================
// EKSTRAKCJA WARIANTU / MARKI Z NAZWY NA PARAGONIE (np. "Łaciate 3,2%", "Gouda", "Pilos")
// ============================================================================
const KNOWN_BRANDS_AND_TRAITS = [
  'łaciate', 'laciate', 'mlekovita', 'piątnica', 'piatnica', 'pilos', 'kerrygold',
  'lubella', 'mutti', 'barilla', 'finish', 'somat', 'domestos', 'bref', 'regina',
  'velvet', 'hochland', 'serenada', 'president', 'almette', 'philadelphia', 'danone',
  'bakoma', 'zott', 'winiary', 'pudliszki', 'krakus', 'sokołów', 'sokolow', 'berlinki',
  'gouda', 'cheddar', 'edam', 'królewski', 'krolewski', 'maasdamer', 'parmezan',
  'bez laktozy', 'bio', 'eko', 'ekstra', 'extra', 'wiejskie', 'zerówki', 'wolny wybieg',
  'tostowy', 'tortowa', 'żytnia', 'zytnia', 'basmati', 'jaśminowy', 'jasminowy',
  'wędzony', 'wedzony', 'wędzona', 'wedzona', 'gotowana', 'parmeńska', 'parmenska', 'szwarcwaldzka'
];

export function extractVariantLabel(rawName = '') {
  const clean = String(rawName || '').trim();
  if (!clean) return '';
  const norm = normalizePl(clean);
  const parts = [];

  // Procenty tłuszczu (np. 3,2%, 2%, 4,0%, 18%, 30%, 82%)
  const pctMatch = clean.match(/\b(\d+(?:[.,]\d+)?\s*%)/);
  if (pctMatch) parts.push(pctMatch[1].replace(/\s+/g, ''));

  for (const kw of KNOWN_BRANDS_AND_TRAITS) {
    const kwNorm = normalizePl(kw);
    if (norm.includes(kwNorm)) {
      const pretty = kw.charAt(0).toUpperCase() + kw.slice(1);
      if (!parts.some(p => normalizePl(p) === kwNorm)) parts.push(pretty);
    }
  }

  return parts.slice(0, 3).join(' ');
}

export function normalizeVariantKey(variantLabel = '') {
  return normalizePl(variantLabel).replace(/,/g, '.');
}

// ============================================================================
// PARSER POLSKICH PARAGONÓW (iOS Live Text / Auchan / Lidl / Lewiatan / Rossmann)
// ============================================================================
const RECEIPT_IGNORE_RE = /^(paragon\s+fiskaln|nip|sprzeda[zż]\s+opodatkow|suma\s+pln|suma\b|razem\b|ptu\b|sp\.op|karta\s+p[lł]atnicz|got[oó]wk|reszta|nr\s+sys|kasa\b|kasjer|dzie[nń]|godz|auchan|lidl|rossmann|lewiatan|zabka|żabka|pepco|bdr|kod\s+kresk|do\s+zap[lł]aty|zap[lł]acono|p[lł]atno[sś][cć]|wydruk|niefiskaln|transakcj|autoryzacj|terminal)/i;

function parsePlFloat(str) {
  if (str == null) return NaN;
  const cleaned = String(str).replace(/\s+/g, '').replace(',', '.');
  return parseFloat(cleaned);
}

export function matchReceiptLineToCatalog(rawName, catalog = [], tripBoughtItems = []) {
  const normRaw = normalizePl(rawName);
  if (!normRaw) return { catalogId: null, matchedName: rawName, category: 'uncategorized', fromList: false };

  // 1. Najpierw sprawdź zapamiętane aliasy paragonowe w bazie (100% trafność!)
  for (const c of catalog) {
    if (c.deletedAt) continue;
    const rAliases = c.receiptAliases || [];
    if (rAliases.some(a => normalizePl(a) === normRaw || (normalizePl(a).length >= 5 && normRaw.includes(normalizePl(a))))) {
      const fromList = tripBoughtItems.some(bi => bi.catalogId === c.id || normalizePl(bi.name) === normalizePl(c.name));
      return { catalogId: c.id, matchedName: c.name, category: c.category, fromList };
    }
  }

  // 2. Sprawdź czy pasuje do czegoś z listy kupionej w tej wyprawie (priorytet dla produktów z tej listy!)
  const rawWords = normRaw.split(' ').filter(w => w.length >= 3);
  let bestListHit = null;
  let bestListScore = 0;
  for (const bi of tripBoughtItems) {
    const biNorm = normalizePl(bi.name);
    const biWords = biNorm.split(/[\s/]+/).filter(w => w.length >= 3);
    let score = 0;
    if (normRaw.includes(biNorm)) score = 95;
    else {
      for (const bw of biWords) {
        if (rawWords.some(rw => rw === bw || (rw.length >= 4 && bw.length >= 4 && (rw.startsWith(bw.slice(0, 4)) || bw.startsWith(rw.slice(0, 4)))))) {
          score += 45;
        }
      }
    }
    if (score > bestListScore) {
      bestListScore = score;
      bestListHit = bi;
    }
  }
  if (bestListHit && bestListScore >= 45) {
    return {
      catalogId: bestListHit.catalogId || null,
      matchedName: bestListHit.name,
      category: bestListHit.category || 'pantry',
      fromList: true
    };
  }

  // 3. Wyszukaj w pełnym katalogu (wyższy próg, żeby uniknąć pomyłek)
  const hits = searchCatalog(rawName, catalog, 1);
  if (hits.length) {
    const c = hits[0];
    const cWords = normalizePl(c.name).split(/[\s/]+/).filter(w => w.length >= 3);
    const overlap = cWords.some(cw => rawWords.some(rw => rw === cw || (rw.length >= 5 && cw.length >= 5 && (rw.startsWith(cw.slice(0, 5)) || cw.startsWith(rw.slice(0, 5))))));
    if (overlap) {
      return { catalogId: c.id, matchedName: c.name, category: c.category, fromList: false };
    }
  }

  const prettyRaw = rawName.charAt(0).toUpperCase() + rawName.slice(1).toLowerCase();
  return {
    catalogId: null,
    matchedName: prettyRaw,
    category: guessCategoryFromText(rawName),
    fromList: false
  };
}

export function parsePolishReceiptText(rawText, catalog = [], tripBoughtItems = []) {
  const lines = String(rawText || '')
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(Boolean);

  const items = [];
  let pendingName = '';
  let pendingEan = '';

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (RECEIPT_IGNORE_RE.test(line)) {
      pendingName = '';
      pendingEan = '';
      continue;
    }

    // Obsługa linii RABAT / OPUST (np. Auchan: "OPUST Inne promocje -5,98C")
    if (/^(opust|rabat|promocj|zni[zż]k)/i.test(line)) {
      const mDisc = line.match(/-?\s*(\d+[.,]\d{2})\s*[A-DG]?$/i);
      if (mDisc && items.length > 0) {
        const disc = Math.abs(parsePlFloat(mDisc[1]));
        if (Number.isFinite(disc) && disc > 0 && disc < items[items.length - 1].totalPrice) {
          const prev = items[items.length - 1];
          prev.totalPrice = Math.round((prev.totalPrice - disc) * 100) / 100;
          prev.discountApplied = (prev.discountApplied || 0) + disc;
          const norm = computeNormalizedUnitPrice(prev.totalPrice, prev.qtyStr, prev.rawName);
          prev.unitPrice = norm.unitPrice;
          prev.baseUnit = norm.baseUnit;
          prev.baseQty = norm.baseQty;
        }
      }
      pendingName = '';
      pendingEan = '';
      continue;
    }

    // Wyciągnij 13-cyfrowy kod EAN jeśli występuje w wierszu (jak na paragonach Auchan!)
    const eanMatch = line.match(/\b(\d{13})\b/);
    const lineEan = eanMatch ? eanMatch[1] : '';

    // Wzorzec Auchan 1-liniowy: "MAKARON SP 297240C C 8076800195057 2 x5,98 11,96C"
    const auchanFullRe = /^(.+?)\s+\d{4,7}[A-DG]?\s+[A-DG]?\s*(?:\d{8,13})?\s+(\d+(?:[.,]\d+)?)\s*[x*×]\s*(\d+[.,]\d{2})\s*=?\s*(\d+[.,]\d{2})\s*[A-DG]?$/i;
    // Wzorzec Auchan nagłówek 2-liniowy: "ŁOSOŚ ŚW.S 444989C C 2234401000000" (a waga w kolejnej linii!)
    const auchanHeaderRe = /^(.+?)\s+\d{4,7}[A-DG]?\s+[A-DG]?\s+(\d{8,13})\s*$/i;
    // Wzorzec 1: Pełna linia z ilością, mnożnikiem i ceną końcową
    const fullQtyRe = /^(.+?)\s+(\d+(?:[.,]\d+)?)\s*(?:kg|g|l|szt\.?|op\.?)?\s*[x*×]\s*(\d+[.,]\d{2})\s*=?\s*(\d+[.,]\d{2})\s*[A-DG]?$/i;
    // Wzorzec 2: Sama linia matematyczna pod nazwą produktu z poprzedniego wiersza, np. "1,722 x64,90 111,76C"
    const mathOnlyRe = /^(\d+(?:[.,]\d+)?)\s*(kg|g|l|szt\.?|op\.?)?\s*[x*×]\s*(\d+[.,]\d{2})\s*=?\s*(\d+[.,]\d{2})\s*[A-DG]?$/i;
    // Wzorzec 3: Nazwa + sama cena na końcu
    const namePriceRe = /^(.{3,}?)\s+(\d+[.,]\d{2})\s*[A-DG]?$/i;

    let rawName = '';
    let qtyStr = '';
    let totalPrice = NaN;
    let ean = lineEan;

    let m = line.match(auchanFullRe);
    if (m) {
      rawName = m[1].trim();
      const qNum = parsePlFloat(m[2]);
      qtyStr = (qNum !== 1 || /[.,]/.test(m[2])) ? (/[.,]/.test(m[2]) ? `${m[2]} kg` : `${m[2]} szt.`) : '';
      totalPrice = parsePlFloat(m[4]);
      pendingName = '';
      pendingEan = '';
    } else if ((m = line.match(auchanHeaderRe))) {
      pendingName = m[1].trim();
      pendingEan = m[2].trim();
      continue;
    } else if ((m = line.match(fullQtyRe))) {
      rawName = m[1].replace(/\b\d{8,13}\b/g, '').replace(/\b\d{5,7}[A-DG]?\b/g, '').trim();
      const qNum = parsePlFloat(m[2]);
      qtyStr = (qNum !== 1 || /[.,]/.test(m[2])) ? (/[.,]/.test(m[2]) ? `${m[2]} kg` : `${m[2]} szt.`) : '';
      totalPrice = parsePlFloat(m[4]);
      pendingName = '';
      pendingEan = '';
    } else if (pendingName && (m = line.match(mathOnlyRe))) {
      rawName = pendingName;
      ean = pendingEan || lineEan;
      const qNum = parsePlFloat(m[1]);
      const unitHint = m[2] || (/[.,]/.test(m[1]) ? 'kg' : 'szt.');
      qtyStr = (qNum !== 1 || unitHint === 'kg') ? `${m[1]} ${unitHint}` : '';
      totalPrice = parsePlFloat(m[4]);
      pendingName = '';
      pendingEan = '';
    } else if ((m = line.match(namePriceRe)) && !/^\d+[.,]\d{2}/.test(m[1].trim())) {
      rawName = m[1].replace(/\b\d{8,13}\b/g, '').replace(/\b\d{5,7}[A-DG]?\b/g, '').trim();
      totalPrice = parsePlFloat(m[2]);
      pendingName = '';
      pendingEan = '';
    } else if (line.length >= 3 && /[a-zA-ZąćęłńóśźżĄĆĘŁŃÓŚŹŻ]/.test(line) && !/^\d[\d\s.,:-]+$/.test(line)) {
      pendingName = line;
      pendingEan = lineEan;
      continue;
    }

    if (!rawName || !Number.isFinite(totalPrice) || totalPrice <= 0 || totalPrice > 5000) continue;

    if (!qtyStr) {
      const packM = rawName.match(/\b(\d+(?:[.,]\d+)?\s*(?:kg|g|dag|ml|l|szt\.?))\b/i);
      if (packM) qtyStr = packM[1].toLowerCase();
    }

    const matched = matchReceiptLineToCatalog(rawName, catalog, tripBoughtItems);
    const variantLabel = extractVariantLabel(rawName);
    const norm = computeNormalizedUnitPrice(totalPrice, qtyStr, rawName);

    items.push({
      id: `ri-${i}-${Date.now().toString(36)}`,
      rawName,
      ean: ean || '',
      catalogId: matched.catalogId,
      name: matched.matchedName,
      category: matched.category,
      variantLabel,
      qtyStr: qtyStr || (norm.baseQty === 1 ? `1 ${norm.baseUnit}` : `${norm.baseQty} ${norm.baseUnit}`),
      totalPrice,
      unitPrice: norm.unitPrice,
      baseUnit: norm.baseUnit,
      baseQty: norm.baseQty,
      fromList: matched.fromList,
      saveAlias: true,
      selected: true
    });
  }

  const totalSum = Math.round(items.reduce((s, x) => s + x.totalPrice, 0) * 100) / 100;
  return { items, totalSum };
}

// ============================================================================
// OPCJONALNY SKANER ZDJĘCIA PARAGONU PRZEZ GEMINI VISION API (z dynamicznym wyborem modeli i retry na 503!)
// ============================================================================
function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

export async function parseReceiptImageWithGemini(base64Data, mimeType, apiKey, catalog = [], tripBoughtItems = [], onProgress = null) {
  const key = String(apiKey || '').trim();
  if (!key) throw new Error('Wpisz najpierw swój darmowy klucz Gemini API w Ustawieniach (albo użyj zakładki Live Text bez klucza!).');

  const prompt = `Odczytaj wszystkie pozycje zakupowe z tego polskiego paragonu sklepowego.
Uwzględnij opusty/rabaty (odejmij rabat od ceny produktu powyżej!). Pomiń nagłówki, NIP, podsumowania VAT i płatność kartą.
Jeśli przy produkcie jest 13-cyfrowy kod kreskowy EAN (np. 590...), podaj go w polu "ean".
Zwróć WYŁĄCZNIE czysty obiekt JSON bez markdown:
{
  "total": 123.45,
  "items": [
    {
      "rawName": "nazwa z paragonu",
      "cleanName": "czytelna polska nazwa produktu np. Masło, Mleko, Makaron, Łosoś",
      "variant": "marka lub wariant np. Ekstra, 3,2%, Gouda, Tortowa (lub pusty string)",
      "ean": "13-cyfrowy kod EAN jeśli widoczny, inaczej pusty string",
      "qtyStr": "ilość z jednostką np. 4 szt., 1.722 kg, 200 g, 1 l",
      "totalPrice": 17.94
    }
  ]
}`;

  const makeBody = (disableThinking, useJsonMime = true) => JSON.stringify({
    contents: [{
      parts: [
        { text: prompt },
        { inline_data: { mime_type: mimeType || 'image/jpeg', data: base64Data } }
      ]
    }],
    generationConfig: {
      temperature: 0.1,
      ...(useJsonMime ? { responseMimeType: 'application/json' } : {}),
      ...(disableThinking ? { thinkingConfig: { thinkingBudget: 0 } } : {})
    }
  });

  // 1. Dynamicznie wykryj dostępne na Twoim kluczu modele wizyjne (różne rodziny, żeby ominąć 503 na jednym klastrze!)
  let modelQueue = [];
  try {
    if (onProgress) onProgress('Sprawdzam wolne modele AI…');
    const listRes = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(key)}`);
    if (listRes.ok) {
      const listJson = await listRes.json().catch(() => ({}));
      const usable = (listJson.models || [])
        .filter(m => {
          const n = String(m.name || '').toLowerCase();
          const methods = m.supportedGenerationMethods || [];
          if (!methods.includes('generateContent')) return false;
          if (/embed|tts|audio|imagen|veo|lyria|aqa|robotics|computer-use|learnlm/.test(n)) return false;
          return /gemini|gemma-3/.test(n);
        })
        .map(m => String(m.name).replace(/^models\//, ''));

      // Priorytet różnych klastrów (unikamy 3 aliasów tego samego przeciążonego klastra!)
      const scoreModel = (name) => {
        const n = name.toLowerCase();
        if (n.includes('flash-lite') && !n.includes('latest')) return 100;
        if (n.includes('gemini-3') && n.includes('flash')) return 95;
        if (n.includes('gemini-2.5-flash') && !n.includes('lite') && !n.includes('preview')) return 85;
        if (n.includes('gemma-3-27b')) return 80;
        if (n.includes('gemma-3-12b')) return 75;
        if (n.includes('gemini-2.5-pro') && !n.includes('preview')) return 70;
        if (n.includes('flash')) return 60;
        return 40;
      };
      modelQueue = [...new Set(usable)].sort((a, b) => scoreModel(b) - scoreModel(a)).slice(0, 6);
    }
  } catch {}

  if (!modelQueue.length) {
    modelQueue = ['gemini-2.5-flash-lite', 'gemini-2.5-flash', 'gemini-2.5-pro', 'gemma-3-27b-it'];
  }

  const callModel = async (modelName) => {
    const cleanName = modelName.replace(/^models\//, '');
    const isGemma = cleanName.toLowerCase().includes('gemma');
    const noThink = cleanName.toLowerCase().includes('2.5-flash');
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cleanName)}:generateContent?key=${encodeURIComponent(key)}`;
    let r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: makeBody(noThink, !isGemma)
    });
    if (r.status === 400 && (noThink || !isGemma)) {
      r = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: makeBody(false, false)
      });
    }
    return r;
  };

  let res = null;
  let lastModelTried = '';
  const triedReport = [];

  for (let i = 0; i < modelQueue.length; i++) {
    const modelName = modelQueue[i];
    lastModelTried = modelName;
    if (onProgress) onProgress(`Próbuję ${modelName} (${i + 1}/${modelQueue.length})…`);
    res = await callModel(modelName);
    triedReport.push(`${modelName}:${res.status}`);
    if (res.ok) break;
    // Krótki backoff przed kolejnym modelem, jeśli Google zwróciło 503/429
    if ([429, 500, 502, 503].includes(res.status) && i < modelQueue.length - 1) {
      await sleep(i === 0 ? 900 : 1400);
    } else if (res.status !== 404) {
      break;
    }
  }

  if (!res || !res.ok) {
    const errText = res ? await res.text().catch(() => '') : '';
    const is503 = res?.status === 503 || res?.status === 429;
    if (is503) {
      throw new Error(`Serwery darmowego Gemini są teraz przeciążone (${triedReport.join(', ')}). Spróbuj za chwilę albo użyj 📋 Live Text (działa od razu bez serwerów Google!).`);
    }
    throw new Error(`Błąd Gemini Vision (${lastModelTried} • ${res?.status || 'sieć'}): ${errText.slice(0, 150)}`);
  }

  const json = await res.json();
  const txt = json?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  // Wyciągnij obiekt JSON nawet gdyby model Gemma owinął go tekstem lub ```json
  const jsonStart = txt.indexOf('{');
  const jsonEnd = txt.lastIndexOf('}');
  const cleanedTxt = (jsonStart !== -1 && jsonEnd > jsonStart)
    ? txt.slice(jsonStart, jsonEnd + 1)
    : txt.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
  const parsed = JSON.parse(cleanedTxt);
  const rawItems = Array.isArray(parsed.items) ? parsed.items : [];

  const mapped = rawItems
    .filter(x => x && Number(x.totalPrice) > 0)
    .map((x, idx) => {
      const m = matchReceiptLineToCatalog(x.rawName || x.cleanName, catalog, tripBoughtItems);
      const totalPrice = Math.round(Number(x.totalPrice) * 100) / 100;
      const qtyStr = String(x.qtyStr || '1 szt.').trim();
      const norm = computeNormalizedUnitPrice(totalPrice, qtyStr, x.rawName || x.cleanName);
      return {
        id: `ri-ai-${idx}-${Date.now().toString(36)}`,
        rawName: String(x.rawName || x.cleanName || '').trim(),
        ean: String(x.ean || '').replace(/\D/g, ''),
        catalogId: m.catalogId,
        name: m.catalogId ? m.matchedName : (x.cleanName || m.matchedName),
        category: m.category,
        variantLabel: String(x.variant || extractVariantLabel(x.rawName || '')).trim(),
        qtyStr,
        totalPrice,
        unitPrice: norm.unitPrice,
        baseUnit: norm.baseUnit,
        baseQty: norm.baseQty,
        fromList: m.fromList,
        saveAlias: true,
        selected: true
      };
    });

  const totalSum = Number(parsed.total) > 0
    ? Math.round(Number(parsed.total) * 100) / 100
    : Math.round(mapped.reduce((s, i) => s + i.totalPrice, 0) * 100) / 100;

  return { items: mapped, totalSum };
}

// ============================================================================
// MATCHING PARAGON <-> LISTA ZAKUPOWA + RAPORT ZGODNOŚCI ZA WYPRAWĘ
// ============================================================================
export function buildReceiptMatchReport(receiptItems = [], historyEntry = {}) {
  const boughtItems = historyEntry.boughtItems || [];
  const usedListIndices = new Set();
  const matched = [];
  const extra = [];

  for (const ri of receiptItems) {
    if (ri.selected === false) continue;
    const riNorm = normalizePl(ri.name);
    let foundIdx = -1;

    for (let i = 0; i < boughtItems.length; i++) {
      if (usedListIndices.has(i)) continue;
      const bi = boughtItems[i];
      if (ri.catalogId && bi.catalogId && ri.catalogId === bi.catalogId) {
        foundIdx = i;
        break;
      }
      const biNorm = normalizePl(bi.name);
      if (biNorm === riNorm || (riNorm.length >= 4 && (biNorm.includes(riNorm) || riNorm.includes(biNorm)))) {
        foundIdx = i;
        break;
      }
    }

    if (foundIdx !== -1) {
      usedListIndices.add(foundIdx);
      matched.push({
        listName: boughtItems[foundIdx].name,
        receiptName: ri.rawName || ri.name,
        name: ri.name,
        variantLabel: ri.variantLabel || '',
        qtyStr: ri.qtyStr || '',
        totalPrice: ri.totalPrice,
        unitPrice: ri.unitPrice,
        baseUnit: ri.baseUnit
      });
    } else {
      extra.push({
        name: ri.name,
        receiptName: ri.rawName || ri.name,
        variantLabel: ri.variantLabel || '',
        qtyStr: ri.qtyStr || '',
        totalPrice: ri.totalPrice,
        catalogId: ri.catalogId || null,
        category: ri.category || 'pantry'
      });
    }
  }

  const missingFromReceipt = boughtItems
    .filter((_, idx) => !usedListIndices.has(idx))
    .map(bi => ({
      name: bi.name,
      catalogId: bi.catalogId || null,
      category: bi.category || 'pantry',
      qty: bi.qty || ''
    }));

  const matchedSum = Math.round(matched.reduce((s, x) => s + Number(x.totalPrice || 0), 0) * 100) / 100;
  const extraSum = Math.round(extra.reduce((s, x) => s + Number(x.totalPrice || 0), 0) * 100) / 100;
  const totalReceiptSum = Math.round((matchedSum + extraSum) * 100) / 100;
  const totalReceiptCount = matched.length + extra.length;
  const compliancePct = totalReceiptCount > 0 ? Math.round((matched.length / totalReceiptCount) * 100) : 100;

  return {
    compliancePct,
    totalReceiptSum,
    matchedSum,
    extraSum,
    matched,
    extra,
    missingFromReceipt,
    unboughtReturnedCount: Number(historyEntry.unboughtCount || 0)
  };
}

// ============================================================================
// UCZCIWY RAPORT PORÓWNANIA CEN SKLEPÓW (3 TRYBY: 1:1 / WARIANT / POZA RANKINGIEM)
// ============================================================================
export function computePriceComparisonReport(state) {
  const entries = (state.priceHistory || []).filter(e => !e.deletedAt && Number(e.unitPrice) > 0);
  if (!entries.length) {
    return {
      hasData: false,
      totalRecords: 0,
      storeIndex: [],
      comparisons: [],
      excludedNames: []
    };
  }

  const catalogMap = new Map((state.catalog || []).map(c => [c.id, c]));
  const storeMap = new Map((state.stores || []).map(s => [s.id, s]));

  // Zgrupuj wpisy wg produktu głównego
  const byProduct = new Map();
  for (const e of entries) {
    const prodKey = e.catalogId || ('name:' + normalizePl(e.name));
    if (!byProduct.has(prodKey)) {
      const cat = e.catalogId ? catalogMap.get(e.catalogId) : null;
      const compareMode = cat?.compareMode || getDefaultCompareMode(cat?.category || e.category, e.name);
      byProduct.set(prodKey, {
        prodKey,
        catalogId: e.catalogId || null,
        name: cat ? cat.name : e.name,
        category: cat ? cat.category : (e.category || 'pantry'),
        compareMode,
        records: []
      });
    }
    byProduct.get(prodKey).records.push(e);
  }

  const excludedNames = [];
  const comparisons = [];
  const storeRatios = {}; // storeId -> array of (storePrice / avgPrice - 1) ONLY for fair 1:1 pairs!

  for (const prod of byProduct.values()) {
    if (prod.compareMode === 'no_compare') {
      excludedNames.push(prod.name);
      continue;
    }

    // Sortuj rekordy od najnowszego
    const sorted = [...prod.records].sort((a, b) => (b.date || 0) - (a.date || 0));

    if (prod.compareMode === 'commodity') {
      // Towar prosty: ostatnia cena jednostkowa w każdym sklepie (ten sam baseUnit)
      const byStore = new Map();
      for (const r of sorted) {
        if (!byStore.has(r.storeId)) byStore.set(r.storeId, r);
      }
      if (byStore.size >= 2) {
        const list = [...byStore.values()];
        const unit = list[0].baseUnit;
        const sameUnit = list.filter(x => x.baseUnit === unit);
        if (sameUnit.length >= 2) {
          const avg = sameUnit.reduce((s, x) => s + x.unitPrice, 0) / sameUnit.length;
          sameUnit.forEach(x => {
            if (!storeRatios[x.storeId]) storeRatios[x.storeId] = [];
            storeRatios[x.storeId].push((x.unitPrice / avg) - 1);
          });
          sameUnit.sort((a, b) => a.unitPrice - b.unitPrice);
          const diff = Math.round((sameUnit[sameUnit.length - 1].unitPrice - sameUnit[0].unitPrice) * 100) / 100;
          comparisons.push({
            name: prod.name,
            variantLabel: '',
            baseUnit: unit,
            matchType: 'exact_1to1',
            diff,
            stores: sameUnit.map(x => ({
              storeId: x.storeId,
              storeName: storeMap.get(x.storeId)?.name || 'Sklep',
              storeEmoji: storeMap.get(x.storeId)?.emoji || '🏪',
              unitPrice: x.unitPrice,
              totalPrice: x.totalPrice,
              qtyStr: x.qtyStr,
              variantLabel: x.variantLabel || '',
              isBest: x.unitPrice === sameUnit[0].unitPrice
            }))
          });
        }
      }
    } else {
      // Tryb 'by_variant': grupuj po kodzie EAN (100% dokładność 1:1!) lub po wariancie/marce
      const byVariant = new Map();
      for (const r of sorted) {
        const vKey = (r.ean && r.ean.length >= 8) ? ('ean:' + r.ean) : normalizeVariantKey(r.variantLabel || '');
        if (!byVariant.has(vKey)) byVariant.set(vKey, []);
        byVariant.get(vKey).push(r);
      }

      let foundExactPair = false;
      const separateVariantsSummary = [];

      for (const [vKey, vRecs] of byVariant.entries()) {
        const byStore = new Map();
        for (const r of vRecs) {
          if (!byStore.has(r.storeId)) byStore.set(r.storeId, r);
        }
        if (byStore.size >= 2) {
          const list = [...byStore.values()];
          const unit = list[0].baseUnit;
          const sameUnit = list.filter(x => x.baseUnit === unit);
          if (sameUnit.length >= 2) {
            foundExactPair = true;
            const avg = sameUnit.reduce((s, x) => s + x.unitPrice, 0) / sameUnit.length;
            sameUnit.forEach(x => {
              if (!storeRatios[x.storeId]) storeRatios[x.storeId] = [];
              storeRatios[x.storeId].push((x.unitPrice / avg) - 1);
            });
            sameUnit.sort((a, b) => a.unitPrice - b.unitPrice);
            const diff = Math.round((sameUnit[sameUnit.length - 1].unitPrice - sameUnit[0].unitPrice) * 100) / 100;
            comparisons.push({
              name: prod.name,
              variantLabel: sameUnit[0].variantLabel || '',
              baseUnit: unit,
              matchType: 'exact_1to1',
              diff,
              stores: sameUnit.map(x => ({
                storeId: x.storeId,
                storeName: storeMap.get(x.storeId)?.name || 'Sklep',
                storeEmoji: storeMap.get(x.storeId)?.emoji || '🏪',
                unitPrice: x.unitPrice,
                totalPrice: x.totalPrice,
                qtyStr: x.qtyStr,
                variantLabel: x.variantLabel || '',
                isBest: x.unitPrice === sameUnit[0].unitPrice
              }))
            });
          }
        } else if (vRecs.length > 0) {
          const r = vRecs[0];
          separateVariantsSummary.push({
            storeId: r.storeId,
            storeName: storeMap.get(r.storeId)?.name || 'Sklep',
            storeEmoji: storeMap.get(r.storeId)?.emoji || '🏪',
            unitPrice: r.unitPrice,
            totalPrice: r.totalPrice,
            baseUnit: r.baseUnit,
            qtyStr: r.qtyStr,
            variantLabel: r.variantLabel || 'standard'
          });
        }
      }

      // Jeśli brak pary 1:1 tej samej marki, ale produkt kupowano w ≥2 sklepach w różnych markach -> pokaż z jawną etykietą „⚠️ różne marki” (BEZ wliczania w indeks sklepów!)
      if (!foundExactPair) {
        const distinctStores = new Map();
        for (const sv of separateVariantsSummary) {
          if (!distinctStores.has(sv.storeId)) distinctStores.set(sv.storeId, sv);
        }
        if (distinctStores.size >= 2) {
          const list = [...distinctStores.values()].sort((a, b) => a.unitPrice - b.unitPrice);
          comparisons.push({
            name: prod.name,
            variantLabel: '',
            baseUnit: list[0].baseUnit,
            matchType: 'different_variants',
            diff: Math.round((list[list.length - 1].unitPrice - list[0].unitPrice) * 100) / 100,
            stores: list.map(x => ({ ...x, isBest: false }))
          });
        }
      }
    }
  }

  // Indeks cen sklepów (WYŁĄCZNIE na uczciwych parach 1:1!)
  const storeIndex = Object.entries(storeRatios)
    .map(([storeId, ratios]) => {
      const avgDiffPct = Math.round((ratios.reduce((a, b) => a + b, 0) / ratios.length) * 100);
      const st = storeMap.get(storeId);
      return {
        storeId,
        name: st?.name || 'Sklep',
        emoji: st?.emoji || '🏪',
        color: st?.color || '#D97706',
        avgDiffPct,
        pairsCount: ratios.length
      };
    })
    .sort((a, b) => a.avgDiffPct - b.avgDiffPct);

  comparisons.sort((a, b) => (a.matchType === 'exact_1to1' ? -1 : 1) - (b.matchType === 'exact_1to1' ? -1 : 1) || b.diff - a.diff);

  return {
    hasData: true,
    totalRecords: entries.length,
    storeIndex,
    comparisons,
    excludedNames: [...new Set(excludedNames)]
  };
}

// ============================================================================
// KALKULATOR KOSZYKA: SZACOWANIE KOSZTU LISTY W KAŻDYM SKLEPIE („GDZIE JECHAĆ?”)
// ============================================================================
export function estimateBasketByStore(items = [], state) {
  const entries = (state.priceHistory || []).filter(e => !e.deletedAt && Number(e.unitPrice) > 0);
  if (!entries.length || !items.length) return [];

  const catalogMap = new Map((state.catalog || []).map(c => [c.id, c]));
  const storeMap = new Map((state.stores || []).map(s => [s.id, s]));

  // Zbierz sklepy, dla których mamy choć 1 cenę
  const storeIds = [...new Set(entries.map(e => e.storeId).filter(Boolean))];
  const sortedEntries = [...entries].sort((a, b) => (b.date || 0) - (a.date || 0));

  const results = storeIds.map(sid => {
    const st = storeMap.get(sid);
    let knownCount = 0;
    let totalEst = 0;
    const breakdown = [];

    for (const item of items) {
      const cat = item.catalogId ? catalogMap.get(item.catalogId) : null;
      const compareMode = cat?.compareMode || getDefaultCompareMode(item.category, item.name);
      const itemNorm = normalizePl(item.name);

      // Szukaj najnowszej ceny w tym sklepie
      const matchRec = sortedEntries.find(e =>
        e.storeId === sid &&
        ((item.catalogId && e.catalogId === item.catalogId) || normalizePl(e.name) === itemNorm)
      );

      if (!matchRec) continue;

      knownCount += 1;
      // Przelicz szacowaną cenę wg ilości wpisanej na liście (jeśli pasuje jednostka bazowa)
      const wanted = parseQtyAndUnit(item.qty || '', item.note || '');
      let estPrice = matchRec.totalPrice;
      if (item.qty && wanted.baseUnit === matchRec.baseUnit && wanted.baseQty > 0) {
        estPrice = Math.round(matchRec.unitPrice * wanted.baseQty * 100) / 100;
      }

      totalEst += estPrice;
      breakdown.push({
        name: item.name,
        qty: item.qty || matchRec.qtyStr,
        estPrice,
        variantLabel: matchRec.variantLabel || '',
        compareMode
      });
    }

    return {
      storeId: sid,
      name: st?.name || 'Sklep',
      emoji: st?.emoji || '🏪',
      color: st?.color || '#D97706',
      knownCount,
      totalItems: items.length,
      totalEst: Math.round(totalEst * 100) / 100,
      breakdown
    };
  }).filter(r => r.knownCount > 0);

  results.sort((a, b) => b.knownCount - a.knownCount || a.totalEst - b.totalEst);
  return results;
}
