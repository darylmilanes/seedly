import {resolve} from './ledger.mjs'

export function checkReceipt(rows,r){
 const key=x=>String(x.reference||'').replace(/\s/g,'').toUpperCase()
 if(key(r)&&!['Cash','Credit'].includes(r.channel)&&resolve(rows).active.some(x=>x.channel===r.channel&&key(x)===key(r)))
  throw Error('Receipt already recorded for this channel in this cycle.')
}

export function progress(batch,live){
 if(batch.base.version!==live.version||batch.base.cycle!==live.cycle)return -1
 const n=live.rows.length-batch.base.rows.length
 if(n<0||n>batch.pending.length)return -1
 for(let i=0;i<n;i++){
  const a=live.rows[batch.base.rows.length+i],b=batch.pending[i]
  if(!sameEntry(a,b))return -1
 }
 return n
}

export async function replay(batch,transaction){
 for(let i=0;i<batch.pending.length;i++){
  await transaction((live,append)=>{
   const n=progress(batch,live)
   if(n<0||n<i)throw Error('Ledger changed. Compare pending entries with Activity before re-entering any missing items.')
   if(n===i){
    const r=batch.pending[i]
    checkReceipt(live.rows,r)
    append(r)
   }
  })
 }
}

function sameEntry(a,b){
 if(a===b)return true
 if(!a||!b||typeof a!=='object'||typeof b!=='object')return false
 return Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>Object.hasOwn(b,k)&&sameEntry(a[k],b[k]))
}
