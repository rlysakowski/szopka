// Baza startowa polskich produktów (bez zgadywania sklepów — uczy się z realnych zakupów!)
// Jedynie jawne powiązania podane przez domowników: Bagietka -> Piekarnia Piętka, Makrela -> Lewiatan, Papier -> Pepco.

function item(id, name, category, defaultUnit = '1 szt.', defaultStoreId = null, aliases = [], unitPresets = null) {
  return {
    id,
    name,
    category,
    defaultUnit,
    defaultStoreId,
    aliases,
    unitPresets,
    createdAt: 1766200000000,
    updatedAt: 1766200000000
  };
}

const KG_PRESETS = ['500 g', '1 kg', '1,5 kg', '2 kg', '3 kg'];
const GRAM_DAG_PRESETS = ['50 g', '100 g', '125 g', '200 g', '10 dag', '20 dag', '1 op.'];
const EGG_PRESETS = ['10 szt.', '20 szt.', '30 szt.', '40 szt.'];
const LITER_PRESETS = ['1 l', '2 l', '3 l', '4 l', '6 l'];
const PACK_PRESETS = ['1 op.', '2 op.', '3 op.', '4 op.'];
const PIECE_PRESETS = ['1 szt.', '2 szt.', '3 szt.', '4 szt.', '6 szt.'];
const MEAT_PRESETS = ['200 g', '300 g', '500 g', '1 kg', '20 dag', '30 dag'];
const BOTTLE_PRESETS = ['1 but.', '2 but.', '3 but.'];

