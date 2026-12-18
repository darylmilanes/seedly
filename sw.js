const key='seedly-shell-v1.5.2'
const sdk=['app','auth','firestore'].map(k=>'https://www.gstatic.com/firebasejs/10.14.1/firebase-'+k+'.js')
const assets=[...sdk,'./offline.mjs','./','./app.js?v=1.5.2','./styles.css?v=1.5','./ui.js?v=1.5','./ledger.mjs?v=1.5','./ledger.mjs','./sharing.mjs','./model.mjs?v=1.5.2','./icon-192.png','./icon-512.png','./favicon.ico','./manifest.webmanifest?v=1.5']
self.addEventListener('install',e=>e.waitUntil(caches.open(key).then(c=>c.addAll(assets.map(a=>new Request(a,{cache:'reload'}))))))
self.addEventListener('message',e=>{if(e.data==='activate')e.waitUntil(self.skipWaiting())})
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const k of await caches.keys())if(k.startsWith('seedly-shell-')&&k!==key)await caches.delete(k)
 await self.clients.claim()
})()))
self.addEventListener('fetch',e=>{
 const req=e.request
 if(sdk.includes(req.url)){e.respondWith(caches.open(key).then(async c=>(await c.match(req.url))||fetch(req)));return}
 if(!req.url.startsWith(self.registration.scope)||req.method!=='GET')return
 const nav=req.mode==='navigate'
 if(!nav&&!assets.some(a=>new URL(a,self.registration.scope).href===req.url))return
 e.respondWith(fetch(req,{cache:'no-cache'}).catch(async()=> (await (await caches.open(key)).match(nav?'./':req))||Response.error()))
})
