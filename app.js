import {checkReceipt,progress,replay} from './offline.mjs'
import {voters,providers,partners,validatePlan,distribute,savingsFor,review} from './sharing.mjs'
import {active,member,fresh,pack,unpack,personal,entryChange,settle,changeMember,link} from './model.mjs?v=1.5.2'
import {initializeApp} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js'
import {updateProfile,getAuth,onAuthStateChanged,signInWithPopup,GoogleAuthProvider,createUserWithEmailAndPassword,signInWithEmailAndPassword,signOut,sendPasswordResetEmail} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js'
import {updateDoc,deleteDoc,getFirestore,getDocFromServer,getDoc,setDoc,query,where,Timestamp,doc,onSnapshot,runTransaction,collection,getDocs} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js'
import {totals,check,resolve,invoice,priceBook,nextProduct,soldOut} from './ledger.mjs?v=1.5'
import {icon,refresh,guardDialogs,celebrate} from './ui.js?v=1.5'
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
const owner=()=>!!data?.providers.includes(user.uid)
function toast(s){$('notice').textContent=s;clearTimeout(timer);timer=setTimeout(()=>$('notice').textContent='',5500)}
const drawer=$('drawer'),dock=$('dock'),quick=$('quick')
let page='Cycle',dirty=false,requiredProfile=false
$('menu').innerHTML=icon('Menu')
document.querySelector('[data-do=Refresh]').innerHTML=icon('Refresh')
let device=null,syncing=false,conflict='',confirmed=null
const deviceKey=()=> 'seedly15.device.'+user.uid
const pending=()=>device?.pending.length||0
function network(){
 const label=navigator.onLine?'':'Offline'
 $('network').textContent=[label,pending()?pending()+' pending':'',conflict].filter(Boolean).join(' · ')
}
function persist(next){
 const key=deviceKey()
 if(localStorage.getItem(key)!==(device?JSON.stringify(device):null))throw Error('Device data changed in another tab. Reload Seedly.')
 if(next)localStorage.setItem(key,JSON.stringify(next))
 else localStorage.removeItem(key)
 device=next
 network()
}
function cacheLedger(){
 if(!device||pending()||!confirmed)return
 try{persist({key:ref.id,base:confirmed,pending:[]})}
 catch{conflict='Offline copy outdated. Check device storage or reload.';network()}
}
function preview(){
 data={...device.base,rows:[...device.base.rows,...device.pending]}
 render()
}
function download(name,value){
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:'application/json'}))
 a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
