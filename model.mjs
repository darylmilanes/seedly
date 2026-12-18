import {distribute,canClose,partners,providers,voters,savingsFor,validatePlan} from './sharing.mjs'
import {totals,resolve} from './ledger.mjs'
export const active=p=>p.filter(m=>!m.archived)
export const member=(id,name,uid='',provider=false,partner=true)=>({id,name,uid,provider,partner,archived:false,balance:0,target:null,weight:0,history:[]})
export function fresh(title,founder,plan){
 return {title,founder:founder.id,people:[founder],plan,rows:[],cycle:1,queued:null,legacy:[],goal:plan.goal}
}
function withdrawals(d,person){
 const {voided}=resolve(d.rows)
 return d.rows.flatMap((r,i)=>r.kind==='Withdrawal'&&r.person===person?
  [{cycle:d.cycle,time:r.time,amount:r.amount,note:r.note||'',voided:voided.has(i)}]:[])
}
export function pack(d,version){
 const hidden={}
 const rows=d.rows.map((r,i)=>{
  if(!['Capital','Return','Withdrawal','Count','Request','Reject','Approve'].includes(r.kind))return r
  hidden[i]=r
  return {kind:'Private',amount:0}
 })
 const roster=active(d.people)
 const shared={version,cycle:d.cycle,title:d.title,rows,
  users:roster.map(m=>m.uid).filter(Boolean),providers:voters(roster),
  names:Object.fromEntries(roster.filter(m=>m.uid).map(m=>[m.uid,m.name])),
  policy:{rate:totals(d.rows,0).capital?d.plan.rate:0,custom:d.plan.custom,
   weights:partners(roster).map(m=>({target:m.target??d.plan.goal,weight:m.weight}))}}
 const secret={people:d.people,founder:d.founder,plan:d.plan,queued:d.queued,hidden}
 const cards=roster.filter(m=>m.uid&&m.partner&&!m.provider).map(m=>({uid:m.uid,person:m.id,index:partners(roster).findIndex(p=>p.id===m.id),
  withdrawals:withdrawals(d,m.id),balance:savingsFor(m,d.rows),history:m.history,name:m.name}))
 return {shared,secret,cards}
}
export function unpack(shared,secret,card){
 if(secret){
  const rows=shared.rows.map((r,i)=>secret.hidden[i]||r)
  return {...shared,...secret,rows,goal:secret.plan.goal}
 }
 return {...shared,card,goal:0}
}
export function personal(d){
 const partners=d.policy.weights.map((p,i)=>({...p,id:String(i),partner:true}))
 const pool=[...partners,{id:'source',provider:true}]
 const projected=distribute(d.policy,pool,[...d.rows,{kind:'Capital',person:'source',amount:1}])
 return projected.team[d.card.index]
}
export function entryChange(d,r){
 const next={...d,rows:[...d.rows,r]}
 if(r.kind==='Void'&&!resolve(d.rows).active.some(a=>a.index===r.target&&!a.carry))throw Error('This entry is no longer reversible.')
 const t=distribute(next.plan,next.people,next.rows)
 if(t.cash<0||t.due<0)throw Error('Insufficient funds or excess return.')
 if([...t.stock.values()].some(n=>n<0))throw Error('Insufficient stock.')
 for(const p of d.people)if(savingsFor(p,next.rows)<0)throw Error('Insufficient savings.')
 return next
}
export function settle(d,carry,time,actor){
 const t=canClose(d,carry)
 const next=d.queued||d
 const people=next.people.map(m=>{
  const old=d.people.find(p=>p.id===m.id)
  if(!old||old.archived)return m
  const p=t.team.find(p=>p.id===m.id),a=t.accounts.find(a=>a.id===m.id)
  const balance=savingsFor(old,d.rows)+(p?.saved||0)
  if((!m.partner||m.archived)&&balance)throw Error('Keep '+m.name+' active until savings are released.')
  if((!m.provider||m.archived)&&a?.owed&&carry)throw Error('Return '+m.name+'’s capital first.')
  const receipt={cycle:d.cycle,withdrawals:withdrawals(d,m.id),closed:time,paid:p?.paid||0,saved:p?.saved||0,cut:a?.cut||0,contributed:a?.contributed||0,returned:a?.returned||0,loss:carry?0:a?.owed||0}
  return {...m,balance,history:[...old.history,receipt]}
 })
 validatePlan(next.plan,people)
 const rows=carry?t.accounts.filter(a=>a.owed).map(a=>({kind:'Capital',person:a.id,carry:true,amount:a.owed,note:'Carried forward',time,...actor})):[]
 return {title:d.title,founder:d.founder,queued:null,plan:next.plan,people,rows,cycle:d.cycle+1}
}
export function changeMember(d,proposed){
 const old=d.people.find(m=>m.id===proposed.id)
 const t=distribute(d.plan,d.people,d.rows)
 if(old&&(!proposed.provider||proposed.archived)&&t.accounts.find(a=>a.id===old.id)?.owed)throw Error('Return outstanding capital before removal.')
 if(old&&(!proposed.partner||proposed.archived)&&savingsFor(old,d.rows)>0)throw Error('Release the savings balance before removal.')
 if(proposed.id===d.founder&&(!proposed.provider||proposed.archived))throw Error('The founder must remain a provider.')
 const change=people=>people.some(p=>p.id===proposed.id)?people.map(p=>p.id===proposed.id?proposed:p):[...people,proposed]
 const current=d.queued||d
 const people=change(current.people)
 const plan={...current.plan}
 if(plan.custom&&partners(people).reduce((a,p)=>a+p.weight,0)!==10000)throw Error('Select equal sharing before changing partner membership, then set new percentages.')
 validatePlan(plan,people)
 const started=d.rows.some(r=>!['Capital','Return','Count'].includes(r.kind))
 if(started&&(old?.partner||proposed.partner||old?.provider)){
  return {...d,queued:{people,plan}}
 }
 const live=change(d.people)
 validatePlan(d.plan,live)
 return {...d,people:live,queued:d.queued?{people,plan}:null}
}
export function link(d,id,uid){
 const m=active(d.people).find(m=>m.id===id)
 if(!m||m.uid||!uid||d.people.some(p=>p.uid===uid))throw Error('Check the unlinked member and account.')
 const assign=people=>people.map(p=>p.id===id?{...p,uid}:p)
 return {...d,people:assign(d.people),queued:d.queued?{...d.queued,people:assign(d.queued.people)}:null}
}
