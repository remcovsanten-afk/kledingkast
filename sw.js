// Netwerk eerst en altijd vers, zodat updates direct zichtbaar zijn; zonder internet de laatst bewaarde versie.
// De grote bestanden in ml/ veranderen niet en worden één keer opgehaald.
const C='kledingkast-18',M='kledingkast-ml-1',F=['./','index.html','app.css','app.js','cut.js','shape.js','wear.js','advies.js','kalender.js','closet.js','open.js','cut-worker.js','sync.js','config.js','icons.js','fonts/bodoni.woff2','fonts/instrument.woff2','manifest.webmanifest','icon-180.png','icon-512.png'];
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(C).then(c=>c.addAll(F.map(f=>new Request(f,{cache:'reload'})))))});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C&&x!==M).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;
if(u.pathname.includes('/ml/')){e.respondWith(caches.open(M).then(async c=>{const hit=await c.match(u.href);if(hit)return hit;const r=await fetch(e.request);if(r.ok)e.waitUntil(c.put(u.href,r.clone()).catch(()=>{}));return r}));return}
e.respondWith(fetch(e.request,{cache:'no-cache'}).then(r=>{if(r.ok){const k=r.clone();e.waitUntil(caches.open(C).then(c=>c.put(e.request,k)))}return r}).catch(()=>caches.match(e.request)))});
