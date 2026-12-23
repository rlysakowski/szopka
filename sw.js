const CACHE_NAME = 'szopka-v10';
const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './css/styles.css',
  './js/app.js',
  './js/store.js',
  './js/vault.js',
  './js/cloudSync.js',
  './js/audio.js',
  './js/smartEngine.js',
  './js/receiptEngine.js',
  './js/ui.js',
  './js/data/stores.js',
  './js/data/catalog.js',
  './js/data/humor.js',
  './js/views/listsView.js',
  './js/views/backlogView.js',
  './js/views/experimentViews.js',
  './js/views/receiptView.js',
  './js/views/historyView.js',
  './js/views/catalogView.js',
  './js/views/reportsView.js',
  './js/views/guestView.js',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(ASSETS.map(u => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Network-First: gdy iPhone ma internet, zawsze pobiera najnowszą wersję z GitHub Pages
// i odświeża kopię offline; bez zasięgu w sklepie — natychmiast działa z cache!
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(event.request, { cache: 'no-cache' })
      .then(res => {
        if (res && res.status === 200 && res.type === 'basic') {
          const clone = res.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
        }
        return res;
      })
      .catch(() => caches.match(event.request))
  );
});
