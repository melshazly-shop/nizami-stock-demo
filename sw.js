const VER='nz-11';const SHELL=['/','/index.html','/app.css','/app.js'];
self.addEventListener('install',e=>e.waitUntil(caches.open(VER).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==VER).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const r=e.request;if(r.method!=='GET'||new URL(r.url).pathname.startsWith('/api/'))return;
  e.respondWith(fetch(r).then(resp=>{if(resp.ok&&!(resp.status>=500)){const cp=resp.clone();caches.open(VER).then(c=>c.put(r,cp))}return resp}).catch(()=>caches.match(r).then(x=>x||caches.match('/index.html'))))});
