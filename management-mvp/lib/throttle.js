'use strict';
// Fixed-window counters kept in Postgres so limits hold across function instances.
const crypto=require('node:crypto');
const TABLES={login_attempts:'username',diva_password_reset_throttle:'key',diva_rate_limits:'key'};
const digest=v=>crypto.createHash('sha256').update(String(v)).digest('hex').slice(0,32);

// Vercel sets x-real-ip / x-forwarded-for itself (client values are overwritten), so these are
// trustworthy there. Raw addresses are never stored: keys use a hash.
function clientIp(req){
 const h=req?.headers||{};
 const v=String(h['x-real-ip']||String(h['x-forwarded-for']||'').split(',')[0]||req?.socket?.remoteAddress||'').trim().slice(0,64);
 return v||'unknown';
}
const ipKey=req=>'ip:'+digest(clientIp(req));

function table(name){const col=TABLES[name];if(!col)throw new Error('Unknown throttle table');return col}
// Adds one to the counter and returns the new count.
async function bump(q,name,key,windowSeconds){
 const col=table(name);
 const r=await q(`INSERT INTO ${name}(${col},attempts) VALUES($1,1) ON CONFLICT(${col}) DO UPDATE SET attempts=CASE WHEN ${name}.window_start<now()-make_interval(secs=>$2::double precision) THEN 1 ELSE LEAST(${name}.attempts+1,1000000) END,window_start=CASE WHEN ${name}.window_start<now()-make_interval(secs=>$2::double precision) THEN now() ELSE ${name}.window_start END RETURNING attempts`,[key,windowSeconds]);
 return Number(r.rows[0].attempts);
}
// Current counts inside the window, without changing them.
async function peek(q,name,keys,windowSeconds){
 const col=table(name);
 const r=await q(`SELECT ${col} AS key,attempts FROM ${name} WHERE ${col}=ANY($1::text[]) AND window_start>=now()-make_interval(secs=>$2::double precision)`,[keys,windowSeconds]);
 return Object.fromEntries(r.rows.map(x=>[x.key,Number(x.attempts)]));
}
async function clear(q,name,keys){const col=table(name);await q(`DELETE FROM ${name} WHERE ${col}=ANY($1::text[])`,[keys])}

// Per-user limit for expensive actions (exports, all-studio dashboards). Fails open, with a
// log line, if migrations/20261216_01 has not been applied yet.
async function heavy(q,userId,group,limit,windowSeconds){
 try{
  const n=await bump(q,'diva_rate_limits','act:'+userId+':'+group,windowSeconds);
  if(n>limit){const e=new Error('Too many large requests. Wait a minute and try again.');e.status=429;e.retryAfter=windowSeconds;throw e}
 }catch(e){if(e.code==='42P01'){console.error(JSON.stringify({event:'rate_limit_table_missing'}));const unavailable=new Error('System configuration update required. Try again later.');unavailable.status=503;throw unavailable}throw e}
}
module.exports={clientIp,ipKey,digest,bump,peek,clear,heavy};
