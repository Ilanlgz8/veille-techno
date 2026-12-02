// Service worker de Veille : rend le site installable et lisible hors ligne.
// - pages et fichiers du site : servis depuis le cache, mis à jour en arrière-plan
// - articles (feed.json) : toujours la version réseau, le cache sert de secours hors ligne
// - les images des articles (autres sites) ne sont pas mises en cache, pour ne pas saturer le stockage
const VERSION = 'veille-v1';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION && k !== 'veille-fonts').map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

const networkFirst = async (request, fallbackUrl) => {
  const cache = await caches.open(VERSION);
  try {
    const res = await fetch(request);
    if (res.ok) cache.put(fallbackUrl ?? request, res.clone());
    return res;
  } catch {
    return (await cache.match(fallbackUrl ?? request)) ?? Response.error();
  }
};

const cacheFirst = async (request, cacheName = VERSION) => {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok || res.type === 'opaque') cache.put(request, res.clone());
  return res;
};

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  // Polices Google : en cache (petites, ne changent pas)
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(cacheFirst(request, 'veille-fonts'));
    return;
  }
  if (url.origin !== self.location.origin) return; // images des articles : pas de cache

  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request, './index.html'));
  } else if (url.pathname.endsWith('/data/feed.json') || url.pathname.endsWith('/data/alerts.json')) {
    event.respondWith(networkFirst(new Request(url.pathname)));
  } else if (url.pathname.includes('/assets/')) {
    event.respondWith(cacheFirst(request)); // fichiers versionnés par Vite : ne changent jamais
  } else {
    event.respondWith(networkFirst(request));
  }
});
