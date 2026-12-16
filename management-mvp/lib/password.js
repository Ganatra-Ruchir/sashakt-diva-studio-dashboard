'use strict';
// Password hashing in Node (libuv thread pool) instead of pgcrypto crypt() inside Postgres.
// bcrypt cost 12 in the database used about 0.55 s of shared database CPU per login, so a
// burst of logins stalled every other request. scrypt runs on the function's own CPU.
// Format: scrypt$N$r$p$salt(base64)$key(base64). Legacy bcrypt hashes ($2a$/$2b$) are
// verified once with the database and replaced by an scrypt hash on the next successful login.
// N=2^14,r=8,p=1: about 60 ms and 16 MiB per hash (similar CPU time to bcrypt cost 10, plus
// memory hardness). Passwords are at least 12 characters. Raise N later: needsRehash()
// upgrades stored hashes automatically at login.
const crypto=require('node:crypto');
const {promisify}=require('node:util');
const scrypt=promisify(crypto.scrypt);
const CURRENT={N:16384,r:8,p:1,keylen:32};
const MAXMEM=128*1024*1024;
const FORMAT=/^scrypt\$(\d{4,7})\$(\d{1,2})\$(\d{1,2})\$([A-Za-z0-9+/]{22,24}={0,2})\$([A-Za-z0-9+/]{43,88}={0,2})$/;

function parse(stored){
 const m=FORMAT.exec(String(stored||''));if(!m)return null;
 const N=Number(m[1]),r=Number(m[2]),p=Number(m[3]);
 if(N<1024||N>1048576||(N&(N-1))!==0||r<1||r>32||p<1||p>16)return null;
 return {N,r,p,salt:Buffer.from(m[4],'base64'),key:Buffer.from(m[5],'base64')};
}
async function hashPassword(password){
 const salt=crypto.randomBytes(16);
 const key=await scrypt(String(password).normalize('NFC'),salt,CURRENT.keylen,{N:CURRENT.N,r:CURRENT.r,p:CURRENT.p,maxmem:MAXMEM});
 return ['scrypt',CURRENT.N,CURRENT.r,CURRENT.p,salt.toString('base64'),key.toString('base64')].join('$');
}
async function verifyScrypt(password,stored){
 const x=parse(stored);if(!x)return false;
 const key=await scrypt(String(password).normalize('NFC'),x.salt,x.key.length,{N:x.N,r:x.r,p:x.p,maxmem:MAXMEM});
 return key.length===x.key.length&&crypto.timingSafeEqual(key,x.key);
}
const isScrypt=stored=>parse(stored)!==null;
const isLegacyBcrypt=stored=>/^\$2[abxy]\$\d{2}\$[./A-Za-z0-9]{53}$/.test(String(stored||''));
const needsRehash=stored=>{const x=parse(stored);return !x||x.N!==CURRENT.N||x.r!==CURRENT.r||x.p!==CURRENT.p};
// Same work for unknown or inactive usernames, so response time does not reveal which exist.
let dummy;
async function burn(password){dummy=dummy||await hashPassword(crypto.randomBytes(24).toString('base64'));await verifyScrypt(password,dummy);return false}
// verify(password, stored, legacyCheck): legacyCheck(password, stored) -> boolean via the DB.
async function verify(password,stored,legacyCheck){
 if(isScrypt(stored))return verifyScrypt(password,stored);
 if(isLegacyBcrypt(stored)&&typeof legacyCheck==='function')return !!(await legacyCheck(password,stored));
 return burn(password);
}
// New passwords: 12-64 characters, no NUL (same rule the screens already show).
function validNew(password,label='Password'){
 const pw=typeof password==='string'?password:'';
 if(pw.length<12||pw.length>64||pw.includes('\u0000')){const e=new Error(label+' must be 12–64 characters');e.status=400;throw e}
 return pw;
}
// Database check for legacy bcrypt hashes; q is a query function (sql, params).
// Preserve rollback compatibility until a dual-format production baseline is verified.
const hashForRelease=async(q,password)=>{if(String(password).includes('\u0000')||Buffer.byteLength(String(password),'utf8')>72){const e=new Error('Password must not exceed 72 UTF-8 bytes or contain a NUL character');e.status=400;throw e}return (await q("SELECT crypt($1,gen_salt('bf',12)) AS hash",[password])).rows[0].hash};
const legacyCheck=q=>async(password,stored)=>(await q('SELECT crypt($1,$2::text)=$2::text AS ok',[password,stored])).rows[0]?.ok===true;
module.exports={hashForRelease,hashPassword,verify,verifyScrypt,isScrypt,isLegacyBcrypt,needsRehash,burn,validNew,legacyCheck,CURRENT};
