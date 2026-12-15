const V='uqiya-v6',F=['./','index.html','css/app.css','js/app.js','js/db.js','js/engine.js','js/api.js','js/ui.js','js/timers.js','manifest.webmanifest','fonts/thmanyahsans-Regular.woff2','fonts/thmanyahsans-Medium.woff2','fonts/thmanyahsans-Bold.woff2'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(F)));self.skipWaiting()});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))).then(()=>clients.claim())));
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;
e.respondWith(fetch(e.request).then(r=>{const c=r.clone();caches.open(V).then(x=>x.put(e.request,c));return r}).catch(()=>caches.match(e.request)))});
