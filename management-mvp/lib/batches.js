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
 const r=await q('INSERT INTO diva_batches(studio_id,name,created_by) VALUES($1,$2,$3) ON CONFLICT(studio_id,name_key) DO NOTHING RETURNING id::text',[sid,name,u.id]);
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
