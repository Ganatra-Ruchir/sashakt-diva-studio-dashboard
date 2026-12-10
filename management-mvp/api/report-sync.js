'use strict';
const crypto=require('node:crypto');
const {runConfigured,errorCode}=require('../lib/report-worker');
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','no-store');
 if(!['GET','POST'].includes(req.method))return res.status(405).json({error:'METHOD'});
 const secret=process.env.DIVA_REPORT_TRIGGER_SECRET||'';
 const expected=Buffer.from('Bearer '+secret),supplied=Buffer.from(req.headers.authorization||'');
 const bearer=secret.length>=32&&expected.length===supplied.length&&crypto.timingSafeEqual(expected,supplied);
 const oidc=(!bearer&&process.env.DIVA_REPORT_GITHUB_OIDC==='true'&&req.method==='POST'&&await require('../lib/report-oidc').verifyScheduler(String(req.headers.authorization||'').replace(/^Bearer /,'')));
 if(!bearer&&!oidc)return res.status(401).json({error:'UNAUTHORIZED'});
 if(process.env.DIVA_REPORT_ENABLED!=='true'||process.env.VERCEL_ENV!=='production')return res.status(503).json({error:'REPORT_DISABLED'});
 try{
  const r=await runConfigured();
  return res.status(['failed','partial','blocked'].includes(r.status)?503:200).json(r);
 }catch(e){return res.status(503).json({error:errorCode(e)})}
};
