import {initializeApp} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js'
import {updateProfile,getAuth,onAuthStateChanged,signInWithPopup,GoogleAuthProvider,createUserWithEmailAndPassword,signInWithEmailAndPassword,signOut,sendPasswordResetEmail} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js'
import {getFirestore,doc,onSnapshot,runTransaction,collection,getDocs} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js'
import {totals,check} from './ledger.mjs?v=1.1'
import {icon,refresh} from './ui.js?v=1.1'
const app=initializeApp({apiKey:'AIzaSyDN_WaiSKJNi9_aJ_vhXBVJqtrwW_G4uT8',authDomain:'seedly-124c4.firebaseapp.com',projectId:'seedly-124c4',storageBucket:'seedly-124c4.firebasestorage.app',messagingSenderId:'969181521873',appId:'1:969181521873:web:f6b694d0b2804a306ba2f0'})
const auth=getAuth(app), db=getFirestore(app)
const $=id=>document.getElementById(id),view=$('view'),box=$('box')
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
const peso=n=>(n/100).toLocaleString('en-PH',{style:'currency',currency:'PHP'})
const row=(k,v)=>`<div class="row"><span>${esc(k)}</span><b class="${String(v).startsWith('-₱')?'negative':k==='Profit'&&v!==peso(0)?'positive':''}">${esc(v)}</b></div>`
const btn=(action,title=action,alt=true)=>`<button type="button" data-do="${action}" class="${alt?'alt':''}">${title}</button>`
const field=(name,label,type='text',extra='')=>`<label>${label}<input name="${name}" type="${type}" maxlength="60" ${extra} required></label>`
const money=(label,extra='min=".01"')=>field('amount',label,'number',extra+' step=".01" max="99999999" inputmode="decimal"')
const cents=v=>Math.round(Number(v)*100)
let user,ref,data,stop,timer,busy=false
const owner=()=>ref.id===user.uid
function toast(s){$('notice').textContent=s;clearTimeout(timer);timer=setTimeout(()=>$('notice').textContent='',5500)}
const drawer=$('drawer'),dock=$('dock'),quick=$('quick')
let page='Cycle',dirty=false,requiredProfile=false
$('menu').innerHTML=icon('Menu')
document.querySelector('[data-do=Refresh]').innerHTML=icon('Refresh')
const network=()=>$('network').textContent=navigator.onLine?'':'Offline · Reconnect to read or save transactions.'
window.addEventListener('offline',network)
window.addEventListener('online',network)
network()
function dismiss(){
 if(busy||requiredProfile)return
 if(dirty){
  $('err').innerHTML='Discard unsaved changes?'+btn('Discard','Discard changes')+btn('Keep','Keep editing')
  return
 }
 box.close()
}
box.oncancel=e=>{e.preventDefault();dismiss()}
box.oninput=()=>{dirty=true}
function modal(title,html,fn,submit='Save'){
 dirty=false
 box.innerHTML='<div class="heading"><h2 id="modalTitle" tabindex="-1" autofocus>'+esc(title)+'</h2>'+(requiredProfile?'':'<button data-do="Dismiss" aria-label="Close">'+icon('Dismiss')+'</button>')+'</div><form>'+html+'<p id="err" role="alert"></p><footer>'+ (requiredProfile?btn('Exit','Sign out'):btn('Dismiss',fn?'Cancel':'Done'))+(fn?'<button>'+submit+'</button>':'')+'</footer></form>'
 box.querySelector('form').onsubmit=e=>{e.preventDefault();if(fn)attempt(()=>fn(Object.fromEntries([...new FormData(e.target)].map(([k,v])=>[k,k==='password'?v:v.trim()]))))}
 if(!box.open)box.showModal()
 box.scrollTop=0
 $('modalTitle').focus({preventScroll:true})
}
async function attempt(fn){
 if(busy)return
 busy=true
 document.body.setAttribute("aria-busy","true")
 $('problem').textContent=''
 if(box.open)$('err').textContent='' 
 try{await fn()}catch(e){
 const messages={
 'auth/unauthorized-domain':'Google sign-in is blocked on '+location.hostname+'. The project owner must add '+location.hostname+' in Firebase Authentication → Settings → Authorized domains. Then retry.',
 'auth/popup-blocked':'Allow pop-ups for this site in your browser, then retry Google sign-in.',
 'auth/popup-closed-by-user':'Google sign-in was closed. Tap Continue with Google to retry.',
 'auth/invalid-credential':'Check your email and password or reset your password.',
 'auth/network-request-failed':'Check your connection and try again.'
 }
 const msg=messages[e.code]||(e.code==='permission-denied'?'Access denied. Check the published Firestore rules and your partner ID.':e.message)
 if(box.open)$('err').textContent=msg;else $('problem').textContent=msg
 }finally{busy=false;document.body.removeAttribute('aria-busy')}
}
function watch(id){
 if(!/^[a-zA-Z0-9_-]{1,128}$/.test(id))throw Error('Check the workspace ID.')
 stop?.();data=null;page='Cycle';dock.hidden=true;toggleQuick(false);ref=doc(db,'businesses',id);box.close()
 view.textContent='Opening ledger…'
 stop=onSnapshot(ref,s=>{
 data=s.data()
 if(data){localStorage.setItem('seedly-'+user.uid,id);render()}
 else view.innerHTML='<section><h1>Start with Seedly</h1><p>Create a ledger as the capital provider or connect to an existing business.</p>'+btn('Create','Set up business',false)+btn('Join','Join as partner')+'</section>'
 },()=>{data=null;dock.hidden=true;toggleQuick(false);view.innerHTML='<section><h2>Workspace unavailable</h2><p>Check your workspace ID, partner access and published Firestore rules.</p>'+btn('Own','My workspace')+btn('Join')+'</section>'})
}
function openWorkspace(){watch(localStorage.getItem('seedly-'+user.uid)||user.uid)}
function profile(){
 const [first,...rest]=(user.displayName||'').trim().split(/\s+/)
 const nameField=(key,label,value)=>field(key,label,'text','value="'+esc(value)+'"')
 modal('My profile',nameField('first','First name',first)+nameField('last','Last name',rest.join(' ')),async f=>{
 if(!f.first||!f.last||/@/.test(f.first+f.last))throw Error('Enter your first and last name.')
 await updateProfile(user,{displayName:f.first+' '+f.last})
 const start=requiredProfile
 requiredProfile=false;box.close()
 if(start)openWorkspace()
 },'Save name')
}
onAuthStateChanged(auth,u=>{
 window.ready=true;stop?.();user=u;data=null;box.close();drawer.close();dock.hidden=true;toggleQuick(false)
 $('problem').textContent=''
 requiredProfile=!!u&&(!/^\S+\s+.+/.test((u.displayName||'').trim())||u.displayName.includes('@'))
 if(requiredProfile){view.textContent='';return profile()}
 if(u)return openWorkspace()
 loginScreen(false)
})
function loginScreen(register){
 view.innerHTML='<section class="login"><h1>'+(register?'Create account':'Sign in')+'</h1><form>'+field('email','Email','email','autocomplete="email"')+'<label>Password<span class="secret"><input name="password" type="password" minlength="6" required autocomplete="'+(register?'new':'current')+'-password"><button class="eye" type="button" data-do="Eye" aria-label="Show password">'+icon('Eye')+'</button></span></label><button>'+(register?'Create account':'Sign in')+'</button>'+btn('Google','Continue with Google')+btn(register?'Login':'Register',register?'Back to sign in':'Create account')+(register?'':btn('Reset','Forgot password?'))+'</form></section>'
 view.querySelector('form').onsubmit=e=>{e.preventDefault();attempt(()=>login(register))}
}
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
const date=n=>new Date(n).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})
function log(d){
 return [...d.rows].reverse().map(r=>'<div class="record">'+row(r.kind+' · '+(r.product||r.note)+(r.qty?' × '+r.qty:'')+(r.product&&r.note?' · '+r.note:''),r.amount?peso(r.amount):'')+'<small>'+esc(r.by)+' · '+date(r.time)+' · '+new Date(r.time).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'})+'</small></div>').join('')||'<p>No entries yet.</p>'
}
function split(d,t){
 return row('Sales',peso(t.sales))+row('Expenses',peso(t.cost))+row('Profit',peso(t.profit))+row('Capital returned',peso(t.returned))+row(d.closed?'Capital loss':'Still owed',peso(t.due))+d.names.map((n,i)=>row(n+' · savings',peso(t.saving))+row(n+' · take-home',peso(t.pay[i]))).join('')
}
function render(){
 const d=data,t=totals(d.rows,d.goal),left=[...t.stock.values()].reduce((a,b)=>a+b,0)
 const tabs=[['Cycle','Own'],['Stock','Stock'],['Activity','Activity']]
 dock.hidden=false
 dock.innerHTML='<div class="bar">'+tabs.map(([label,key])=>'<button data-do="'+label+'" '+(page===label?'aria-current="page"':'')+'>'+icon(key)+label+'</button>').join('')+'<button id="plus" data-do="Add" aria-controls="quick" aria-expanded="'+!quick.hidden+'" aria-label="Transaction menu">'+icon('Add')+'</button></div>'
 const stock='<section><h2>Stock · '+left+' left</h2>'+([...t.stock].map(([k,v])=>row(k,v)).join('')||'<p>Tap + to add stock.</p>')+'</section>'
 const cycle=`<section class="hero"><small>CYCLE ${String(d.cycle).padStart(3,'0')} · CASH ON HAND</small><strong>${peso(t.cash)}</strong>
 ${row('Capital received',peso(t.capital))}${row('Sales',peso(t.sales))}${row('Profit so far',peso(t.profit))}</section>
 <section><h2>Projected payout</h2>${split(d,t)}<small>Up to ${peso(d.goal)} saved per partner.</small>
 ${owner()&&t.stock.size&&!left?btn('Close','Review settlement',false):''}</section>`
 view.innerHTML='<h1>'+esc(d.title)+'</h1>'+(page==='Cycle'?cycle:page==='Stock'?stock:'<section><h2>Activity · '+d.rows.length+'</h2>'+log(d)+'</section>')
}
function toggleQuick(open){
 quick.hidden=!open
 $('plus')?.setAttribute('aria-expanded',String(open))
 quick.innerHTML=open?((owner()?btn('Capital','Add capital')+btn('Return','Return capital'):'')+btn('Write-off')+btn('Produce','Add stock')+btn('Expense')+btn('Sale','Record sale')):''
}
function choices(name,label,items){
 if(!items.length)return ''
 return '<details class="choices"><summary><span>'+label+'</span> · <b>'+esc(items[0][1])+'</b></summary><div class="options" role="radiogroup" aria-label="'+label+'">'+items.map(([key,title],i)=>'<label><input type="radio" name="'+name+'" value="'+esc(key)+'" '+(i?'':'checked')+'>'+esc(title)+'</label>').join('')+'</div></details>'
}
box.onchange=e=>{
 if(e.target.type!=='radio')return
 const group=e.target.closest('details')
 group.querySelector('b').textContent=e.target.parentElement.textContent
 group.open=false
 group.querySelector('summary').focus()
}
function entry(kind){
 const d=data,t=totals(d.rows,d.goal),stock=['Sale','Produce','Write-off'].includes(kind)
 const product=kind==='Produce'?field('product','Product'):choices('product','Product',[...t.stock].filter(([,v])=>v).map(([k,v])=>[k,k+' ('+v+' left)']))
 if(stock&&kind!=='Produce'&&![...t.stock.values()].some(Boolean))throw Error('Add stock first.')
 let html=(stock?product+field('qty','Units','number','min="1" max="999999" inputmode="numeric"'):'')+(['Produce','Write-off'].includes(kind)?'':money(kind==='Sale'?'Total collected (₱)':'Amount (₱)'))
 if(['Expense','Write-off'].includes(kind))html+=field('note','Description or reason')
 if(kind==='Sale')html+=choices('note','Paid via',['Cash','GCash','Maya','Bank transfer'].map(v=>[v,v]))
 if(kind==='Return')html='<p>Confirm only money received by '+esc(d.provider)+'. Outstanding '+peso(t.due)+'</p>'+html
 if(kind==='Close'){
 check(d.rows,d.goal,{kind})
 html=split(d,t)+'<p>Confirm savings were set aside and both partners were paid. This locks the cycle.</p>'+(t.due?'<label><input style="width:auto;vertical-align:middle" type="checkbox" required> I accept the '+peso(t.due)+' capital loss.</label>':'')
 }
 modal(kind,html,async f=>{
 if(kind==='Expense'&&!f.note)throw Error('Enter a description.')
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
 return '<details><summary>Cycle '+d.cycle+' · '+date(d.closed)+'</summary>'+split(d,t)+log(d)+'</details>'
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
$('menu').onclick=e=>{
 e.stopPropagation()
 if(busy)return
 toggleQuick(false)
 const item=(key,title)=>btn(key,icon(key)+title)
 drawer.innerHTML='<img src="icon-512.png" alt="Seedly">'+(user?'<p>'+esc(user.displayName)+'</p>'+item('Account','My profile')+(data?item('History','Cycles & savings')+(owner()?item('Team','Partner access'):''):'')+item('Join','Join a business')+item('Own','My workspace'):'')+item('Install','Install app')+item('Refresh','Refresh')+(user?item('Exit','Sign out'):'')
 drawer.showModal()
 drawer.focus({preventScroll:true})
}
drawer.onclose=()=>{if(!box.open&&!drawer.open)$('menu').focus({preventScroll:true})}
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!quick.hidden){toggleQuick(false);$('plus')?.focus()}})
document.addEventListener('click',e=>{
 const target=e.target.closest('[data-do]')
 if(drawer.open){drawer.close();if(!target)return}
 if(e.target===box){const b=box.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)dismiss();return}
 const a=target?.dataset.do
 if(a!=='Add'&&!quick.hidden)toggleQuick(false)
 if(!a||busy)return
 if(a==='Dismiss')return dismiss()
 if(a==='Keep'){$('err').textContent='';return}
 if(a==='Discard'){dirty=false;box.close();return}
 attempt(async()=>{
 switch(a){
 case 'Add':return toggleQuick(quick.hidden)
 case 'Cycle':case 'Stock':case 'Activity':page=a;render();window.scrollTo(0,0);return
 case 'Account':return profile()
 case 'Install':return modal('Install Seedly','<p>iPhone · Open in Safari, tap Share, then Add to Home Screen.</p><p>Android · In Chrome, open the menu and choose Install app or Add to Home screen.</p><p>Connect to the internet to sign in and sync the ledger.</p>')
 case 'Eye':{
 const input=view.querySelector('[name=password]')
 input.type=input.type==='password'?'text':'password'
 target.setAttribute('aria-label',input.type==='password'?'Show password':'Hide password')
 target.setAttribute('aria-pressed',String(input.type==='text'));return}
 case 'Login':return loginScreen(false)
 case 'Google':return signInWithPopup(auth,new GoogleAuthProvider())
 case 'Register':return loginScreen(true)
 case 'Reset':{
 const input=view.querySelector('input')
 if(input.reportValidity()){await sendPasswordResetEmail(auth,input.value.trim());toast('Check your email for reset instructions.')}return}
 case 'Exit':return signOut(auth)
 case 'Refresh':try{await refresh()}catch{throw Error('Could not refresh. Check your connection and retry.')}return
 case 'Create':return setup()
 case 'Team':return team()
 case 'Own':return watch(user.uid)
 case 'Join':return modal('Join a business','<p>Give this account ID to the provider.</p><code>'+esc(user.uid)+'</code>'+field('id','Workspace ID'),f=>watch(f.id),'Join')
 case 'History':return history()
 default:return entry(a)
 }
 })
})
