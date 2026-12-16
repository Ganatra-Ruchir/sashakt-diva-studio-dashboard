#!/usr/bin/env node
'use strict';
// SEC-08 recovery path: reset an OWNER password from a trusted computer, outside the web app.
// The web app no longer lets one owner reset another alone (two-owner approval is required),
// so this script covers the case where fewer than three owners are active.
//
// Usage (from management-mvp):
//   DATABASE_URL="postgres://..." node scripts/owner-reset.js <owner-username> "<your name / reason>"
//
// It prints a one-time temporary password once. The owner must change it at next sign-in.
// All of that owner's sessions are ended, and the reset is written to audit_log.
const crypto=require('crypto');
const {Client}=require('pg');
const {verifiedConnectionString}=require('../lib/db-config.js');
const passwords=require('../lib/password.js');

async function main(){
  const [nameArg,reasonArg]=process.argv.slice(2);
  const username=String(nameArg||'').trim().toLowerCase();
  const reason=String(reasonArg||'').trim().slice(0,200);
  if(!username||!reason){console.error('Usage: node scripts/owner-reset.js <owner-username> "<who is running this and why>"');process.exit(2)}
  // 20 random characters from an unambiguous alphabet (about 115 bits).
  const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  const temporary=Array.from(crypto.randomBytes(20),x=>alphabet[x%alphabet.length]).join('');
  const c=new Client({connectionString:verifiedConnectionString(),connectionTimeoutMillis:10000});
  await c.connect();
  try{
    await c.query('BEGIN');
    const r=await c.query("SELECT id FROM app_users WHERE lower(username)=$1 AND role='owner' AND active FOR UPDATE",[username]);
    if(r.rowCount!==1)throw new Error('No active owner account with that username.');
    const id=r.rows[0].id;const hash=await passwords.hashForRelease((s,p)=>c.query(s,p),temporary);
    await c.query('UPDATE app_users SET password_hash=$1,must_change_password=true WHERE id=$2',[hash,id]);
    await c.query('DELETE FROM sessions WHERE user_id=$1',[id]);
    await c.query("DELETE FROM login_attempts WHERE username=$1 OR username=$2 OR right(username,length($3))=$3",[username,'fail:u:'+username,'|u:'+username]);
    await c.query('INSERT INTO audit_log(actor_id,action,entity,entity_id,new_value) VALUES(NULL,$1,$2,$3,$4::jsonb)',['owner_reset_offline','app_users',String(id),JSON.stringify({username,reason,host:require('os').hostname()})]);
    await c.query('COMMIT');
    console.log('\nPassword reset for owner "'+username+'".');
    console.log('Temporary password (shown once — give it to the owner in person or by phone):\n\n  '+temporary+'\n');
    console.log('They must choose a new password at next sign-in. All their sessions were ended.');
  }catch(e){await c.query('ROLLBACK').catch(()=>{});console.error('Reset failed: '+e.message);process.exitCode=1}
  finally{await c.end()}
}
main().catch(e=>{console.error(e.message);process.exit(1)});
