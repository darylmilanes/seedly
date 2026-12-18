const key='seedly-shell-v1.3-r2'
const assets=['./','./app.js?v=1.3&rev=2','./styles.css?v=1.3','./ui.js?v=1.3','./ledger.mjs?v=1.3','./icon-192.png','./icon-512.png','./favicon.ico','./manifest.webmanifest?v=1.3']
self.addEventListener('install',e=>e.waitUntil(caches.open(key).then(c=>c.addAll(assets.map(a=>new Request(a,{cache:'reload'}))))))
self.addEventListener('message',e=>{if(e.data==='activate')e.waitUntil(self.skipWaiting())})
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const k of await caches.keys())if(k.startsWith('seedly-shell-')&&k!==key)await caches.delete(k)
 await self.clients.claim()
})()))
self.addEventListener('fetch',e=>{
 const req=e.request
 if(!req.url.startsWith(self.registration.scope)||req.method!=='GET')return
 const nav=req.mode==='navigate'
 if(!nav&&!assets.some(a=>new URL(a,self.registration.scope).href===req.url))return
 e.respondWith(fetch(req,{cache:'no-cache'}).catch(async()=> (await (await caches.open(key)).match(nav?'./':req))||Response.error()))
})
