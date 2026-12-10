'use strict';
const specs=require('./report-specs.json');
const check=(x,code)=>{if(!x)throw Object.assign(new Error(code),{code});};
const fail=code=>check(false,code);
function decimal(v){
 const s=String(v);
 check(/^-?\d+(?:\.\d+)?$/.test(s),'BAD_NUMERIC');
 const [a,b='']=s.split('.');check(b.length<=12,'NUMERIC_SCALE');
 return BigInt(a+b.padEnd(12,'0'));
}
function number(v){
 const n=Number(v);
 check(Number.isFinite(n)&&Math.abs(n)<1e12,'NUMERIC_RANGE');
 check(decimal(v)===decimal(String(n)),'NUMERIC_PRECISION');
 return n;
}
function normalize(spec,result){
 check(result.rowCount===result.rows.length,'INCOMPLETE_SOURCE');
 check(result.fields?.length===spec.columns.length&&result.fields.every((f,i)=>f.name===spec.columns[i]),'SOURCE_COLUMNS');
 check(result.rows.length<=25000,'SOURCE_LIMIT');
 const keys=new Set();
 return result.rows.map(row=>{
  const out=spec.columns.map((k,i)=>{
   check(Object.hasOwn(row,k),'SOURCE_COLUMNS');
   const v=row[k];if(v==null||v==='')return null;
   if(spec.id===0&&i===1){check(typeof v==='boolean','BAD_ACTIVE');return v?'Active':'Inactive'}
   if(spec.numeric.includes(i))return number(v);
   if(v instanceof Date){check(Number.isFinite(v.getTime()),'BAD_DATE');return v.toISOString().slice(0,10)}
   check(typeof v==='string','BAD_TEXT');return v;
  });
  const key=JSON.stringify(spec.keys.map(i=>out[i]));
  check(!keys.has(key),'DUPLICATE_KEY');keys.add(key);return out;
 });
}
const sum=(rs,i)=>rs.reduce((a,r)=>a+decimal(r[i]??0),0n);
const key=r=>JSON.stringify(r.slice(0,2));
function group(rows,indices){const m=new Map();for(const r of rows){const k=key(r),v=m.get(k)||indices.map(()=>0n);indices.forEach((i,j)=>v[j]+=decimal(r[i]??0));m.set(k,v)}return m}
function reconcileGroups(detail,summary,di,si){
 const d=group(detail,di),s=group(summary,si);
 check(d.size===s.size,'GROUP_COUNT_MISMATCH');
 for(const [k,v] of s)check(d.has(k)&&v.every((x,i)=>x===d.get(k)[i]),'GROUP_TOTAL_MISMATCH');
}
function reconcile(data){
 const orders=data[710126],assign=data[710127],detail=data[710302],daily=data[710301];
 for(const r of orders){
  check([5,7,8,9,10,11].every(i=>Number.isSafeInteger(r[i])&&r[i]>=0),'STOCK_QUANTITY');
  check(r[5]===r[7]+r[8]&&r[7]===r[9]+r[10]+r[11],'STOCK_MISMATCH');
 }
 const byOrder=new Map();
 for(const r of assign){
  check([8,10,11,12].every(i=>Number.isSafeInteger(r[i])&&r[i]>=0),'ASSIGNMENT_QUANTITY');
  check(r[8]===r[10]+r[11]+r[12]&&decimal(r[13])===BigInt(r[12])*decimal(r[9]),'ASSIGNMENT_MISMATCH');
  byOrder.set(r[1],(byOrder.get(r[1])||0)+r[8]);
 }
 for(const r of orders){check((byOrder.get(r[0])||0)===r[7],'ORDER_ASSIGNMENT_MISMATCH');byOrder.delete(r[0])}
 check(byOrder.size===0,'ORPHAN_ASSIGNMENT');
 reconcileGroups(data[710201],data[710202],[5,6,7],[2,3,4]);
 reconcileGroups(detail,daily,[5,6],[2,3]);
 check(sum(daily,2)===sum(assign,8),'LEDGER_PIECES');
 check(sum(daily,3)===assign.reduce((a,r)=>a+BigInt(r[8])*decimal(r[9]),0n),'LEDGER_VALUE');
 for(const r of detail)check(decimal(r[6])===BigInt(r[5])*decimal(r[4]),'DETAIL_VALUE');
}
async function snapshot(client){
 const result={};
 await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
 try{
  await client.query("SET LOCAL statement_timeout='20s'");
  const clock=(await client.query("SELECT to_char(now() AT TIME ZONE 'Asia/Kolkata','YYYY-MM-DD HH24:MI:SS') stamp")).rows[0].stamp;
  const gap=(await client.query('SELECT count(*)::int n FROM diva_reliability.assignment_reconciliation')).rows[0].n;
  check(gap===0,'LEDGER_RECONCILIATION');
  for(const spec of specs){
   // Cast date columns to text to avoid host-timezone conversion by node-postgres.
   const q='SELECT '+spec.columns.map(k=>['month_start','latest_attendance_date'].includes(k)?k+'::text AS '+k:k).join(',')+' FROM ('+spec.sql+') report_rows';
   // The subquery already orders rows; explicit outer order is retained by PostgreSQL's sort plan.
   const res=await client.query(q);result[spec.id]=normalize(spec,res);
  }
  reconcile(result);await client.query('COMMIT');return {stamp:clock,data:result};
 }catch(e){await client.query('ROLLBACK').catch(()=>{});throw e}
}
module.exports={specs,normalize,reconcile,reconcileGroups,snapshot,decimal,check,fail};
