'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),crypto=require('node:crypto');
const {Client}=require('pg');
const uri='postgresql://diva_fixture:fixture-only@127.0.0.1:5432/diva_checkpoint1';
assert.equal(process.env.CHECKPOINT1_TEST_DB,uri,'Refuse anything except the dedicated local synthetic CI database');
process.env.DATABASE_URL=uri;
// Local PostgreSQL fixture uses plain TCP; production TLS code is not altered.
// The separate application regression suite tests verify-full configuration.
const config=require('../lib/db-config.js');
config.verifiedConnectionString=()=>uri;
const legacy=require('../api/index.js'),storage=require('../api/storage.js');
const read=p=>fs.readFileSync(path.join(__dirname,p),'utf8');
let checks=0;
function pass(label){checks++;console.log('CHECKPOINT1 PASS '+label)}
async function main(){
 const a=new Client({connectionString:uri}),b=new Client({connectionString:uri}),c=new Client({connectionString:uri});
 let server;
 await Promise.all([a.connect(),b.connect(),c.connect()]);
 try{
 await a.query(read('checkpoint1-fixture.sql'));
 await a.query('BEGIN;'+read('../db/checkpoint1-reliability.sql')+'COMMIT;');
 const pids=await Promise.all([a,b,c].map(x=>x.query('SELECT pg_backend_pid() pid')));
 assert.equal(new Set(pids.map(x=>x.rows[0].pid)).size,3);pass('three independent PostgreSQL sessions');
 await a.query('BEGIN');
 const claimA=(await a.query("SELECT * FROM diva_reliability.claim('elixir',1,120)")).rows[0];
 assert.ok(claimA);
 await b.query("SET statement_timeout='8s'");
 const pending=b.query("SELECT * FROM diva_reliability.claim('elixir',1,120)");
 let waiting=false;
 for(let i=0;i<50;i++){
  const r=await c.query('SELECT wait_event_type FROM pg_stat_activity WHERE pid=$1',[pids[1].rows[0].pid]);
  if(r.rows[0]?.wait_event_type==='Lock'){waiting=true;break}
  await new Promise(r=>setTimeout(r,40));
 }
 assert.ok(waiting,'competing session must actually wait on lock');
 const other=(await c.query("SELECT * FROM diva_reliability.claim('gifting',1,120)")).rows[0];
 assert.ok(other);pass('different destination can run while first is locked');
 await a.query('COMMIT');
 assert.equal((await pending).rowCount,0);pass('true simultaneous same-destination claim excludes duplicate worker');
 assert.equal((await c.query('SELECT diva_reliability.finish($1,$2,true) ok',[claimA.id,claimA.lease_token])).rows[0].ok,true);
 assert.equal((await c.query('SELECT diva_reliability.finish($1,$2,true) ok',[other.id,other.lease_token])).rows[0].ok,true);
 pass('both independently claimed jobs acknowledged');
 server=http.createServer(async(req,res)=>{
  try{
   let raw='';for await(const chunk of req)raw+=chunk;
   req.body=raw?JSON.parse(raw):{};req.query={};
   res.status=n=>{res.statusCode=n;return res};
   res.json=v=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(v));return res};
   await (req.url==='/storage'?storage:legacy)(req,res);
  }catch(e){res.statusCode=500;res.end(JSON.stringify({error:'Fixture handler error'}))}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+server.address().port;
 async function call(route,body,session){
  const response=await fetch(base+route,{method:'POST',headers:{'Content-Type':'application/json',...(session?{Cookie:session}:{})},body:JSON.stringify(body)});
  return {status:response.status,body:await response.json(),cookie:response.headers.get('set-cookie')?.split(';')[0]};
 }
 const expect=async(label,route,body,session,status=200)=>{
  const result=await call(route,body,session);
  assert.equal(result.status,status,label+': '+JSON.stringify(result.body));pass(label);return result;
 };
 await expect('unauthenticated access rejected','/api',{action:'me'},null,401);
 await expect('wrong password rejected','/api',{action:'login',username:'fixture_manager',password:'incorrect-fixture-password'},null,401);
 const manager=await expect('actual database-backed manager login','/api',{action:'login',username:'fixture_manager',password:'fixture-only-password-42'});
 assert.ok(manager.cookie);assert.equal(manager.body.user.role,'manager');assert.equal(manager.body.data.beneficiaries.length,1);
 assert.equal(manager.body.data.beneficiaries[0].studio_id,'1');pass('manager login data scoped to own studio');
 const owner=await expect('actual database-backed owner login','/api',{action:'login',username:'fixture_owner',password:'fixture-only-password-42'});
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const order={action:'assign_work',request_key:crypto.randomUUID(),studio_id:'1',work_date:today,provided:10,rate:'2.35',vendor_id:'1',product_id:'1',allocations:[{beneficiary_id:'1',pieces:7,rate:'2.35'}]};
 const first=await expect('manager receives and partially assigns order','/storage',order,manager.cookie);
 assert.equal(first.body.stored,3);
 await expect('identical order replay succeeds without duplicate','/storage',order,manager.cookie);
 await expect('changed order replay rejected','/storage',{...order,provided:11},manager.cookie,409);
 await expect('other studio order blocked','/storage',{...order,request_key:crypto.randomUUID(),studio_id:'2'},manager.cookie,403);
 await expect('owner cannot create operational work','/storage',{...order,request_key:crypto.randomUUID()},owner.cookie,403);
 const stock={action:'assign_stock',request_key:crypto.randomUUID(),order_id:first.body.order_id,beneficiary_id:'1',pieces:2,rate:'2.35'};
 const added=await expect('additional stock assignment','/storage',stock,manager.cookie);
 assert.equal(added.body.stored,1);
 await expect('stock over-allocation rejected','/storage',{...stock,request_key:crypto.randomUUID(),pieces:2},manager.cookie,409);
 const assignment=(await c.query('SELECT id FROM studio_work_assignments WHERE order_id=$1',[first.body.order_id])).rows[0].id;
 const complete={action:'complete_work',id:String(assignment),work_date:today,request_key:crypto.randomUUID(),accepted:1,rejected:0};
 const progress=await expect('actual API partial completion','/api',complete,manager.cookie);
 assert.equal(progress.body.remaining,8);
 await expect('identical completion replay','/api',complete,manager.cookie);
 await expect('changed completion replay rejected','/api',{...complete,accepted:2},manager.cookie,409);
 await expect('completion exceeding remaining rejected','/api',{...complete,request_key:crypto.randomUUID(),accepted:9},manager.cookie,400);
 const attendance={action:'attendance',work_date:today,entries:[{beneficiary_id:'1',status:'present'}]};
 await expect('attendance committed','/api',attendance,manager.cookie);
 await expect('duplicate attendance rejected','/api',attendance,manager.cookie,409);
 await expect('other studio attendance rejected','/api',{...attendance,entries:[{beneficiary_id:'2',status:'present'}]},manager.cookie,403);
 const legacyOrder={...order,request_key:crypto.randomUUID(),provided:3,allocations:[{beneficiary_id:'1',pieces:3,rate:'2.35'}]};
 await expect('legacy API assignment captured','/api',legacyOrder,manager.cookie);
 await expect('legacy exact request replay','/api',legacyOrder,manager.cookie);
 await expect('legacy changed request replay rejected','/api',{...legacyOrder,provided:4,allocations:[{beneficiary_id:'1',pieces:4,rate:'2.35'}]},manager.cookie,409);
 const state=(await c.query("SELECT (SELECT count(*)::int FROM studio_work_orders) orders,(SELECT sum(pieces)::int FROM studio_work_assignments) assigned,(SELECT sum(pieces)::int FROM diva_reliability.work_assignment_events) ledger_pieces,(SELECT sum(work_value)::text FROM diva_reliability.work_assignment_events) work_value,(SELECT count(*)::int FROM diva_reliability.assignment_reconciliation) mismatches,(SELECT count(*)::int FROM studio_work_progress) progress,(SELECT sum(income)::text FROM allocations) earned,(SELECT count(*)::int FROM attendance) attendance")).rows[0];
 assert.deepEqual({...state,work_value:Number(state.work_value),earned:Number(state.earned)},{orders:2,assigned:12,ledger_pieces:12,work_value:28.2,mismatches:0,progress:1,earned:2.35,attendance:1});pass('all HTTP operations reconcile exactly in PostgreSQL');
 await expect('manager denied system health','/api',{action:'system_health'},manager.cookie,403);
 const missing=await expect('owner health before reporting migration','/api',{action:'system_health'},owner.cookie);
 assert.equal(missing.body.installed,false);
 await c.query('BEGIN;'+read('../db/checkpoint2-publication.sql')+'COMMIT;');
 await c.query('BEGIN;'+read('../db/checkpoint3-recovery.sql')+'COMMIT;');
 const h=await expect('owner sees real reporting health','/api',{action:'system_health'},owner.cookie);
 assert.equal(h.body.installed,true);assert.equal(h.body.targets.length,2);assert.equal(h.body.enabled,false);assert.ok(!JSON.stringify(h.body).includes('fixture-only'));
 const audit=await expect('owner aggregate data audit','/api',{action:'report_audit'},owner.cookie);assert.equal(audit.body.passed,true);
 await expect('manager denied queue control','/api',{action:'report_queue',target:'elixir'},manager.cookie,403);
 await expect('owner invalid destination blocked','/api',{action:'report_queue',target:'other'},owner.cookie,400);
 const queued=await expect('owner can queue destination refresh','/api',{action:'report_queue',target:'elixir'},owner.cookie);assert.equal(queued.body.queued,true);
 await c.query("UPDATE diva_reliability.sync_jobs SET status='dead',attempts=8,last_error_code='GOOGLE_HTTP_429' WHERE target='elixir' AND status='queued'");
 const retry=await expect('owner retries definitively failed jobs','/api',{action:'report_retry',target:'elixir'},owner.cookie);assert.ok(retry.body.reset>0);
 await c.query("UPDATE diva_reliability.publication_state SET phase='uncertain',run_id=gen_random_uuid(),expected_digest='fixture-digest' WHERE target='gifting'");
 await expect('uncertain publication cannot be manually replayed','/api',{action:'report_retry',target:'gifting'},owner.cookie,409);
 await expect('uncertain publication cannot be queued','/api',{action:'report_queue',target:'gifting'},owner.cookie,409);
 const recoveryWorker=require('../lib/report-worker');
 const rec=(await c.query("UPDATE diva_reliability.publication_state SET verification_manifest=$1::jsonb WHERE target='gifting' RETURNING run_id",[JSON.stringify([{id:710301,last:4,width:5,count:1,hash:'a'.repeat(64)}])])).rows[0];
 await assert.rejects(recoveryWorker.recoverTarget(c,'gifting',{recover:async()=>{throw Error('readback mismatch')}}),/readback mismatch/);
 assert.equal((await c.query("SELECT phase FROM diva_reliability.publication_state WHERE target='gifting'")).rows[0].phase,'uncertain');pass('real database retains uncertainty after failed recovery readback');
 const recovered=await recoveryWorker.recoverTarget(c,'gifting',{recover:async(target,manifest)=>{assert.equal(target,'gifting');assert.equal(manifest[0].id,710301);return true}});
 assert.equal(recovered.status,'recovered');
 const stateAfter=(await c.query("SELECT phase,run_id,verification_manifest,last_verified_at FROM diva_reliability.publication_state WHERE target='gifting'")).rows[0];
 assert.equal(stateAfter.phase,'idle');assert.equal(stateAfter.run_id,null);assert.equal(stateAfter.verification_manifest,null);assert.ok(stateAfter.last_verified_at);
 assert.equal((await c.query("SELECT count(*)::int n FROM diva_reliability.sync_jobs WHERE transaction_key=$1 AND target='gifting'",['recovered-'+rec.run_id])).rows[0].n,1);
 pass('real database atomically recovers verified publication and queues fresh snapshot');

 const history=await c.query("SELECT count(*)::int n FROM audit_log WHERE action IN ('report_retry','report_queue')");assert.equal(history.rows[0].n,2);pass('manual reporting controls recorded in audit trail');
 await expect('manager logout','/api',{action:'logout'},manager.cookie);
 await expect('revoked session rejected','/api',{action:'me'},manager.cookie,401);
 console.log('CHECKPOINT1_DATABASE_HTTP_TOTAL '+checks+' passed (synthetic PostgreSQL, real HTTP; no production TLS or credentials)');
 }finally{
 if(server)await new Promise(r=>server.close(r));
 await Promise.allSettled([a.end(),b.end(),c.end()]);
 }
}
main().then(()=>process.exit(0),e=>{console.error(e);process.exit(1)});
