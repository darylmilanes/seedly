import assert from 'node:assert/strict'
import {totals,check} from './ledger.mjs'
const rows=[{kind:'Capital',amount:100000},{kind:'Expense',amount:80000},{kind:'Produce',product:'A',qty:10}]
const close={kind:'Close'}
assert.throws(()=>check(rows,10000,close))
assert.throws(()=>check(rows,10000,{kind:'Sale',product:'A',qty:11}))
rows.push({kind:'Sale',product:'A',qty:10,amount:150000})
assert.throws(()=>check(rows,10000,close))
rows.push({kind:'Return',amount:100000})
check(rows,10000,close)
assert.deepEqual(totals(rows,10000).pay,[25000,25000])
for(const profit of [0,1,15000,20000,20001,80000]){
 rows[3].amount=80000+profit
 const t=totals(rows,10000)
 assert.equal(t.saving,Math.min(10000,Math.floor(profit/2)))
 assert.equal(t.pay[0]+t.pay[1]+2*t.saving,t.cash)
}
rows[3].amount=60000
rows[4].amount=80000
check(rows,10000,close)
assert.equal(totals(rows,10000).due,20000)

import {invoice,resolve} from './ledger.mjs'
const items=[{product:'A',price:1000,qty:2},{product:'B',price:2500,qty:3}]
const bill=invoice(items,'Percent',1250)
assert.deepEqual(bill,{subtotal:9500,discount:1188,amount:8312})
assert.equal(invoice(items,'Fixed',500).amount,9000)
assert.throws(()=>invoice(items,'Percent',10000))
const stock=[{kind:'Produce',product:'A',qty:2},{kind:'Produce',product:'B',qty:3}]
const ticket={kind:'Sale',channel:'GCash',items,type:'Percent',value:1250,...bill}
assert.throws(()=>check(stock,0,ticket),/reference/)
ticket.reference='123'
check(stock,0,ticket)
assert.throws(()=>check(stock,0,{...ticket,items:[items[0],items[0]],...invoice([items[0],items[0]],'Percent',1250)}),/stock/)
const sales=[...stock,ticket]
const voided={kind:'Void',target:2,uid:'provider'}
check(sales,0,voided)
assert.equal(totals([...sales,voided],0).sales,0)
const pending=[...sales,{kind:'Request',action:'Void',uid:'partner',target:2}]
const approve={kind:'Approve',target:3,uid:'provider'}
assert.equal(totals(pending,0).sales,8312)
assert.throws(()=>check(pending,0,close))
assert.throws(()=>check(pending,0,{...approve,uid:'partner'}))
check(pending,0,approve)
assert.equal(totals([...pending,approve],0).stock.get('B'),3)
assert.equal(totals([...pending,{...approve,kind:'Reject'}],0).sales,8312)
assert.throws(()=>check([...pending,approve],0,approve))
const debts=[...stock,{...ticket,channel:'Credit'}]
assert.equal(totals(debts,0).cash,0)
assert.throws(()=>check(debts,0,close))
debts.push({kind:'Collection',channel:'Cash',amount:3000,target:2})
assert.equal(totals(debts,0).credit,5312)
assert.throws(()=>check(debts,0,voided))
assert.throws(()=>check(debts,0,{kind:'Collection',amount:6000,target:2}))
const withdrawal={kind:'Withdrawal',slot:1,amount:50}
assert.throws(()=>check([],0,withdrawal,[100,0]))
check([],0,withdrawal,[0,50])
assert.equal(totals([withdrawal],0).withdrawn[1],50)
assert.equal(totals([...stock,{kind:'Write-off',qty:1,product:'A'}],0).stock.get('A'),1)
check([{kind:'Capital',amount:5000},...sales],0,{...close,carry:true})
console.log('Ledger tests passed')

import {priceBook,nextProduct,soldOut} from './ledger.mjs'
const initial=[{kind:'Produce',product:'Cake',qty:5,estimate:1000},{kind:'Produce',product:'Pie',qty:1}]
const prices=priceBook(initial)
assert.equal(prices.get('Cake'),1000)
assert(!prices.has('Pie'))
const priced=[...initial,{kind:'Produce',product:'Pie',qty:0,estimate:500}]
assert.equal(totals(priced,0).stock.get('Pie'),1)
assert.equal(priceBook(priced).get('Pie'),500)
const order=['A','B','C']
assert.equal(nextProduct(order,[]),'A')
assert.equal(nextProduct(order,['A']),'B')
assert.equal(nextProduct(order,['C']),'A')
assert.equal(nextProduct(order,['B','A']),'C')
assert.equal(nextProduct(order,order),undefined)
assert(!soldOut(new Map()))
assert(!soldOut(totals(priced,0).stock))
const ticketItems=[{product:'Cake',qty:5,price:1000},{product:'Pie',qty:1,price:500}]
const lastSale={kind:'Sale',items:ticketItems,...invoice(ticketItems)}
assert.equal(lastSale.amount,5500)
assert(soldOut(totals([...priced,lastSale],0).stock))
assert(!soldOut(totals([...priced,lastSale,{kind:'Void',target:3}],0).stock))
console.log('Pricing, product sequence and sell-out tests passed')