export const DEFAULT_CATALOG = [
  // 🥬 Owoce i warzywa
  item('cat-jablka', 'Jabłka', 'produce', '1 kg', null, ['jakblka', 'jablko', 'jablek', 'jabłek', 'jabłka na szarlotkę'], ['6 szt.', '1 kg', '1,5 kg', '2 kg', '3 kg']),
  item('cat-mandarynki', 'Mandarynki', 'produce', '1 kg', null, ['mandarynka'], KG_PRESETS),
  item('cat-ziemniaki', 'Ziemniaki', 'produce', '2 kg', null, ['kartofle', 'pyry'], ['1 kg', '2 kg', '3 kg', '5 kg']),
  item('cat-kapusta-kiszona', 'Kapusta kiszona', 'produce', '1 kg', null, ['kapusta'], ['500 g', '1 kg', '1,5 kg', '2 kg']),
  item('cat-grzyby', 'Grzyby suszone', 'produce', '125 g', null, ['grzyby', 'borowiki', 'podgrzybki', 'pieczarki'], GRAM_DAG_PRESETS),
  item('cat-banany', 'Banany', 'produce', '1 kg', null, ['banan'], ['4 szt.', '6 szt.', '1 kg', '1,5 kg']),
  item('cat-pomidory', 'Pomidory', 'produce', '1 kg', null, ['pomidor', 'pomidorki'], KG_PRESETS),
  item('cat-ogorki', 'Ogórki', 'produce', '2 szt.', null, ['ogorek', 'ogórki gruntowe', 'ogórki kiszone'], ['1 szt.', '2 szt.', '500 g', '1 kg']),
  item('cat-cebula', 'Cebula', 'produce', '1 kg', null, ['cebula czerwona'], KG_PRESETS),
  item('cat-czosnek', 'Czosnek', 'produce', '1 główka', null, [], ['1 główka', '2 główki', '3 główki']),
  item('cat-marchew', 'Marchew', 'produce', '1 kg', null, ['marchewka'], KG_PRESETS),
  item('cat-pietruszka', 'Pietruszka / Włoszczyzna', 'produce', '1 pęczek', null, ['wloszczyzna', 'natka'], ['1 pęczek', '2 szt.', '500 g']),
  item('cat-seler', 'Seler', 'produce', '1 szt.', null, [], PIECE_PRESETS),
  item('cat-por', 'Por', 'produce', '1 szt.', null, [], PIECE_PRESETS),
  item('cat-papryka', 'Papryka', 'produce', '2 szt.', null, [], PIECE_PRESETS),
  item('cat-salata', 'Sałata / Rukola', 'produce', '1 op.', null, ['rukola', 'szpinak', 'roszponka'], PACK_PRESETS),
  item('cat-cytryny', 'Cytryny', 'produce', '3 szt.', null, ['cytryna'], ['2 szt.', '3 szt.', '5 szt.', '500 g']),
  item('cat-pomarancze', 'Pomarańcze', 'produce', '1 kg', null, [], KG_PRESETS),
  item('cat-awokado', 'Awokado', 'produce', '2 szt.', null, [], PIECE_PRESETS),
  item('cat-borowki', 'Borówki / Maliny', 'produce', '1 op.', null, ['borowki', 'maliny'], ['125 g', '250 g', '1 op.', '2 op.']),
  item('cat-winogrona', 'Winogrona', 'produce', '500 g', null, [], KG_PRESETS),
  item('cat-brokul', 'Brokuł / Kalafior', 'produce', '1 szt.', null, ['kalafior'], PIECE_PRESETS),
  item('cat-cukinia', 'Cukinia', 'produce', '2 szt.', null, [], PIECE_PRESETS),
  item('cat-buraki', 'Buraki', 'produce', '1 kg', null, ['buraczki'], KG_PRESETS),
  item('cat-szczypiorek', 'Szczypiorek / Koperek', 'produce', '1 pęczek', null, ['koperek'], ['1 pęczek', '2 pęczki']),
  item('cat-imbir', 'Imbir', 'produce', '100 g', null, [], ['1 kawałek', '100 g', '200 g']),

  // 🥖 Pieczywo (bez chleba — Ewa piecze w domu! Bagietka połączona z Piekarnią Piętka)
  item('cat-bagietka', 'Bagietka', 'bakery', '1 szt.', 'store-pietka', ['bagietki'], PIECE_PRESETS),
  item('cat-chleb-tostowy', 'Chleb tostowy', 'bakery', '1 op.', null, ['tosty', 'tostowy'], PACK_PRESETS),
  item('cat-bulki', 'Bułki', 'bakery', '4 szt.', null, ['kajzerki', 'grahamki'], ['2 szt.', '4 szt.', '6 szt.', '8 szt.']),
  item('cat-tortilla', 'Tortilla / Placki', 'bakery', '1 op.', null, ['wrapy'], PACK_PRESETS),
  item('cat-drozdowka', 'Drożdżówka / Croissant', 'bakery', '2 szt.', null, ['croissant'], PIECE_PRESETS),

  // 🧀 Nabiał i jaja (Jajka w dziesiątkach: 10, 20, 30, 40!)
  item('cat-mleko', 'Mleko', 'dairy', '2 l', null, ['mleko 3.2', 'mleko 2%', 'mleko owsiane'], LITER_PRESETS),
  item('cat-jajka', 'Jajka', 'dairy', '10 szt.', null, ['jaja', 'jajka wiejskie'], EGG_PRESETS),
  item('cat-maslo', 'Masło', 'dairy', '1 kostka', null, ['maslo extra'], ['1 kostka', '2 kostki', '3 kostki']),
  item('cat-ser-zolty', 'Ser żółty', 'dairy', '250 g', null, ['gouda', 'cheddar'], ['15 dag', '20 dag', '250 g', '500 g', '1 op.']),
  item('cat-twarog', 'Twaróg / Serek wiejski', 'dairy', '2 szt.', null, ['serek wiejski', 'bieluch'], ['1 szt.', '2 szt.', '250 g', '500 g']),
  item('cat-jogurt', 'Jogurt naturalny / grecki', 'dairy', '2 szt.', null, ['jogurt', 'skyr'], PIECE_PRESETS),
  item('cat-smietana', 'Śmietana', 'dairy', '1 kubek', null, ['smietana 18', 'smietanka 30'], ['1 kubek', '2 kubki', '200 ml', '500 ml']),
  item('cat-mozzarella', 'Mozzarella', 'dairy', '2 szt.', null, [], PIECE_PRESETS),
  item('cat-parmezan', 'Parmezan / Grana Padano', 'dairy', '1 op.', null, ['grana padano'], ['100 g', '150 g', '200 g', '1 op.']),
  item('cat-feta', 'Ser feta / sałatkowy', 'dairy', '1 op.', null, [], PACK_PRESETS),
  item('cat-serek-kanapkowy', 'Serek kanapkowy', 'dairy', '1 op.', null, ['almette', 'philadelphia'], PACK_PRESETS),
  item('cat-kefir', 'Kefir / Maślanka', 'dairy', '1 szt.', null, ['maslanka'], PIECE_PRESETS),

  // 🥩 Mięso, ryby i wędliny (Makrela połączona z Lewiatanem!)
  item('cat-makrela', 'Makrela', 'meat_fish', '1 szt.', 'store-lewiatan', ['makrela wedzona'], ['1 szt.', '2 szt.', '300 g', '500 g']),
  item('cat-losos', 'Łosoś', 'meat_fish', '500 g', null, ['losos', 'losos wedzony', 'filet z lososia'], MEAT_PRESETS),
  item('cat-kura', 'Kura / Kurczak', 'meat_fish', '1 szt.', null, ['kurczak', 'porcja rosolowa'], ['1 szt.', '500 g', '1 kg', '1,5 kg']),
  item('cat-szynka', 'Szynka', 'meat_fish', '500 g', null, ['szynka w kawalku', 'wedlina'], MEAT_PRESETS),
  item('cat-kielbaski', 'Kiełbaski', 'meat_fish', '500 g', null, ['kielbasa', 'parowki', 'kabanosy'], MEAT_PRESETS),
  item('cat-piers-kurczaka', 'Pierś z kurczaka / indyka', 'meat_fish', '500 g', null, ['indyk', 'filet'], MEAT_PRESETS),
  item('cat-mieso-mielone', 'Mięso mielone', 'meat_fish', '500 g', null, [], MEAT_PRESETS),
  item('cat-boczek', 'Boczek', 'meat_fish', '250 g', null, [], MEAT_PRESETS),
  item('cat-sledzie', 'Śledzie', 'meat_fish', '500 g', null, ['sledz'], MEAT_PRESETS),
  item('cat-tunczyk', 'Tuńczyk w puszce', 'meat_fish', '2 puszki', null, [], ['1 puszka', '2 puszki', '3 puszki']),
  item('cat-krewetki', 'Krewetki / Ryba biała', 'meat_fish', '1 op.', null, ['dorsz', 'pstrag'], MEAT_PRESETS),

  // ❄️ Mrożonki i garmażerka
  item('cat-uszka', 'Uszka', 'frozen', '1 op.', null, ['uszka z grzybami'], ['1 op.', '2 op.', '500 g', '1 kg']),
  item('cat-pierogi', 'Pierogi', 'frozen', '1 op.', null, ['pierogi z kapusta'], ['1 op.', '2 op.', '500 g', '1 kg']),
  item('cat-warzywa-mrozone', 'Warzywa mrożone / groszek', 'frozen', '1 op.', null, ['mrozonka', 'szpinak mrozony'], PACK_PRESETS),
  item('cat-lody', 'Lody', 'frozen', '1 op.', null, [], PACK_PRESETS),
  item('cat-pizza', 'Pizza / Frytki mrożone', 'frozen', '1 op.', null, ['frytki'], PACK_PRESETS),

  // 🥫 Spiżarnia i suche
  item('cat-barszcz', 'Barszcz', 'pantry', '1 l', null, ['barszcz czerwony', 'zakwas na barszcz'], LITER_PRESETS),
  item('cat-susz-kompot', 'Susz na kompot', 'pantry', '200 g', null, ['susz wigilijny', 'susz owocowy'], GRAM_DAG_PRESETS),
  item('cat-oliwa', 'Oliwa z oliwek', 'pantry', '1 but.', null, ['oliwa'], BOTTLE_PRESETS),
  item('cat-passata', 'Passata pomidorowa', 'pantry', '2 but.', null, ['passata', 'przecier'], BOTTLE_PRESETS),
  item('cat-makaron', 'Makaron', 'pantry', '2 op.', null, ['spaghetti', 'penne', 'tagliatelle'], PACK_PRESETS),
  item('cat-pomidory-puszka', 'Pomidory w puszce', 'pantry', '2 puszki', null, ['pomidory krojone', 'pelati'], ['1 puszka', '2 puszki', '3 puszki', '4 puszki']),
  item('cat-pesto', 'Pesto', 'pantry', '1 słoik', null, ['pesto bazyliowe', 'pesto czerwone'], ['1 słoik', '2 słoiki']),
  item('cat-ryz', 'Ryż', 'pantry', '1 op.', null, ['basmati', 'jasminowy'], PACK_PRESETS),
  item('cat-kasza', 'Kasza (gryczana / pęczak)', 'pantry', '1 op.', null, ['peczak', 'gryczana', 'bulgur'], PACK_PRESETS),
  item('cat-maka', 'Mąka pszenna / chlebowa', 'pantry', '1 kg', null, ['maka', 'maka zytnia'], ['1 kg', '2 kg', '3 kg', '5 kg']),
  item('cat-cukier', 'Cukier / Erytrytol', 'pantry', '1 kg', null, ['cukier puder', 'cukier wanilinowy'], KG_PRESETS),
  item('cat-olej', 'Olej rzepakowy', 'pantry', '1 l', null, [], LITER_PRESETS),
  item('cat-platki-owsiane', 'Płatki owsiane / śniadaniowe', 'pantry', '1 op.', null, ['platki', 'granola', 'musli'], PACK_PRESETS),
  item('cat-kawa', 'Kawa', 'pantry', '1 op.', null, ['kawa ziarnista', 'kawa mielona'], ['250 g', '500 g', '1 kg', '1 op.']),
  item('cat-herbata', 'Herbata', 'pantry', '1 op.', null, ['herbata czarna', 'herbata zielona', 'herbata owocowa'], PACK_PRESETS),
  item('cat-miod', 'Miód', 'pantry', '1 słoik', null, [], ['1 słoik', '2 słoiki']),
  item('cat-dzem', 'Dżem / Konfitura', 'pantry', '1 słoik', null, [], ['1 słoik', '2 słoiki']),
  item('cat-ketchup', 'Ketchup / Musztarda / Majonez', 'pantry', '1 szt.', null, ['majonez', 'musztarda'], PIECE_PRESETS),
  item('cat-chrzan', 'Chrzan', 'pantry', '1 słoik', null, ['chrzan w sloiku', 'chrzan tarty'], ['1 słoik', '2 słoiki']),
  item('cat-sos-sojowy', 'Sos sojowy', 'pantry', '1 but.', null, [], BOTTLE_PRESETS),
  item('cat-fasola-ciecierzyca', 'Ciecierzyca / Fasola / Kukurydza', 'pantry', '1 puszka', null, ['kukurydza', 'groszek'], ['1 puszka', '2 puszki', '3 puszki']),
  item('cat-orzechy', 'Orzechy / Migdały / Rodzynki', 'pantry', '100 g', null, ['migdaly', 'bakalie', 'rodzynki'], GRAM_DAG_PRESETS),
  item('cat-bulka-tarta', 'Bułka tarta', 'pantry', '1 op.', null, [], PACK_PRESETS),
  item('cat-proszek-pieczenia', 'Proszek do pieczenia / Drożdże', 'pantry', '2 op.', null, ['drozdze'], PACK_PRESETS),

  // 🍷 Napoje i alkohole
  item('cat-wino-czerwone', 'Wino czerwone', 'drinks', '1 but.', null, ['wino', 'wino wytrawne'], BOTTLE_PRESETS),
  item('cat-wino-biale', 'Wino białe', 'drinks', '1 but.', null, [], BOTTLE_PRESETS),
  item('cat-prosecco', 'Prosecco', 'drinks', '1 but.', null, ['szampan', 'cava', 'wino musujace'], BOTTLE_PRESETS),
  item('cat-woda', 'Woda mineralna', 'drinks', '1 zgrzewka', null, ['woda gazowana', 'woda niegazowana'], ['1 zgrzewka', '2 zgrzewki', '2 but.', '6 but.']),
  item('cat-sok', 'Sok (pomarańczowy / jabłkowy)', 'drinks', '1 l', null, ['sok'], LITER_PRESETS),
  item('cat-piwo', 'Piwo / 0%', 'drinks', '4 szt.', null, [], ['2 szt.', '4 szt.', '6 szt.']),
  item('cat-cola', 'Cola / Tonik / Napój gazowany', 'drinks', '1 but.', null, ['tonik', 'pepsi', 'sprite'], BOTTLE_PRESETS),

  // 🍪 Przekąski i słodycze
  item('cat-czekolada', 'Czekolada', 'snacks', '1 tabliczka', null, ['czekolada gorzka'], ['1 tabliczka', '2 tabliczki', '3 tabliczki']),
  item('cat-ciastka', 'Ciastka / Pierniki', 'snacks', '1 op.', null, ['pierniki', 'herbatniki'], PACK_PRESETS),
  item('cat-chipsy', 'Chipsy / Paluszki / Krakersy', 'snacks', '1 op.', null, ['paluszki', 'krakersy'], PACK_PRESETS),
  item('cat-baton', 'Batoniki / Przekąski', 'snacks', '2 szt.', null, [], PIECE_PRESETS),

  // 🧴 Chemia i kosmetyki
  item('cat-sol-zmywarka', 'Sól do zmywarki', 'cleaning', '1 op.', null, ['sol do zmywarki'], PACK_PRESETS),
  item('cat-tabletki-zmywarka', 'Tabletki do zmywarki', 'cleaning', '1 op.', null, ['kapsulki do zmywarki', 'finish'], PACK_PRESETS),
  item('cat-domestos', 'Domestos / Płyn do WC', 'cleaning', '1 but.', null, ['plyn do wc'], BOTTLE_PRESETS),
  item('cat-zapach-toaleta', 'Zapach / Zawieszka do toalety', 'cleaning', '1 op.', null, ['kostka do wc', 'zawieszka'], PACK_PRESETS),
  item('cat-papier-toaletowy', 'Papier toaletowy', 'cleaning', '1 op.', null, ['papier'], PACK_PRESETS),
  item('cat-recznik-papierowy', 'Ręcznik papierowy', 'cleaning', '1 op.', null, ['reczniki'], PACK_PRESETS),
  item('cat-plyn-naczynia', 'Płyn do naczyń', 'cleaning', '1 but.', null, [], BOTTLE_PRESETS),
  item('cat-proszek-pranie', 'Kapsułki / Płyn do prania', 'cleaning', '1 op.', null, ['proszek', 'plyn do plukania'], PACK_PRESETS),
  item('cat-mydlo', 'Mydło w płynie / Żel pod prysznic', 'cleaning', '1 szt.', null, ['zel pod prysznic'], PIECE_PRESETS),
  item('cat-szampon', 'Szampon / Odżywka', 'cleaning', '1 szt.', null, ['odzywka'], PIECE_PRESETS),
  item('cat-pasta-zeby', 'Pasta do zębów', 'cleaning', '1 szt.', null, ['szczoteczka'], PIECE_PRESETS),
  item('cat-chusteczki', 'Chusteczki higieniczne', 'cleaning', '1 op.', null, [], PACK_PRESETS),
  item('cat-worki-smieci', 'Worki na śmieci', 'cleaning', '1 rolka', null, [], ['1 rolka', '2 rolki']),
  item('cat-gabki', 'Gąbki / Ściereczki', 'cleaning', '1 op.', null, [], PACK_PRESETS),
  item('cat-dezodorant', 'Dezodorant / Krem', 'cleaning', '1 szt.', null, ['krem'], PIECE_PRESETS),

  // 🎁 Prezenty, sezonowe i dom (Papier do pakowania prezentów połączony z Pepco!)
  item('cat-oplatek', 'Opłatek', 'gifts', '1 op.', null, ['oplatek wigilijny'], PACK_PRESETS),
  item('cat-papier-prezenty', 'Papier do pakowania prezentów', 'gifts', '2 rolki', 'store-pepco', ['papier do prezentow', 'papier opkankowy', 'papier pakowy', 'torebka prezentowa'], ['1 rolka', '2 rolki', '3 rolki', '4 rolki']),
  item('cat-tasma', 'Taśma klejąca / Wstążka', 'gifts', '1 szt.', null, ['wstazka'], PIECE_PRESETS),
  item('cat-folia', 'Folia aluminiowa / Papier do pieczenia', 'gifts', '1 rolka', null, ['papier do pieczenia', 'folia spozywcza'], ['1 rolka', '2 rolki']),
  item('cat-swieczki', 'Świeczki / Serwetki', 'gifts', '1 op.', null, ['serwetki'], PACK_PRESETS),
  item('cat-baterie', 'Baterie AA / AAA', 'gifts', '1 op.', null, [], PACK_PRESETS)
];

