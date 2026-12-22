// Baza miejsc (sklepów), kategorii produktów, domowników, priorytetów oraz elastycznych jednostek dla Szopki

export const DEFAULT_MEMBERS = [
  { id: 'robert', name: 'Robert', short: 'R', color: '#2563EB', softBg: 'rgba(37, 99, 235, 0.14)', role: 'parent', emoji: '👨' },
  { id: 'ewa',    name: 'Ewa',    short: 'E', color: '#E11D48', softBg: 'rgba(225, 29, 72, 0.14)',  role: 'parent', emoji: '👩' },
  { id: 'aga',    name: 'Aga',    short: 'A', color: '#7C3AED', softBg: 'rgba(124, 58, 237, 0.14)', role: 'guest',  emoji: '👧' }
];

export const ASSIGNEE_OPTIONS = [
  { id: 'robert',   label: 'Robert',       emoji: '👨', color: '#2563EB' },
  { id: 'ewa',      label: 'Ewa',          emoji: '👩', color: '#E11D48' },
  { id: 'together', label: 'Razem',        emoji: '🤝', color: '#059669' },
  { id: 'anyone',   label: 'Do ustalenia', emoji: '🤷', color: '#64748B' }
];

// Priorytety dla produktów na liście „Do kupienia” (dopuszczony też brak priorytetu!)
export const PRIORITIES = [
  { id: 'urgent',   label: 'Na już',      emoji: '🔥', color: '#DC2626', softBg: 'rgba(220, 38, 38, 0.14)',  baseScore: 1000, ageBoostPerDay: 12 },
  { id: 'tomorrow', label: 'Na jutro',    emoji: '⏰', color: '#D97706', softBg: 'rgba(217, 119, 6, 0.15)',  baseScore: 500,  ageBoostPerDay: 10 },
  { id: 'whenever', label: 'Przy okazji', emoji: '🌿', color: '#059669', softBg: 'rgba(5, 150, 105, 0.13)',  baseScore: 40,   ageBoostPerDay: 12 },
  { id: 'none',     label: 'Bez priorytetu', emoji: '⚪', color: '#64748B', softBg: 'rgba(100, 116, 139, 0.12)', baseScore: 100, ageBoostPerDay: 8 }
];

export function getPriorityMeta(id) {
  return PRIORITIES.find(p => p.id === id) || PRIORITIES[3];
}

// Szablony elastycznych jednostek do wyboru w Bazie produktów
export const UNIT_PRESET_TEMPLATES = [
  { id: 'pieces',    label: 'Sztuki (1, 2, 3, 4, 6 szt.)',              presets: ['1 szt.', '2 szt.', '3 szt.', '4 szt.', '6 szt.'] },
  { id: 'tens',      label: 'Dziesiątki / Jajka (10, 20, 30, 40 szt.)', presets: ['10 szt.', '20 szt.', '30 szt.', '40 szt.'] },
  { id: 'kg',        label: 'Kilogramy (500 g, 1 kg, 1,5 kg, 2 kg, 3 kg)', presets: ['500 g', '1 kg', '1,5 kg', '2 kg', '3 kg'] },
  { id: 'grams_dag', label: 'Gramy / Dekagramy (50 g, 100 g, 125 g, 200 g, 10 dag)', presets: ['50 g', '100 g', '125 g', '200 g', '10 dag', '20 dag', '1 op.'] },
  { id: 'liters',    label: 'Litry (0,5 l, 1 l, 2 l, 3 l, 4 l, 6 l)',   presets: ['0,5 l', '1 l', '2 l', '3 l', '4 l', '6 l'] },
  { id: 'packs',     label: 'Opakowania (1, 2, 3, 4 op.)',              presets: ['1 op.', '2 op.', '3 op.', '4 op.'] },
  { id: 'bottles',   label: 'Butelki / Słoiki (1, 2, 3 but./słoik)',    presets: ['1 but.', '2 but.', '3 but.', '1 słoik', '2 słoiki'] }
];

