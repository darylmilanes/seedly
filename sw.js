const key='seedly-shell-v1'
self.addEventListener('install',e=>e.waitUntil(caches.open(key).then(c=>c.addAll(['./','./app.js','./ledger.mjs','./icon-192.png','./icon-512.png','./favicon.ico','./manifest.webmanifest']))))
self.addEventListener('fetch',e=>{
 if(!e.request.url.startsWith(self.registration.scope)||e.request.method!=='GET')return
 e.respondWith(fetch(e.request).catch(()=>caches.open(key).then(c=>c.match(e.request.mode==='navigate'?'./':e.request))))
})
