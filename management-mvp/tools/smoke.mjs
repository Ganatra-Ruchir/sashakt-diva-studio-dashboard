import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {setTimeout as pause} from 'node:timers/promises';
const port=4197,origin='http://127.0.0.1:'+port;
const env={...process.env,NEXT_TELEMETRY_DISABLED:'1'};delete env.DATABASE_URL;
const child=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port',String(port)],{env,stdio:'inherit'});
try {
 let ready=false;
 for(let tries=0;tries<25&&!ready;tries++){try{ready=(await fetch(origin+'/',{signal:AbortSignal.timeout(1000)})).ok}catch{}if(!ready)await pause(1000)}
 assert.ok(ready,'Production server did not respond');
 for(const route of ['/','/studios','/batches','/attendance','/work','/reports','/integrity','/legacy/index.html','/erp-core.js','/legacy-admin-theme.css']){
  const r=await fetch(origin+route);assert.equal(r.status,200,route);assert.ok(r.headers.get('content-security-policy'),route+' CSP missing');console.log('Route OK',route);
 }
 const legacy=await fetch(origin+'/legacy/index.html');assert.match(await legacy.text(),/legacy-admin-theme\.css/,'Legacy admin theme must be linked');
 const theme=await fetch(origin+'/legacy-admin-theme.css');assert.match(await theme.text(),/\.owner-layout,\.admin-layout/,'Compatibility theme must be admin-scoped');
 const health=await fetch(origin+'/api?health=1');assert.equal(health.status,503);assert.equal((await health.json()).database,'not_configured');
 const r=await fetch(origin+'/api/studio',{method:'GET'});assert.equal(r.status,405);
 for(const route of ['/lib/db.js','/api/index.js','/.env','/package.json']){const res=await fetch(origin+route);assert.equal(res.status,404,route+' must not expose server source')}
 console.log('Production route smoke checks passed using no database.');
} finally {child.kill('SIGTERM')}
