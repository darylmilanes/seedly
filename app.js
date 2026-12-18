import {initializeApp} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js'
import {updateProfile,getAuth,onAuthStateChanged,signInWithPopup,GoogleAuthProvider,createUserWithEmailAndPassword,signInWithEmailAndPassword,signOut,sendPasswordResetEmail} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js'
import {getFirestore,getDoc,setDoc,query,where,Timestamp,doc,onSnapshot,runTransaction,collection,getDocs} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js'
import {totals,check,resolve,invoice,priceBook,nextProduct,soldOut} from './ledger.mjs?v=1.3'
import {icon,refresh,guardDialogs,celebrate} from './ui.js?v=1.3'
const app=initializeApp({apiKey:'AIzaSyDN_WaiSKJNi9_aJ_vhXBVJqtrwW_G4uT8',authDomain:'seedly-124c4.firebaseapp.com',projectId:'seedly-124c4',storageBucket:'seedly-124c4.firebasestorage.app',messagingSenderId:'969181521873',appId:'1:969181521873:web:f6b694d0b2804a306ba2f0'})
const auth=getAuth(app), db=getFirestore(app)
const $=id=>document.getElementById(id),view=$('view'),box=$('box')
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
const peso=n=>(n/100).toLocaleString('en-PH',{style:'currency',currency:'PHP'})
const row=(k,v)=>`<div class="row"><span>${esc(k)}</span><b class="${(['Still owed','Capital loss','Break-even gap'].includes(k)&&v!==peso(0))||/^-[₱0-9]/.test(String(v))?'negative':k==='Profit'&&v!==peso(0)?'positive':''}">${esc(v)}</b></div>`
const btn=(action,title=action,alt=true)=>`<button type="button" data-do="${action}" class="${alt?'alt':''}">${title}</button>`
const field=(name,label,type='text',extra='')=>`<label>${label}<input name="${name}" type="${type}" maxlength="60" ${extra} required></label>`
const money=(label,extra='min=".01"')=>field('amount',label,'number',extra+' step=".01" max="99999999" inputmode="decimal"')
const cents=v=>Math.round(Number(v)*100)
let user,ref,data,stop,timer,busy=false,stopRequests,joinCount=0
const owner=()=>(data?.owner||ref.id)===user.uid
function toast(s){$('notice').textContent=s;clearTimeout(timer);timer=setTimeout(()=>$('notice').textContent='',5500)}
const drawer=$('drawer'),dock=$('dock'),quick=$('quick')
let page='Cycle',dirty=false,requiredProfile=false
$('menu').innerHTML=icon('Menu')
document.querySelector('[data-do=Refresh]').innerHTML=icon('Refresh')
const network=()=>$('network').textContent=navigator.onLine?'':'Offline · Reconnect to read or save transactions.'
window.addEventListener('offline',network)
window.addEventListener('online',network)
network()
guardDialogs()
function warn(msg){
 const el=$('err')
 el.textContent=msg
 el.hidden=false
}
function dismiss(){
 if(busy||requiredProfile)return
 if(dirty){
  $('err').innerHTML='Discard unsaved changes?<div class="actions">'+btn('Discard','Discard changes')+btn('Keep','Keep editing')+'</div>'
  return
 }
 box.close()
}
box.oncancel=e=>{e.preventDefault();dismiss()}
box.oninput=()=>{dirty=true;$('err').textContent=''}
function validate(form){
 const invalid=[...form.elements].find(c=>c.willValidate&&!c.validity.valid)
 if(!invalid)return true
 const label=invalid.labels?.[0]?.textContent.trim()||'Field'
 const msg=invalid.type==='checkbox'?'Please confirm '+label:
 invalid.validity.valueMissing?label+' is required.':label+' · '+invalid.validationMessage
 if(box.open)warn(msg)
 else $('problem').textContent=msg
 invalid.scrollIntoView({block:'nearest'})
 return false
}
function modal(title,html,fn,submit='Save'){
 dirty=false
 box.innerHTML='<div class="heading" autofocus tabindex="-1"><h2 id="modalTitle">'+esc(title)+'</h2></div><form novalidate><div class="modal-body">'+html+'</div><p id="err" role="alert"></p><footer>'+ (requiredProfile?btn('Exit','Sign out'):btn('Dismiss',fn?'Cancel':'Done'))+(fn?'<button type="submit">'+submit+'</button>':'')+'</footer></form>'
 box.querySelector('form').onsubmit=e=>{
  e.preventDefault()
  if(!fn||busy||!validate(e.target))return
  const fields=Object.fromEntries([...new FormData(e.target)].map(([k,v])=>[k,k==='password'?v:v.trim()]))
  attempt(()=>fn(fields))
 }
 if(!box.open)box.showModal()
 box.focus({preventScroll:true})
 box.scrollTop=0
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
 const msg=messages[e.code]||(e.code==='permission-denied'?'Access denied. Check the published Firestore rules and your business access.':e.message)
 if(box.open)warn(msg);else $('problem').textContent=msg
 }finally{busy=false;document.body.removeAttribute('aria-busy')}
}
function watch(id){
 if(!/^[a-zA-Z0-9_-]{1,128}$/.test(id))throw Error('Check the workspace ID.')
 stop?.();stopRequests?.();stopRequests=null;joinCount=0;data=null;page='Cycle';dock.hidden=true;toggleQuick(false);ref=doc(db,'businesses',id);box.close()
 view.textContent='Opening ledger…'
 stop=onSnapshot(ref,s=>{
 data=s.data()
 if(data){
  if(owner()&&!stopRequests){
   const workspace=ref
   stopRequests=onSnapshot(collection(workspace,'requests'),snap=>{
    if(data&&workspace===ref){joinCount=snap.size;render()}
   },()=>{$('problem').textContent='Publish the v1.2 Firestore rules for partner requests.'})
  }
  localStorage.setItem('seedly-'+user.uid,id);render()}
 else view.innerHTML='<section><h1>Start with Seedly</h1><p>Create a ledger as the capital provider or connect to an existing business.</p>'+btn('Create','Add business',false)+btn('Join','Join as partner')+'</section>'
 },()=>{data=null;box.close();stopRequests?.();dock.hidden=true;toggleQuick(false);view.innerHTML='<section><h2>Workspace unavailable</h2><p class="warning">Check your membership and published Firestore rules.</p>'+btn('Own','Businesses')+btn('Join')+'</section>'})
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
 window.ready=true;stop?.();stopRequests?.();stopRequests=null;joinCount=0;user=u;data=null;box.close();drawer.close();dock.hidden=true;toggleQuick(false)
 $('problem').textContent=''
 requiredProfile=!!u&&(!/^\S+\s+.+/.test((u.displayName||'').trim())||u.displayName.includes('@'))
 if(requiredProfile){view.textContent='';return profile()}
 if(u)return openWorkspace()
 loginScreen(false)
})
function loginScreen(register){
 view.innerHTML='<section class="login"><h1>'+(register?'Create account':'Sign in')+'</h1><form novalidate>'+field('email','Email','email','autocomplete="email"')+'<label>Password<span class="secret"><input name="password" type="password" minlength="6" required autocomplete="'+(register?'new':'current')+'-password"><button class="eye" type="button" data-do="Eye" aria-label="Show password">'+icon('Eye')+'</button></span></label><button>'+(register?'Create account':'Sign in')+'</button>'+btn('Google','Continue with Google')+btn(register?'Login':'Register',register?'Back to sign in':'Create account')+(register?'':btn('Reset','Forgot password?'))+'</form></section>'
 view.querySelector('form').onsubmit=e=>{e.preventDefault();attempt(()=>login(register))}
}
function login(create){
 const f=view.querySelector('form')
 if(validate(f))return (create?createUserWithEmailAndPassword:signInWithEmailAndPassword)(auth,f.email.value.trim(),f.password.value)
}
let spaces=[],applicants=[]
async function businesses(){
 const root=collection(db,'businesses'),uid=user.uid
 const [own,joined,legacy]=await Promise.all([
  getDocs(query(root,where('owner','==',uid))),
  getDocs(query(root,where('members','array-contains',uid))),
  getDoc(doc(root,uid))
 ])
 spaces=[...(legacy.exists()?[legacy]:[]),...own.docs,...joined.docs]
 modal('Businesses',spaces.map((s,i)=>btn('space-'+i,esc(s.data().title)+(s.id===ref.id?' · Current':''))).join('')+btn('Create','Add business',false)+btn('Join','Join with code'))
}
function setup(){
 modal('New business',field('title','Business name')+field('provider','Capital provider')+field('first','Partner 1')+field('second','Partner 2')+money('Savings target per partner per cycle (₱)','min="0" value="100"'),async f=>{
  if(!f.title||!f.provider||!f.first||!f.second||f.first===f.second)throw Error('Enter names and distinguish the two partners.')
  const next=doc(collection(db,'businesses'))
  await setDoc(next,{owner:user.uid,title:f.title,provider:f.provider,names:[f.first,f.second],members:['',''],goal:cents(f.amount),cycle:1,rows:[]})
  watch(next.id)
 },'Create business')
}
function join(){
 modal('Join a business',field('code','8-character invitation code','text','autocapitalize="characters" minlength="8"')+'<p>The provider must approve access. Once approved, open Businesses to switch.</p>',async f=>{
  const code=f.code.toUpperCase()
  if(!/^[A-Z2-9]{8}$/.test(code))throw Error('Check the eight characters.')
  const invite=(await getDoc(doc(db,'seedlyCodes',code))).data()
  if(!invite||invite.expires.toMillis()<Date.now())throw Error('Invalid or expired code.')
  await setDoc(doc(db,'businesses',invite.space,'requests',user.uid),{code,name:user.displayName})
  box.close();toast('Requested. Check Businesses after approval.')
 },'Request access')
}
async function team(){
 const current=ref
 const requests=await getDocs(collection(current,'requests'))
 if(current!==ref||!data)return
 applicants=requests.docs
 const code=data.invite,valid=code&&data.expiry>Date.now()
 modal('Partner access',(valid?'<p>Share privately · Expires '+date(data.expiry)+'</p><span class="code">'+esc(code)+'</span>'+btn('Revoke','Revoke code'):btn('Invite','Generate 7-day code',false))+
 data.names.map((n,i)=>row(n,data.members[i]?'Connected':'Available')+(data.members[i]?btn('unlink-'+i,'Remove access for '+esc(n)):'' )).join('')+
 '<h2>Join requests</h2><p>Confirm the person’s identity before assigning a partner.</p>'+
 (applicants.map((s,i)=>'<div class="bill"><b>'+esc(s.data().name)+'</b>'+(valid&&s.data().code===code?data.names.map((n,j)=>data.members[j]?'':btn('assign-'+i+'-'+j,'Approve as '+esc(n))).join(''):'<p class="warning">Invitation expired</p>')+btn('deny-'+i,'Decline')).join('')||'<small>No pending requests</small>'))
}
async function invitation(create){
 const code=create?Array.from(crypto.getRandomValues(new Uint8Array(8)),v=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[v%32]).join(''):''
 const expiry=create?Date.now()+7*86400000:0
 const current=ref
 await runTransaction(db,async tx=>{
  const old=(await tx.get(current)).data().invite
  if(old)tx.delete(doc(db,'seedlyCodes',old))
  if(create)tx.set(doc(db,'seedlyCodes',code),{space:current.id,expires:Timestamp.fromMillis(expiry)})
  tx.update(current,{invite:code,expiry})
 })
 box.close()
 if(create)modal('Invitation code','<span class="code">'+code+'</span><p>Valid for seven days. Review requests in Partner access.</p>')
 else toast('Code revoked')
}
function membership(action,i,j){
 const current=ref,request=applicants[i],original=data.members[i]
 const label=action==='unlink'?'Remove access for '+data.names[i]:action==='deny'?'Decline '+request.data().name:'Connect '+request.data().name+' as '+data.names[j]
 modal(label,'<p class="warning">Only connect people you trust with this ledger.</p>',async()=>{
  await runTransaction(db,async tx=>{
   const d=(await tx.get(current)).data(),members=[d.members[0]||'',d.members[1]||'']
   if(action==='unlink'){
    if(members[i]!==original)throw Error('Membership changed. Reopen partner access.')
    members[i]=''
   }else{
    const r=(await tx.get(request.ref)).data()
    if(!r||r.code!==request.data().code||r.name!==request.data().name)throw Error('Request changed.')
    if(action==='assign'){
     if(d.invite!==r.code||d.expiry<Date.now()||members[j]||members.includes(request.id)||request.id===user.uid)throw Error('Check invitation, identity and open slots.')
     members[j]=request.id
    }
    tx.delete(request.ref)
   }
   if(action!=='deny')tx.update(current,{members})
  })
  box.close();toast('Access updated')
 },'Confirm')
}
const date=n=>new Date(n).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})
function split(d,t){
 if(!owner()){
  const i=data.members.indexOf(user.uid)
  return (d.closed?row('Sales',peso(t.sales)):'')+row('Expenses',peso(t.cost))+row('My savings',peso(t.saving))+row('My take-home',peso(t.pay[i]))
 }
 return row('Sales',peso(t.sales))+row('Expenses',peso(t.cost))+row('Profit',peso(t.profit))+row('Capital returned',peso(t.returned))+row(d.carried?'Carried forward':d.closed?'Capital loss':'Still owed',peso(t.due))+d.names.map((n,i)=>row(n+' · savings',peso(t.saving))+row(n+' · take-home',peso(t.pay[i]))).join('')
}
function render(){
 const d=data,t=totals(d.rows,d.goal),left=[...t.stock.values()].reduce((a,b)=>a+b,0)
 const tabs=[['Cycle','Own'],['Stock','Stock'],['Activity','Activity']]
 dock.hidden=false
 dock.innerHTML='<div class="bar">'+tabs.map(([label,key])=>'<button data-do="'+label+'" '+(page===label?'aria-current="page"':'')+'>'+icon(key)+label+'</button>').join('')+'<button id="plus" data-do="Add" aria-controls="quick" aria-expanded="'+!quick.hidden+'" aria-label="Transaction menu">'+icon('Add')+'</button></div>'
 const produced=t.active.filter(r=>r.kind==='Produce')
 const units=produced.reduce((n,r)=>n+r.qty,0)
 const estimated=produced.reduce((n,r)=>n+(r.estimate||0)*r.qty,0)
 const prices=priceBook(t.active)
 const stock='<section><h2>Stock · '+left+' left</h2>'+([...t.stock].map(([k,v])=>row(k,v)+(prices.has(k)?'<small>'+peso(prices.get(k))+' each</small>':v?'<small class="warning">Selling price required</small>':'')).join('')||'<p>Tap + to add stock.</p>')+(owner()&&left?btn('Price','Set selling price'):'')+'</section>'+(owner()&&units?'<section>'+row('Average batch cost per unit',peso(Math.round(t.cost/units)))+(estimated?row('Expected sales · priced batches',peso(estimated)):'')+'</section>':'')
 const cycle=`<section class="hero"><small>CYCLE ${String(d.cycle).padStart(3,'0')} · ${owner()?'FUNDS ON HAND':'SALES'}</small><strong>${peso(owner()?t.cash:t.sales)}</strong>
 ${owner()?row('Capital received',peso(t.capital))+row('Sales',peso(t.sales))+row('Profit so far',peso(t.profit)):row('Stock remaining',left)+row('My pending requests',t.pending.filter(q=>q.uid===user.uid).length)}</section>
 ${owner()&&joinCount?'<section class="approval">'+btn('Team','Join requests · '+joinCount)+'</section>':''}
 ${owner()&&t.pending.length?'<section class="approval">'+btn('Approvals','Review requests · '+t.pending.length)+'</section>':''}
 ${t.credit?'<section><h2>Receivables</h2>'+[...t.debts.values()].filter(x=>x.left).map(x=>btn('collect-'+x.index,'Collect · '+esc(x.customer)+' · '+peso(x.left))).join('')+'</section>':''}
 <section><h2>Projected payout</h2>${split(d,t)}<small>Up to ${peso(d.goal)} saved per partner.</small>
 ${owner()&&t.stock.size&&!left?btn('Close','Review settlement',false):''}</section><section ${owner()?'':'hidden'}><details><summary>Collections by channel</summary>${[...t.channels].map(([k,v])=>row(k,peso(v))).join('')||'<p>No collections yet.</p>'}</details></section>`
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
 if(document.documentElement.classList.contains('keyboard'))group.querySelector('summary').focus({preventScroll:true})
}
const tick=(key,label)=>'<label class="tick"><input type="checkbox" name="'+key+'">'+label+'</label>'
const channels=['Cash','GCash','Maya','Bank transfer']
function picker(name,label,list){
 return '<label>'+label+'<select name="'+name+'">'+list.map(([key,title])=>'<option value="'+esc(key)+'">'+esc(title)+'</option>').join('')+'</select></label>'
}
const payment=credit=>picker('channel','Payment channel',[...channels,...(credit?['Credit']:[])].map(v=>[v,v]))+'<div id="receipt"></div>'
function showPayment(form){
 const channel=form.elements.channel.value
 $('receipt').innerHTML=channel==='Cash'?'':channel==='Credit'?field('customer','Customer name'):field('reference','Digital receipt reference')
}
const unitPrice=()=>field('estimate','Selling price per unit (₱)','number','min=".01" max="99999999" step=".01" inputmode="decimal"')
function configurePrice(){
 const d=data,t=totals(d.rows,d.goal)
 const products=[...t.stock].filter(([,q])=>q>0).map(([p])=>[p,p])
 modal('Set selling price',picker('product','Product',products)+unitPrice()+'<p>Applies to future sales only. Quantity stays the same.</p>',f=>post(d,{kind:'Produce',qty:0,estimate:cents(f.estimate),product:f.product,note:'Price update'}))
}
function sale(){
 const d=data,t=totals(d.rows,d.goal),prices=priceBook(t.active)
 const all=[...t.stock].filter(([,q])=>q>0).map(([p])=>p)
 const products=all.filter(p=>prices.has(p))
 if(!all.length)throw Error('Add stock before recording sales.')
 const missing=all.filter(p=>!prices.has(p))
 const hint=missing.length?'<p class="warning">Missing price for '+esc(missing.join(', '))+'. '+(owner()?'Set the selling price in Stock.':'Ask the provider to set the price in Stock.')+'</p>':''
 if(!products.length)return modal('Set a price first',hint+(owner()?btn('Price','Set selling price'):''))
 let count=0
 modal('Record sale',hint+'<div id="lines"></div>'+btn('Line','+ Add product')+payment(true)+tick('discounted','Discount applied')+'<div id="discount"></div><div id="total" class="bill" aria-live="polite"></div>',async f=>{
  const bill=calculate()
  if(f.discounted&&(!bill.discount||!f.reason))throw Error('Enter a discount and reason.')
  if(f.channel==='Credit'&&!f.customer)throw Error('Enter a customer name.')
  await post(d,{kind:'Sale',...bill,channel:f.channel,customer:f.customer||'',reference:f.reference||'',note:f.reason||''})
 },'Save sale')
 const form=box.querySelector('form')
 const lines=()=>[...form.querySelectorAll('.line')]
 const used=()=>lines().map(line=>line.querySelector('select').value)
 function add(){
  const product=nextProduct(products,used())
  if(!product||lines().length>=12)return
  const n=++count
  const options=products.map(p=>[p,p+' · '+t.stock.get(p)+' left'])
  $('lines').insertAdjacentHTML('beforeend','<div class="line">'+picker('product'+n,'Product',options)+'<div class="actions"><div class="price"><small>Unit price</small><b></b></div>'+field('qty'+n,'Quantity','number','min="1" step="1" inputmode="numeric"')+'</div><div class="row"><output></output><button type="button" data-do="Remove" class="alt">Remove</button></div></div>')
  const line=$('lines').lastElementChild
  line.querySelector('select').value=product
  update()
  if(n>1)line.scrollIntoView({block:'nearest'})
 }
 function calculate(){
  const selected=used()
  form.querySelector('[data-do="Line"]').hidden=selected.length>=Math.min(products.length,12)
  const items=lines().map(line=>{
   const select=line.querySelector('select'),product=select.value,price=prices.get(product)
   for(const opt of select.options)opt.disabled=opt.value!==product&&selected.includes(opt.value)
   const input=line.querySelector('input'),qty=Number(input.value)
   input.max=t.stock.get(product)
   line.querySelector('.price b').textContent=peso(price)
   line.querySelector('output').textContent=peso(price*qty)
   line.querySelector('button').hidden=selected.length===1
   return {product,price,qty}
  })
  if(items.some(i=>i.qty>t.stock.get(i.product)))throw Error('Quantity exceeds available stock.')
  const type=form.elements.method?.value||'Fixed',value=cents(form.elements.adjustment?.value||0)
  return {items,type,value,...invoice(items,type,value)}
 }
 function update(){
  const total=$('total')
  total.classList.remove('warning')
  try{
   const b=calculate()
   total.innerHTML=row('Subtotal',peso(b.subtotal))+(b.discount?row('Discount',peso(-b.discount)):'')+row('Grand total',peso(b.amount))
  }catch(e){
   if(lines().some(l=>!l.querySelector('input').value))total.innerHTML=row('Grand total','—')
   else{total.classList.add('warning');total.textContent=e.message}
  }
 }
 form.addEventListener('click',e=>{
  const a=e.target.dataset.do
  if(a==='Line')add()
  if(a==='Remove'){e.target.closest('.line').remove();update()}
  if(['Line','Remove'].includes(a)){dirty=true;$('err').textContent=''}
 })
 form.addEventListener('change',e=>{
  if(e.target.name==='channel')showPayment(form)
  if(e.target.name==='discounted')$('discount').innerHTML=e.target.checked?picker('method','Discount type',[['Fixed','Peso amount'],['Percent','Percentage']])+field('adjustment','Discount value','number','min=".01" step=".01" inputmode="decimal"')+field('reason','Reason or promotion'):''
  update()
 })
 form.addEventListener('input',update)
 add()
}
function collect(id){
 const d=data,debt=totals(d.rows,d.goal).debts.get(id)
 modal('Collect from '+debt.customer,row('Outstanding',peso(debt.left))+money('Payment (₱)')+payment(false),f=>post(d,{kind:'Collection',amount:cents(f.amount),target:id,channel:f.channel,reference:f.reference||''}),'Record payment')
 const form=box.querySelector('form')
 form.addEventListener('change',e=>{if(e.target.name==='channel')showPayment(form)})
}
async function archived(current=ref){
 return (await getDocs(collection(current,'history'))).docs.map(s=>s.data()).sort((a,b)=>b.cycle-a.cycle)
}
function savings(list){
 const result=[0,0]
 for(const d of list){
  const t=totals(d.rows,d.goal)
  result.forEach((_,i)=>result[i]+=t.saving-t.withdrawn[i])
 }
 return result
}
async function post(d,fields){
 if(!data||d.cycle!==data.cycle||d.rows.length!==data.rows.length)throw Error('Ledger changed. Reopen and review.')
 const current=ref
 const r={amount:0,qty:0,product:'',note:'',...fields,uid:user.uid,by:owner()?d.provider:d.names[d.members.indexOf(user.uid)],time:Date.now()}
 const saved=r.kind==="Sale"?{...d,rows:[...d.rows,r]}:null
 const balances=d.balances||(d.cycle===1?[0,0]:savings(await archived(current)))
 await runTransaction(db,async tx=>{
  const live=(await tx.get(current)).data()
  if(live.cycle!==d.cycle||live.goal!==d.goal||live.rows.length!==d.rows.length||live.members.join()!==d.members.join())throw Error('Ledger changed. Reopen and review.')
  check(live.rows,live.goal,r,balances)
  if(r.kind==='Close'){
   const t=totals(live.rows,live.goal)
   const opening=r.carry&&t.due?[{...r,kind:'Capital',amount:t.due,note:'Carried forward'}]:[]
   tx.set(doc(current,'history',String(d.cycle)),{...live,closed:r.time,carried:opening.length?t.due:0})
   tx.update(current,{cycle:d.cycle+1,rows:opening,lastArchive:String(d.cycle),balances:balances.map((b,i)=>b+t.saving-t.withdrawn[i])})
  }else tx.update(current,{rows:[...live.rows,r]})
 })
 if(r.kind==='Sale'&&current===ref&&data){
  if(soldOut(totals(saved.rows,saved.goal).stock)){
   entry('Close',saved,true)
   celebrate(box)
   return
  }
 }
 box.close();toast(r.kind==='Request'?'Sent for approval':r.kind==='Close'?'Cycle settled':'Entry saved')
}
function entry(kind,d=data,celebrating=false){
 const t=totals(d.rows,d.goal)
 const products=[...t.stock].filter(([,q])=>q>0).map(([p,q])=>[p,p+' · '+q+' left'])
 let html=''
 if(kind==='Write-off'&&!products.length)throw Error('Add stock first.')
 if(kind==='Produce'||kind==='Write-off')html=(kind==='Produce'?field('product','Product'):choices('product','Product',products))+field('qty','Quantity','number','min="1" max="999999" inputmode="numeric"')
 else if(kind==='Close'){
  const summary=(celebrating?'<p class="positive">Sold out! Your sale is recorded.</p>':'')+split(d,t)
  const blockers=(t.credit?'<p class="warning">Collect '+peso(t.credit)+' in outstanding credit before closing.</p>':'')+(t.pending.length?'<p class="warning">Resolve pending approvals before closing.</p>':'')
  if(!owner()||blockers)return modal('Review settlement',summary+blockers+(!owner()?'<p>Only the provider can close this cycle.</p>':''))
  html=summary+(t.due&&t.cash>=t.due?tick('carry','Carry '+peso(t.due)+' into the next cycle instead of returning it'):'')+
  (t.due>t.cash?'<p class="warning">Return available funds before accepting a shortfall.</p><label class="tick"><input type="checkbox" required>I accept the remaining capital loss</label>':'')+
  '<label class="tick"><input type="checkbox" required>I confirm savings and payouts. Close and lock this cycle.</label>'
 }else if(kind==='Count')html=row('Expected funds across channels',peso(t.cash))+money('Actual funds including digital (₱)','min="0"')
 else html=money('Amount (₱)')
 if(kind==='Produce')html+=unitPrice()
 if(kind==='Expense')html+=choices('category','Category',['Ingredients','Packaging','Transportation','Utilities','Equipment','Other'].map(x=>[x,x]))
 if(kind==='Return')html+=row('Outstanding',peso(t.due))+'<label class="tick"><input type="checkbox" required>Capital received by '+esc(d.provider)+'</label>'
 if(['Expense','Write-off'].includes(kind))html+=field('note','Description or reason')
 if(kind==='Write-off')html+='<p class="warning">'+(owner()?'Confirm to remove these units from stock.':'The provider must approve this adjustment.')+'</p>'
 modal(kind==='Close'?'Review settlement':kind==='Produce'?'Add stock':kind==='Count'?'Reconcile funds':kind,html,f=>{
  if(f.product===''||f.note==='')throw Error('Complete the description.')
  const r={kind,amount:cents(f.amount||0),product:f.product||'',qty:Number(f.qty||0),note:f.note||''}
  if(kind==='Produce'){r.estimate=cents(f.estimate);if(!(r.estimate>0))throw Error('Enter a selling price.')}
  if(kind==='Count')r.note='Difference '+peso(r.amount-t.cash)
  if(kind==='Expense')r.category=f.category
  if(kind==='Close')r.carry=!!f.carry
  if(kind==='Write-off'&&!owner()){r.kind='Request';r.action=kind}
  return post(d,r)
 },kind==='Close'?'Close cycle':kind==='Write-off'?(owner()?'Confirm write-off':'Request approval'):'Save')
}
function describe(r,d){
 const label=r.action||r.kind
 const detail=[r.product,r.estimate?peso(r.estimate)+' each':'',r.qty?'× '+r.qty:'',r.category,r.customer,r.channel,r.reference,r.note].filter(Boolean)
 if((r.action||r.kind)==='Withdrawal')detail.unshift(d.names[r.slot])
 if((r.action||r.kind)==='Void'||r.kind==='Approve'||r.kind==='Reject'||r.kind==='Collection')detail.unshift('#'+(r.target+1))
 return row([label,...detail].join(' · '),r.amount?peso(r.amount):'')+
 (r.items||[]).map(i=>row(i.product+' × '+i.qty+' @ '+peso(i.price),peso(i.qty*i.price))).join('')+
 (r.discount?row(r.type==='Percent'?'Discount '+r.value/100+'%':'Discount',peso(-r.discount)):'')
}
function log(d){
 const state=resolve(d.rows)
 return d.rows.map((r,i)=>{
  if(!owner()&&(['Capital','Return','Count'].includes(r.kind)||(r.kind==='Request'&&r.uid!==user.uid)||((r.kind==='Withdrawal'||r.action==='Withdrawal')&&data.members[r.slot]!==user.uid)))return ''
  const q=state.requests.get(i),canVoid=(owner()||r.uid===user.uid)&&!d.closed&&state.active.some(x=>x.index===i)&&!r.carry
  const status=state.voided.has(i)?' · Voided':q?' · '+(q.decision?q.decision.kind==='Approve'?'Approved':'Rejected':'Pending'):''
  return '<details class="record"><summary>#'+(i+1)+' · '+esc(r.action||r.kind)+status+' '+(r.amount?peso(r.amount):'')+'<br><small>'+esc(r.by)+' · '+date(r.time)+' · '+new Date(r.time).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'})+'</small></summary>'+describe(r,d)+(canVoid?btn('void-'+i,owner()?'Void entry':'Request void'):'')+'</details>'
 }).reverse().join('')||'<p>No entries yet.</p>'
}
function requestVoid(i){
 const d=data
 modal('Void entry #'+(i+1),describe(d.rows[i],d)+field('reason','Reason for void')+'<p class="warning">The original remains visible. '+(owner()?'Confirm to reverse this entry now.':'The provider must approve this reversal.')+'</p>',f=>{
  if(!f.reason)throw Error('Provide a reason.')
  return post(d,{...(owner()?{kind:'Void'}:{kind:'Request',action:'Void'}),target:i,note:f.reason})
 },owner()?'Confirm void':'Submit request')
}
function approvals(){
 const d=data
 modal('Review requests',totals(d.rows,d.goal).pending.map(q=>'<div class="bill"><b>'+esc(q.by)+' · #'+(q.index+1)+'</b>'+describe(q,d)+(q.action==='Void'?describe(d.rows[q.target],d):'')+(btn('approve-'+q.index,'Approve',false)+btn('reject-'+q.index,'Reject'))+'</div>').join('')||'<p>No requests pending.</p>')
}
function decision(kind,i){
 const d=data,q=d.rows[i]
 if(q?.kind!=='Request'||!totals(d.rows,d.goal).pending.some(r=>r.index===i))throw Error('Reopen approvals to refresh requests.')
 modal(kind+' request #'+(i+1),describe(q,d)+(q.action==='Void'?describe(d.rows[q.target],d):'')+field('reason','Review note'),f=>{
  if(!f.reason)throw Error('Provide a review note.')
  return post(d,{kind,target:i,note:f.reason})
 },kind)
}
async function history(){
 const current=ref,list=await archived(current)
 if(current!==ref||!data)return
 const d=data,t=totals(d.rows,d.goal),balances=savings(list)
 modal('Cycles & savings',(d.custody?row('Held by',d.custody):'')+(d.target?row('Goal per partner',peso(d.target)):'')+d.names.map((n,i)=>owner()||d.members[i]===user.uid?row(n,peso(balances[i]-t.withdrawn[i])):'').join('')+
 '<small>Available savings exclude the open cycle’s projected contribution.</small>'+btn('Withdraw',owner()?'Withdraw savings':'Request withdrawal')+(owner()?btn('Settings','Savings settings'):'')+
 list.map(h=>'<details><summary>Cycle '+h.cycle+' · '+date(h.closed)+'</summary>'+split(h,totals(h.rows,h.goal))+log(h)+'</details>').join(''))
}
function settings(){
 const current=ref
 modal('Savings settings',field('custody','Held by','text','value="'+esc(data.custody||data.provider)+'"')+money('Savings goal per person (₱, zero to disable)','min="0" value="'+((data.target||0)/100)+'"')+field('goal','Contribution per person per cycle (₱)','number','min="0" max="99999999" step=".01" value="'+data.goal/100+'"')+'<p class="warning">Changes apply to the open cycle and future cycles.</p>',async f=>{
  if(!f.custody)throw Error('Enter the person or account holding savings.')
  await runTransaction(db,async tx=>{
   const live=(await tx.get(current)).data()
   if(live.cycle!==data.cycle)throw Error('Reopen settings after settlement.')
   tx.update(current,{custody:f.custody,target:cents(f.amount),goal:cents(f.goal)})
  })
  box.close();toast('Settings saved')
 },'Confirm')
}
function withdraw(){
 const d=data
 modal('Withdraw savings',choices('slot','Partner',d.names.map((n,i)=>[String(i),n]).filter(([i])=>owner()||d.members[i]===user.uid))+money('Amount (₱)')+field('reason','Purpose')+'<p>'+(owner()?'Confirm that savings have been released.':'Your provider must confirm release of savings.')+'</p>',f=>{
  if(!f.reason)throw Error('Enter a purpose.')
  return post(d,{...(owner()?{kind:'Withdrawal'}:{kind:'Request',action:'Withdrawal'}),slot:Number(f.slot),amount:cents(f.amount),note:f.reason})
 },owner()?'Confirm release':'Request approval')
}
async function reports(){
 const current=ref,list=await archived(current)
 if(current!==ref||!data)return
 const cycles=[data,...list]
 const records=cycles.flatMap(d=>totals(d.rows,d.goal).active.map(r=>({...r,cycle:d.cycle})))
 function report(period){
  const filtered=records.filter(r=>{
   const today=new Date(),at=new Date(r.time)
   if(period==='Cycle')return r.cycle===data.cycle
   if(period==='Lifetime')return true
   if(at.getFullYear()!==today.getFullYear())return false
   return period==='Year'||(at.getMonth()===today.getMonth()&&(period==='Month'||at.getDate()===today.getDate()))
  })
  const sum=k=>filtered.reduce((v,r)=>v+(r.kind===k?r.amount:0),0)
  const sales=sum('Sale'),cost=sum('Expense'),products=new Map(),categories=new Map()
  for(const r of filtered){
   if(r.kind==='Sale')for(const i of r.items||[r])products.set(i.product,(products.get(i.product)||0)+i.qty)
   if(r.kind==='Expense'){const k=r.category||'Other';categories.set(k,(categories.get(k)||0)+r.amount)}
  }
  return row('Sales',peso(sales))+row('Expenses',peso(cost))+row('Profit',peso(sales-cost))+row('Margin',sales?((sales-cost)/sales*100).toFixed(1)+'%':'—')+row('Break-even gap',peso(Math.max(0,cost-sales)))+row('Capital received',peso(sum('Capital')))+row('Capital returned',peso(sum('Return')))+row('Capital recovery',sum('Capital')?(sum('Return')*100/sum('Capital')).toFixed(1)+'%':'—')+
   '<h2>Units sold</h2>'+[...products].sort((a,b)=>b[1]-a[1]).map(([p,q])=>row(p,q)).join('')+'<h2>Expenses</h2>'+[...categories].map(([p,q])=>row(p,peso(q))).join('')
 }
 modal('Business reports',['Cycle','Today','Month','Year','Lifetime'].map((p,i)=>'<details '+(i?'':'open')+'><summary>'+p+'</summary>'+report(p)+'</details>').join('')+
 data.names.map((n,i)=>row(n+' · paid out',peso(list.reduce((a,h)=>a+totals(h.rows,h.goal).pay[i],0)))).join('')+btn('Export','Export ledger CSV')+btn('Count','Reconcile funds'))
 box.querySelector('[data-do=Export]').onclick=()=>{
  const csv=[['Cycle','Date','Entry','Recorded by','Amount PHP','Product / detail','Channel','Reference','Note','Event number','Related entry','Action','Discount PHP','Customer','Category'],...cycles.flatMap(d=>d.rows.map(r=>[d.cycle,new Date(r.time).toISOString(),r.kind,r.by,r.amount/100,(r.items||[r]).map(i=>i.product?i.product+' x '+i.qty:'').join(' / '),r.channel,r.reference,r.note,d.rows.indexOf(r)+1,r.target==null?'':r.target+1,r.action,(r.discount||0)/100,r.customer,r.category]))]
  const quote=v=>'"'+String(v??'').replace(/^([\s]*[=+@-])/,"'$1").replaceAll('"','""')+'"'
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob(['\ufeff'+csv.map(r=>r.map(quote).join(',')).join('\r\n')],{type:'text/csv'}))
  link.download='Seedly-ledger.csv';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000)
 }
}
$('menu').onclick=e=>{
 e.stopPropagation()
 if(busy)return
 toggleQuick(false)
 const item=(key,title)=>btn(key,icon(({Reports:'Activity',Create:'Add',Approvals:'Stock'})[key]||key)+title)
 drawer.innerHTML='<img src="icon-512.png" alt="Seedly">'+(user?item('Own','Businesses')+item('Create','Add business')+item('Account','My profile')+(data?(owner()?item('Reports','Reports & export')+item('Approvals','Approvals'):'')+item('History','Cycles & savings')+(owner()?item('Team','Partner access'):''):'')+item('Join','Join a business'):'')+item('Install','Install app')+item('Refresh','Refresh')+(user?item('Exit','Sign out'):'')
 drawer.showModal()
 drawer.focus({preventScroll:true})
}
drawer.onclose=()=>{if(!box.open&&!drawer.open)$('menu').focus({preventScroll:true})}
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!quick.hidden){toggleQuick(false);$('plus')?.focus()}})
document.addEventListener('click',e=>{
 const target=e.target.closest('[data-do]')
 if(drawer.open){drawer.close();if(!target)return}
 if(e.target===box)return
 const a=target?.dataset.do
 if(a!=='Add'&&!quick.hidden)toggleQuick(false)
 if(!a||busy)return
 if(a==='Dismiss')return dismiss()
 if(a==='Keep'){$('err').textContent='';return}
 if(a==='Discard'){dirty=false;box.close();return}
 attempt(async()=>{
 const [action,x,y]=a.split('-')
 if(['Capital','Return','Close','Settings','Count','Reports','Team','Approvals','Invite','Revoke','approve','reject','assign','deny','unlink'].includes(action)&&(!data||!owner()))throw Error('Provider access only.')
 if(action==='space')return watch(spaces[Number(x)].id)
 if(['assign','unlink','deny'].includes(action))return membership(action,Number(x),Number(y))
 if(action==='void')return requestVoid(Number(x))
 if(action==='collect')return collect(Number(x))
 if(action==='approve'||action==='reject')return decision(action==='approve'?'Approve':'Reject',Number(x))
 switch(a){
 case 'Line':case 'Remove':case 'Export':return
 case 'Invite':return invitation(true)
 case 'Revoke':return invitation(false)
 case 'Price':if(owner())return configurePrice();return
 case 'Sale':return sale()
 case 'Reports':return reports()
 case 'Approvals':return approvals()
 case 'Withdraw':return withdraw()
 case 'Settings':return settings()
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
 if(!input.validity.valid){$('problem').textContent='Enter a valid email address.';return}
 if(input.validity.valid){await sendPasswordResetEmail(auth,input.value.trim());toast('Check your email for reset instructions.')}return}
 case 'Exit':return signOut(auth)
 case 'Refresh':try{await refresh()}catch{throw Error('Could not refresh. Check your connection and retry.')}return
 case 'Create':return setup()
 case 'Team':return team()
 case 'Own':return businesses()
 case 'Join':return join()
 case 'History':return history()
 default:return entry(a)
 }
 })
})
