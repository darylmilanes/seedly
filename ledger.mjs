// Raw events never change. An approved request takes effect at decision time.
export function resolve(rows){
 const requests=new Map(),voided=new Set(),events=[]
 rows.forEach((r,index)=>{
  if(r.kind==='Void')voided.add(r.target)
  else if(r.kind==='Request')requests.set(index,{...r,index})
  else if(['Approve','Reject'].includes(r.kind)){
   const q=requests.get(r.target)
   if(!q||q.decision||q.uid===r.uid)return
   q.decision=r
   if(r.kind==='Approve'){
    if(q.action==='Void')voided.add(q.target)
    else events.push({...q,index,kind:q.action,time:r.time})
   }
  }else events.push({...r,index})
 })
 return {active:events.filter(r=>!voided.has(r.index)),voided,requests,pending:[...requests.values()].filter(r=>!r.decision)}
}
export function invoice(items,type='Fixed',value=0){
 if(!Array.isArray(items)||!items.length)throw Error('Add a product.')
 let subtotal=0
 for(const i of items){
  if(!i.product||!Number.isSafeInteger(i.price)||i.price<=0||!Number.isSafeInteger(i.qty)||i.qty<=0)throw Error('Enter unit prices and whole quantities.')
  subtotal+=i.price*i.qty
 }
 if(!Number.isSafeInteger(subtotal)||subtotal>9999999900)throw Error('Sale exceeds the transaction limit.')
 const discount=type==='Percent'?Math.round(subtotal*value/10000):value
 if(!Number.isSafeInteger(value)||value<0||discount>=subtotal)throw Error('Discount must be less than the subtotal.')
 return {subtotal,discount,amount:subtotal-discount}
}
export function totals(rows,goal){
 const {active,pending}=resolve(rows)
 const sum=k=>active.reduce((s,r)=>s+(r.kind===k?r.amount:0),0)
 const capital=sum('Capital'),cost=sum('Expense'),sales=sum('Sale'),returned=sum('Return')
 const debts=new Map(),stock=new Map(),withdrawn=[0,0],channels=new Map()
 for(const r of active){
  if(r.kind==='Withdrawal')withdrawn[r.slot]+=r.amount
  if(r.kind==='Sale'&&r.channel==='Credit')debts.set(r.index,{...r,left:r.amount})
  if(r.kind==='Collection'){
   const debt=debts.get(r.target)
   if(!debt||r.amount>debt.left)throw Error('Reverse the related collections first.')
   debt.left-=r.amount
  }
  if(['Sale','Collection'].includes(r.kind)&&r.channel!=='Credit'){
   const key=r.channel||r.note||'Other'
   channels.set(key,(channels.get(key)||0)+r.amount)
  }
  if(['Sale','Produce','Write-off'].includes(r.kind)){
   for(const i of r.kind==='Sale'&&r.items?r.items:[r]){
    if(i.product)stock.set(i.product,(stock.get(i.product)||0)+(r.kind==='Produce'?i.qty:-i.qty))
   }
  }
 }
 const credit=[...debts.values()].reduce((s,d)=>s+d.left,0)
 const profit=sales-cost,due=capital-returned,cash=due+profit-credit
 const saving=Math.min(goal,Math.max(0,Math.floor(profit/2)))
 const rest=Math.max(0,profit-2*saving)
 return {active,pending,capital,cost,sales,returned,profit,due,cash,saving,pay:[Math.ceil(rest/2),Math.floor(rest/2)],stock,credit,debts,withdrawn,channels}
}
export function check(rows,goal,r,balances=[0,0]){
 const t=totals(rows,goal)
 if(r.kind==='Close'){
  if(t.pending.length||t.credit)throw Error('Resolve approvals and collect outstanding credit first.')
  if(!t.stock.size||[...t.stock.values()].some(Boolean))throw Error('Sell or account for every unit first.')
  if(t.due&&t.cash&&!r.carry)throw Error('Return available capital or carry it forward.')
  if(r.carry&&t.cash<t.due)throw Error('Resolve the capital shortfall before carrying funds forward.')
  return
 }
 if(r.kind==='Request'||r.kind==='Void'){
  if((r.action==='Void'||r.kind==='Void')&&(!t.active.some(a=>a.index===r.target&&!a.carry)||t.pending.some(a=>a.action==='Void'&&a.target===r.target)))throw Error('This entry cannot be voided.')
  if(r.kind==='Request')return
 }
 if(['Approve','Reject'].includes(r.kind)){
  const q=t.pending.find(a=>a.index===r.target)
  if(!q||q.uid===r.uid)throw Error('A different account must review this request.')
 }
 if(r.kind==='Collection'&&r.amount<=0)throw Error('Enter a positive payment.')
 if(r.kind==='Sale'&&r.items){
  if(invoice(r.items,r.type,r.value).amount!==r.amount)throw Error('Review the sale total.')
 }
 if(['Sale','Collection'].includes(r.kind)&&r.channel&&!['Cash','Credit'].includes(r.channel)&&!r.reference?.trim())throw Error('Enter the digital receipt reference.')
 const next=totals([...rows,r],goal)
 if([...next.stock.values()].some(n=>n<0))throw Error('Insufficient stock. Check quantities or dependent sales.')
 if(next.cash<0||next.due<0)throw Error('Insufficient funds or excess capital return.')
 if(next.withdrawn.some((n,i)=>n>balances[i]))throw Error('Insufficient savings.')
}

// The last priced stock entry sets the current selling price. Sales keep their original prices.
export function priceBook(active){
 const prices=new Map()
 for(const r of active)if(r.kind==='Produce'&&Number.isSafeInteger(r.estimate)&&r.estimate>0)prices.set(r.product,r.estimate)
 return prices
}
export function nextProduct(products,used){
 const start=products.indexOf(used.at(-1))+1
 return [...products.slice(start),...products.slice(0,start)].find(p=>!used.includes(p))
}
export function soldOut(stock){
 return stock.size>0&&[...stock.values()].every(n=>n===0)
}
