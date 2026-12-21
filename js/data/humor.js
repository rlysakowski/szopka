// Ciepły humor, zabawne teksty kontekstowe i wspólne odznaki Co-op (ZERO rywalizacji!)

export const STORE_COMPLETE_QUOTES = {
  'store-imbramowski': [
    'Plac Imbramowski zaliczony — świeże witaminy same się do domu nie przyniosą 🥕',
    'Krakowski klasyk odhaczony! Jeśli udało się zaparkować bez nerwów, należy się medal 🍓',
    'Koszyk z Placu pełny — kuchnia oficjalnie wchodzi na poziom MasterChef 🍏'
  ],
  'store-lidl': [
    'Misja Lidl zakończona! Ciekawe czy wpadło też coś przypadkiem ze „środkowych alejek” 🛠️😉',
    'Lidl ogarnięty! Lodówka odetchnęła z ulgą 🧀',
    'Koszyk z Lidla spakowany — bez biegania w kółko po sklepie! 🟡'
  ],
  'store-auchan': [
    'Ekspedycja Auchan zakończona sukcesem! To prawie jak mini-maraton 🛍️',
    'Wielkie zakupy w Auchan zaliczone — spiżarnia bezpieczna na długie dni! 🏆',
    'Bagażnik pełny, lista pusta — planowanie zadziałało jak zegarek ✨'
  ],
  'store-zabka': [
    'Żabka zaliczona! Jeśli wyszliście bez hot-doga — szacunek za stalową wolę 🌭🐸',
    'Szybka akcja w Żabce — raz-dwa i po sprawie! 🐸',
    'Żabka uratowała dzień — drobiazgi na pokładzie ✨'
  ],
  'store-rossmann': [
    'Rossmann ogarnięty — dom pachnie czystością i spokojem 🌸',
    'Zmywarka i łazienka dziękują za dostawę! 🧴✨',
    'Rossmann zaliczony — nawet udało się trzymać listy! 😉'
  ],
  'store-delikatesy': [
    'Delikatesy Domowe odhaczone — wszystko co potrzebne blisko domu 🏡',
    'Zakupy po sąsiedzku zrobione — szybko, smacznie i bez stresu 🏡'
  ],
  'store-lewiatan': [
    'Lewiatan zaliczony — lokalne zaopatrzenie w pełnej gotowości 🛒',
    'Szybka runda po Lewiatanie — wszystko odhaczone! ✨'
  ],
  'store-pietka': [
    'Piekarnia Piętka zaliczona — chrupiące bagietki na pokładzie! 🥖✨',
    'Zapach świeżej bagietki w aucie — ciężko nie oderwać piętki przed domem 😉🥖'
  ],
  'store-pepco': [
    'Pepco zaliczone! Wyjść stamtąd TYLKO z tym, co było na liście — to wyższa szkoła jazdy 🎀😉',
    'Pepco ogarnięte — prezenty będą wyglądać jak z katalogu 🎁✨'
  ],
  'store-allegro': [
    'Kliknięte na Allegro! Teraz tylko udawać lekkie zdziwienie przy paczkomacie 📦😉',
    'Zamówienie poszło — kurier już zaciera ręce 📦✨',
    'Zakupy bez wychodzenia z kanapy — to się nazywa nowoczesna logistyka! 🛋️📦'
  ],
  default: [
    'Zakupy zakończone! Lodówka znowu ma sens istnienia 🛒✨',
    'Pięknie ogarnięte — bez szukania starych wiadomości na Messengerze! 🎉',
    'Kolejna wyprawa w historii, a lista czysta jak łza 🌟',
    'Zespół Domowy znów dostarczył — brawo Wy! 🤝'
  ]
};

export const EMPTY_BACKLOG_QUOTES = [
  'Lista „Do kupienia” pusta! Albo pełny zen, albo właśnie skończył się papier toaletowy 🧻',
  'Zero zaległości — można spokojnie zrobić sobie herbatę ☕',
  'Czysta karta! Wrzucaj tu wszystko, co przyjdzie do głowy ✨'
];

export const EMPTY_LISTS_QUOTES = [
  'Brak aktywnych list — zaplanuj coś z „Do kupienia” albo ciesz się wolnym dniem! ☕',
  'Wszystkie zakupy zrobione! Koszyki odpoczywają 🛒💤'
];

