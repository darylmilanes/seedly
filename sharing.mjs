import {totals,resolve,soldOut} from './ledger.mjs'

// Largest remainders, with a stable member-order tie break. All amounts are centavos.
export function allocate(amount,weights){
 if(![amount,...weights].every(n=>Number.isSafeInteger(n)&&n>=0))throw Error('Invalid allocation.')
 const denominator=weights.reduce((s,w)=>s+BigInt(w),0n)
 if(!denominator){
  if(amount)throw Error('No eligible recipient for this amount.')
  return weights.map(()=>0)
 }
 const values=weights.map(w=>BigInt(w)*BigInt(amount))
 const shares=values.map(v=>Number(v/denominator))
 const rest=amount-shares.reduce((a,b)=>a+b,0)
 const order=values.map((v,i)=>({i,rem:v%denominator})).sort((a,b)=>Number(b.rem-a.rem))
 for(const {i} of order.slice(0,rest))shares[i]++
 return shares
}
export const providers=people=>people.filter(m=>m.provider&&!m.archived)
export const partners=people=>people.filter(m=>m.partner&&!m.archived)
export const voters=people=>providers(people).map(m=>m.uid).filter(Boolean)
export function validatePlan(plan,people,final=false){
 const team=partners(people)
 if(!voters(people).length)throw Error('Keep at least one connected provider.')
 const accounts=people.filter(m=>m.uid&&!m.archived).map(m=>m.uid)
 if(new Set(accounts).size!==accounts.length)throw Error('Use one record per account. Select both roles if necessary.')
 if(final&&!team.length)throw Error('Add at least one eligible partner before settlement.')
 if(!Number.isInteger(plan.rate)||plan.rate<0||plan.rate>10000)throw Error('Enter a percentage from 0 to 100.')
 if(plan.custom&&team.reduce((s,m)=>s+m.weight,0)!==10000)throw Error('Partner shares must total 100%.')
}
export function capital(people,rows){
 const accounts=providers(people).map(m=>({...m,contributed:0,returned:0,owed:0}))
 for(const r of resolve(rows).active){
  if(!['Capital','Return'].includes(r.kind))continue
  const a=accounts.find(p=>p.id===r.person)
  if(!a)throw Error('Keep contributors active through settlement.')
  if(r.kind==='Capital')a.contributed+=r.amount
  else a.returned+=r.amount
  a.owed=a.contributed-a.returned
  if(a.owed<0)throw Error('Return exceeds this provider’s outstanding capital.')
 }
 return accounts
}
export function distribute(plan,people,rows){
 const t=totals(rows,0)
 const accounts=capital(people,rows)
 const contributed=accounts.map(a=>a.contributed)
 const share=allocate(t.capital?10000:0,contributed)
 const profit=Math.max(0,t.profit)
 const requested=Number((BigInt(profit)*BigInt(plan.rate)+5000n)/10000n)
 const pool=t.capital?Math.min(profit,requested):0
 const cuts=allocate(pool,contributed)
 const team=partners(people)
 const targets=team.map(m=>m.target??plan.goal)
 const savings=allocate(Math.min(profit-pool,targets.reduce((a,b)=>a+b,0)),targets)
 const available=profit-pool-savings.reduce((a,b)=>a+b,0)
 const cash=team.length?allocate(available,team.map(m=>plan.custom?m.weight:1)):[]
 return {...t,pool,requested,accounts:accounts.map((a,i)=>({...a,share:share[i],cut:cuts[i]})),
  team:team.map((m,i)=>({...m,saved:savings[i],paid:cash[i]}))}
}
export function canClose(d,carry){
 validatePlan(d.plan,d.people,true)
 const t=distribute(d.plan,d.people,d.rows)
 if(!soldOut(t.stock)||t.pending.length||t.credit)throw Error('Clear inventory, credit and outstanding requests.')
 if(t.due&&t.cash&&!carry)throw Error('Return available capital or select carryover.')
 if(carry&&t.due>t.cash)throw Error('Resolve the shortfall before carrying capital.')
 if(d.plan.rate&&!t.capital)throw Error('Record the cycle’s provider contributions first.')
 return t
}
export function savingsFor(person,rows){
 return person.balance-resolve(rows).active.filter(r=>r.kind==='Withdrawal'&&r.person===person.id).reduce((v,r)=>v+r.amount,0)
}
export function review(required,yes,actor,accept){
 if(!required.includes(actor)||yes.includes(actor))throw Error('Only an outstanding provider may vote.')
 const votes=accept?[...yes,actor]:yes
 return {yes:votes,status:!accept?'Rejected':required.every(id=>votes.includes(id))?'Approved':'Pending'}
}
