const assert=require('node:assert/strict');
const {enrol,classification,key}=require('../lib/batches');
const {scopeBatch,summarize}=require('../daily-monitor');
assert.equal(classification([]),'regular');
assert.equal(classification([{batch_id:'1'}]),'alumni');
assert.equal(classification([],true),'alumni');
assert.equal(key('Batch-7'),key(' BATCH 7 '));
function adapter({existing=true,prior=[],studio='1',duplicate=false,legacyAlumni=false}={}){
 const state={inserted:null,updated:null,audited:false};
 const q=async(sql,p)=>{
  if(sql.includes('FROM diva_batches d JOIN studios'))return {rows:[{id:'2',studio_id:'1',name:'Batch 2',name_key:'batch2'}]};
  if(sql.includes('FROM beneficiaries WHERE id='))return {rows:existing?[{id:'41',studio_id:studio,code:'ABC',batch:prior.length?'Batch 1':null,category:legacyAlumni?'alumni':'regular',active:true}]:[]};
  if(sql.includes('pg_advisory_xact_lock'))return {rows:[]};
  if(sql.includes('lower(btrim(code))'))return {rowCount:duplicate?1:0,rows:[]};
  if(sql.includes('INSERT INTO beneficiaries'))return {rows:[{id:'42',studio_id:'1',code:'NEW',batch:'Batch 2',category:'regular',active:true}]};
  if(sql.includes('SELECT batch_id::text'))return {rows:prior};
  if(sql.includes('INSERT INTO diva_batch_enrolments')){state.inserted=p;return {rows:[]}}
  if(sql.includes('UPDATE beneficiaries SET batch')){state.updated=p;return {rows:[]}}
  if(sql.includes('INSERT INTO audit_log')){state.audited=true;return {rows:[]}}
  throw Error('Unexpected: '+sql);
 };return {q,state};
}
(async()=>{
 let t=adapter({prior:[{batch_id:'1',origin_batch_id:'1',category:'regular'}]});let r=await enrol(t.q,{id:'1'},{batch_id:'2',beneficiary_id:'41'});assert.equal(r.category,'alumni');assert.equal(r.origin_batch_id,'1');assert.deepEqual(t.state.updated,['Batch 2','alumni','41']);assert.ok(t.state.audited);
 t=adapter({existing:false});r=await enrol(t.q,{id:'1'},{batch_id:'2',code:'NEW',name:'New person'});assert.equal(r.category,'regular');assert.equal(r.origin_batch_id,'2');
 t=adapter({prior:[],legacyAlumni:true});r=await enrol(t.q,{id:'1'},{batch_id:'2',beneficiary_id:'41'});assert.equal(r.category,'alumni');assert.equal(r.origin_batch_id,null);
 t=adapter({studio:'9'});await assert.rejects(()=>enrol(t.q,{id:'1'},{batch_id:'2',beneficiary_id:'41'}),/from this studio/);
 t=adapter({duplicate:true});await assert.rejects(()=>enrol(t.q,{id:'1'},{batch_id:'2',code:'ABC',name:'Same person'}),/code exists/);
 t=adapter({prior:[{batch_id:'2',origin_batch_id:'1',category:'alumni'}]});await assert.rejects(()=>enrol(t.q,{id:'1'},{batch_id:'2',beneficiary_id:'41'}),/historical batch/);
 const scoped=scopeBatch({day:'2026-12-17',attendance:[{batch:'Batch 7',status:'present'},{batch:'Batch 8',status:'present'}],orders:[{received_date:'2026-12-17',received:100,workers:[{batch:'BATCH-7',beneficiary_id:'1',assigned:30,assigned_today:30,accepted:10,accepted_today:10,rate:2},{batch:'Batch 8',beneficiary_id:'2',assigned:40,accepted:0}]}]},'Batch 7');
 assert.equal(scoped.attendance.length,1);assert.equal(scoped.orders[0].received,30);assert.equal(summarize(scoped).assigned,30);assert.equal(summarize(scoped).stored,0);
 console.log('Batch enrollment, origin, studio isolation and filter checks passed');
})().catch(e=>{console.error(e);process.exit(1)});