// Lista startowa „Do kupienia” (bez zgadywanych sklepów — tylko jawnie znany Pepco dla papieru prezentowego!)
export function createInitialBacklog() {
  const now = Date.now();
  const mk = (idx, name, catalogId, category, qty, note, suggestedStoreId = null, addedBy = 'robert', isOneOff = false, priority = 'none') => ({
    id: `bl-init-${idx}`,
    catalogId,
    name,
    category,
    qty: qty || '',
    note: note || '',
    suggestedStoreId: suggestedStoreId || null,
    priority: priority || 'none',
    addedBy,
    isOneOff,
    createdAt: now - (30 - idx) * 60000,
    updatedAt: now - (30 - idx) * 60000,
    deletedAt: null
  });

  return [
    mk(1,  'Prezent dla Laury',              null,                  'gifts',     '1 szt.', 'herbata poziomkowa',          null,          'ewa',    true,  'none'),
    mk(2,  'Łosoś',                          'cat-losos',           'meat_fish', '',       '',                            null,          'robert', false, 'none'),
    mk(3,  'Ziemniaki',                      'cat-ziemniaki',       'produce',   '',       '',                            null,          'robert', false, 'none'),
    mk(4,  'Jabłka',                         'cat-jablka',          'produce',   '',       'do jedzenia i na szarlotkę',  null,          'ewa',    false, 'none'),
    mk(5,  'Mandarynki',                     'cat-mandarynki',      'produce',   '',       '',                            null,          'robert', false, 'none'),
    mk(6,  'Kapusta kiszona',                'cat-kapusta-kiszona', 'produce',   '',       '',                            null,          'ewa',    false, 'none'),
    mk(7,  'Grzyby suszone',                 'cat-grzyby',          'produce',   '',       '',                            null,          'ewa',    false, 'none'),
    mk(8,  'Uszka',                          'cat-uszka',           'frozen',    '',       '',                            null,          'ewa',    false, 'none'),
    mk(9,  'Kura / Kurczak',                 'cat-kura',            'meat_fish', '',       '',                            null,          'robert', false, 'none'),
    mk(10, 'Jajka',                          'cat-jajka',           'dairy',     '',       '',                            null,          'robert', false, 'none'),
    mk(11, 'Barszcz',                        'cat-barszcz',         'pantry',    '',       '',                            null,          'ewa',    false, 'none'),
    mk(12, 'Szynka',                         'cat-szynka',          'meat_fish', '',       'w kawałku',                   null,          'robert', false, 'none'),
    mk(13, 'Opłatek',                        'cat-oplatek',         'gifts',     '1 op.',  '',                            null,          'ewa',    true,  'none'),
    mk(14, 'Chleb tostowy',                  'cat-chleb-tostowy',   'bakery',    '',       '',                            null,          'robert', false, 'none'),
    mk(15, 'Kiełbaski',                      'cat-kielbaski',       'meat_fish', '',       '',                            null,          'robert', false, 'none'),
    mk(16, 'Susz na kompot',                 'cat-susz-kompot',     'pantry',    '',       '',                            null,          'ewa',    false, 'none'),
    mk(17, 'Oliwa z oliwek',                 'cat-oliwa',           'pantry',    '',       '',                            null,          'robert', false, 'none'),
    mk(18, 'Mleko',                          'cat-mleko',           'dairy',     '',       '',                            null,          'robert', false, 'none'),
    mk(19, 'Passata pomidorowa',             'cat-passata',         'pantry',    '',       '',                            null,          'ewa',    false, 'none'),
    mk(20, 'Makaron',                        'cat-makaron',         'pantry',    '',       '',                            null,          'ewa',    false, 'none'),
    mk(21, 'Pomidory w puszce',              'cat-pomidory-puszka', 'pantry',    '',       '',                            null,          'ewa',    false, 'none'),
    mk(22, 'Pesto',                          'cat-pesto',           'pantry',    '',       '',                            null,          'ewa',    false, 'none'),
    mk(23, 'Sól do zmywarki',                'cat-sol-zmywarka',    'cleaning',  '1 op.',  '',                            null,          'robert', false, 'none'),
    mk(24, 'Tabletki do zmywarki',           'cat-tabletki-zmywarka','cleaning', '1 op.',  '',                            null,          'robert', false, 'none'),
    mk(25, 'Domestos / Płyn do WC',          'cat-domestos',        'cleaning',  '1 but.', '',                            null,          'robert', false, 'none'),
    mk(26, 'Zapach / Zawieszka do toalety',  'cat-zapach-toaleta',  'cleaning',  '1 op.',  '',                            null,          'robert', false, 'none'),
    mk(27, 'Wino czerwone',                  'cat-wino-czerwone',   'drinks',    '',       '',                            null,          'robert', false, 'none'),
    mk(28, 'Prosecco',                       'cat-prosecco',        'drinks',    '',       '',                            null,          'ewa',    false, 'none'),
    mk(29, 'Papier do pakowania prezentów',  'cat-papier-prezenty', 'gifts',     '',       '',                            'store-pepco', 'ewa',    true,  'none')
  ];
}

export const SAMPLE_MESSENGER_TEXT = `prezent dla Laury - herbata poziomkowa
losos
ziemniaki
jakblka do jedzenie i na szarlotke
mandarynki
kapusta kiszona
grzyby
uszka
kura
jajka
barszcz
szynka w kawalku
oplatek
chleb tostowy
kielbaski
susz na kompot
oliwa
mleko
sol i tabletki do zmywarki
passata
makaron
pomidory w puszce
pesto
sol do zmywarki
tabletki do zmywarki
domestos
zapach do toalety
wino czerwone
prosecco
Papier do pakowania prezentow`;
