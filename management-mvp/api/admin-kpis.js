'use strict';
const legacy=require('./index.js');
const {Pool}=require('pg');
let pool;
function db(){if(!pool){if(!process.env.DATABASE_URL)throw new Error('Database not configured');const uri=new URL(process.env.DATABASE_URL);uri.searchParams.set('sslmode','verify-full');pool=new Pool({connectionString:uri.toString(),max:2,connectionTimeoutMillis:5000,idleTimeoutMillis:10000});}return pool;}
const failure=(status,message)=>Object.assign(new Error(message),{status});
async function authenticate(req){
 const handler=typeof legacy==='function'?legacy:legacy.default;
 if(typeof handler!=='function')throw failure(503,'Authentication unavailable');
 let payload;const headers={};const capture={statusCode:200,status(n){this.statusCode=n;return this},setHeader(k,v){headers[String(k).toLowerCase()]=v;return this},getHeader(k){return headers[String(k).toLowerCase()]},removeHeader(k){delete headers[String(k).toLowerCase()]},json(v){payload=v;return this},send(v){payload=typeof v==='string'?JSON.parse(v):v;return this},end(v){if(v)payload=typeof v==='string'?JSON.parse(v):v;return this}};
 await handler({...req,method:'POST',headers:req.headers,body:{action:'bootstrap'}},capture);
 if(capture.statusCode!==200||!payload?.user)throw failure(401,'Sign in again');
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
 }catch(e){const status=[400,401,403,503].includes(e.status)?e.status:500;return res.status(status).json({error:status===500?'Reporting temporarily unavailable':e.message});}
};
