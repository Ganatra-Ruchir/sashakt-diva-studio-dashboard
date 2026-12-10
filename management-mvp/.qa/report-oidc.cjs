'use strict';
const assert=require('node:assert/strict'),crypto=require('node:crypto'),oidc=require('../lib/report-oidc');
const key=crypto.generateKeyPairSync('rsa',{modulusLength:2048});
const pub={...key.publicKey.export({format:'jwk'}),kid:'fixture',alg:'RS256',use:'sig'};
const now=1800000000;
const claims={iss:oidc.ISS,aud:oidc.AUD,iat:now,nbf:now,exp:now+300,repository:oidc.REPO,repository_id:oidc.REPO_ID,repository_owner_id:oidc.OWNER_ID,ref:'refs/heads/main',workflow_ref:oidc.WORKFLOW,event_name:'schedule'};
const enc=o=>Buffer.from(JSON.stringify(o)).toString('base64url');
function sign(c,h={alg:'RS256',kid:'fixture'}){const s=enc(h)+'.'+enc(c);return s+'.'+crypto.sign('RSA-SHA256',Buffer.from(s),key.privateKey).toString('base64url')}
const verify=t=>oidc.verifyScheduler(t,{now,loadKeys:async()=>[pub]});
(async()=>{
 assert.equal(await verify(sign(claims)),true);
 assert.equal(await verify(sign({...claims,event_name:'workflow_dispatch'})),true);
 for(const c of [{aud:'wrong'},{iss:'https://wrong.invalid'},{ref:'refs/heads/preview'},{repository_id:'0'},{repository_owner_id:'0'},{workflow_ref:'other'},{event_name:'pull_request'},{exp:now-1},{nbf:now+60},{iat:now-1000},{exp:now+1000}]){
  assert.equal(await verify(sign({...claims,...c})),false);
 }
 assert.equal(await verify(sign(claims,{alg:'none',kid:'fixture'})),false);
 const p=sign(claims).split('.');p[1]=enc({...claims,event_name:'workflow_dispatch'});
 assert.equal(await verify(p.join('.')),false);
 assert.equal(await oidc.verifyScheduler(sign(claims),{now,loadKeys:async()=>[]}),false);
 console.log('OIDC_TOTAL 16 passed; signed fixture tokens, no live scheduler activation');
})().catch(e=>{console.error(e);process.exitCode=1});
