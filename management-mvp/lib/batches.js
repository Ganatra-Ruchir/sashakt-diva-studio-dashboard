'use strict';
const bad=(status,message)=>{throw Object.assign(new Error(message),{status})};
const clean=(v,max)=>{const s=String(v??'').trim();if(!s||s.length>max)bad(400,'Enter a valid value');return s};
const ident=v=>{const s=String(v??'');if(!/^[1-9]\d{0,14}$/.test(s))bad(400,'Select a valid record');return s};
const key=v=>String(v??'').trim().toLowerCase().replace(/[\s_-]+/g,'');
const currentDay=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Kolkata'});
const classification=(prior,legacyAlumni=false)=>prior.length||legacyAlumni?'alumni':'regular';
async function list(q){
 const batches=(await q(`SELECT d.id::text,d.name,d.studio_id::text,s.name studio,
 count(e.id)::int enrolled,count(e.id) FILTER(WHERE e.category='alumni')::int alumni
 FROM diva_batches d JOIN studios s ON s.id=d.studio_id LEFT JOIN diva_batch_enrolments e ON e.batch_id=d.id
 GROUP BY d.id,s.name ORDER BY s.name,d.name`)).rows;
 const history=(await q(`SELECT e.id::text,e.beneficiary_id::text,e.batch_id::text,e.studio_id::text,b.name,b.code,e.category,e.enrolled_on::text,d.name batch,o.name origin_batch,
 (lower(regexp_replace(btrim(coalesce(b.batch,'')),'[[:space:]_-]+','','g'))=d.name_key AND b.studio_id=e.studio_id) current_batch
 FROM diva_batch_enrolments e JOIN beneficiaries b ON b.id=e.beneficiary_id JOIN diva_batches d ON d.id=e.batch_id LEFT JOIN diva_batches o ON o.id=e.origin_batch_id
 ORDER BY b.name,e.recorded_at,e.id`)).rows;
 return {batches,history};
}
async function create(q,u,b){
 const sid=ident(b.studio_id),name=clean(b.name,100);if(!key(name))bad(400,'Enter a batch name');if(!(await q('SELECT 1 FROM studios WHERE id=$1 AND active',[sid])).rowCount)bad(400,'Choose an active studio');
 const start=String(b.start_date||'').trim(),programme=String(b.programme||'').trim();
 if(start&&(!/^\d{4}-\d{2}-\d{2}$/.test(start)||Number.isNaN(Date.parse(start))||new Date(start).toISOString().slice(0,10)!==start))bad(400,'Enter a valid batch start date');
 if(programme.length>150)bad(400,'Programme is too long');
 const r=await q('INSERT INTO diva_batches(studio_id,name,created_by,start_date,programme) VALUES($1,$2,$3,$4,$5) ON CONFLICT(studio_id,name_key) DO NOTHING RETURNING id::text',[sid,name,u.id,start||null,programme||null]);
 if(!r.rowCount)bad(409,'That batch already exists in this studio');return {ok:true,batch_id:r.rows[0].id};
}
async function enrol(q,u,b){
 const bid=ident(b.batch_id),d=(await q('SELECT d.id::text,d.studio_id::text,d.name,d.name_key FROM diva_batches d JOIN studios s ON s.id=d.studio_id AND s.active WHERE d.id=$1 FOR SHARE OF d',[bid])).rows[0];if(!d)bad(400,'Choose an active studio batch');
 let person,partner=String(b.partner??'').trim();if(partner.length>150)bad(400,'Partner too long');
 if(b.beneficiary_id){
  person=(await q('SELECT id::text,code,name,studio_id::text,batch,category,active FROM beneficiaries WHERE id=$1 FOR UPDATE',[ident(b.beneficiary_id)])).rows[0];
  if(!person||person.studio_id!==d.studio_id||/^DEMO-/i.test(person.code))bad(400,'Select a beneficiary from this studio');
 }else{
  const code=clean(b.code,100),name=clean(b.name,200);if(/^DEMO-/i.test(code))bad(400,'Use a real beneficiary code');
  await q('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['batch-code:'+code.toLowerCase()]);
  if((await q('SELECT 1 FROM beneficiaries WHERE lower(btrim(code))=lower(btrim($1))',[code])).rowCount)bad(409,'This beneficiary code exists. Select the existing person if they are returning to this studio; a different studio requires its own unique code.');
  person=(await q("INSERT INTO beneficiaries(code,name,studio_id,batch,partner,category,active) VALUES($1,$2,$3,$4,$5,'regular',true) RETURNING id::text,code,name,studio_id::text,batch,category,active",[code,name,d.studio_id,d.name,partner||null])).rows[0];
 }
 const previous=(await q('SELECT batch_id::text,origin_batch_id::text,category,source FROM diva_batch_enrolments WHERE beneficiary_id=$1 AND studio_id=$2 ORDER BY recorded_at,id',[person.id,d.studio_id])).rows;
 const old=previous.find(e=>e.batch_id===bid);
 if(old){if(key(person.batch)===d.name_key)return {ok:true,unchanged:true,category:old.category};bad(409,'This beneficiary was already enrolled in that historical batch. Choose a new batch.');}
 // Only prior enrolments at this studio can confer alumni status.
 const category=classification(previous,person.category==='alumni');
 const origin=previous[0]?.origin_batch_id||(previous[0]?.category==='regular'?previous[0].batch_id:null)||(category==='regular'?bid:null);
 await q('INSERT INTO diva_batch_enrolments(beneficiary_id,studio_id,batch_id,category,origin_batch_id,enrolled_on,recorded_by,source) VALUES($1,$2,$3,$4,$5,$6,$7,\'enrolment\')',[person.id,d.studio_id,bid,category,origin,currentDay(),u.id]);
 await q('UPDATE beneficiaries SET batch=$1,category=$2,active=true WHERE id=$3',[d.name,category,person.id]);
 await q('INSERT INTO audit_log(actor_id,action,entity,entity_id,old_value,new_value) VALUES($1,$2,$3,$4,$5::jsonb,$6::jsonb)',[u.id,'batch_enrol','beneficiary',person.id,JSON.stringify({batch:person.batch,category:person.category}),JSON.stringify({batch:d.name,category,origin_batch_id:origin})]);
 return {ok:true,beneficiary_id:person.id,category,origin_batch_id:origin};
}
async function registerLegacy(q,person,actor){
 if(!person.batch||/^DEMO-/i.test(person.code||'')||!(await q("SELECT to_regclass('diva_batches') IS NOT NULL ok")).rows[0].ok)return;
 const label=clean(person.batch,100);
 const d=(await q('INSERT INTO diva_batches(studio_id,name,created_by) VALUES($1,$2,$3) ON CONFLICT(studio_id,name_key) DO UPDATE SET name=diva_batches.name RETURNING id::text',[person.studio_id,label,actor])).rows[0];
 await q("INSERT INTO diva_batch_enrolments(beneficiary_id,studio_id,batch_id,category,origin_batch_id,source,recorded_by) VALUES($1,$2,$3,$4,CASE WHEN $4='regular' THEN $3::bigint END,'legacy',$5) ON CONFLICT(beneficiary_id,batch_id) DO NOTHING",[person.id,person.studio_id,d.id,person.category,actor]);
}
module.exports={list,create,enrol,classification,key,registerLegacy};

// Batch-at-work snapshots prevent prior work from moving into a new enrolment.
const workKey="lower(regexp_replace(btrim(coalesce(f.batch_at_work,'')),'[[:space:]_-]+','','g'))";
async function overview(q,b){
 const sid=ident(b.studio_id);
 const rows=(await q(`WITH roster AS (
 SELECT d.id,count(e.id)::int enrolled,count(e.id) FILTER(WHERE e.category='alumni')::int alumni,
 count(e.id) FILTER(WHERE p.active AND lower(regexp_replace(btrim(coalesce(p.batch,'')),'[[:space:]_-]+','','g'))=d.name_key)::int active
 FROM diva_batches d LEFT JOIN diva_batch_enrolments e ON e.batch_id=d.id
 LEFT JOIN beneficiaries p ON p.id=e.beneficiary_id AND p.studio_id=d.studio_id
 WHERE d.studio_id=$1 GROUP BY d.id
 ), work AS (
 SELECT d.id,sum(f.accepted)::int pieces,sum(f.earned)::text income,count(DISTINCT f.beneficiary_id)::int workers
 FROM diva_batches d JOIN diva_production_fact f ON f.studio_id=d.studio_id AND ${workKey}=d.name_key AND NOT f.is_demo
 WHERE d.studio_id=$1 GROUP BY d.id
 ) SELECT d.id::text,d.name,d.studio_id::text,d.start_date::text,d.programme,r.enrolled,r.alumni,r.active,coalesce(w.pieces,0) pieces,w.income,coalesce(w.workers,0) workers
 FROM diva_batches d JOIN roster r ON r.id=d.id LEFT JOIN work w ON w.id=d.id
 WHERE d.studio_id=$1 ORDER BY d.created_at DESC,d.id DESC`,[sid])).rows;
 const unique=(await q('SELECT count(DISTINCT beneficiary_id)::int people FROM diva_batch_enrolments WHERE studio_id=$1',[sid])).rows[0];
 return {batches:rows,people:unique.people};
}
async function detail(q,b){
 const bid=ident(b.batch_id);
 const batch=(await q('SELECT d.id::text,d.studio_id::text,d.name,d.start_date::text,d.programme,s.name studio FROM diva_batches d JOIN studios s ON s.id=d.studio_id WHERE d.id=$1',[bid])).rows[0];
 if(!batch)bad(404,'Batch not found');
 const rows=(await q(`WITH selected AS (SELECT * FROM diva_batches WHERE id=$1), work AS (
 SELECT f.beneficiary_id,sum(f.accepted)::int pieces,sum(f.earned)::text income,count(DISTINCT f.work_date)::int work_days,max(f.work_date)::text last_work
 FROM diva_production_fact f JOIN selected d ON f.studio_id=d.studio_id AND ${workKey}=d.name_key WHERE NOT f.is_demo GROUP BY f.beneficiary_id
 ), membership AS (SELECT e.beneficiary_id,e.category,e.enrolled_on::text,e.origin_batch_id FROM diva_batch_enrolments e WHERE e.batch_id=$1)
 SELECT p.id::text,p.name,p.code,coalesce(m.category,'unknown') category,m.enrolled_on,origin.name origin_batch,
 coalesce(w.pieces,0) pieces,w.income,coalesce(w.work_days,0) work_days,w.last_work
 FROM (SELECT beneficiary_id FROM membership UNION SELECT beneficiary_id FROM work) ids
 JOIN selected d ON true JOIN beneficiaries p ON p.id=ids.beneficiary_id AND p.studio_id=d.studio_id
 LEFT JOIN membership m ON m.beneficiary_id=p.id LEFT JOIN diva_batches origin ON origin.id=m.origin_batch_id
 LEFT JOIN work w ON w.beneficiary_id=p.id WHERE p.code NOT LIKE 'DEMO-%' ORDER BY p.name,p.id`,[bid])).rows;
 const stats=(await q(`SELECT count(DISTINCT f.work_date)::int work_days FROM diva_production_fact f JOIN diva_batches d ON d.id=$1 AND f.studio_id=d.studio_id AND ${workKey}=d.name_key WHERE NOT f.is_demo`,[bid])).rows[0];
 return {batch,people:rows,work_days:stats.work_days};
}
async function profile(q,b){
 const bid=ident(b.batch_id),pid=ident(b.beneficiary_id);
 const page=Number(b.page||0);if(!Number.isSafeInteger(page)||page<0||page>10000)bad(400,'Invalid page');
 const validDate=v=>{const x=String(v||'').trim();if(x&&(!/^\d{4}-\d{2}-\d{2}$/.test(x)||Number.isNaN(Date.parse(x))||new Date(x).toISOString().slice(0,10)!==x))bad(400,'Enter a valid date');return x||null};
 const start=validDate(b.start_date),end=validDate(b.end_date),product=b.product_id?ident(b.product_id):null;
 if(start&&end&&start>end)bad(400,'Start date must be before end date');
 const search=String(b.search||'').trim().slice(0,100);
 const d=await detail(q,{batch_id:bid});const person=d.people.find(x=>x.id===pid);if(!person)bad(404,'Beneficiary not found in this batch');
 const base=` FROM diva_production_fact f JOIN diva_batches d ON d.id=$1 AND d.studio_id=f.studio_id AND ${workKey}=d.name_key JOIN vendors v ON v.id=f.vendor_id JOIN products p ON p.id=f.product_id WHERE f.beneficiary_id=$2 AND NOT f.is_demo`;
 const from=base+" AND ($3::date IS NULL OR f.work_date >= $3) AND ($4::date IS NULL OR f.work_date <= $4) AND ($5::bigint IS NULL OR f.product_id=$5)";
 const params=[bid,pid,start,end,product];
 const summary=(await q('SELECT count(*)::int records,count(DISTINCT f.work_date)::int work_days,min(f.work_date)::text first_work,max(f.work_date)::text last_work,sum(f.earned)::text income,coalesce(sum(f.accepted),0)::int pieces'+from,params)).rows[0];
 const monthly=(await q("SELECT to_char(f.work_date,'YYYY-MM') AS \"month\",sum(f.earned)::text income,coalesce(sum(f.accepted),0)::int pieces,count(DISTINCT f.work_date)::int work_days"+from+" GROUP BY 1 ORDER BY 1",params)).rows;
 const products=(await q("SELECT p.name,coalesce(sum(f.accepted),0)::int pieces"+from+" GROUP BY p.name ORDER BY pieces DESC,p.name",params)).rows;
 const vendors=(await q("SELECT v.name,sum(f.earned)::text income"+from+" GROUP BY v.name ORDER BY sum(f.earned) DESC NULLS LAST,v.name",params)).rows;
 const product_options=(await q("SELECT DISTINCT p.id::text,p.name"+base+" ORDER BY p.name",[bid,pid])).rows;
 const searchClause=" AND ($6::text='' OR strpos(lower(v.name),lower($6))>0 OR strpos(lower(p.name),lower($6))>0)";
 const log_records=search?(await q('SELECT count(*)::int records'+from+searchClause,[...params,search])).rows[0].records:summary.records;
 const rows=(await q(`SELECT f.work_date::text,v.name vendor,p.name product,f.accepted pieces,f.rate::text,f.earned::text,
 (SELECT sum(a.pieces)::int FROM studio_work_assignments a WHERE a.studio_id=f.studio_id AND a.beneficiary_id=f.beneficiary_id
 AND (a.production_id=f.production_id OR EXISTS(SELECT 1 FROM studio_work_progress g WHERE g.assignment_id=a.id AND g.production_id=f.production_id))) assigned`+from+searchClause+" ORDER BY f.work_date DESC,f.allocation_id DESC LIMIT 50 OFFSET $7",[...params,search,page*50])).rows;
 const attendance_monthly=(await q(`SELECT to_char(a.work_date,'YYYY-MM') AS "month",count(*)::int marked,count(*) FILTER(WHERE a.status='present')::int present
 FROM attendance a JOIN diva_batches d ON d.id=$1 AND d.studio_id=a.studio_id
 JOIN LATERAL (SELECT e.batch_id FROM diva_batch_enrolments e WHERE e.beneficiary_id=a.beneficiary_id AND e.studio_id=a.studio_id AND (e.enrolled_on IS NULL OR e.enrolled_on<=a.work_date)
 ORDER BY e.enrolled_on DESC NULLS LAST,e.recorded_at DESC,e.id DESC LIMIT 1) h ON h.batch_id=d.id WHERE a.beneficiary_id=$2
 AND ($3::date IS NULL OR a.work_date >= $3) AND ($4::date IS NULL OR a.work_date <= $4) GROUP BY 1 ORDER BY 1`,[bid,pid,start,end])).rows;
 const attendance=attendance_monthly.reduce((a,r)=>({marked:a.marked+Number(r.marked),present:a.present+Number(r.present)}),{marked:0,present:0});
 return {batch:d.batch,person,summary,monthly,products,vendors,product_options,rows,attendance,attendance_monthly,log_records,page};
}
const nameKey=v=>String(v||'').trim().replace(/\s+/g,' ').toLowerCase();
async function addRoster(q,u,b){
 const bid=ident(b.batch_id),rows=b.roster;
 if(!Array.isArray(rows)||!rows.length||rows.length>150)bad(400,'Add 1–150 beneficiaries');
 const d=(await q('SELECT id::text,studio_id::text,programme FROM diva_batches WHERE id=$1 FOR UPDATE',[bid])).rows[0];if(!d)bad(404,'Batch not found');
 const seen=new Set(),results=[];
 for(const row of rows){
  const code=clean(row.code,100),name=clean(row.name,200),ck=code.toLowerCase();
  if(seen.has(ck))bad(400,'Duplicate code in roster: '+code);seen.add(ck);
  if(/^DEMO-/i.test(code))bad(400,'Use real beneficiary codes');
  await q('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['batch-code:'+ck]);
  const matches=(await q('SELECT id::text,studio_id::text,name FROM beneficiaries WHERE lower(btrim(code))=lower(btrim($1)) FOR UPDATE',[code])).rows;
  if(matches.length>1)bad(409,'Multiple records for code '+code+'; review roster first');
  const existing=matches[0];
  if(existing&&existing.studio_id!==d.studio_id)bad(409,'Code '+code+' belongs to another studio; use a unique code for this studio');
  if(existing&&nameKey(existing.name)!==nameKey(name))bad(409,'Code '+code+' belongs to '+existing.name+'; correct the name to avoid merging different people');
  const r=await enrol(q,u,existing?{batch_id:bid,beneficiary_id:existing.id}:{batch_id:bid,code,name,partner:row.partner||d.programme||''});results.push(r);
 }
 return {ok:true,batch_id:bid,results};
}
async function createRoster(q,u,b){
 const d=await create(q,u,b);
 if(Array.isArray(b.roster)&&!b.roster.length)return {...d,results:[]};
 return addRoster(q,u,{batch_id:d.batch_id,roster:b.roster});
}
Object.assign(module.exports,{overview,detail,profile,createRoster,addRoster,nameKey});
