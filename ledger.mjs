export function totals(rows,goal){
 const sum=k=>rows.reduce((s,r)=>s+(r.kind===k?r.amount:0),0)
 const capital=sum('Capital'),cost=sum('Expense'),sales=sum('Sale'),returned=sum('Return')
 const profit=sales-cost, due=capital-returned,cash=due+profit
 const saving=Math.min(goal,Math.max(0,Math.floor(profit/2)))
 const rest=Math.max(0,profit-2*saving)
 const stock=new Map()
 for(const r of rows)if(r.product)stock.set(r.product,(stock.get(r.product)||0)+(r.kind==='Produce'?r.qty:-r.qty))
 return {capital,cost,sales,returned,profit,due,cash,saving,pay:[Math.ceil(rest/2),Math.floor(rest/2)],stock}
}
export function check(rows,goal,r){
 const t=totals(rows,goal)
 if(r.kind==='Close'){
  if(!t.stock.size||[...t.stock.values()].some(Boolean))throw Error('Sell or account for every unit first.')
  if(t.due&&t.cash)throw Error('Return all available capital before closing.')
  return
 }
 if(['Sale','Write-off'].includes(r.kind)&&r.qty>(t.stock.get(r.product)||0))throw Error('Insufficient stock.')
 if(r.kind==='Expense'&&r.amount>t.cash)throw Error('Insufficient cash.')
 if(r.kind==='Return'&&r.amount>Math.min(t.cash,t.due))throw Error('Check available cash and outstanding capital.')
}
