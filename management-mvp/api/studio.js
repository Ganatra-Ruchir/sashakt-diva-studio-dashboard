'use strict';
const legacy=require('./index.js');
const {Pool}=require('pg');
const {verifiedConnectionString}=require('../lib/db-config.js');
let pool;
const db=()=>pool||(pool=new Pool({connectionString:verifiedConnectionString(),max:2,connectionTimeoutMillis:5000}));
const fail=(status,message)=>{throw Object.assign(new Error(message),{status})};
const field=(v,max)=>{if(typeof v!=='string'||!v.trim()||v.trim().length>max)fail(400,'Invalid or missing field');return v.trim()};
async function authenticate(req){
 const handler=typeof legacy==='function'?legacy:legacy.default;
 if(typeof handler!=='function')fail(503,'Authentication unavailable');
 let payload,status=200;const headers={};
 const capture={statusCode:200,status(n){status=n;this.statusCode=n;return this},setHeader(k,v){headers[String(k).toLowerCase()]=v;return this},getHeader(k){return headers[String(k).toLowerCase()]},removeHeader(k){delete headers[String(k).toLowerCase()]},json(v){payload=v;return this},send(v){payload=typeof v==='string'?JSON.parse(v):v;return this},end(v){if(v)payload=typeof v==='string'?JSON.parse(v):v;return this}};
 await handler({...req,method:'POST',headers:req.headers,body:{action:'bootstrap'}},capture);
 if(status!==200||capture.statusCode!==200||!payload?.user)fail(401,'Sign in again');
 const u=payload.user;
 if(!['owner','admin'].includes(u.role)||u.must_change_password||!/^[1-9]\d{0,14}$/.test(String(u.id)))fail(403,'Not permitted');
 return u;
}
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
 if(req.method!=='POST')return res.status(405).json({error:'Method not allowed'});
 let c;
 try{
  const b=typeof req.body==='string'?JSON.parse(req.body):req.body||{};
  if(!['studio_people','studio_create_with_manager'].includes(b.action))fail(400,'Invalid action');
  if(req.headers.origin){let origin;try{origin=new URL(req.headers.origin)}catch{fail(403,'Invalid origin')};if(origin.host!==req.headers.host||origin.protocol!=='https:')fail(403,'Invalid origin')}
  const u=await authenticate(req);
  c=await db().connect();
  await c.query('BEGIN');
  const actor=(await c.query('SELECT id,role,active,must_change_password FROM app_users WHERE id=$1 FOR SHARE',[u.id])).rows[0];
  if(!actor?.active||actor.must_change_password||!['owner','admin'].includes(actor.role))fail(403,'Not permitted');
  if(b.action==='studio_people'){
   if(!/^[1-9]\d{0,14}$/.test(String(b.studio_id)))fail(400,'Invalid studio');
   const studio=(await c.query('SELECT id,name,active FROM studios WHERE id=$1',[b.studio_id])).rows[0];if(!studio)fail(404,'Studio not found');
   const beneficiaries=(await c.query("SELECT id,code,name,batch,partner,category,active FROM beneficiaries WHERE studio_id=$1 AND code NOT LIKE 'DEMO-%' ORDER BY active DESC,name,id",[b.studio_id])).rows;
   const managers=(await c.query("SELECT id,username,display_name,active FROM app_users WHERE studio_id=$1 AND role='manager' ORDER BY active DESC,display_name,username",[b.studio_id])).rows;
   await c.query('COMMIT');return res.status(200).json({studio,beneficiaries,managers});
  }
  const name=field(b.name,150),display=field(b.display_name,100),username=field(b.username,100),password=b.password;
  if(!/^[A-Za-z0-9][A-Za-z0-9._@-]{2,99}$/.test(username))fail(400,'Use a valid login ID (3–100 characters)');
  if(typeof password!=='string'||password.length<12||Buffer.byteLength(password,'utf8')>72||password.includes('\u0000'))fail(400,'Use a password of at least 12 characters and at most 72 bytes');
  if(password!==b.confirm_password)fail(400,'Passwords do not match');
  await c.query('LOCK TABLE studios, app_users IN SHARE ROW EXCLUSIVE MODE');
  if((await c.query('SELECT 1 FROM studios WHERE lower(btrim(name))=lower($1)',[name])).rowCount)fail(409,'Studio name already exists');
  if((await c.query('SELECT 1 FROM app_users WHERE lower(username)=lower($1)',[username])).rowCount)fail(409,'Login ID already exists');
  const studio=(await c.query('INSERT INTO studios(name,active) VALUES($1,true) RETURNING id,name,active',[name])).rows[0];
  const manager=(await c.query("INSERT INTO app_users(username,display_name,password_hash,role,studio_id,active,must_change_password) VALUES($1,$2,crypt($3,gen_salt('bf',12)),'manager',$4,true,true) RETURNING id,username,display_name,studio_id,active,must_change_password",[username,display,password,studio.id])).rows[0];
  await c.query("INSERT INTO audit_log(actor_id,action,entity,entity_id,new_value) VALUES($1,'studio_create_with_manager','studio',$2,$3::jsonb)",[u.id,String(studio.id),JSON.stringify({studio,manager})]);
  await c.query('COMMIT');return res.status(201).json({studio,manager});
 }catch(e){if(c)try{await c.query('ROLLBACK')}catch{}const status=e.status|| (e.code==='23505'?409:500);return res.status(status).json({error:status===500?'Studio request failed. Check existing records before retrying.':e.status?e.message:'Studio name or login ID already exists'})}
 finally{if(c)c.release()}
};
