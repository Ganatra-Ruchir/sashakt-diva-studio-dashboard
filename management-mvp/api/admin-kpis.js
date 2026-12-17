'use strict';
const {db}=require('../lib/db.js');
const {sessionUser}=require('../lib/auth.js');
const errors=require('../lib/errors.js');
const failure=(status,message)=>Object.assign(new Error(message),{status});
async function authenticate(req){
 const payload={user:await sessionUser(req)};
 const u=payload.user;if(!['owner','admin'].includes(u.role)||u.must_change_password||!/^[1-9]\d{0,14}$/.test(String(u.id)))throw failure(403,'Not permitted');
 return u;
}
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','private, no-store, max-age=0');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Vary','Cookie');if(req.method!=='POST'){res.setHeader('Allow','POST');return res.status(405).json({error:'Method not allowed'});}
 try{
 await authenticate(req);
 const body=typeof req.body==='string'?JSON.parse(req.body):req.body||{};
 const month=String(body.month||'');
 if(!/^20\d{2}-(0[1-9]|1[0-2])$/.test(month))throw failure(400,'Select a valid month');
 const result=await db().query('SELECT * FROM public.diva_admin_kpis_v1 WHERE month_start=$1::date ORDER BY studio',[month+'-01']);
 return res.status(200).json({rows:result.rows,asOf:new Date().toISOString()});
 }catch(e){const k=errors.classify(e),status=[400,401,403,429,503].includes(k.status)?k.status:500;errors.log(req,'admin_kpis',e,status);if(k.retry)res.setHeader('Retry-After',String(k.retry));return res.status(status).json({error:status===500?'Reporting temporarily unavailable':k.message});}
};