export const DEFAULT_STORES = [
  {
    id: 'store-delikatesy',
    name: 'Delikatesy Domowe',
    emoji: '🏡',
    color: '#B45309',
    hint: 'Wędliny, nabiał i zakupy blisko domu',
    preferredCategories: [],
    isOnline: false,
    order: 1
  },
  {
    id: 'store-lewiatan',
    name: 'Lewiatan',
    emoji: '🛒',
    color: '#2563EB',
    hint: 'Codzienne uzupełnienia, makrela i podstawy',
    preferredCategories: [],
    isOnline: false,
    order: 2
  },
  {
    id: 'store-auchan',
    name: 'Auchan',
    emoji: '🛍️',
    color: '#DC2626',
    hint: 'Duże zakupy, spiżarnia, ryby, alkohole i większe zapasy',
    preferredCategories: [],
    isOnline: false,
    order: 3
  },
  {
    id: 'store-lidl',
    name: 'Lidl',
    emoji: '🟡',
    color: '#CA8A04',
    hint: 'Regularne zakupy spożywcze',
    preferredCategories: [],
    isOnline: false,
    order: 4
  },
  {
    id: 'store-zabka',
    name: 'Żabka',
    emoji: '🐸',
    color: '#16A34A',
    hint: 'Szybkie zakupy po drodze i przekąski',
    preferredCategories: [],
    isOnline: false,
    order: 5
  },
  {
    id: 'store-rossmann',
    name: 'Rossmann',
    emoji: '🌸',
    color: '#DB2777',
    hint: 'Chemia domowa, kosmetyki, łazienka i drobiazgi',
    preferredCategories: [],
    isOnline: false,
    order: 6
  },
  {
    id: 'store-imbramowski',
    name: 'Plac Imbramowski',
    emoji: '🥕',
    color: '#059669',
    hint: 'Świeże warzywa, owoce, jajka, kiszonki i lokalne hity',
    preferredCategories: [],
    isOnline: false,
    order: 7
  },
  {
    id: 'store-allegro',
    name: 'Allegro',
    emoji: '📦',
    color: '#EA580C',
    hint: 'Zakupy online, zapasy i rzeczy do paczkomatu',
    preferredCategories: [],
    isOnline: true,
    order: 8
  },
  {
    id: 'store-pietka',
    name: 'Piekarnia Piętka',
    emoji: '🥖',
    color: '#92400E',
    hint: 'Bagietki i okazjonalne wypieki',
    preferredCategories: [],
    isOnline: false,
    order: 9
  },
  {
    id: 'store-pepco',
    name: 'Pepco',
    emoji: '🎀',
    color: '#0284C7',
    hint: 'Papier do pakowania prezentów, dodatki i domowe drobiazgi',
    preferredCategories: [],
    isOnline: false,
    order: 10
  }
];

export const CATEGORIES = [
  { id: 'produce',   name: 'Owoce i warzywa',         emoji: '🥬', order: 1,  color: '#16A34A' },
  { id: 'bakery',    name: 'Pieczywo',                emoji: '🥖', order: 2,  color: '#B45309' },
  { id: 'dairy',     name: 'Nabiał i jaja',           emoji: '🧀', order: 3,  color: '#2563EB' },
  { id: 'meat_fish', name: 'Mięso, ryby i wędliny',   emoji: '🥩', order: 4,  color: '#DC2626' },
  { id: 'frozen',    name: 'Mrożonki i garmażerka',   emoji: '❄️', order: 5,  color: '#0284C7' },
  { id: 'pantry',    name: 'Spiżarnia i suche',       emoji: '🥫', order: 6,  color: '#D97706' },
  { id: 'drinks',    name: 'Napoje i alkohole',       emoji: '🍷', order: 7,  color: '#7C3AED' },
  { id: 'snacks',    name: 'Przekąski i słodycze',    emoji: '🍪', order: 8,  color: '#EA580C' },
  { id: 'cleaning',  name: 'Chemia i kosmetyki',      emoji: '🧴', order: 9,  color: '#DB2777' },
  { id: 'gifts',     name: 'Prezenty, sezonowe i dom',emoji: '🎁', order: 10, color: '#0D9488' }
];

