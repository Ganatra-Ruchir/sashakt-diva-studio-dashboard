'use strict';
const assert=require('node:assert/strict');
const data=require('../lib/report-data'),sheets=require('../lib/report-sheets'),google=require('../lib/report-google'),mail=require('../lib/report-email'),worker=require('../lib/report-worker');
let tests=0;const t=(name,fn)=>{fn();tests++;console.log('REPORT PASS '+name)};
const stamp='2026-12-10 20:05:00';
function fixture(){
 const d=Object.fromEntries(data.specs.map(s=>[s.id,[]]));
 d[710126]=[['1','2026-12-10','Studio A','Vendor','Product',10,2.35,7,3,2,0,5,'2026-12-10 10:00:00']];
 d[710127]=[['1','1','Studio A','FIX','Fixture person','B1','regular','partner',7,2.35,2,0,5,11.75,4.7,null]];
 d[710201]=[['2026-12-10','Studio A','Vendor','Product',2.35,2,0,4.7,1]];
 d[710202]=[['2026-12-10','Studio A',2,0,4.7,1]];
 d[710301]=[['2026-12-10','Studio A',7,16.45,1]];
 d[710302]=[['2026-12-10','Studio A','Vendor','Product',2.35,3,7.05,1],['2026-12-10','Studio A','Vendor','Product B',2.35,4,9.4,1]];
 d[0]=[['Studio A','Active'],['Studio B','Active']];
 return {stamp,data:d}
}
function metadata(target){
 const ss=sheets.choose(target);
 return {spreadsheetId:sheets.books[target],sheets:ss.map((s,i)=>({properties:{sheetId:s.id,title:s.title,index:i,hidden:target==='gifting'&&s.id!==710301,gridProperties:{rowCount:10,columnCount:sheets.width(s)}}}))};
}
const val=v=>v==null?{}:{userEnteredValue:typeof v==='number'?{numberValue:v}:typeof v==='object'?v:{stringValue:v}};
function before(target){
 const m=metadata(target);
 return {...m,sheets:m.sheets.map(x=>({...x,data:[{startRow:0,startColumn:0,rowData:[{values:[val('Old stamp')]},{values:[val('Original note')]},{values:sheets.headers[x.properties.sheetId].split('|').map(val)},...Array.from({length:3},(_,i)=>({values:Array.from({length:x.properties.gridProperties.columnCount},(_,j)=>x.properties.sheetId===0?(j===0?val('Old studio '+i):j===1?val('Active'):val(sheets.formulas(i+4,10)[j-2])):val('old value'))}))]}]}))};
}
function apply(g,plan){
 const out=structuredClone(g);
 for(const r of plan.requests){
  if(r.appendDimension){const s=out.sheets.find(x=>x.properties.sheetId===r.appendDimension.sheetId);s.properties.gridProperties.rowCount+=r.appendDimension.length;}
  if(r.setBasicFilter){const f=r.setBasicFilter.filter;out.sheets.find(x=>x.properties.sheetId===f.range.sheetId).basicFilter=f;}
  if(r.updateCells){
   const u=r.updateCells,s=out.sheets.find(x=>x.properties.sheetId===(u.range||u.start).sheetId),rows=s.data[0].rowData,start=u.range?u.range.startRowIndex:u.start.rowIndex,col=u.range?u.range.startColumnIndex:u.start.columnIndex;
   assert.equal(u.fields,'userEnteredValue');
   for(const [i,row] of u.rows.entries()){rows[start+i]||={values:[]};for(const [j,c] of row.values.entries())rows[start+i].values[col+j]=c;}
  }
 }
 return out;
}
t('exact finance and stock reconciliation',()=>data.reconcile(fixture().data));
t('mismatch blocks publication',()=>{const x=fixture();x.data[710127][0][13]=11.76;assert.throws(()=>data.reconcile(x.data),/ASSIGNMENT_MISMATCH/)});
t('per-order discrepancy blocked',()=>{const x=fixture();x.data[710127][0][1]='other';assert.throws(()=>data.reconcile(x.data),/ORDER_ASSIGNMENT_MISMATCH/)});
t('different group totals blocked',()=>{const x=fixture();x.data[710302][0][6]=9;assert.throws(()=>data.reconcile(x.data),/GROUP_TOTAL_MISMATCH/)});
t('numeric normalization and missing amounts',()=>{const s=data.specs.find(s=>s.id===710301);const row={work_date:'2026-12-10',studio:'Studio A',assigned:'7',income:null,women:'1'};assert.deepEqual(data.normalize(s,{rows:[row],rowCount:1,fields:s.columns.map(name=>({name}))}),[['2026-12-10','Studio A',7,null,1]])});
t('duplicate natural key blocked',()=>{const s=data.specs.find(s=>s.id===710301),r={work_date:'2026-12-10',studio:'A',assigned:'7',income:'16.45',women:'1'};assert.throws(()=>data.normalize(s,{rows:[r,r],rowCount:2,fields:s.columns.map(name=>({name}))}),/DUPLICATE_KEY/)});
t('precision loss blocked',()=>{const s=data.specs.find(s=>s.id===710301),r={work_date:'2026-12-10',studio:'A',assigned:'1000000000001',income:'16.45',women:'1'};assert.throws(()=>data.normalize(s,{rows:[r],rowCount:1,fields:s.columns.map(name=>({name}))}),/NUMERIC_RANGE/)});
for(const target of ['elixir','gifting']){
 t(target+' atomic plan + stale rows + full readback',()=>{const g=before(target),p=sheets.makePlan(target,fixture(),metadata(target),g),after=apply(g,p);assert.equal(p.expected.length,target==='elixir'?13:3);assert.ok(sheets.verifyPlan(p,after));assert.ok(p.requests.filter(r=>r.updateCells).every(r=>r.updateCells.fields==='userEnteredValue'));assert.ok(p.expected.every(x=>x.last>=6));});
 t(target+' readback mismatch detected',()=>{const g=before(target),p=sheets.makePlan(target,fixture(),metadata(target),g),after=apply(g,p);const x=after.sheets.find(s=>s.properties.sheetId!==0);x.data[0].rowData[3].values[0]=val('corrupt');assert.throws(()=>sheets.verifyPlan(p,after),/READBACK_MISMATCH/)});
 t(target+' incorrect header rejected',()=>{const g=before(target);g.sheets[0].data[0].rowData[2].values[0]=val('wrong header');assert.throws(()=>sheets.makePlan(target,fixture(),metadata(target),g),/HEADER_MISMATCH/)});
}
t('tracker visibility preserved',()=>{const m=metadata('gifting');m.sheets.find(s=>s.properties.sheetId===0).properties.hidden=false;assert.throws(()=>sheets.makePlan('gifting',fixture(),m,before('gifting')),/TRACKER_VISIBILITY/)});
t('unexpected formula protected',()=>{const g=before('elixir');g.sheets[0].data[0].rowData[3].values[0]=val({formulaValue:'=1+1'});assert.throws(()=>sheets.makePlan('elixir',fixture(),metadata('elixir'),g),/UNEXPECTED_FORMULA/)});
t('formula injection avoided',()=>{const f=fixture();f.data[710301][0][1]='=1+1';const p=sheets.makePlan('gifting',f,metadata('gifting'),before('gifting'));assert.equal(p.expected.find(x=>x.id===710301).rows[0][1].stringValue,'=1+1')});
t('row growth and summary formulas extend',()=>{const f=fixture();f.data[710301]=Array.from({length:12},(_,i)=>['2026-12-'+String(i+1).padStart(2,'0'),'Studio A',1,1,1]);const p=sheets.makePlan('gifting',f,metadata('gifting'),before('gifting'));assert.ok(p.requests.some(r=>r.appendDimension?.sheetId===710301));assert.match(p.expected.find(x=>x.id===0).rows[0][2].formulaValue,/\$B\$15/)});
t('email exact date, studio distinct women, no rejection column',()=>{const r=mail.render(fixture(),'2026-12-10');assert.match(r.html,/Women assigned work: 1/);assert.doesNotMatch(r.html,/rejected/i);assert.match(r.html,/No work assigned that day/);assert.match(r.html,/not confirmed earnings or cash paid/);assert.match(r.html,/₹16.45/);assert.equal((r.html.match(/<th /g)||[]).length,4);assert.ok(r.text.includes('Studio B'));assert.equal(r.subject,'[TEST] Diva Daily Work & Income | 2026-12-10')});
t('email escapes user-supplied vendor labels',()=>{const f=fixture();f.data[710302][0][2]='<script>';assert.doesNotMatch(mail.render(f,'2026-12-10').html,/<script>/)});
t('MIME includes plain text and HTML',()=>{const r=mail.render(fixture(),'2026-12-10');const raw=Buffer.from(mail.mime(r),'base64url').toString();assert.match(raw,/multipart\/alternative/);assert.match(raw,/Content-Type: text\/plain/);assert.match(raw,/Content-Type: text\/html/);assert.match(raw,/To: ruchir.ganatra@elixirindia.org/)});
for(const target of ['elixir','gifting']){
 t(target+' recovery manifest contains no names or raw amounts',()=>{const f={...fixture(),publicationId:'test-unique-run'},g=before(target),p=sheets.makePlan(target,f,metadata(target),g),m=sheets.recoveryManifest(p);assert.equal(m.length,target==='elixir'?13:3);assert.ok(m.every(x=>/^[0-9a-f]{64}$/.test(x.hash)));assert.doesNotMatch(JSON.stringify(m),/Fixture person|Studio A|16\.45|Vendor/);assert.equal(sheets.verifyRecovery(target,m,apply(g,p)),true);});
 t(target+' old snapshot cannot satisfy new publication marker',()=>{const g=before(target),p=sheets.makePlan(target,{...fixture(),publicationId:'new-run'},metadata(target),g),prior=sheets.makePlan(target,{...fixture(),publicationId:'old-run'},metadata(target),g);assert.throws(()=>sheets.verifyRecovery(target,sheets.recoveryManifest(p),apply(g,prior)),/RECOVERY_HASH_MISMATCH/)});
 t(target+' recovery refuses stale rows outside new snapshot',()=>{const g=before(target),p=sheets.makePlan(target,{...fixture(),publicationId:'run'},metadata(target),g),after=apply(g,p);const sh=after.sheets.find(s=>s.properties.sheetId!==0);sh.data[0].rowData[8]={values:[val('unexpected')]};assert.throws(()=>sheets.verifyRecovery(target,sheets.recoveryManifest(p),after),/RECOVERY_STALE_ROWS/)});
}
t('only definitive API rejection considered safe',()=>{assert.equal(worker.definitelyRejected({code:'GOOGLE_HTTP_429'}),true);assert.equal(worker.definitelyRejected({code:'GOOGLE_TRANSPORT'}),false);assert.equal(worker.definitelyRejected({code:'GOOGLE_HTTP_500'}),false)});
(async()=>{
 let sentCalls=0;
 const existing=await mail.findSent('2026-12-10',async(_base,path)=>path==='messages'?{messages:[{id:'old'}]}:{labelIds:['SENT'],payload:{headers:[{name:'Subject',value:mail.subject('2026-12-10')},{name:'To',value:'ruchir.ganatra@elixirindia.org'}]}});
 assert.equal(existing,'old');tests++;console.log('REPORT PASS exact sent message deduplication');
 let guard='idle',finalized=false;
 const db={query:async(sql,args)=>{
  if(sql.startsWith('SELECT * FROM'))return {rows:[{phase:guard}]};
  if(sql.includes("SET phase='publishing'")){guard='publishing';return {rowCount:1}}
  if(sql.includes('SET phase=$3')){guard=args[2];return {rowCount:1}}
  if(sql.includes("SET phase='idle'")){guard='idle';return {rowCount:1}}
  if(sql.includes('diva_reliability.finish')){finalized=true;return {rows:[{ok:true}]}}
  return {rowCount:1,rows:[]}
 }};
 const deps={prepare:async()=>({requests:[],expected:[]}),digest:()=> 'digest',publish:async()=>{sentCalls++;throw Object.assign(new Error('timeout'),{code:'GOOGLE_TRANSPORT'})},verify:async()=>true};
 await assert.rejects(worker.publishTarget(db,'elixir',fixture(),[],deps),/timeout/);
 assert.equal(guard,'uncertain');assert.equal(finalized,false);
 await assert.rejects(worker.publishTarget(db,'elixir',fixture(),[],deps),/PUBLICATION_UNCERTAIN/);
 assert.equal(sentCalls,1);tests++;console.log('REPORT PASS uncertain write blocks repeat');
 guard='idle';deps.publish=async()=>{sentCalls++;};deps.verify=async()=>{throw Object.assign(new Error('mismatch'),{code:'READBACK_MISMATCH'})};
 await assert.rejects(worker.publishTarget(db,'elixir',fixture(),[],deps),/mismatch/);assert.equal(guard,'uncertain');tests++;console.log('REPORT PASS readback failure quarantines committed write');
 guard='idle';deps.verify=async()=>true;const result=await worker.publishTarget(db,'elixir',fixture(),[{id:1,lease_token:'fixture'}],deps);
 assert.equal(result.status,'verified');assert.equal(guard,'idle');assert.equal(finalized,true);tests++;console.log('REPORT PASS successful readback acknowledges jobs');
 let recoveryWrites=0,recoveryReads=0;
 const recoveryDb={query:async(sql,args)=>{
  if(sql.startsWith('SELECT phase,run_id'))return {rows:[{phase:'uncertain',run_id:'run-fixture',verification_manifest:[{id:710121}]}]};
  if(sql.startsWith('UPDATE diva_reliability.publication_state')){recoveryWrites++;return {rowCount:1}}
  if(sql.startsWith('INSERT INTO diva_reliability.sync_jobs'))return {rowCount:1};
  return {rowCount:1,rows:[]};
 }};
 await assert.rejects(worker.recoverTarget(recoveryDb,'elixir',{recover:async()=>{recoveryReads++;throw Error('hash mismatch')}}),/hash mismatch/);
 assert.equal(recoveryWrites,0);tests++;console.log('REPORT PASS mismatched readback leaves uncertain guard untouched');
 const recovered=await worker.recoverTarget(recoveryDb,'elixir',{recover:async()=>{recoveryReads++;return true}});
 assert.equal(recovered.status,'recovered');assert.equal(recovered.action,'readback_only');assert.equal(recoveryWrites,1);assert.equal(recoveryReads,2);tests++;console.log('REPORT PASS successful uncertain recovery uses readback only');
 console.log('REPORT_TOTAL '+tests+' passed; mocked Google and worker database adapters, no live writes');
})().catch(e=>{console.error(e);process.exitCode=1});