function devicePanel(){
 if(!device)return modal('Offline access','<p>Keep the last opened business and pending entries on this device. Anyone with access to this browser may read this copy, even after access changes. Use a private device only.</p><p>Keep Seedly open when you reconnect. Avoid clearing site data before syncing.</p>'+tick('trusted','I trust this device'),async f=>{
  if(!f.trusted||!confirmed||!navigator.onLine)throw Error('Confirm a trusted device while connected.')
  if(!navigator.serviceWorker?.controller||!await caches.has('seedly-shell-v1.5.2'))throw Error('Refresh online to finish installing Seedly.')
  if(!confirmed||pending())throw Error('Wait for the business to load.')
  persist({key:ref.id,base:confirmed,pending:[]})
  box.close();toast('Offline access enabled')
 },'Enable')
 const batch=device
 const list=batch.pending.map(r=>describe(r,batch.base)).join('')
 modal('Offline access',row('Business',batch.base.title)+row('Pending',pending())+(pending()?
  '<p class="warning">'+esc(conflict||'Reconnect with Seedly open to sync. Other devices cannot see pending entries.')+'</p>'+list+btn('Sync','Retry sync')+btn('Copy','Download pending entries')+btn('Forget','Review discard'):
  '<p>Your last opened business is saved on this device. Sales, expenses and new stock can be recorded offline.</p>'+btn('Disable','Remove offline copy')))
}
async function sync(){
 if(syncing||!navigator.onLine||!pending()||!confirmed||device.key!==ref.id)return
 const batch=device,w=ref
 syncing=true
 try{
  await replay(batch,fn=>runTransaction(db,async tx=>{
   const live=(await tx.get(w)).data()
   if(device!==batch||ref!==w)throw Error('Business changed.')
   fn(live,r=>tx.update(w,{rows:[...live.rows,r]}))
  }))
  if(device!==batch||ref!==w)return
  const live=await getDocFromServer(w)
  if(device!==batch||ref!==w)return
  if(progress(batch,live.data())!==batch.pending.length)throw Error('Check Activity before discarding local copies.')
  conflict=''
  persist({...batch,base:{...batch.base,rows:[...batch.base.rows,...batch.pending]},pending:[]})
  const last=batch.pending.at(-1)
  data=confirmed=device.base
  render();toast('Offline entries synced')
  if(!box.open&&last.kind==='Sale'&&soldOut(totals(data.rows,0).stock)){entry('Close',data,true);celebrate(box)}
 }catch(e){
  if(device===batch){conflict=e.code?'Sync paused. Check access and retry.':e.message;network()}
 }finally{syncing=false}
}
window.addEventListener('offline',network)
window.addEventListener('online',()=>{network();sync()})
window.addEventListener('storage',e=>{if(user&&e.key===deviceKey()&&!pending())location.reload()})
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
 if((!navigator.onLine||pending())&&user&&!['Record sale','Expense','Add stock','Discard local entries?'].includes($('modalTitle').textContent))return warn('Reconnect and sync first.')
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
const id=()=>doc(collection(db,'seedly14')).id
const workspace=k=>doc(db,'seedly14',k)
const ballot=(w,v)=>doc(w,'votes',v)
const cardRef=(w,v,u)=>doc(ballot(w,v),'personal',u)
let spaces=[],legacy=[],requests=[],votes=[],seq=0
function reset(){
 stop?.();stopRequests?.();stopRequests=null;data=null;votes=[];requests=[];joinCount=0;dock.hidden=true;toggleQuick(false);box.close()
}
function watch(key){
 reset();page='Cycle';const w=ref=workspace(key)
 confirmed=null
 view.textContent='Opening ledger…'
 if(device?.key===key&&(!navigator.onLine||pending()))preview()
 const account=user.uid
 const error=e=>{
  if(w!==ref||user?.uid!==account)return
  reset();confirmed=null;ref=null;++seq
  const last='seedly14-'+account
  if(!e||['permission-denied','not-found'].includes(e.code)){
   if(localStorage.getItem(last)===key)localStorage.removeItem(last)
   if(device?.key===key&&!pending())persist(null)
  }else toast('Could not load business. Reconnect and try again.')
  if(pending()){
   conflict='Review unsynced entries before switching businesses.'
   network()
   view.innerHTML='<section><h1>Offline entries</h1>'+btn('Device','Review pending entries')+'</section>'
   return
  }
  businessHome()
 }
 stop=onSnapshot(w,{includeMetadataChanges:true},async snap=>{
  if(snap.metadata.hasPendingWrites||snap.metadata.fromCache){
   if(!data&&device?.key===key)preview()
   return
  }
  const n=++seq,s=snap.data(),uid=user?.uid
  if(!s||!uid)return error()
  try{
   const admin=s.providers.includes(uid)
   if(data&&admin!==owner()){stopRequests?.();stopRequests=null;box.close();drawer.close();votes=[];requests=[];joinCount=0}
   const v=(await getDoc(admin?ballot(w,s.version):cardRef(w,s.version,uid))).data()
   if(n!==seq||ref!==w||user?.uid!==uid)return
   if(!v)return error()
   confirmed=unpack(s,admin?v.secret:null,admin?null:v)
   data=confirmed
   if(pending()){
    if(progress(device,s)>=0)preview()
    else{conflict='Ledger changed. Review pending entries.';network()}
    if(!conflict)sync()
   }else cacheLedger()
   localStorage.setItem('seedly14-'+uid,key)
   if(!stopRequests){
    const q=collection(w,'inbox')
    const a=onSnapshot(admin?q:query(q,where('uid','==',uid)),res=>{
     if(ref!==w||!data)return
     requests=res.docs.map(r=>({...r.data(),key:r.id}));joinCount=requests.filter(r=>r.status==='Pending').length;render()
    })
    const b=admin?onSnapshot(query(collection(w,'votes'),where('status','==','Pending')),res=>{
     if(ref!==w||!data)return
     votes=res.docs.map(r=>({...r.data(),key:r.id}));render()
    }):null
    stopRequests=()=>{a();b?.()}
   }
   render()
  }catch(e){if(w===ref&&n===seq){if(device?.key===key&&e.code==="unavailable")preview();else error(e)}}
 },error)
}
function openWorkspace(){
 const key=device?.key||localStorage.getItem('seedly14-'+user.uid)
 if(key)return watch(key)
 businessHome()
}
function businessHome(){
 view.innerHTML='<section><h1>Businesses</h1>'+btn('Own','My businesses',false)+btn('Create','Add business')+btn('Join','Join with code')+'</section>'
}
async function businesses(){
 const uid=user.uid
 const root=collection(db,'businesses')
 const [all,previous,first]=await Promise.all([getDocs(query(collection(db,'seedly14'),where('users','array-contains',uid))),getDocs(query(root,where('owner','==',uid))),getDoc(doc(root,uid))])
 spaces=all.docs
 legacy=[...(first.exists()?[first]:[]),...previous.docs].filter(l=>!spaces.some(s=>s.id===l.id))
 modal('Businesses',spaces.map((s,i)=>btn('space-'+i,esc(s.data().title)+' · '+(s.data().providers.includes(uid)?'Provider':'Partner'))).join('')+
 legacy.map((s,i)=>btn('import-'+i,'Import '+esc(s.data().title)+' · v1.3')).join('')+btn('Create','Add business',false)+btn('Join','Join with code'))
}
const positions=[['A','A · Capital recovery only'],['B','B · Share of net profit']]
const rateInput=rate=>field('rate','Provider pool (% of net profit)','number','step=".01" min="0.01" max="100" inputmode="decimal" '+(rate?'value="'+rate/100+'"':''))
function feeToggle(rate){
 const select=box.querySelector('[name=mode]')
 function update(){$('rateBox').innerHTML=select.value==='B'?rateInput(rate):''}
 select.onchange=update;update()
}
function setup(){
 modal('New business',row('Founder & approver',user.displayName)+field('title','Business name')+money('Default savings per partner (₱)','min="0" value="100"')+picker('mode','Provider earnings',positions)+'<div id="rateBox"></div>'+tick('both','I also work as a partner')+'<p>Partners start with equal shares. Customize them in Sharing settings.</p>',async f=>{
  if(!f.title)throw Error('Enter a business name.')
  const founder=member(id(),user.displayName,user.uid,true,!!f.both)
  const d=fresh(f.title,founder,{goal:cents(f.amount),rate:cents(f.rate||0),custom:false,custody:user.displayName,target:0})
  await createSpace(workspace(id()),d,[])
 },'Create')
 feeToggle(0)
}
function cards(tx,w,k,all){
 for(const c of all)tx.set(cardRef(w,k,c.uid),c)
}
async function createSpace(w,d,archives){
 const key=id(),{shared,secret,cards:all}=pack(d,key)
 await runTransaction(db,async tx=>{
  tx.set(w,shared)
  tx.set(ballot(w,key),{next:shared,secret,status:'Approved',yes:[user.uid],required:[user.uid],time:Date.now(),label:'Established',base:'',count:0,author:user.uid,source:'',closed:false})
  cards(tx,w,key,all)
  for(const h of archives)tx.set(doc(w,'legacy',String(h.cycle)),h)
 })
 watch(w.id)
}
function importOld(i){
 const old=legacy[i],d=old.data()
 modal('Import '+d.title,'<p>Copy this ledger and its closed cycles. Existing account links are retained. Finish pending v1.4 requests first.</p>'+tick('confirm','I have backed up this business.'),async f=>{
  if(!f.confirm)throw Error('Confirm the backup first.')
  const history=(await getDocs(collection(old.ref,'history'))).docs.map(s=>s.data()).sort((a,b)=>a.cycle-b.cycle)
  const founder=member(id(),user.displayName,user.uid,true,false)
  const people=[founder,...d.names.map((n,j)=>member(id(),n,d.members[j]||''))]
  const convert=h=>{
   const t=totals(h.rows,h.goal)
   if(t.pending.length)throw Error('Resolve all pending requests before import.')
   const rows=t.active.map(r=>({...r,person:r.kind==='Withdrawal'?people[r.slot+1].id:founder.id}))
   for(const r of rows)if(r.kind==='Collection')r.target=rows.findIndex(x=>x.index===r.target)
   const plan={goal:h.goal,custom:false,rate:0,custody:h.custody||d.provider,target:h.target||0}
   const copy={title:h.title,founder:founder.id,people:structuredClone(people),plan,queued:null,rows,cycle:h.cycle,closed:h.closed||0}
   if(h.closed){
    const updated=settle(copy,!!h.carried,h.closed,{uid:user.uid,by:user.displayName})
    updated.people.forEach((p,j)=>Object.assign(people[j],p))
   }
   return copy
  }
  const archives=history.map(convert)
  const current=convert(d)
  if(d.balances)d.balances.forEach((b,j)=>current.people[j+1].balance=b)
  await createSpace(workspace(old.id),current,archives)
 },'Import')
}
async function submitChange(label,next,source='',closed=false){
 const d=data,w=ref,k=id(),uid=user.uid
 const {shared,secret,cards:all}=pack(next,k)
 const decision=review(d.providers,[],uid,true)
 const proposal={signers:d.names,next:shared,secret,label,base:d.version,count:d.rows.length,required:d.providers,author:uid,time:Date.now(),source,closed,...decision}
 if(closed)proposal.archive={title:d.title,cycle:d.cycle,closed:proposal.time,people:d.people.map(m=>({...m,history:[]})),rows:d.rows,plan:d.plan,founder:d.founder}
 await runTransaction(db,async tx=>{
  const live=(await tx.get(w)).data()
  if(live.version!==d.version||live.rows.length!==d.rows.length)throw Error('Business changed. Reopen the action.')
  if(source)await verifySource(tx,w,source)
  tx.set(ballot(w,k),proposal)
  cards(tx,w,k,all)
  if(proposal.status==='Approved')tx.set(w,shared)
  if(source)tx.update(doc(w,'inbox',source),{status:proposal.status,keyVote:k})
 })
 box.close();toast(decision.status==='Pending'?'Awaiting remaining providers':'Saved')
}
async function verifySource(tx,w,source){
 const q=(await tx.get(doc(w,'inbox',source))).data()
 if(!q||q.status!=='Pending')throw Error('Request already reviewed.')
 if(q.kind==='Join'){
  const invite=(await tx.get(doc(db,'seedly14Codes',q.code))).data()
  if(!invite||invite.expires.toMillis()<=Date.now()||invite.person!==q.person||invite.space!==w.id)throw Error('Invitation expired or revoked.')
 }
}
async function decide(v,accept){
 const w=ref,uid=user.uid
 await runTransaction(db,async tx=>{
  const b=ballot(w,v.key),p=(await tx.get(b)).data(),live=(await tx.get(w)).data()
  if(p.status!=='Pending'||p.base!==live.version||p.count!==live.rows.length)throw Error('This review is outdated. Reopen the action.')
  if(accept&&p.source)await verifySource(tx,w,p.source)
  const decision=review(p.required,p.yes,uid,accept)
  if(!accept)decision.rejectedBy=uid
  tx.update(b,decision)
  if(decision.status==='Approved')tx.set(w,p.next)
  if(p.source&&decision.status!=='Pending')tx.update(doc(w,'inbox',p.source),{status:decision.status,keyVote:v.key})
 })
 box.close();toast(accept?'Confirmation recorded':'Rejected')
}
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
 device=u?JSON.parse(localStorage.getItem('seedly15.device.'+u.uid)||'null'):null
 confirmed=null;conflict='';network()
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
const roster=()=>active(data.people)
const display=m=>m.name+' · '+(m.provider?(m.partner?'Provider & partner':'Provider'):'Partner')
const who=()=>owner()?roster().find(m=>m.uid===user.uid):data.card
const flag=(key,label,checked)=>tick(key,label).replace('type="checkbox"','type="checkbox" '+(checked?'checked':''))
function team(){
 const d=data
 modal('Manage members',btn('NewMember','Add member',false)+
 d.people.map(m=>'<details><summary>'+esc(display(m))+' · '+(m.archived?'Archived':m.uid?'Connected':'Unlinked')+'</summary>'+
 (m.id===d.founder?'<small>Founder</small>':'')+
 (!m.uid&&!m.archived?btn('invite-'+m.id,'Generate invitation')+btn('codes-'+m.id,'View or revoke codes'):'')+
 btn('edit-'+m.id,m.archived?'Restore member':'Edit roles & savings')+
 (m.id!==d.founder&&!m.archived?btn('archive-'+m.id,'Archive member'):'')+'</details>').join('')+
 (d.queued?'<h2>Next cycle</h2>'+active(d.queued.people).map(p=>row(display(p),p.uid?'Connected':'Unlinked')).join(''):'')+btn('Settings','Sharing settings')+btn('Recovery','Recover account access'))
}
function editMember(key,archive=false){
 const d=data,original=(d.queued||d).people.find(m=>m.id===key)
 const m=original||member(id(),'')
 const founder=m.id===d.founder
 const title=archive?'Archive member':original?'Update member':'Add member'
 modal(title,archive?'<p class="warning">Archive '+esc(m.name)+' while preserving prior records?</p>':
 field('name','Full name','text','value="'+esc(m.name)+'"')+(founder?'<p>Founder and provider</p>':flag('provider','Provider and approver',m.provider))+flag('partner','Operating partner',m.partner)+
 '<label>Personal savings per cycle (₱) · blank uses default<input name="target" type="number" min="0" step=".01" inputmode="decimal" value="'+(m.target==null?'':m.target/100)+'"></label>'+
 '<p>Partner changes after activity starts take effect next cycle. New provider-only members can contribute immediately.</p>',async f=>{
  if(data!==d)throw Error('Reopen the roster.')
  const updated=archive?{...m,archived:true}:{...m,archived:false,name:f.name,provider:founder||!!f.provider,partner:!!f.partner,target:f.target===''?null:cents(f.target)}
  if(!updated.name||updated.name.includes('@')||(!updated.partner&&!updated.provider))throw Error('Enter a name and at least one role.')
  const next=changeMember(d,updated)
  await submitChange(title+' · '+display(updated),next)
 },archive?'Archive':'Confirm')
}
function settings(){
 const d=data,base=d.queued||d,p=base.plan,team=partners(base.people)
 modal('Sharing settings',picker('mode','Provider earnings',positions)+'<div id="rateBox"></div>'+
 money('Default savings per partner (₱)','min="0" value="'+p.goal/100+'"')+
 field('custody','Savings held by','text','value="'+esc(p.custody)+'"')+
 field('target','Savings goal per partner (₱)','number','min="0" step=".01" value="'+p.target/100+'"')+
 flag('custom','Custom partner percentages',p.custom)+'<div id="shares"></div><p>After activity starts, changes apply next cycle.</p>',async f=>{
  if(data!==d)throw Error('Reopen settings.')
  const plan={rate:cents(f.rate||0),goal:cents(f.amount),custom:!!f.custom,custody:f.custody,target:cents(f.target)}
  const people=base.people.map(m=>({...m,weight:cents(f[m.id]||0)}))
  validatePlan(plan,people)
  await submitChange('Change sharing and savings',d.rows.some(r=>!['Capital','Return','Count'].includes(r.kind))?{...d,queued:{plan,people}}:{...d,people,plan})
 },'Confirm')
 box.querySelector('[name=mode]').value=p.rate?'B':'A';feeToggle(p.rate)
 const toggle=box.querySelector('[name=custom]')
 toggle.onchange=()=>{$('shares').innerHTML=toggle.checked?team.map(m=>field(m.id,esc(m.name)+' (%)','number','min="0" max="100" step=".01" value="'+m.weight/100+'"')).join(''):''}
 toggle.onchange()
}
async function invite(person){
 const code=Array.from(crypto.getRandomValues(new Uint8Array(6)),v=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[v%32]).join('')
 const target=roster().find(p=>p.id===person)
 const expires=Timestamp.fromMillis(Date.now()+7*86400000)
 await setDoc(doc(db,'seedly14Codes',code),{space:ref.id,person,expires})
 modal('Invite '+target.name,'<span class="code">'+code+'</span><p>Valid through '+date(expires.toMillis())+'. Share privately. Verify identity before approval.</p>')
}
async function codes(person){
 const list=await getDocs(query(collection(db,'seedly14Codes'),where('space','==',ref.id)))
 modal('Invitations',list.docs.filter(s=>s.data().person===person).map(s=>btn('revoke-'+s.id,'Revoke '+esc(s.id)+' · '+date(s.data().expires.toMillis()))).join('')||'<p>No codes</p>')
}
function join(){
 modal('Join a business',field('code','Six-character member code','text','autocapitalize="characters" minlength="6"')+'<p>Once approved, open Businesses to find your dashboard.</p>',async f=>{
  const code=f.code.toUpperCase()
  if(!/^[A-Z2-9]{6}$/.test(code))throw Error('Enter six characters.')
  const info=(await getDoc(doc(db,'seedly14Codes',code))).data()
  if(!info||info.expires.toMillis()<=Date.now())throw Error('Expired or invalid code.')
  await sendRequest(workspace(info.space),{kind:'Join',code,person:info.person})
 },'Request access')
}
async function sendRequest(w,r){
 await setDoc(doc(collection(w,'inbox')),{...r,uid:user.uid,name:user.displayName,time:Date.now(),status:'Pending'})
 box.close();toast('Sent to providers')
}
function currentVote(v){return v.base===data.version&&v.count===data.rows.length}
function summary(plan,people){
 return row('Providers',plan.rate?plan.rate/100+'% of net profit':'Capital only')+row('Default savings',peso(plan.goal))+row('Held by',plan.custody)+row('Savings goal',peso(plan.target))+
 people.map(m=>row(display(m),m.archived?'Archived':(m.uid?'Linked':'Unlinked')+(m.partner?' · '+peso(m.target??plan.goal)+(plan.custom?' · '+m.weight/100+'%':''):''))).join('')
}
async function approvals(){
 const d=data
 let all=[]
 if(owner())all=(await getDocs(collection(ref,'votes'))).docs.map(s=>({...s.data(),key:s.id})).sort((a,b)=>b.time-a.time)
 if(data!==d)return
 votes=all.filter(v=>v.status==='Pending')
 const pending=all.filter(v=>v.status==='Pending'&&currentVote(v))
 const actions=requests.map(q=>{
  const waiting=pending.find(v=>v.source===q.key)
  const requestLabel=q.kind==='Join'?'Join as '+(d.people?.find(m=>m.id===q.person)?.name||'member'):q.kind==='Void'?'Void #'+(q.target+1):q.kind
  return '<details><summary>'+esc(q.name)+' · '+esc(requestLabel)+' · '+esc(q.status)+'</summary>'+describe(q,d)+
  (q.kind==='Void'&&d.rows[q.target]?describe(d.rows[q.target],d):'')+
  (owner()&&!waiting&&q.status==='Pending'?btn('accept-'+q.key,'Confirm',false)+btn('decline-'+q.key,'Reject'):'')+'</details>'
 }).join('')
 const log=all.map(v=>{
  const valid=currentVote(v),can=valid&&v.status==='Pending'&&!v.yes.includes(user.uid)
  const title=!valid&&v.status==='Pending'?'Outdated':v.status
  const n=unpack(v.next,v.secret)
  return '<details><summary>'+esc(title)+' · '+esc(v.label)+'</summary><small>'+date(v.time)+'</small>'+
  v.required.map(u=>row(v.signers?.[u]||v.next.names[u]||'Provider',v.yes.includes(u)?'Confirmed':v.rejectedBy===u?'Rejected':'Waiting')).join('')+
  (can?summary(n.plan,n.people)+(n.queued?'<h2>Next cycle</h2>'+summary(n.queued.plan,n.queued.people):'')+
   (v.archive?split(v.archive,totals(v.archive.rows,0)):split(n,totals(n.rows,0)))+
   btn('yes-'+v.key,'Confirm',false)+btn('no-'+v.key,'Reject'):'')+'</details>'
 }).join('')
 modal(owner()?'Approvals':'My requests',(actions+log)||'<p>No requests</p>')
}
async function handleRequest(key,accept){
 const q=requests.find(r=>r.key===key),d=data
 if(!q||q.status!=='Pending')throw Error('Already reviewed.')
 if(!accept){
  await updateDoc(doc(ref,'inbox',key),{status:'Rejected',rejectedBy:user.uid})
  box.close();return
 }
 if(q.kind==='Join')return submitChange('Connect '+q.name+' as '+d.people.find(m=>m.id===q.person).name,link(d,q.person,q.uid),key)
 if(q.cycle!==d.cycle)throw Error('Reject this expired request.')
 const p=roster().find(m=>m.uid===q.uid)
 if(!p||!p.partner)throw Error('Member is no longer eligible.')
 const r={kind:q.kind,note:q.note,product:q.kind==='Write-off'?q.product:'',qty:q.kind==='Write-off'?q.qty:0,amount:q.kind==='Withdrawal'?q.amount:0,uid:q.uid,by:p.name,time:Date.now(),person:p.id}
 if(q.kind==='Void'){
  if(d.rows[q.target]?.uid!==q.uid)throw Error('Only the original recorder can request a void.')
  r.target=q.target
 }
 await submitChange(p.name+' · '+r.kind+' '+(r.amount?peso(r.amount):r.product?r.product+' × '+r.qty:'#'+(r.target+1))+' · '+r.note,entryChange(d,r),key)
}
const date=n=>new Date(n).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})
function split(d,t){
 const financial=row('Sales',peso(t.sales))+row('Expenses',peso(t.cost))+row('Net profit',peso(t.profit))
 if(!d.people){
  const m=personal(d)
  return financial+row('Projected savings this cycle',peso(m.saved))+row('My take-home',peso(m.paid))
 }
 const s=distribute(d.plan,d.people,d.rows)
 return financial+row('Provider pool · '+d.plan.rate/100+'%',peso(s.pool))+
 s.accounts.map(p=>'<details><summary>'+esc(p.name)+' · '+p.share/100+'% · '+peso(p.cut)+'</summary>'+row('Contributed',peso(p.contributed))+row('Returned',peso(p.returned))+row('Still owed',peso(p.owed))+'</details>').join('')+
 row('Still owed',peso(t.due))+s.team.map(m=>row(m.name+' · savings',peso(m.saved))+row(m.name+' · take-home',peso(m.paid))).join('')+
 (!s.team.length?'<p class="warning">Add a partner before trading.</p>':'')+(d.plan.rate&&!t.capital?'<p class="warning">Record capital contributions to allocate the provider pool.</p>':'')
}
async function archived(w=ref){
 const [votes,legacy]=await Promise.all([getDocs(query(collection(w,'votes'),where('closed','==',true))),getDocs(collection(w,'legacy'))])
 return [...votes.docs.map(s=>s.data()).filter(v=>v.status==='Approved').map(v=>v.archive),...legacy.docs.map(s=>s.data())].sort((a,b)=>b.cycle-a.cycle)
}
async function history(){
 const d=data,admin=owner()
 const list=admin?await archived():[]
 if(d!==data)return
 const balances=admin?d.people.map(p=>'<details><summary>'+esc(p.name)+' · '+peso(savingsFor(p,d.rows))+' saved</summary>'+receipts(p.history)+'</details>').join(''):row('My savings',peso(d.card.balance))+receipts(d.card.history)
 modal('Cycles & savings',(admin?row('Held by',d.plan.custody)+row('Savings goal each',peso(d.plan.target)):'')+balances+btn('Withdraw',admin?'Withdraw savings':'Request withdrawal')+(admin?btn('Settings','Sharing settings'):'')+
 list.map(h=>'<details><summary>Cycle '+h.cycle+' · '+date(h.closed)+'</summary>'+split(h,totals(h.rows,0))+log(h)+'</details>').join(''))
}
function receipts(history){
 return [...history].reverse().map(h=>'<details><summary>Cycle '+h.cycle+'</summary>'+row('Capital',peso(h.contributed))+row('Returned',peso(h.returned))+row('Provider cut',peso(h.cut))+row('Partner pay',peso(h.paid))+row('Savings',peso(h.saved))+row('Capital loss',peso(h.loss))+'</details>').join('')
}
function withdraw(){
 const d=data
 modal('Withdraw savings',(owner()?picker('person','Partner',partners(d.people).map(m=>[m.id,m.name])):'')+money('Amount (₱)')+field('reason','Purpose'),f=>{
  if(!f.reason)throw Error('Enter the purpose.')
  const person=owner()?f.person:d.card.person
  return post(d,{kind:'Withdrawal',person,amount:cents(f.amount),note:f.reason})
 },owner()?'Confirm':'Request')
}
function requestVoid(i){
 const d=data
 modal('Void #'+(i+1),describe(d.rows[i],d)+field('reason','Reason'),f=>{
  if(!f.reason)throw Error('Enter the reason.')
  return post(d,{kind:'Void',target:i,note:f.reason})
 },owner()?'Confirm':'Request')
}
async function post(d,fields){
 if(data.version!==d.version||data.rows.length!==d.rows.length)throw Error('Ledger changed. Reopen the form.')
 const w=ref,actor={uid:user.uid,by:who().name}
 const r={qty:0,amount:0,product:'',note:'',...fields,...actor,time:Date.now()}
 if(syncing||(conflict&&pending())||((pending()||!navigator.onLine)&&!['Sale','Expense','Produce'].includes(r.kind)))throw Error('Reconnect and sync offline entries first.')
 checkReceipt(d.rows,r)
 if(r.kind==='Close'){
  if(joinCount||votes.some(currentVote))throw Error('Review pending requests first.')
  return submitChange('Settle cycle '+d.cycle+(r.carry?' · carry capital':' · final returns and losses'),settle(d,r.carry,r.time,actor),'',true)
 }
 if(!['Sale','Expense','Produce','Collection'].includes(r.kind)){
  if(!owner()){
   if(r.kind==='Withdrawal'&&r.amount>d.card.balance)throw Error('Insufficient savings.')
   return sendRequest(w,{...fields,cycle:d.cycle})
  }
  const subject=r.person?d.people.find(m=>m.id===r.person).name:''
  return submitChange([r.kind,subject,r.amount?peso(r.amount):'',r.target!=null?'#'+(r.target+1):'',r.product,r.qty||'',r.note].filter(Boolean).join(' · '),entryChange(d,r))
 }
 if(!d.policy.weights.length)throw Error('Add a partner before recording operations.')
 if(r.kind==='Expense'&&r.amount>(owner()?totals(d.rows,0).cash:Infinity))throw Error('Insufficient funds.')
 if(r.kind==='Sale'&&invoice(r.items,r.type,r.value).amount!==r.amount)throw Error('Check totals.')
 if(['Sale','Collection'].includes(r.kind)&&!['Cash','Credit'].includes(r.channel)&&!r.reference.trim())throw Error('Enter the receipt reference.')
 const next=owner()?entryChange(d,r):{...d,rows:[...d.rows,r]}
 const t=totals(next.rows,0)
 if([...t.stock.values()].some(n=>n<0))throw Error('Insufficient stock.')
 if(!navigator.onLine||pending()){
  if(!device||device.key!==w.id)throw Error('Enable offline access online before recording on this device.')
  if(d.version!==device.base.version||d.rows.length!==device.base.rows.length+pending())throw Error('Offline copy outdated. Reconnect before saving.')
  if(navigator.onLine||!['Sale','Expense','Produce'].includes(r.kind)||r.kind==='Produce'&&!r.qty)throw Error('Reconnect and finish syncing first.')
  persist({...device,pending:[...device.pending,r]})
  box.close();preview();toast('Saved on device · pending sync');return
 }
 await runTransaction(db,async tx=>{
  const live=(await tx.get(w)).data()
  if(live.version!==d.version||live.rows.length!==d.rows.length)throw Error('Ledger changed. Review the entry.')
  tx.update(w,{rows:[...live.rows,r]})
 })
 if(r.kind==='Sale'&&soldOut(t.stock)){entry('Close',next,true);celebrate(box);return}
 box.close();toast('Entry saved')
}
function savingsPanel(d){
 const card=d.card
 if(!card)return ''
 const records=[...(card.withdrawals||[]),...card.history.flatMap(h=>h.withdrawals||[])]
 const covered=new Set(card.history.filter(h=>h.withdrawals).map(h=>h.cycle))
 if(card.withdrawals)covered.add(d.cycle)
 for(const r of requests){
  if(r.uid===user.uid&&r.kind==='Withdrawal'&&r.status==='Approved'&&!covered.has(r.cycle))
   records.push({...r,legacy:true})
 }
 return '<section><h2>My savings</h2>'+row('Available balance',peso(card.balance))+
 '<details><summary>Withdrawal history · '+records.length+'</summary>'+
 (records.sort((a,b)=>b.time-a.time).map(r=>row('Cycle '+r.cycle+' · '+date(r.time)+' · '+(r.voided?'Voided':r.legacy?'Approved request':'Withdrawn'),peso(r.amount))+'<small>'+esc(r.note)+'</small>').join('')||'<p>No withdrawals yet.</p>')+
 '</details>'+btn('Withdraw','Request withdrawal')+'</section>'
}
function render(){
 const d=data,t=totals(d.rows,d.goal),left=[...t.stock.values()].reduce((a,b)=>a+b,0)
 const low=[...t.stock].filter(([,q])=>q>0&&q<=5)
 const alerts=(pending()?'<section>'+btn('Device',pending()+' pending · Review')+'</section>':'')+(low.length&&page!=='Activity'?'<section class="warning">Low stock · '+low.map(([p,q])=>esc(p)+' ('+q+')').join(', ')+'</section>':'')
 const tabs=[['Cycle','Own'],['Stock','Stock'],['Activity','Activity']]
 dock.hidden=false
 dock.innerHTML='<div class="bar">'+tabs.map(([label,key])=>'<button data-do="'+label+'" '+(page===label?'aria-current="page"':'')+'>'+icon(key)+label+'</button>').join('')+'<button id="plus" data-do="Add" aria-controls="quick" aria-expanded="'+!quick.hidden+'" aria-label="Transaction menu">'+icon('Add')+'</button></div>'
 const produced=t.active.filter(r=>r.kind==='Produce')
 const units=produced.reduce((n,r)=>n+r.qty,0)
 const estimated=produced.reduce((n,r)=>n+(r.estimate||0)*r.qty,0)
 const prices=priceBook(t.active)
 const stock='<section><h2>Stock · '+left+' left</h2>'+([...t.stock].map(([k,v])=>row(k,v)+(prices.has(k)?'<small>'+peso(prices.get(k))+' each</small>':v?'<small class="warning">Selling price required</small>':'')).join('')||'<p>Tap + to add stock.</p>')+(owner()&&left?btn('Price','Set selling price'):'')+'</section>'+(owner()&&units?'<section>'+row('Average batch cost per unit',peso(Math.round(t.cost/units)))+(estimated?row('Expected sales · priced batches',peso(estimated)):'')+'</section>':'')
 const cycle=`<section class="hero"><small>CYCLE ${String(d.cycle).padStart(3,'0')} · ${owner()?'FUNDS ON HAND':'SALES'}</small><strong>${peso(owner()?t.cash:t.sales)}</strong>
 ${owner()?row('Capital received',peso(t.capital))+row('Sales',peso(t.sales))+row('Profit so far',peso(t.profit)):row('Stock remaining',left)+row('My pending requests',joinCount)}</section>
 ${joinCount?'<section class="approval">'+btn('Approvals','Requests · '+joinCount)+'</section>':''}
 ${owner()&&votes.some(currentVote)?'<section class="approval">'+btn('Approvals','Confirmations · '+votes.filter(currentVote).length)+'</section>':''}
 ${t.credit?'<section><h2>Receivables</h2>'+[...t.debts.values()].filter(x=>x.left).map(x=>btn('collect-'+x.index,'Collect · '+esc(x.customer)+' · '+peso(x.left))).join('')+'</section>':''}
 <section><h2>Projected payout</h2>${split(d,t)}
 ${owner()&&t.stock.size&&!left?btn('Close','Review settlement',false):''}</section><section ${owner()?'':'hidden'}><details><summary>Collections by channel</summary>${[...t.channels].map(([k,v])=>row(k,peso(v))).join('')||'<p>No collections yet.</p>'}</details></section>`
 view.innerHTML='<h1>'+esc(d.title)+'</h1>'+alerts+(page==='Cycle'?savingsPanel(d)+cycle:page==='Stock'?stock:'<section><h2>Activity · '+d.rows.length+'</h2>'+log(d)+'</section>')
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
function entry(kind,d=data,celebrating=false){
 const t=totals(d.rows,d.goal)
 const products=[...t.stock].filter(([,q])=>q>0).map(([p,q])=>[p,p+' · '+q+' left'])
 let html=''
 if(kind==='Close'&&owner()&&(joinCount||votes.some(currentVote)))return modal('Review settlement',split(d,t)+'<p class="warning">Resolve pending requests before closing.</p>'+btn('Approvals','Review approvals'))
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
 if(['Return','Capital'].includes(kind))html=picker('person','Provider',providers(d.people).map(m=>[m.id,m.name]))+html
 if(kind==='Return')html+=row('Outstanding',peso(t.due))+'<label class="tick"><input type="checkbox" required>Capital received by '+'the selected provider'+'</label>'
 if(['Expense','Write-off'].includes(kind))html+=field('note','Description or reason')
 if(kind==='Write-off')html+='<p class="warning">'+(owner()?'Confirm to remove these units from stock.':'The provider must approve this adjustment.')+'</p>'
 modal(kind==='Close'?'Review settlement':kind==='Produce'?'Add stock':kind==='Count'?'Reconcile funds':kind,html,f=>{
  if(f.product===''||f.note==='')throw Error('Complete the description.')
  const r={kind,amount:cents(f.amount||0),product:f.product||'',qty:Number(f.qty||0),note:f.note||''}
  if(kind==='Produce'){r.estimate=cents(f.estimate);if(!(r.estimate>0))throw Error('Enter a selling price.')}
  if(kind==='Count')r.note='Difference '+peso(r.amount-t.cash)
  if(kind==='Expense')r.category=f.category
  if(kind==='Close')r.carry=!!f.carry
  if(f.person)r.person=f.person
  return post(d,r)
 },kind==='Close'?'Close cycle':kind==='Write-off'?(owner()?'Confirm write-off':'Request approval'):'Save')
}
function describe(r,d){
 const label=r.action||r.kind
 const detail=[r.product,r.estimate?peso(r.estimate)+' each':'',r.qty?'× '+r.qty:'',r.category,r.customer,r.channel,r.reference,r.note].filter(Boolean)
 if(r.person&&d.people)detail.unshift(d.people.find(m=>m.id===r.person)?.name||r.name||'Member')
 if((r.action||r.kind)==='Void'||r.kind==='Approve'||r.kind==='Reject'||r.kind==='Collection')detail.unshift('#'+(r.target+1))
 return row([label,...detail].join(' · '),r.amount?peso(r.amount):'')+
 (r.items||[]).map(i=>row(i.product+' × '+i.qty+' @ '+peso(i.price),peso(i.qty*i.price))).join('')+
 (r.discount?row(r.type==='Percent'?'Discount '+r.value/100+'%':'Discount',peso(-r.discount)):'')
}
function log(d){
 const state=resolve(d.rows)
 return d.rows.map((r,i)=>{
  if(r.kind==='Private'||(!owner()&&r.kind==='Void'&&d.rows[r.target]?.kind==='Private'))return ''
  const q=state.requests.get(i),canVoid=(owner()||r.uid===user.uid)&&!d.closed&&state.active.some(x=>x.index===i)&&!r.carry
  const status=state.voided.has(i)?' · Voided':q?' · '+(q.decision?q.decision.kind==='Approve'?'Approved':'Rejected':'Pending'):''
  return '<details class="record"><summary>#'+(i+1)+' · '+esc(r.action||r.kind)+status+' '+(r.amount?peso(r.amount):'')+'<br><small>'+esc(r.by)+' · '+date(r.time)+' · '+new Date(r.time).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'})+'</small></summary>'+describe(r,d)+(canVoid?btn('void-'+i,owner()?'Void entry':'Request void'):'')+'</details>'
 }).reverse().join('')||'<p>No entries yet.</p>'
}
async function reports(){
 const current=ref,list=await archived(current)
 if(current!==ref||!data)return
 const cycles=[data,...list]
 const decisions=(await getDocs(query(collection(current,'votes'),where('status','==','Approved')))).docs.map(x=>x.data()).sort((a,b)=>b.time-a.time)
 if(current!==ref||!data||!owner())return
 const audit=decisions.map(v=>({date:date(v.time),action:v.label,approved:v.yes.map(uid=>v.signers?.[uid]||v.next.names[uid]||uid)}))
 const compare=cycles.map(c=>{const t=totals(c.rows,0);return row('Cycle '+c.cycle+' · profit',peso(t.profit))}).join('')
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
 modal('Business reports','<details><summary>Compare cycles</summary>'+compare+'</details><details><summary>Approval history</summary>'+audit.map(v=>row(v.date+' · '+v.action,v.approved.join(', '))).join('')+'</details>'+['Cycle','Today','Month','Year','Lifetime'].map((p,i)=>'<details '+(i?'':'open')+'><summary>'+p+'</summary>'+report(p)+'</details>').join('')+
 data.people.map(m=>row(m.name+' · paid out',peso(m.history.reduce((a,h)=>a+h.paid+h.cut,0)))).join('')+btn('Export','Export ledger CSV')+btn('Count','Reconcile funds')+btn('Backup','Download private backup')+'<small>Includes member and financial details. Store securely for manual recovery.</small>')
 box.querySelector('[data-do=Backup]').onclick=()=>download('Seedly-backup.json',{business:current.id,cycles,audit})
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
 const item=(key,title)=>btn(key,icon(({Device:'Install',Reports:'Activity',Create:'Add',Approvals:'Stock'})[key]||key)+title)
 drawer.innerHTML='<img src="icon-512.png" alt="Seedly">'+(user?item('Own','Businesses')+item('Create','Add business')+item('Account','My profile')+(data?(owner()?item('Reports','Reports & export')+item('Approvals','Approvals'):item('Approvals','My requests'))+item('History','Cycles & savings')+item('Device','Offline access')+(owner()?item('Team','Manage members'):''):'')+item('Join','Join a business'):'')+item('Install','Install app')+item('Refresh','Refresh')+(user?item('Exit','Sign out'):'')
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
 if(a==='Device')return devicePanel()
 if(a==='Copy'&&pending())return download('Seedly-pending.json',{business:device.base.title,cycle:device.base.cycle,entries:device.pending})
 if(a==='Sync'){box.close();if(!navigator.onLine||!confirmed)throw Error('Reconnect to the business first.');conflict='';network();return sync()}
 if(a==='Disable'&&!pending()){persist(null);conflict='';network();box.close();return}
 if(a==='Forget'&&pending()){
  if(syncing||!navigator.onLine)throw Error('Wait for sync to finish while online.')
  const batch=device
  return modal('Discard local entries?','<p class="warning">Any unsynced entries will be lost. Download a copy first and compare against Activity.</p>'+tick('ok','I have reviewed these entries'),f=>{
   if(!f.ok||batch!==device||syncing)throw Error('Review the pending entries first.')
   persist(null);location.reload()
  },'Discard')
 }
 if((!navigator.onLine||pending())&&user&&!['Cycle','Stock','Activity','Sale','Expense','Produce','Add','Line','Remove','Install','Refresh','Exit'].includes(a))throw Error('Reconnect and sync pending entries first.')

 if(['Capital','Return','Close','Settings','Count','Reports','Team','NewMember','Invite','Revoke','approve','reject','assign','deny','unlink'].includes(action)&&(!data||!owner()))throw Error('Provider access only.')
 if(action==='space')return watch(spaces[Number(x)].id)
 if(action==='import')return importOld(Number(x))
 if(owner()){
  if(action==='edit'||action==='archive')return editMember(x,action==='archive')
  if(action==='invite')return invite(x)
  if(action==='codes')return codes(x)
  if(action==='revoke'){await deleteDoc(doc(db,'seedly14Codes',x));box.close();return}
  if(['accept','decline'].includes(action))return handleRequest(x,action==='accept')
  if(['yes','no'].includes(action))return decide(votes.find(v=>v.key===x),action==='yes')
 }
 if(action==='void')return requestVoid(Number(x))
 if(action==='collect')return collect(Number(x))
 switch(a){
 case 'Backup':case 'Line':case 'Remove':case 'Export':return
 case 'Recovery':return modal('Account recovery','<p>Recover the original Google account or use Forgot password for email sign-in. This keeps the same member ID and voting history.</p><p class="warning">For permanent access loss, stop changes and contact the Firebase project administrator. An existing provider cannot bypass the other votes.</p>')
 case 'NewMember':return editMember()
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
 case 'Exit':if(pending())throw Error('Sync pending entries before signing out.');if(device)persist(null);return signOut(auth)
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
