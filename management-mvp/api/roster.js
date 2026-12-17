'use strict';
const legacy=require('./index.js');
const bm=require('../lib/batches.js');
const {Pool}=require('pg');
const {verifiedConnectionString}=require('../lib/db-config.js');
let pool;const db=()=>pool||(pool=new Pool({connectionString:verifiedConnectionString(),max:2,connectionTimeoutMillis:5000}));
const fail=(status,message)=>{throw Object.assign(new Error(message),{status})};
const validId=v=>{const s=String(v??'');if(!/^[1-9]\d{0,14}$/.test(s))fail(400,'Invalid record ID');return s};
const field=(v,max,required=true)=>{const s=String(v??'').trim();if((required&&!s)||s.length>max)fail(400,'Invalid or missing field');return s};
const bool=v=>{if(v===true||v==='true')return true;if(v===false||v==='false')return false;fail(400,'Invalid status')};
const pass=v=>{if(typeof v!=='string'||v.length<12||Buffer.byteLength(v,'utf8')>72||v.includes('\u0000'))fail(400,'Use a password of at least 12 characters and at most 72 bytes.');return v};
const authRole=u=>!!u&&['owner','admin'].includes(u.role)&&!u.must_change_password;
const B='id,code,name,studio_id,batch,partner,category,active';
const M='id,username,display_name,studio_id,active,role,must_change_password';
const handler=typeof legacy==='function'?legacy:legacy.default;
async function authenticate(req){
 if(typeof handler!=='function')fail(503,'Authentication service unavailable');
 let payload,status=200;const headers={};const capture={statusCode:200,status(n){this.statusCode=n;status=n;return this},setHeader(k,v){headers[String(k).toLowerCase()]=v;return this},getHeader(k){return headers[String(k).toLowerCase()]},removeHeader(k){delete headers[String(k).toLowerCase()]},json(v){payload=v;return this},send(v){payload=typeof v==='string'?JSON.parse(v):v;return this},end(v){if(v)payload=typeof v==='string'?JSON.parse(v):v;return this}};
 // The existing API validates the same browser session; never trust role/actor from request data.
 await handler({method:'POST',headers:req.headers,cookies:req.cookies,body:{action:'bootstrap'},query:{},url:'/api'},capture);
 if(status>=400||capture.statusCode>=400||!payload?.user)fail(401,'Sign in again.');
 if(!authRole(payload.user))fail(403,'Only an administrator or website owner can manage the roster.');
 return payload.user;
}
async function actor(c,u){const r=await c.query('SELECT id,role,active,must_change_password FROM app_users WHERE username=$1 FOR SHARE',[String(u.username||'')]);const a=r.rows[0];if(!a||!a.active||!authRole(a)||a.role!==u.role||(u.id!=null&&String(u.id)!==String(a.id)))fail(403,'Not permitted');return a}
async function studio(c,id,allowInactive=false){const r=await c.query('SELECT id,active FROM studios WHERE id=$1 FOR SHARE',[validId(id)]);if(!r.rows[0]||(!allowInactive&&!r.rows[0].active))fail(400,'Choose an active studio');return r.rows[0].id}
async function log(c,a,act,entity,id,oldv,newv){await c.query('INSERT INTO audit_log(actor_id,action,entity,entity_id,old_value,new_value) VALUES($1,$2,$3,$4,$5,$6)',[a.id,act,entity,String(id),oldv?JSON.stringify(oldv):null,newv?JSON.stringify(newv):null])}
async function run(c,a,b){
 const kind=b.kind;if(kind!=='beneficiary'&&kind!=='manager')fail(400,'Invalid roster type');
 const isB=kind==='beneficiary',table=isB?'beneficiaries':'app_users',cols=isB?B:M;
 if(b.action==='roster_list'){
  const search=field(b.search,100,false),status=b.status||'all',page=Number(b.page||0);if(!['all','active','inactive'].includes(status)||!Number.isSafeInteger(page)||page<0||page>10000)fail(400,'Invalid filter');
  const scope=isB?'TRUE':"x.role='manager'",pred=isB?"(x.name ILIKE $1 OR x.code ILIKE $1)":"(coalesce(x.display_name,'') ILIKE $1 OR x.username ILIKE $1)";
  const where=scope+' AND '+pred+" AND ($2='all' OR x.active=($2='active'))";
  const params=['%'+search+'%',status];const total=await c.query('SELECT count(*)::int AS n FROM '+table+' x WHERE '+where,params);
  const rows=await c.query('SELECT '+cols.split(',').map(k=>'x.'+k).join(',')+',s.name AS studio FROM '+table+' x LEFT JOIN studios s ON s.id=x.studio_id WHERE '+where+' ORDER BY '+(isB?'x.name,x.id':'coalesce(x.display_name,x.username),x.id')+' LIMIT 50 OFFSET $3',[...params,page*50]);
  const studios=await c.query('SELECT id,name,active FROM studios ORDER BY name');return {rows:rows.rows,total:total.rows[0].n,studios:studios.rows};
 }
 const create=b.action==='roster_create',update=b.action==='roster_update',remove=b.action==='roster_delete';if(!create&&!update&&!remove)fail(400,'Unknown action');
 let old=null,id=null;if(!create){id=validId(b.id);const q=await c.query('SELECT '+cols+' FROM '+table+' WHERE id=$1'+(isB?'':" AND role='manager'")+' FOR UPDATE',[id]);old=q.rows[0];if(!old)fail(404,'Record not found')}
 if(remove){
  if(b.confirm_delete!=='DELETE')fail(400,'Confirm permanent deletion.');
  if(isB){const linked=await c.query('SELECT count(*)::int AS n FROM app_users WHERE beneficiary_id=$1',[id]);if(linked.rows[0].n)fail(409,'This beneficiary has a login account. Deactivate instead.')}
  else await c.query('DELETE FROM sessions WHERE user_id=$1',[id]);
  // Restrictive foreign keys block deletion of any person linked to operational or audit records.
  await c.query('DELETE FROM '+table+' WHERE id=$1'+(isB?'':" AND role='manager'"),[id]);await log(c,a,'roster_delete',kind,id,old,null);return {ok:true};
 }
 const active=bool(b.active),sid=await studio(c,b.studio_id,!!old&&String(old.studio_id)===String(b.studio_id)&&!active);
 let saved;
 if(isB){
  const code=field(b.code,100),name=field(b.name,200),batch=field(b.batch,100,false),partner=field(b.partner,150,false),category=field(b.category,20);if(!['regular','alumni'].includes(category))fail(400,'Invalid category');
  if(old&&(bm.key(old.batch)!==bm.key(batch)||String(old.studio_id)!==String(sid)||old.category!==category))fail(409,'Use Batches to enrol a beneficiary into another batch. Keep prior studio and category history.');
  const args=[code,name,sid,old?old.batch:(batch||null),partner||null,category,active];
  if(create)saved=(await c.query('INSERT INTO beneficiaries(code,name,studio_id,batch,partner,category,active) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING '+B,args)).rows[0];
  else {
   if(String(old.studio_id)!==String(sid)){
    const q=await c.query('SELECT count(*)::int AS n FROM app_users WHERE beneficiary_id=$1',[id]);if(q.rows[0].n)fail(409,'This beneficiary has a login account. Keep their original studio to preserve account and history links.')}
   saved=(await c.query('UPDATE beneficiaries SET code=$1,name=$2,studio_id=$3,batch=$4,partner=$5,category=$6,active=$7 WHERE id=$8 RETURNING '+B,[...args,id])).rows[0];
   if(!active){await c.query('UPDATE app_users SET active=false WHERE role=\'beneficiary\' AND beneficiary_id=$1',[id]);await c.query('DELETE FROM sessions WHERE user_id IN (SELECT id FROM app_users WHERE role=\'beneficiary\' AND beneficiary_id=$1)',[id])}
  }
   await bm.registerLegacy((sql,params)=>c.query(sql,params),saved,a.id);
 }else{
  const username=field(b.username,100),name=field(b.display_name,200);if(!/^[A-Za-z0-9_.@-]+$/.test(username))fail(400,'Invalid login ID');
  const password=String(b.password||'');
  if(create)saved=(await c.query("INSERT INTO app_users(username,display_name,studio_id,role,active,password_hash,must_change_password) VALUES($1,$2,$3,'manager',$4,crypt($5,gen_salt('bf',12)),true) RETURNING "+M,[username,name,sid,active,pass(password)])).rows[0];
  else{const args=[username,name,sid,active,id];if(password){args.push(pass(password));saved=(await c.query("UPDATE app_users SET username=$1,display_name=$2,studio_id=$3,active=$4,password_hash=crypt($6,gen_salt('bf',12)),must_change_password=true WHERE id=$5 AND role='manager' RETURNING "+M,args)).rows[0]}else saved=(await c.query("UPDATE app_users SET username=$1,display_name=$2,studio_id=$3,active=$4 WHERE id=$5 AND role='manager' RETURNING "+M,args)).rows[0];await c.query('DELETE FROM sessions WHERE user_id=$1',[id]);}
 }
 await log(c,a,create?'roster_create':'roster_update',kind,saved.id,old,saved);return {ok:true,row:saved};
}
module.exports=async function(req,res){
 res.setHeader('Cache-Control','no-store, private');
 if(req.method!=='POST'){res.setHeader('Allow','POST');return res.status(405).json({error:'Method not allowed'})}
 let c;try{
  const origin=req.headers.origin,host=req.headers.host;if(!origin||!host||new URL(origin).protocol!=='https:'||new URL(origin).host!==host||(req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin'))fail(403,'Invalid request origin');
  if(!String(req.headers['content-type']||'').toLowerCase().startsWith('application/json'))fail(415,'Use JSON');
  const b=typeof req.body==='string'?JSON.parse(req.body):req.body;if(!b||typeof b!=='object'||Array.isArray(b))fail(400,'Invalid request');
  const u=await authenticate(req);c=await db().connect();await c.query('BEGIN');const a=await actor(c,u);const result=await run(c,a,b);await c.query('COMMIT');return res.status(200).json(result);
 }catch(e){if(c)try{await c.query('ROLLBACK')}catch{}const status=e.code==='23503'?409:e.code==='23505'?409:e.status||500;const message=e.code==='23503'?'Linked work or audit records exist. Deactivate instead of deleting or moving the record.':e.code==='23505'?'That code or login ID is already registered.':status>=500?'Unable to complete roster request.':e.message;return res.status(status).json({error:message})}finally{c?.release()}
};
