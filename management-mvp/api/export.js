'use strict';
// RPT-01: owner spreadsheet exports. A separate function with its own time limit (vercel.json),
// so building a workbook never blocks the main API. Only the queries the chosen format needs run,
// and the file is returned as binary .xlsx instead of base64 inside JSON (about 25% smaller).
const {db,setLocalTimeout}=require('../lib/db.js');
const {sessionUser}=require('../lib/auth.js');
const errors=require('../lib/errors.js');
const throttle=require('../lib/throttle.js');
const reportDetails=require('../lib/report-details.js');
const buildXlsx=require('../lib/report-xlsx.js');

const MAX_BYTES=Math.floor(4.3*1024*1024); // Vercel refuses function responses over 4.5 MB
const MAX_ROWS=60000;                       // per sheet; the file-size limit applies first in practice
const FORMATS={all:'Diva-All-Reports',diva:'Diva-Data',production:'Production-Income',beneficiary:'Beneficiary-Daily-Income',verification:'Income-Verification',payments:'Payments'};
const LEGACY_SQL=`SELECT d.studio,d.source_batch batch,d.beneficiary_name beneficiary,d.source_row::text beneficiary_key,d.month_start::text AS "month",d.vendor,d.product,d.source_status,sum(d.amount)::text income FROM diva_archive_income_fact d WHERE true AND ($1::bigint IS NULL OR d.studio=(SELECT name FROM studios WHERE id=$1)) AND d.month_start BETWEEN date_trunc('month',$2::date)::date AND date_trunc('month',$3::date)::date AND ($4::text IS NULL OR regexp_replace(lower(d.source_batch),'[^a-z0-9]','','g')=regexp_replace(lower($4),'[^a-z0-9]','','g')) GROUP BY 1,2,3,4,5,6,7,8 ORDER BY 1,2,3,5,6,7 LIMIT ${MAX_ROWS+1}`;
const fail=(status,message)=>{const e=new Error(message);e.status=status;throw e};
const date=v=>{const s=String(v??'');if(!/^\d{4}-\d{2}-\d{2}$/.test(s)||Number.isNaN(Date.parse(s))||new Date(s).toISOString().slice(0,10)!==s)fail(400,'Invalid date');return s};
const text=(v,n)=>{const s=String(v??'').trim();if(!s||s.length>n)fail(400,'Invalid text field');return s};
const busy=new Set(); // one export at a time per owner on this instance

module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
 if(req.method!=='POST'){res.setHeader('Allow','POST');return res.status(405).json({error:'Method not allowed'})}
 let c,tx=false,owner=null;
 try{
  if(req.headers['sec-fetch-site']==='cross-site')fail(403,'Cross-site request blocked.');
  if(req.headers.origin){let o;try{o=new URL(req.headers.origin)}catch{fail(403,'Invalid origin')}if(o.host!==req.headers.host||o.protocol!=='https:')fail(403,'Invalid origin')}
  if(!String(req.headers['content-type']||'').toLowerCase().startsWith('application/json'))fail(415,'JSON required.');
  const b=typeof req.body==='string'?JSON.parse(req.body):req.body||{};
  const u=await sessionUser(req);
  if(u.role!=='owner'||u.must_change_password)fail(403,'Not permitted');
  const start=date(b.start),end=date(b.end);if(start>end||Date.parse(end)-Date.parse(start)>366*86400000)fail(400,'Choose up to one year');
  const format=b.format||'all';if(!FORMATS[format])fail(400,'Invalid report format');
  const sid=b.studio_id?String(b.studio_id):null;if(sid&&!/^\d{1,15}$/.test(sid))fail(400,'Invalid ID');
  const batch=b.batch?text(b.batch,100):null,beneficiary=b.beneficiary?text(b.beneficiary,100):null;
  if(busy.has(String(u.id)))fail(429,'An export is already being prepared. Wait for it to finish.');
  owner=String(u.id);busy.add(owner);
  c=await db().connect();const q=(s,p=[])=>c.query(s,p);
  await throttle.heavy(q,u.id,'export',40,600); // SEC-05: at most 40 files per 10 minutes (a 12-month export downloads as 12-13 monthly files)
  const actor=(await q('SELECT role,active,must_change_password FROM app_users WHERE id=$1',[u.id])).rows[0];
  if(!actor?.active||actor.must_change_password||actor.role!=='owner')fail(403,'Not permitted');
  await q('BEGIN READ ONLY');tx=true;await setLocalTimeout(c,100000);
  const args=[sid,start,end,batch];
  const legacy=['all','diva'].includes(format)?(await q(LEGACY_SQL,args)).rows:[];
  if(legacy.length>MAX_ROWS)fail(400,'Narrow the date range');
  const details=await reportDetails(q,args,beneficiary,format,{maxRows:MAX_ROWS});
  await q('COMMIT');tx=false;c.release();c=null; // free the connection before the CPU-heavy part
  const filteredLegacy=beneficiary?legacy.filter(r=>String(r.beneficiary).toLowerCase().includes(beneficiary.toLowerCase())):legacy;
  const file=await buildXlsx({start,end,batch,legacy:filteredLegacy,details,format,beneficiary,binary:true});
  if(file.length>MAX_BYTES)fail(413,'This export is too large for one file. Choose one studio, one format or a shorter date range.');
  const name=(batch&&batch.toLowerCase().startsWith('demo ')?'DEMO-':'')+FORMATS[format]+'-'+start+'-to-'+end+'.xlsx';
  res.setHeader('Content-Type','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition','attachment; filename="'+name+'"');
  res.setHeader('Content-Length',String(file.length));
  res.statusCode=200;return res.end(file);
 }catch(e){
  if(tx&&c)await c.query('ROLLBACK').catch(()=>{});
  if(e instanceof SyntaxError&&!e.code)e.status=400,e.message='Invalid JSON';
  return errors.send(req,res,'owner_export',e);
 }finally{if(owner)busy.delete(owner);c?.release()}
};
