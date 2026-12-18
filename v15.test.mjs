import assert from 'node:assert/strict'
import {checkReceipt,progress,replay} from './offline.mjs'
const sale={kind:'Sale',time:2,amount:300,channel:'GCash',reference:'ABC 123',uid:'one',items:[{product:'P',qty:1,price:300}]}
const batch={base:{cycle:1,version:'v',rows:[]},pending:[{kind:'Produce',qty:2,product:'P',time:1,uid:'one'},sale]}
const live=structuredClone(batch.base)
const tx=async fn=>fn(live,r=>live.rows.push(structuredClone(r)))
await assert.rejects(replay(batch,async fn=>{await tx(fn);throw Error('Disconnected')}))
assert.equal(progress(batch,live),1)
await replay(batch,tx)
await replay(batch,tx)
assert.equal(live.rows.length,2)
assert.throws(()=>checkReceipt(live.rows,{...sale,reference:'abc123'}))
checkReceipt(live.rows,{...sale,channel:'Maya'})
checkReceipt([...live.rows,{kind:'Void',target:1}],sale)
live.rows[1].items[0].qty=2
await assert.rejects(replay(batch,tx))
assert.equal(progress(batch,{...live,cycle:2,rows:[]}),-1)
assert.equal(progress(batch,{...live,version:'changed',rows:[]}),-1)
assert.equal(progress(batch,{...live,rows:[{kind:'Expense'}]}),-1)
console.log('Offline replay, retry, conflicts and receipt checks passed')