export const GREETINGS_BY_TIME = {
  morning: [
    'Dzień dobry! Kawa wypita? Zobaczmy, co dziś w koszyku ☕',
    'Poranny przegląd spiżarni — bez pośpiechu ☀️'
  ],
  afternoon: [
    'Popołudniowa logistyka pod kontrolą 🛒',
    'Szybki rzut oka na listy — zero stresu przed półką ✨'
  ],
  evening: [
    'Wieczorne planowanie na kanapie = spokojniejsze zakupy jutro 🛋️',
    'Dobry wieczór! Co dopisujemy, żeby jutro nie zapomnieć? 🌙'
  ]
};

export function pickRandom(arr) {
  if (!arr || !arr.length) return '';
  return arr[Math.floor(Math.random() * arr.length)];
}

export function getStoreCompleteQuote(storeId, humorMode = 'fun') {
  if (humorMode === 'calm') {
    return 'Zakupy zapisane w historii. Świetna robota!';
  }
  const pool = STORE_COMPLETE_QUOTES[storeId] || STORE_COMPLETE_QUOTES.default;
  return pickRandom(pool);
}

export function getTimeGreeting(name, humorMode = 'fun') {
  if (humorMode === 'calm') return `Cześć, ${name}!`;
  const h = new Date().getHours();
  const bucket = h < 12 ? GREETINGS_BY_TIME.morning : h < 18 ? GREETINGS_BY_TIME.afternoon : GREETINGS_BY_TIME.evening;
  return `${name} — ${pickRandom(bucket)}`;
}

// Wspólne odznaki domowe (Co-op — ZERO porównywania osób i rywalizacji!)
export const COOP_BADGES = [
  {
    id: 'badge-first-trip',
    emoji: '🎉',
    name: 'Pierwsza Szopka',
    desc: 'Zakończ pierwszą wspólną listę zakupów w aplikacji.',
    check: (ctx) => ctx.totalTrips >= 1
  },
  {
    id: 'badge-bye-messenger',
    emoji: '💬',
    name: 'Żegnaj Messengerze!',
    desc: 'Zrealizujcie 5 list bez szukania produktów w historii czatu.',
    check: (ctx) => ctx.totalTrips >= 5
  },
  {
    id: 'badge-imbramowski',
    emoji: '🥕',
    name: 'Bywalcy Placu Imbramowskiego',
    desc: '3 udane wyprawy na Plac Imbramowski.',
    check: (ctx) => (ctx.tripsByStore['store-imbramowski'] || 0) >= 3
  },
  {
    id: 'badge-plan-b',
    emoji: '🧭',
    name: 'Mistrzowie Planu B',
    desc: 'Przenieście brakujący produkt do innego sklepu i dopnijcie zakup.',
    check: (ctx) => ctx.totalMovedItems >= 1
  },
  {
    id: 'badge-perfect-basket',
    emoji: '🧺',
    name: 'Perfekcyjny Koszyk',
    desc: 'Zakończcie wyprawę z min. 5 produktami w 100% bez braków.',
    check: (ctx) => ctx.perfectBigTrips >= 1
  },
  {
    id: 'badge-allegro',
    emoji: '📦',
    name: 'Łowcy Paczkomatu',
    desc: '3 zrealizowane zamówienia z Allegro.',
    check: (ctx) => (ctx.tripsByStore['store-allegro'] || 0) >= 3
  },
  {
    id: 'badge-aga-wish',
    emoji: '✨',
    name: 'Rodzinny Zespół',
    desc: 'Zrealizujcie choć jedną rzecz dorzuconą przez Agę.',
    check: (ctx) => ctx.agaFulfilledItems >= 1
  },
  {
    id: 'badge-explorer',
    emoji: '🗺️',
    name: 'Odkrywcy Sklepów',
    desc: 'Zróbcie zakupy w co najmniej 4 różnych miejscach.',
    check: (ctx) => Object.keys(ctx.tripsByStore).length >= 4
  },
  {
    id: 'badge-century',
    emoji: '💯',
    name: 'Setka w Koszyku',
    desc: 'Łącznie 100 kupionych produktów w historii Szopki.',
    check: (ctx) => ctx.totalBoughtItems >= 100
  }
];