// 3 tryby uczciwego porównywania cen między sklepami
export const COMPARE_MODES = [
  { id: 'commodity',  label: 'Towar prosty (1:1)',         emoji: '🟢', desc: 'Porównywany wprost za kg / l / szt. (np. warzywa, jajka, cukier)' },
  { id: 'by_variant', label: 'Per wariant / marka',        emoji: '🟡', desc: 'Indeks 1:1 tylko dla tej samej marki/wariantu (np. mleko 3,2% vs 4,0%)' },
  { id: 'no_compare', label: 'Poza rankingiem (różne jak.)', emoji: '⚪', desc: 'Tylko historia wydatków — nie wpływa na ranking sklepów (np. wino, prezenty)' }
];

export function getDefaultCompareMode(category, name = '') {
  const n = String(name || '').toLowerCase();
  if (category === 'gifts' || /wino|prosecco|szampan|prezent|oplatek|szynk|kielbas|wedlin|makrel/.test(n)) {
    return 'no_compare';
  }
  if (category === 'produce' || /jajk|cukier|maka|mąka|olej|ziemniak|banan|mandarynk|jablk|jabłk/.test(n)) {
    return 'commodity';
  }
  return 'by_variant';
}

export const QUICK_QTY_PILLS = [
  '1 szt.', '2 szt.', '3 szt.', '10 szt.',
  '100 g', '125 g', '250 g', '500 g', '1 kg', '2 kg',
  '10 dag', '20 dag', '1 l', '2 l', '1 op.', '2 op.'
];

export function getCategoryById(id, customCategories = []) {
  if (id === 'uncategorized') {
    return { id: 'uncategorized', name: 'Brak kategorii', emoji: '❓', order: 0, color: '#D97706' };
  }
  const all = [...CATEGORIES, ...(customCategories || []).filter(c => !c.deletedAt)];
  return all.find(c => c.id === id) || CATEGORIES[CATEGORIES.length - 1];
}

export function getDayLabelPl(dateStr) {
  if (!dateStr) return 'Bez daty';
  const today = new Date();
  const y = today.getFullYear();
  const m = String(today.getMonth() + 1).padStart(2, '0');
  const d = String(today.getDate()).padStart(2, '0');
  const todayStr = `${y}-${m}-${d}`;

  const tmr = new Date(today);
  tmr.setDate(tmr.getDate() + 1);
  const tmrStr = `${tmr.getFullYear()}-${String(tmr.getMonth() + 1).padStart(2, '0')}-${String(tmr.getDate()).padStart(2, '0')}`;

  if (dateStr === todayStr) return 'Dziś';
  if (dateStr === tmrStr) return 'Jutro';

  const dt = new Date(dateStr + 'T12:00:00');
  if (Number.isNaN(dt.getTime())) return dateStr;
  const days = ['Niedziela', 'Poniedziałek', 'Wtorek', 'Środa', 'Czwartek', 'Piątek', 'Sobota'];
  const dd = String(dt.getDate()).padStart(2, '0');
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  return `${days[dt.getDay()]} ${dd}.${mm}`;
}

export function getUpcomingDayOptions(count = 8) {
  const out = [];
  const base = new Date();
  for (let i = 0; i < count; i++) {
    const dt = new Date(base);
    dt.setDate(base.getDate() + i);
    const iso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    out.push({ iso, label: getDayLabelPl(iso) });
  }
  return out;
}

export function getItemAgeDays(createdAt) {
  if (!createdAt) return 0;
  return Math.max(0, Math.floor((Date.now() - Number(createdAt)) / 86400000));
}

export function formatAgeBadgePl(days) {
  if (days <= 0) return 'dziś';
  if (days === 1) return '1 dzień';
  return `${days} dni`;
}
