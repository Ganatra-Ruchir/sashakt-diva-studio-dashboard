'use strict';
const crypto=require('node:crypto');
const ISS='https://token.actions.githubusercontent.com';
const AUD='https://diva-studio-management.vercel.app/api/report-sync';
const REPO='Ganatra-Ruchir/sashakt-diva-studio-dashboard';
const REPO_ID='1428219045',OWNER_ID='109776472';
const WORKFLOW=REPO+'/.github/workflows/diva-report-scheduler.yml@refs/heads/main';
function decode(x){
 if(!/^[A-Za-z0-9_-]+$/.test(x))throw Error('OIDC_ENCODING');
 return JSON.parse(Buffer.from(x,'base64url').toString('utf8'));
}
async function keys(){
 const r=await fetch(ISS+'/.well-known/jwks',{redirect:'error',signal:AbortSignal.timeout(5000)});
 if(!r.ok)throw Error('OIDC_KEYS');return (await r.json()).keys;
}
async function verifyScheduler(token,{loadKeys=keys,now=Math.floor(Date.now()/1000)}={}){
 try{
  if(typeof token!=='string'||token.length>16000)return false;
  const p=token.split('.');if(p.length!==3)return false;
  const h=decode(p[0]),c=decode(p[1]);
  if(h.alg!=='RS256'||typeof h.kid!=='string'||h.crit||c.iss!==ISS||c.aud!==AUD)return false;
  if(![c.iat,c.nbf,c.exp].every(Number.isSafeInteger)||c.iat>now+30||c.nbf>now+30||c.exp<=now||c.exp-c.iat>600||now-c.iat>600)return false;
  if(c.repository!==REPO||String(c.repository_id)!==REPO_ID||String(c.repository_owner_id)!==OWNER_ID||c.ref!=='refs/heads/main'||c.workflow_ref!==WORKFLOW||!['schedule','workflow_dispatch'].includes(c.event_name))return false;
  const j=(await loadKeys()).find(x=>x.kid===h.kid&&x.kty==='RSA'&&(!x.alg||x.alg==='RS256')&&(!x.use||x.use==='sig'));
  if(!j)return false;
  return crypto.verify('RSA-SHA256',Buffer.from(p[0]+'.'+p[1]),crypto.createPublicKey({key:j,format:'jwk'}),Buffer.from(p[2],'base64url'));
 }catch{return false}
}
module.exports={verifyScheduler,ISS,AUD,REPO,REPO_ID,OWNER_ID,WORKFLOW};
