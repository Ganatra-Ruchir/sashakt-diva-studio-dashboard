'use strict';
const crypto=require('node:crypto');
const check=(x,status=409,code='REPORT_CONTROL_BLOCKED')=>{if(!x)throw Object.assign(new Error(code),{status})};
const targets=['elixir','gifting'];
const safeCode=v=>typeof v==='string'&&/^[A-Z0-9_]{1,48}$/.test(v)?v:null;
const configured=(env,account)=>['CLIENT_ID','CLIENT_SECRET','REFRESH_TOKEN'].every(k=>!!env['DIVA_GOOGLE_'+account+'_'+k]);
async function health(q,env=process.env){
 const r=(await q("SELECT to_char(now() AT TIME ZONE 'Asia/Kolkata','YYYY-MM-DD HH24:MI:SS') stamp,to_regclass('diva_reliability.publication_state') IS NOT NULL AND to_regclass('diva_reliability.sync_jobs') IS NOT NULL AND to_regclass('diva_reliability.email_delivery') IS NOT NULL AS installed")).rows[0];
 const info={database:'connected',stamp:r.stamp,installed:r.installed,enabled:env.DIVA_REPORT_ENABLED==='true',production:env.VERCEL_ENV==='production',directConfigured:!!(env.DIVA_REPORT_DATABASE_URL||env.DATABASE_URL_UNPOOLED),triggerConfigured:env.DIVA_REPORT_GITHUB_OIDC==='true'||(typeof env.DIVA_REPORT_TRIGGER_SECRET==='string'&&env.DIVA_REPORT_TRIGGER_SECRET.length>=32),google:{elixir:configured(env,'ELIXIR'),gifting:configured(env,'GIFTING'),mail:configured(env,'MAIL')},backup:'not_verified',targets:[],email:null};
 if(!r.installed)return info;
 const p=await q("SELECT target,phase,to_char(last_verified_at AT TIME ZONE 'Asia/Kolkata','YYYY-MM-DD HH24:MI:SS') verified,to_char(started_at AT TIME ZONE 'Asia/Kolkata','YYYY-MM-DD HH24:MI:SS') started,last_error_code FROM diva_reliability.publication_state ORDER BY target");
 const j=await q("SELECT target,status,count(*)::int n FROM diva_reliability.sync_jobs WHERE status IN ('queued','running','dead') GROUP BY target,status");
 info.targets=targets.map(t=>{const s=p.rows.find(x=>x.target===t);const counts=Object.fromEntries(j.rows.filter(x=>x.target===t).map(x=>[x.status,x.n]));return {target:t,phase:s?.phase||'missing',verified:s?.verified||null,started:s?.started||null,error:safeCode(s?.last_error_code),queued:counts.queued||0,running:counts.running||0,dead:counts.dead||0}});
 const e=(await q("SELECT report_date::text report_date,status,to_char(verified_at AT TIME ZONE 'Asia/Kolkata','YYYY-MM-DD HH24:MI:SS') verified,last_error_code FROM diva_reliability.email_delivery ORDER BY report_date DESC LIMIT 1")).rows[0];
 if(e)info.email={date:e.report_date,status:e.status,verified:e.verified,error:safeCode(e.last_error_code)};
 return info;
}
async function queue(q,user,target,retry=false){
 check(user.role==='owner',403,'OWNER_ONLY');check(targets.includes(target),400,'INVALID_TARGET');
 const lock=(await q("SELECT pg_try_advisory_xact_lock(hashtextextended('diva-report-publisher-v2',0)) ok")).rows[0];check(lock.ok,409,'PUBLISHER_BUSY');
 const state=(await q("SELECT phase FROM diva_reliability.publication_state WHERE target=$1 FOR UPDATE",[target])).rows[0];
 check(state?.phase==='idle',409,'PUBLICATION_REVIEW_REQUIRED');
 const active=(await q("SELECT count(*)::int n FROM diva_reliability.sync_jobs WHERE target=$1 AND status='running'",[target])).rows[0];check(active.n===0,409,'RUNNING_JOB_REVIEW_REQUIRED');
 let reset=0;
 if(retry){const r=await q("UPDATE diva_reliability.sync_jobs SET status='queued',attempts=0,available_at=now(),lease_until=NULL,lease_token=NULL,finished_at=NULL,last_error_code=NULL WHERE target=$1 AND status='dead'",[target]);reset=r.rowCount;}
 // Coalesce manual requests with existing queued work. Never clear uncertain external writes.
 const exists=(await q("SELECT 1 FROM diva_reliability.sync_jobs WHERE target=$1 AND status='queued' LIMIT 1",[target])).rowCount;
 if(!exists)await q("INSERT INTO diva_reliability.sync_jobs(transaction_key,target) VALUES($1,$2)",['manual-'+crypto.randomUUID(),target]);
 await q("INSERT INTO audit_log(actor_id,action,entity,entity_id,new_value) VALUES($1,$2,'reporting',$3,$4::jsonb)",[user.id,retry?'report_retry':'report_queue',target,JSON.stringify({reset,queued:true})]);
 return {ok:true,queued:true,reset};
}
async function audit(q){
 const installed=(await q("SELECT to_regclass('diva_reliability.assignment_reconciliation') IS NOT NULL installed")).rows[0].installed;
 if(!installed)return {installed:false,passed:false};
 const r=(await q("SELECT (SELECT count(*)::int FROM diva_reliability.assignment_reconciliation) ledger_mismatches,(SELECT count(*)::int FROM studio_work_orders o WHERE o.pieces_received<(SELECT coalesce(sum(a.pieces),0) FROM studio_work_assignments a WHERE a.order_id=o.id)) overassigned,(SELECT count(*)::int FROM studio_work_assignments a WHERE a.pieces<(SELECT coalesce(sum(w.accepted+w.rejected),0) FROM studio_work_progress w WHERE w.assignment_id=a.id)) overcompleted,(SELECT count(*)::int FROM allocations WHERE income IS NOT NULL AND income<>pieces*rate) income_mismatches")).rows[0];
 return {installed:true,passed:Object.values(r).every(v=>Number(v)===0),...r};
}
module.exports={health,queue,audit};
