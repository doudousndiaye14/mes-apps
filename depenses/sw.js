// Garde l'application sur le téléphone pour qu'elle marche sans internet.
const CACHE='depenses-v1';
const FILES=['./','./index.html','./manifest.webmanifest','./icon-180.png','./icon-512.png'];
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))))});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('depenses-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
// Répond tout de suite depuis le téléphone, puis télécharge la nouvelle version pour la prochaine ouverture.
self.addEventListener('fetch',e=>{
  const r=e.request;
  if(r.method!=='GET'||!r.url.startsWith(self.registration.scope))return;
  const k=r.mode==='navigate'?'./':r;
  const net=caches.open(CACHE).then(c=>fetch(r.mode==='navigate'?self.registration.scope:r.url,{cache:'no-cache'}).then(async x=>{if(x.ok)await c.put(k,x.clone());return x}));
  e.waitUntil(net.catch(()=>{}));
  e.respondWith(caches.open(CACHE).then(c=>c.match(k,{ignoreSearch:true})).then(hit=>hit||net));
});
