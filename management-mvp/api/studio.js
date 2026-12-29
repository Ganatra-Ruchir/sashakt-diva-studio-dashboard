'use strict';
const crypto=require('node:crypto');
const {db}=require('../lib/db.js');
const {sessionUser}=require('../lib/auth.js');
const errors=require('../lib/errors.js');
const passwords=require('../lib/password.js');
const fail=(status,message)=>{throw Object.assign(new Error(message),{status})};
const field=(v,max,label)=>{if(typeof v!=='string'||!v.trim()||v.trim().length>max)fail(400,'Enter a valid '+label+' (up to '+max+' characters)');return v.trim()};
async function authenticate(req){
 const payload={user:await sessionUser(req)};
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
  if(!['studio_people','studio_create_with_manager','studio_activate'].includes(b.action))fail(400,'Invalid action');
  if(req.headers.origin){let origin;try{origin=new URL(req.headers.origin)}catch{fail(403,'Invalid origin')};if(origin.host!==req.headers.host||origin.protocol!=='https:')fail(403,'Invalid origin')}
  const u=await authenticate(req);
  c=await db().connect();
  await c.query('BEGIN');
  if(b.action==='studio_create_with_manager')await c.query('LOCK TABLE studios, app_users IN SHARE ROW EXCLUSIVE MODE');
  const actor=(await c.query('SELECT id,role,active,must_change_password FROM app_users WHERE id=$1 FOR SHARE',[u.id])).rows[0];
  if(!actor?.active||actor.must_change_password||!['owner','admin'].includes(actor.role))fail(403,'Not permitted');
  if(b.action==='studio_people'){
   if(!/^[1-9]\d{0,14}$/.test(String(b.studio_id)))fail(400,'Invalid studio');
   const studio=(await c.query('SELECT id,name,active FROM studios WHERE id=$1',[b.studio_id])).rows[0];if(!studio)fail(404,'Studio not found');
   const beneficiaries=(await c.query("SELECT id,code,name,batch,partner,category,active FROM beneficiaries WHERE studio_id=$1 AND code NOT LIKE 'DEMO-%' ORDER BY active DESC,name,id",[b.studio_id])).rows;
   const managers=(await c.query("SELECT id,username,display_name,active FROM app_users WHERE studio_id=$1 AND role='manager' ORDER BY active DESC,display_name,username",[b.studio_id])).rows;
   await c.query('COMMIT');return res.status(200).json({studio,beneficiaries,managers});
  }
  if(b.action==='studio_activate'){
   if(!/^[1-9]\d{0,14}$/.test(String(b.studio_id)))fail(400,'Invalid studio');
   const before=(await c.query('SELECT id,name,active FROM studios WHERE id=$1 FOR UPDATE',[b.studio_id])).rows[0];
   if(!before)fail(404,'Studio not found');
   if(before.active){await c.query('COMMIT');return res.status(200).json({studio:before,unchanged:true})}
   const studio=(await c.query('UPDATE studios SET active=true WHERE id=$1 RETURNING id,name,active',[b.studio_id])).rows[0];
   await c.query("INSERT INTO audit_log(actor_id,action,entity,entity_id,old_value,new_value) VALUES($1,'studio_activate','studio',$2,$3::jsonb,$4::jsonb)",[u.id,String(studio.id),JSON.stringify(before),JSON.stringify(studio)]);
   await c.query('COMMIT');return res.status(200).json({studio});
  }
  const name=field(b.name,150,'studio name'),display=field(b.display_name,100,'manager name'),username=field(b.username,100,'login ID');
  const generated=!b.password&&!b.confirm_password,password=generated?'Dv!'+crypto.randomBytes(18).toString('hex'):b.password;
  if(!/^[A-Za-z0-9][A-Za-z0-9._@-]{2,99}$/.test(username))fail(400,'Use a valid login ID (3–100 characters)');
  if(typeof password!=='string'||password.length<12||Buffer.byteLength(password,'utf8')>72||password.includes('\u0000'))fail(400,'Use a password of at least 12 characters and at most 72 bytes');
  if(!generated&&password!==b.confirm_password)fail(400,'Passwords do not match');
  if((await c.query('SELECT 1 FROM studios WHERE lower(btrim(name))=lower($1)',[name])).rowCount)fail(409,'Studio name already exists');
  if((await c.query('SELECT 1 FROM app_users WHERE lower(username)=lower($1)',[username])).rowCount)fail(409,'Login ID already exists');
  const studio=(await c.query('INSERT INTO studios(name,active) VALUES($1,true) RETURNING id,name,active',[name])).rows[0];
  const manager=(await c.query("INSERT INTO app_users(username,display_name,password_hash,role,studio_id,active,must_change_password) VALUES($1,$2,$3,'manager',$4,true,true) RETURNING id,username,display_name,studio_id,active,must_change_password",[username,display,await passwords.hashForRelease((s,p)=>c.query(s,p),password),studio.id])).rows[0];
  await c.query("INSERT INTO audit_log(actor_id,action,entity,entity_id,new_value) VALUES($1,'studio_create_with_manager','studio',$2,$3::jsonb)",[u.id,String(studio.id),JSON.stringify({studio,manager})]);
  await c.query('COMMIT');return res.status(201).json({studio,manager,...(generated?{temporary_password:password}:{})});
 }catch(e){if(c)try{await c.query('ROLLBACK')}catch{}const k=errors.classify(e),status=k.status;errors.log(req,'studio',e,status);if(k.retry)res.setHeader('Retry-After',String(k.retry));return res.status(status).json({error:status===500?'Studio request failed. Check existing records before retrying.':e.status?e.message:e.code==='23505'?'Studio name or login ID already exists':k.message})}
 finally{if(c)c.release()}
};
