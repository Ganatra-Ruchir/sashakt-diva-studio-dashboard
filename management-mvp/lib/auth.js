'use strict';
// Session check for the secondary APIs, through api/index.js with action "me". The old
// "bootstrap" action also ran the full data query on every storage/roster/report call.
// Only a missing or expired session becomes 401; overload (503) and rate limits pass through,
// so a busy database no longer shows people a false "Sign in again".
function failure(status,message,retry){const e=new Error(message);e.status=status;if(retry)e.retryAfter=retry;return e}
async function sessionUser(req){
 const legacy=require('../api/index.js');
 const handler=typeof legacy==='function'?legacy:legacy.default;
 if(typeof handler!=='function')throw failure(503,'Authentication unavailable');
 let payload;const headers={};
 const parse=v=>{try{return typeof v==='string'?JSON.parse(v):v}catch{return undefined}};
 const capture={statusCode:200,status(n){this.statusCode=n;return this},setHeader(k,v){headers[String(k).toLowerCase()]=v;return this},getHeader(k){return headers[String(k).toLowerCase()]},removeHeader(k){delete headers[String(k).toLowerCase()]},json(v){payload=v;return this},send(v){payload=parse(v);return this},end(v){if(v)payload=parse(v);return this}};
 await handler({method:'POST',headers:req.headers,cookies:req.cookies,socket:req.socket,query:{},url:'/api',body:{action:'me'}},capture);
 const s=capture.statusCode;
 if(s===429||s>=500)throw failure(s===429?429:503,(s===429&&payload?.error)||'The system is busy. Wait a few seconds and try again.',Number(headers['retry-after'])||5);
 if(s!==200||!payload?.user)throw failure(401,'Sign in again.');
 return payload.user;
}
module.exports={sessionUser};
