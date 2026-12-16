const {managerDay}=require('../lib/manager-policy.js');
'use strict';
const legacy=require('./index.js');
const {db}=require('../lib/db.js');
const {sessionUser}=require('../lib/auth.js');
const errors=require('../lib/errors.js');
const crypto=require('node:crypto');
const fail=(status,message)=>{throw Object.assign(new Error(message),{status})};
const id=v=>{const s=String(v??'');if(!/^[1-9]\d{0,14}$/.test(s))fail(400,'Select a valid record.');return s};
const pieces=v=>{const s=String(v??'');if(!/^\d{1,8}$/.test(s)||Number(s)<1||Number(s)>10000000)fail(400,'Enter a positive whole number of pieces.');return Number(s)};
const rate=v=>{const s=String(v??'').trim();if(!/^\d{1,9}(?:\.\d{1,2})?$/.test(s))fail(400,'Enter a valid non-negative rate with up to two decimal places.');return Number(s).toFixed(2)};
const key=v=>{const s=String(v??'');if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(s))fail(400,'Missing request reference. Refresh and retry.');return s.toLowerCase()};
const now=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const date=v=>{const s=String(v??'');if(!/^\d{4}-\d{2}-\d{2}$/.test(s)||!Number.isFinite(Date.parse(s))||new Date(s).toISOString().slice(0,10)!==s||s>now())fail(400,'Enter a valid received date, no later than today.');return s};
const clean=(v,max)=>{if(typeof v!=='string'||!v.trim()||v.trim().length>max)fail(400,'Enter a valid name.');return v.trim()};
function allocations(v){if(!Array.isArray(v)||v.length>500)fail(400,'Invalid assignments.');const a=v.map(x=>({beneficiary_id:id(x.beneficiary_id),pieces:pieces(x.pieces),rate:rate(x.rate)}));if(new Set(a.map(x=>x.beneficiary_id)).size!==a.length)fail(400,'Choose each beneficiary once.');return a}
const total=a=>a.reduce((n,x)=>n+x.pieces,0);
async function authenticate(req){
 const payload={user:await sessionUser(req)};
 const u=payload.user;if(u.must_change_password||!['owner','admin','manager'].includes(u.role))fail(403,'Not permitted.');
 return {id:id(u.id),role:u.role,studio_id:u.studio_id==null?null:id(u.studio_id)};
}
async function currentUser(c,u,write=false){
 const r=await c.query('SELECT id,role,studio_id,active,must_change_password FROM app_users WHERE id=$1'+(write?' FOR SHARE':''),[u.id]);const x=r.rows[0];
 if(!x||!x.active||x.must_change_password||x.role!==u.role||String(x.studio_id)!==String(u.studio_id))fail(403,'Account changed. Sign in again.');
 return x;
}
function scope(u,requested,required=false){if(u.role==='manager'){if(requested&&String(requested)!==String(u.studio_id))fail(403,'Not permitted for this studio.');return id(u.studio_id)}if(!requested&&!required)return null;return id(requested)}
async function catalog(c,kind,value,newName){
 const table=kind==='vendor'?'vendors':'products';
 if(value==='new'){const name=clean(newName,150);if(/^DEMO\b/i.test(name))fail(400,'Demo names are not permitted.');
  // DATA-03: names match ignoring case and surrounding spaces ("Race Vendor" = "RACE VENDOR ").
  await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[table+':'+name.toLowerCase()]);
  const lookup=()=>c.query('SELECT id,active FROM '+table+' WHERE lower(btrim(name))=lower(btrim($1)) ORDER BY active DESC,id LIMIT 1',[name]);
  let found=await lookup();
  if(!found.rowCount){const inserted=await c.query('INSERT INTO '+table+'(name,active,last_used_at) VALUES($1,true,now()) ON CONFLICT DO NOTHING RETURNING id',[name]);if(inserted.rowCount)return inserted.rows[0].id;found=await lookup();}
  if(!found.rowCount||!found.rows[0].active)fail(400,'This catalog item is inactive. Contact your admin.');
  await c.query('UPDATE '+table+' SET last_used_at=now() WHERE id=$1',[found.rows[0].id]);return found.rows[0].id}
 const v=id(value);const r=await c.query('UPDATE '+table+' SET last_used_at=now() WHERE id=$1 AND active AND name !~* $2 RETURNING id',[v,'^DEMO']);if(!r.rowCount)fail(400,'Select an active catalog item.');return r.rows[0].id;
}
async function addAssignments(c,order,a,actor){
 for(const row of a){
  const b=await c.query("SELECT id FROM beneficiaries WHERE id=$1 AND studio_id=$2 AND active AND code NOT LIKE 'DEMO-%' FOR SHARE",[row.beneficiary_id,order.studio_id]);if(!b.rowCount)fail(400,'Beneficiary is not active in this studio.');
  const prior=await c.query('SELECT id,pieces,rate,completed_date FROM studio_work_assignments WHERE order_id=$1 AND beneficiary_id=$2 FOR UPDATE',[order.id,row.beneficiary_id]);
  if(prior.rowCount){const x=prior.rows[0];if(x.completed_date||Number(x.rate)!==Number(row.rate))fail(409,'This person already has a closed assignment or a different rate on this order. Use another beneficiary; separate assignment tranches require a future update.');await c.query('UPDATE studio_work_assignments a SET pieces=a.pieces+$1,batch_at_assignment=coalesce(a.batch_at_assignment,b.batch),category_at_assignment=coalesce(a.category_at_assignment,b.category),partner_at_assignment=coalesce(a.partner_at_assignment,b.partner) FROM beneficiaries b WHERE a.id=$2 AND b.id=a.beneficiary_id',[row.pieces,x.id]);}
  // DATA-01: keep the beneficiary's batch, category and partner at assignment time; completed work
  // copies them into allocations, and batch reports filter on that saved batch.
  else{const r=await c.query('INSERT INTO studio_work_assignments(order_id,studio_id,beneficiary_id,pieces,rate,batch_at_assignment,category_at_assignment,partner_at_assignment) SELECT $1,$2,b.id,$4,$5,b.batch,b.category,b.partner FROM beneficiaries b WHERE b.id=$3 AND b.studio_id=$2',[order.id,order.studio_id,row.beneficiary_id,row.pieces,row.rate]);if(r.rowCount!==1)fail(400,'Beneficiary is not active in this studio.');}
 }
}
const stockSQL="WITH assigned AS (SELECT order_id,sum(pieces)::bigint AS assigned FROM studio_work_assignments GROUP BY order_id), progress AS (SELECT a.order_id,sum(w.accepted)::bigint AS accepted,sum(w.rejected)::bigint AS rejected FROM studio_work_assignments a JOIN studio_work_progress w ON w.assignment_id=a.id GROUP BY a.order_id) SELECT o.id,o.studio_id,s.name AS studio,o.received_date::text AS received_date,v.name AS vendor,p.name AS product,o.pieces_received AS received,o.vendor_rate,coalesce(a.assigned,0) AS assigned,coalesce(g.accepted,0) AS accepted,coalesce(g.rejected,0) AS rejected,o.pieces_received-coalesce(a.assigned,0) AS stored,coalesce(a.assigned,0)-coalesce(g.accepted,0)-coalesce(g.rejected,0) AS in_progress FROM studio_work_orders o JOIN studios s ON s.id=o.studio_id JOIN vendors v ON v.id=o.vendor_id JOIN products p ON p.id=o.product_id LEFT JOIN assigned a ON a.order_id=o.id LEFT JOIN progress g ON g.order_id=o.id WHERE ($1::bigint IS NULL OR o.studio_id=$1) AND v.name !~* '^DEMO' AND p.name !~* '^DEMO' AND s.active AND o.pieces_received>coalesce(a.assigned,0) ORDER BY o.received_date,o.id";
async function list(c,u,b){const sid=scope(u,b.studio_id);const r=await c.query(stockSQL,[sid]);return {rows:r.rows,summary:r.rows.reduce((z,x)=>({received:z.received+Number(x.received),assigned:z.assigned+Number(x.assigned),stored:z.stored+Number(x.stored),in_progress:z.in_progress+Number(x.in_progress)}),{received:0,assigned:0,stored:0,in_progress:0})}}
async function write(c,u,b){
 const request=key(b.request_key),action=b.action,ref='storage:'+u.id+':'+request;
 const a=allocations(action==='assign_stock'?[{beneficiary_id:b.beneficiary_id,pieces:b.pieces,rate:b.rate}]:b.allocations);
 const payload=action==='assign_stock'?{action,order_id:id(b.order_id),allocations:a}:{action,studio_id:scope(u,b.studio_id,true),work_date:u.role==='manager'?managerDay(b.work_date,u.role):date(b.work_date),provided:pieces(b.provided),rate:rate(b.rate),vendor_id:b.vendor_id==='new'?'new':id(b.vendor_id),product_id:b.product_id==='new'?'new':id(b.product_id),new_vendor:b.vendor_id==='new'?clean(b.new_vendor,150):'',new_product:b.product_id==='new'?clean(b.new_product,150):'',custom_value:typeof b.custom_value==='string'?b.custom_value.trim(): '',allocations:a};
 if(payload.custom_value?.length>1000)fail(400,'Custom field too long.');
 const hash=crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex');
 await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[ref]);
 const repeat=await c.query("SELECT new_value FROM audit_log WHERE action='storage_request' AND entity_id=$1 LIMIT 1",[ref]);
 if(repeat.rowCount){const old=repeat.rows[0].new_value;if(old.hash!==hash)fail(409,'Request reference already used for different details.');return old.result}
 let order,stored;
 if(action==='assign_stock'){
  const q=await c.query('SELECT id,studio_id,pieces_received FROM studio_work_orders WHERE id=$1 FOR UPDATE',[payload.order_id]);order=q.rows[0];if(!order)fail(404,'Order not found.');scope(u,order.studio_id,true);
  const r=await c.query('SELECT coalesce(sum(pieces),0) AS assigned FROM studio_work_assignments WHERE order_id=$1',[order.id]);const available=Number(order.pieces_received)-Number(r.rows[0].assigned);if(total(a)>available)fail(409,'Not enough stored pieces. Refresh Storage and retry.');
  await addAssignments(c,order,a,u.id);stored=available-total(a);
 }else{
  if(total(a)>payload.provided)fail(400,'Assigned pieces cannot exceed received pieces.');
  const st=await c.query('SELECT id FROM studios WHERE id=$1 AND active FOR SHARE',[payload.studio_id]);if(!st.rowCount)fail(400,'Studio is not active.');
  const cfg=await c.query("SELECT config FROM diva_form_settings WHERE form_key='production'");const config=cfg.rows[0]?.config||{};if(config.custom_required&&config.custom_label&&!payload.custom_value)fail(400,'Complete the required custom field.');
  const vendor=await catalog(c,'vendor',payload.vendor_id,payload.new_vendor),product=await catalog(c,'product',payload.product_id,payload.new_product);
  const extra=payload.custom_value?{custom_value:payload.custom_value}:{};const r=await c.query('INSERT INTO studio_work_orders(studio_id,received_date,vendor_id,product_id,pieces_received,vendor_rate,created_by,extra_fields,order_reference) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id,studio_id,pieces_received',[payload.studio_id,payload.work_date,vendor,product,payload.provided,payload.rate,u.id,JSON.stringify(extra),'SYS-'+request]);order=r.rows[0];
  await addAssignments(c,order,a,u.id);stored=payload.provided-total(a);
 }
 const result={ok:true,order_id:String(order.id),assigned:total(a),stored};
 await c.query("INSERT INTO audit_log(actor_id,action,entity,entity_id,new_value) VALUES($1,'storage_request','work_order',$2,$3)",[u.id,ref,JSON.stringify({hash,result,order_id:String(order.id),action,assignments:a,recorded_date:now()})]);
 return result;
}
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');if(req.method!=='POST')return res.status(405).json({error:'Method not allowed'});
 let c,transaction=false;
 try{
  if(req.headers['sec-fetch-site']==='cross-site'||(req.headers.origin&&new URL(req.headers.origin).host!==req.headers.host))fail(403,'Cross-site request blocked.');
  if(!String(req.headers['content-type']||'').toLowerCase().startsWith('application/json'))fail(415,'JSON required.');
  const b=typeof req.body==='string'?JSON.parse(req.body):req.body;if(!b||!['storage_list','assign_stock','assign_work'].includes(b.action))fail(400,'Invalid action.');
  const auth=await authenticate(req);if(b.action!=='storage_list'&&auth.role==='owner')fail(403,'Daily operations belong to studio staff');c=await db().connect();
  if(b.action==='storage_list'){const u=await currentUser(c,auth);return res.status(200).json(await list(c,u,b))}
  await c.query('BEGIN');transaction=true;const u=await currentUser(c,auth,true);const result=await write(c,u,b);await c.query('COMMIT');transaction=false;return res.status(200).json(result);
 }catch(e){if(transaction&&c)try{await c.query('ROLLBACK')}catch{};const k=errors.classify(e),status=k.status;errors.log(req,req.body?.action,e,status);if(k.retry)res.setHeader('Retry-After',String(k.retry));return res.status(status).json({error:status===500?'Unable to save storage request. Check saved records before retrying.':e.status?e.message:e.code==='23505'?'This order or request already exists.':k.message});}finally{c?.release()}
};
