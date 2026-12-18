import {initializeApp} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js'
import {getAuth,onAuthStateChanged,signInWithPopup,GoogleAuthProvider,createUserWithEmailAndPassword,signInWithEmailAndPassword,signOut,sendPasswordResetEmail} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js'
import {getFirestore,doc,onSnapshot,runTransaction,collection,getDocs} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js'
import {totals,check} from './ledger.mjs'
const app=initializeApp({apiKey:'AIzaSyDN_WaiSKJNi9_aJ_vhXBVJqtrwW_G4uT8',authDomain:'seedly-124c4.firebaseapp.com',projectId:'seedly-124c4',storageBucket:'seedly-124c4.firebasestorage.app',messagingSenderId:'969181521873',appId:'1:969181521873:web:f6b694d0b2804a306ba2f0'})
const auth=getAuth(app), db=getFirestore(app)
const $=id=>document.getElementById(id),view=$('view'),box=$('box')
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
const peso=n=>(n/100).toLocaleString('en-PH',{style:'currency',currency:'PHP'})
const row=(k,v)=>`<div class="row"><span>${esc(k)}</span><b>${esc(v)}</b></div>`
const btn=(action,title=action,alt=true)=>`<button type="button" data-do="${action}" class="${alt?'alt':''}">${title}</button>`
const field=(name,label,type='text',extra='')=>`<label>${label}<input name="${name}" type="${type}" maxlength="60" ${extra} required></label>`
const money=(label,extra='min=".01"')=>field('amount',label,'number',extra+' step=".01" max="99999999" inputmode="decimal"')
const cents=v=>Math.round(Number(v)*100)
let user,ref,data,stop,timer,busy=false
const owner=()=>ref.id===user.uid
function toast(s){$('notice').textContent=s;clearTimeout(timer);timer=setTimeout(()=>$('notice').textContent='',5500)}
function modal(title,html,fn,submit='Save'){
 box.innerHTML='<h2>'+esc(title)+'</h2><form>'+html+'<p id="err" role="alert"></p>'+(fn?'<button>'+submit+'</button>':'')+btn('Dismiss','Cancel')+'</form>'
 box.querySelector('form').onsubmit=e=>{e.preventDefault();if(fn)attempt(()=>fn(Object.fromEntries([...new FormData(e.target)].map(([k,v])=>[k,k==='password'?v:v.trim()]))))}
 if(!box.open)box.showModal()
}
async function attempt(fn){
 if(busy)return
 busy=true
 try{await fn()}catch(e){
 const msg=e.code==='permission-denied'?'Access denied. Check the published Firestore rules and your partner ID.':e.message
 if(box.open)$('err').textContent=msg;else toast(msg)
 }finally{busy=false}
}
function watch(id){
 if(!/^[a-zA-Z0-9_-]{1,128}$/.test(id))throw Error('Check the workspace ID.')
 stop?.();data=null;ref=doc(db,'businesses',id);box.close()
 view.textContent='Opening ledger…'
 stop=onSnapshot(ref,s=>{
 data=s.data()
 if(data){localStorage.setItem('seedly-'+user.uid,id);render()}
 else view.innerHTML='<section><h1>Start with Seedly</h1><p>Create a ledger as the capital provider or connect to an existing business.</p>'+btn('Create','Set up business',false)+btn('Join','Join as partner')+'</section>'
 },()=>{view.innerHTML='<section><h2>Workspace unavailable</h2><p>Check your workspace ID, partner access and published Firestore rules.</p>'+btn('Own','My workspace')+btn('Join')+'</section>'})
}
onAuthStateChanged(auth,u=>{
 window.ready=true;stop?.();user=u;data=null;box.close();$('menu').hidden=!u
 if(u)return watch(localStorage.getItem('seedly-'+u.uid)||u.uid)
 view.innerHTML='<section class="login"><h1>Welcome to Seedly</h1><p>Track each batch from first purchase to payout.</p><form>'+field('email','Email','email','autocomplete="email"')+field('password','Password','password','minlength="6" autocomplete="current-password"')+'<button>Sign in</button>'+btn('Register','Create account')+btn('Google','Continue with Google')+btn('Reset','Forgot password?')+'</form></section>'
 view.querySelector('form').onsubmit=e=>{e.preventDefault();attempt(()=>login(false))}
})
function login(create){
 const f=view.querySelector('form')
 if(f.reportValidity())return (create?createUserWithEmailAndPassword:signInWithEmailAndPassword)(auth,f.email.value.trim(),f.password.value)
}
function setup(){
 modal('New business',field('title','Business name')+field('provider','Capital provider')+field('first','Partner 1')+field('second','Partner 2')+money('Savings target per partner per cycle (₱)','min="0" value="100"'),async f=>{
 if(!f.title||!f.provider||!f.first||!f.second||f.first===f.second)throw Error('Enter names and distinguish the two partners.')
 await runTransaction(db,async tx=>{
 if((await tx.get(ref)).exists())throw Error('Business already exists.')
 tx.set(ref,{title:f.title,provider:f.provider,names:[f.first,f.second],members:[],goal:cents(f.amount),cycle:1,rows:[]})
 });box.close()
 },'Create business')
}
function log(d){
 return [...d.rows].reverse().map(r=>row(r.kind+' · '+(r.product||r.note)+(r.qty?' × '+r.qty:'')+(r.product&&r.note?' · '+r.note:''),r.amount?peso(r.amount):'')+'<small>'+esc(r.by)+' · '+new Date(r.time).toLocaleString('en-PH')+'</small>').join('')||'<p>No entries yet.</p>'
}
function split(d,t){
 return row('Sales',peso(t.sales))+row('Expenses',peso(t.cost))+row('Profit',peso(t.profit))+row('Capital returned',peso(t.returned))+row(d.closed?'Capital loss':'Still owed',peso(t.due))+d.names.map((n,i)=>row(n+' · savings',peso(t.saving))+row(n+' · take-home',peso(t.pay[i]))).join('')
}
function render(){
 const d=data,t=totals(d.rows,d.goal),left=[...t.stock.values()].reduce((a,b)=>a+b,0)
 view.innerHTML=`<h1>${esc(d.title)}</h1><section class="hero"><small>CYCLE ${String(d.cycle).padStart(3,'0')} · CASH ON HAND</small><strong>${peso(t.cash)}</strong>
 ${row('Capital received',peso(t.capital))}${row('Sales',peso(t.sales))}${row('Profit so far',peso(t.profit))}</section>
 <section><h2>Record a transaction</h2><div class="actions">${btn('Sale','+ Sale',false)}${btn('Expense','Expense')}</div>
 <div class="actions">${btn('Produce','Add stock')}${btn('Write-off')}</div>
 ${owner()?'<div class="actions">'+btn('Capital','Add capital')+btn('Return','Return capital')+'</div>':''}</section>
 <section><h2>Stock · ${left} left</h2>${[...t.stock].map(([k,v])=>row(k,v)).join('')||'<p>Add the products made for this cycle.</p>'}</section>
 <section><h2>Projected payout</h2>${split(d,t)}<small>Save up to ${peso(d.goal)} each, then split the rest equally.</small>
 ${owner()&&t.stock.size&&!left?btn('Close','Review settlement',false):''}</section>
 <section><details><summary>Activity (${d.rows.length})</summary>${log(d)}</details></section>${btn('History','Past cycles & savings')}`
}
function entry(kind){
 const d=data,t=totals(d.rows,d.goal),stock=['Sale','Produce','Write-off'].includes(kind)
 const product=kind==='Produce'?field('product','Product'):'<label>Product<select required name="product">'+[...t.stock].filter(([,v])=>v).map(([k,v])=>'<option value="'+esc(k)+'">'+esc(k)+' ('+v+' left)</option>').join('')+'</select></label>'
 if(stock&&kind!=='Produce'&&![...t.stock.values()].some(Boolean))throw Error('Add stock first.')
 let html=(stock?product+field('qty','Units','number','min="1" max="999999" value="1" inputmode="numeric"'):'')+(['Produce','Write-off'].includes(kind)?'':money(kind==='Sale'?'Total collected (₱)':'Amount (₱)'))
 if(['Expense','Write-off'].includes(kind))html+=field('note','Description or reason')
 if(kind==='Sale')html+='<label>Paid via<select name="note"><option>Cash</option><option>GCash</option><option>Maya</option><option>Bank transfer</option></select></label>'
 if(kind==='Return')html='<p>Confirm only money received by '+esc(d.provider)+'. Outstanding '+peso(t.due)+'</p>'+html
 if(kind==='Close'){
 check(d.rows,d.goal,{kind})
 html=split(d,t)+'<p>Confirm savings were set aside and both partners were paid. This locks the cycle.</p>'+(t.due?'<label><input style="width:auto;vertical-align:middle" type="checkbox" required> I accept the '+peso(t.due)+' capital loss.</label>':'')
 }
 modal(kind,html,async f=>{
 if(f.product==='')throw Error('Enter a product.')
 const r={kind,amount:cents(f.amount||0),qty:Number(f.qty||0),product:f.product||'',note:f.note||'',uid:user.uid,by:owner()?d.provider:d.names[d.members.indexOf(user.uid)],time:Date.now()}
 await runTransaction(db,async tx=>{
 const live=(await tx.get(ref)).data()
 if(live.cycle!==d.cycle||live.rows.length!==d.rows.length)throw Error('Ledger changed. Reopen and review.')
 check(live.rows,live.goal,r)
 if(kind==='Close'){
 tx.set(doc(ref,'history',String(d.cycle)),{...live,closed:r.time})
 tx.update(ref,{cycle:d.cycle+1,rows:[]})
 }else tx.update(ref,{rows:[...live.rows,r]})
 })
 box.close();toast(kind==='Close'?'Cycle settled':'Entry saved')
 },kind==='Close'?'Confirm & close cycle':'Save '+kind.toLowerCase())
}
async function history(){
 const current=ref
 const list=(await getDocs(collection(ref,'history'))).docs.map(s=>s.data()).sort((a,b)=>b.cycle-a.cycle)
 if(!user||current!==ref)return
 let savings=0
 const html=list.map(d=>{
 const t=totals(d.rows,d.goal);savings+=t.saving
 return '<details><summary>Cycle '+d.cycle+' · '+new Date(d.closed).toLocaleDateString()+'</summary>'+split(d,t)+log(d)+'</details>'
 }).join('')
 modal('Closed cycles',row('Lifetime savings per partner',peso(savings))+(html||'<p>No closed cycles yet.</p>'))
}
function team(){
 modal('Partner access','<p>Share this workspace ID with your partners.</p><code>'+esc(ref.id)+'</code><p>Ask each partner for their account ID from Join. Clear a field to revoke access.</p>'+data.names.map((n,i)=>'<label>'+esc(n)+'<input name="p'+i+'" value="'+esc(data.members[i]||'')+'" pattern="[A-Za-z0-9_-]{1,128}"></label>').join(''),async f=>{
 if(f.p0&&f.p0===f.p1||[f.p0,f.p1].includes(user.uid))throw Error('Use distinct partner IDs.')
 await runTransaction(db,async tx=>{await tx.get(ref);tx.update(ref,{members:[f.p0,f.p1]})})
 box.close();toast('Access updated')
 })
}
$('menu').onclick=()=>modal('Seedly · v1.0', '<p>'+esc(user.email)+'</p>'+(data&&owner()?btn('Team','Partner access'):'')+btn('Join','Join a business')+btn('Own','My workspace')+btn('Refresh')+btn('Exit','Sign out',false))
document.addEventListener('click',e=>{
 if(e.target===box){box.close();return}
 const a=e.target.dataset.do
 if(!a||busy)return
 attempt(async()=>{
 switch(a){
 case 'Dismiss':return box.close()
 case 'Google':return signInWithPopup(auth,new GoogleAuthProvider())
 case 'Register':return login(true)
 case 'Reset':{
 const input=view.querySelector('input')
 if(input.reportValidity()){await sendPasswordResetEmail(auth,input.value.trim());toast('Check your email for reset instructions.')}return}
 case 'Exit':return signOut(auth)
 case 'Refresh':return location.reload()
 case 'Create':return setup()
 case 'Team':return team()
 case 'Own':return watch(user.uid)
 case 'Join':return modal('Join a business','<p>Give this account ID to the provider.</p><code>'+esc(user.uid)+'</code>'+field('id','Workspace ID'),f=>watch(f.id),'Join')
 case 'History':return history()
 default:return entry(a)
 }
 })
})
