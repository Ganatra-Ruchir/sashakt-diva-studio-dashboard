'use strict';
const crypto=require('node:crypto');
const {Client}=require('pg');
const {verifiedConnectionString}=require('./db-config');
const data=require('./report-data'),google=require('./report-google'),mail=require('./report-email');
const targets=['elixir','gifting'];
const errorCode=e=>typeof e?.code==='string'&&/^[A-Z0-9_]{1,48}$/.test(e.code)?e.code:'REPORT_FAILED';
const definitelyRejected=e=>/^GOOGLE_HTTP_(400|401|403|404|409|429)$/.test(errorCode(e));
async function finish(db,jobs,success,code){
 for(const j of jobs){
  const r=await db.query('SELECT diva_reliability.finish($1,$2,$3,$4) ok',[j.id,j.lease_token,success,code||null]);
  data.check(r.rows[0].ok,'LEASE_LOST');
 }
}
async function publishTarget(db,target,snap,jobs,deps){
 const state=(await db.query('SELECT * FROM diva_reliability.publication_state WHERE target=$1',[target])).rows[0];
 data.check(state?.phase==='idle','PUBLICATION_UNCERTAIN');
 const id=crypto.randomUUID();
 const plan=await deps.prepare(target,{...snap,publicationId:id});
 const manifest=google.recoveryManifest(plan);
 const guard=await db.query("UPDATE diva_reliability.publication_state SET phase='publishing',run_id=$2,expected_digest=$3,verification_manifest=$4::jsonb,started_at=now(),last_error_code=NULL WHERE target=$1 AND phase='idle'",[target,id,deps.digest(plan),JSON.stringify(manifest)]);
 data.check(guard.rowCount===1,'PUBLICATION_GUARD');
 let accepted=false;
 try{
  await deps.publish(target,plan);accepted=true;
  await deps.verify(target,plan);
  await db.query('BEGIN');
  try{
   const result=await db.query("UPDATE diva_reliability.publication_state SET phase='idle',run_id=NULL,expected_digest=NULL,verification_manifest=NULL,last_verified_at=now(),last_error_code=NULL WHERE target=$1 AND run_id=$2 AND phase='publishing'",[target,id]);
   data.check(result.rowCount===1,'PUBLICATION_GUARD');
   await finish(db,jobs,true);
   await db.query('COMMIT');
  }catch(e){await db.query('ROLLBACK').catch(()=>{});throw e}
  return {status:'verified',tabs:plan.expected.length,rows:plan.expected.map(x=>({id:x.id,count:x.rows.length}))};
 }catch(e){
  // Unknown write outcome or a failed readback is quarantined, not blindly republished.
  const safe=!accepted&&definitelyRejected(e);
  await db.query("UPDATE diva_reliability.publication_state SET phase=$3,last_error_code=$4,run_id=CASE WHEN $3='idle' THEN NULL ELSE run_id END,expected_digest=CASE WHEN $3='idle' THEN NULL ELSE expected_digest END,verification_manifest=CASE WHEN $3='idle' THEN NULL ELSE verification_manifest END WHERE target=$1 AND run_id=$2",[target,id,safe?'idle':'uncertain',errorCode(e)]).catch(()=>{});
  throw e;
 }
}
async function recoverTarget(db,target,deps){
 const p=(await db.query("SELECT phase,run_id,verification_manifest FROM diva_reliability.publication_state WHERE target=$1",[target])).rows[0];
 data.check(p&&p.phase!=='idle'&&p.run_id&&Array.isArray(p.verification_manifest),'RECOVERY_REVIEW_REQUIRED');
 // Only read. Never resend an ambiguous request or email.
 data.check(await deps.recover(target,p.verification_manifest)===true,'RECOVERY_HASH_MISMATCH');
 await db.query('BEGIN');
 try{
  const r=await db.query("UPDATE diva_reliability.publication_state SET phase='idle',run_id=NULL,expected_digest=NULL,verification_manifest=NULL,last_verified_at=now(),last_error_code=NULL WHERE target=$1 AND run_id=$2 AND phase IN ('publishing','uncertain')",[target,p.run_id]);
  data.check(r.rowCount===1,'RECOVERY_GUARD');
  // Preserve previous job leases, and request a new verified snapshot after recovery.
  await db.query("INSERT INTO diva_reliability.sync_jobs(transaction_key,target) VALUES($1,$2) ON CONFLICT DO NOTHING",['recovered-'+p.run_id,target]);
  await db.query('COMMIT');return {status:'recovered',action:'readback_only'};
 }catch(e){await db.query('ROLLBACK').catch(()=>{});throw e}
}
async function run(db,deps={...data,...google,...mail}){
 const lock=await db.query("SELECT pg_try_advisory_lock(hashtextextended('diva-report-publisher-v2',0)) ok");
 if(!lock.rows[0].ok)return {status:'busy'};
 const jobs={},result={};
 try{
  const states=await db.query("SELECT p.target,p.phase,p.last_verified_at IS NULL OR p.last_verified_at<now()-interval '1 hour' AS stale,EXISTS(SELECT 1 FROM diva_reliability.sync_jobs j WHERE j.target=p.target AND j.status IN ('queued','running')) AS pending FROM diva_reliability.publication_state p");
  data.check(states.rowCount===2,'PUBLICATION_STATE_MISSING');
  const clock=(await db.query("SELECT to_char(now() AT TIME ZONE 'Asia/Kolkata','YYYY-MM-DD HH24:MI:SS') stamp")).rows[0].stamp;
  const date=clock.slice(0,10);
  const emailDue=clock.slice(11,16)>='20:00'&&!(await db.query("SELECT 1 FROM diva_reliability.email_delivery WHERE report_date=$1 AND status='sent'",[date])).rowCount;
  const due=[];
  for(const target of targets){
   const state=states.rows.find(r=>r.target===target);
   if(state.phase!=='idle'){try{result[target]=await recoverTarget(db,target,deps)}catch(e){result[target]={status:'blocked',error:errorCode(e)}}continue}
   jobs[target]=(await db.query('SELECT * FROM diva_reliability.claim($1,100,900)',[target])).rows;
   if(jobs[target].length||(!state.pending&&(state.stale||emailDue)))due.push(target);else result[target]={status:'unchanged'};
  }
  if(!due.length)return {status:Object.values(result).some(r=>r.status==='blocked')?'blocked':Object.values(result).some(r=>r.status==='recovered')?'recovered':'unchanged',...result};
  let snap;
  try{snap=await deps.snapshot(db)}catch(e){
   for(const target of due)await finish(db,jobs[target],false,errorCode(e)).catch(()=>{});
   return {status:'failed',error:errorCode(e)};
  }
  for(const target of due){
   try{result[target]=await publishTarget(db,target,snap,jobs[target],deps)}
   catch(e){await finish(db,jobs[target],false,errorCode(e)).catch(()=>{});result[target]={status:'failed',error:errorCode(e)}}
  }
  if(emailDue&&targets.every(t=>result[t]?.status==='verified')&&snap.stamp.slice(0,10)===date){
   try{result.email=await deps.deliver(db,snap)}catch(e){result.email={status:'failed',error:errorCode(e)}}
  }
  return {status:Object.values(result).some(r=>r?.status==='failed'||r?.status==='blocked')?'partial':'verified',...result};
 }finally{await db.query("SELECT pg_advisory_unlock(hashtextextended('diva-report-publisher-v2',0))").catch(()=>{})}
}
async function runConfigured(){
 data.check(process.env.DIVA_REPORT_ENABLED==='true'&&process.env.VERCEL_ENV==='production','REPORT_DISABLED');
 const uri=verifiedConnectionString(process.env.DIVA_REPORT_DATABASE_URL||process.env.DATABASE_URL_UNPOOLED||'');
 data.check(!new URL(uri).hostname.includes('-pooler'),'DIRECT_DATABASE_REQUIRED');
 const db=new Client({connectionString:uri,connectionTimeoutMillis:5000,statement_timeout:30000});
 await db.connect();
 try{return await run(db)}finally{await db.end()}
}
module.exports={run,runConfigured,publishTarget,recoverTarget,errorCode,definitelyRejected};
