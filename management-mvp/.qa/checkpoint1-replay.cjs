// Runs against the exact legacy assignment replay block in the application source.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const src=fs.readFileSync(path.join(__dirname,'../api/index.js'),'utf8');
const start=src.indexOf('const requestHash=hash(JSON.stringify({studio:');
const end=src.indexOf('const valid=await q(',start);
assert.ok(start>=0&&end>start&&end-start<1600);
const AsyncFunction=Object.getPrototypeOf(async function(){}).constructor;
const fn=new AsyncFunction('sid','d','received','orderRate','b','entries','reference','q','u','hash','check','fail',src.slice(start,end)+'return {requestHash};');
const base={sid:1,d:'2026-12-10',received:7,orderRate:'2.35',b:{vendor_id:'1',product_id:'2'},entries:[{bid:'11',pieces:3,rate:'2.35'},{bid:'12',pieces:4,rate:'2.35'}],u:{id:5}};
const invoke=(v,prev)=>fn(v.sid,v.d,v.received,v.orderRate,v.b,v.entries,'SYS-TEST',async()=>({rowCount:prev?1:0,rows:prev?[prev]:[]}),v.u,s=>crypto.createHash('sha256').update(s).digest('hex'),x=>{if(!x)throw new Error('403')},n=>{throw new Error(String(n))});
(async()=>{
 const first=await invoke(base,null);assert.match(first.requestHash,/^[a-f0-9]{64}$/);
 const prev={created_by:5,request_hash:first.requestHash};
 assert.equal((await invoke(base,prev)).replayed,true);
 assert.equal((await invoke({...base,entries:[...base.entries].reverse()},prev)).replayed,true);
 assert.equal((await invoke({...base,orderRate:'2.350',entries:base.entries.map(e=>({...e,rate:'2.350'}))},prev)).replayed,true);
 for(const [v,old,code] of [[{...base,received:8},prev,'409'],[{...base,orderRate:'3.00'},prev,'409'],[{...base,b:{...base.b,vendor_id:'3'}},prev,'409'],[base,{created_by:5,request_hash:null},'409'],[base,{...prev,created_by:6},'403']])await assert.rejects(invoke(v,old),new RegExp(code));
 console.log('9 replay regression scenarios passed');
})().catch(e=>{console.error(e);process.exitCode=1});
