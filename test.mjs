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
