'use strict';
// Maps errors to HTTP responses and logs server-side failures with enough context to
// investigate (action, database error code, Vercel request id). No request data is logged.
const BUSY=new Set(['57014','55P03','40001','40P01','53300','57P01','08006','08001','08003']);
function classify(e){
 if(e&&e.status)return {status:e.status,message:e.message,retry:e.retryAfter};
 const code=e&&e.code,msg=String(e&&e.message||'');
 if(code==='23505')return {status:409,message:'Record already exists'};
 if(code==='23503')return {status:409,message:'Record links to an invalid or unavailable related record. Refresh and retry.'};
 if(code==='23514')return {status:409,message:'Invalid record'};
 if(BUSY.has(code)||/timeout exceeded when trying to connect|Connection terminated|ECONNRESET|ETIMEDOUT/i.test(msg))
  return {status:503,message:'The system is busy. Wait a few seconds and try again.',retry:5};
 return {status:500,message:'Request failed'};
}
function log(req,action,e,status){
 if(status<500&&status!==429)return;
 console.error(JSON.stringify({event:'api_error',action:String(action||'').slice(0,40),status,code:(e&&(e.code||e.name))||null,
  message:String(e&&e.message||'').replace(/\s+/g,' ').slice(0,160),request_id:req?.headers?.['x-vercel-id']||null}));
}
// Sends the error response; returns the response.
function send(req,res,action,e){
 const c=classify(e);log(req,action,e,c.status);
 if(c.retry)res.setHeader('Retry-After',String(c.retry));
 return res.status(c.status).json({error:c.message});
}
module.exports={classify,log,send};
