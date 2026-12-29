/* Fonctionnement sans connexion : la dernière version en ligne d'abord, sinon la copie gardée sur l'appareil. */
const CACHE = 'gestion-quincaillerie-v3';
const FICHIERS = ['./', 'index.html', 'style.css', 'logique.js', 'import.js', 'stockage.js', 'exemple.js', 'app.js', 'manifest.webmanifest', 'modele-produits.xlsx',
  'polices/barlow-400.woff2', 'polices/barlow-600.woff2', 'polices/barlow-700.woff2',
  'icones/icone-180.png', 'icones/icone-192.png', 'icones/icone-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FICHIERS.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  // On n'efface que les anciens caches de cette application, pas ceux des autres applis du même compte.
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('gestion-quincaillerie-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const reseau = fetch(e.request, { cache: 'no-cache' }).then((r) => { if (r.ok) cache.put(e.request, r.clone()); return r; });
    reseau.catch(() => {});
    const garde = await cache.match(e.request, { ignoreSearch: true });
    if (!garde) return reseau;
    const delai = new Promise((ok) => setTimeout(() => ok(garde), 2000));
    return Promise.race([reseau.catch(() => garde), delai]);
  })());
});
