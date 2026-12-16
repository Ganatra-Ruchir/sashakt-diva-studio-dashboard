'use strict';
// One connection pool per function instance, shared by every API module loaded in that
// instance (api/storage.js, api/roster.js etc. also load api/index.js for authentication,
// so separate pools used to hold connections twice). TLS is always verified (db-config.js).
const {Pool}=require('pg');
const {verifiedConnectionString}=require('./db-config.js');

const int=(v,d,min,max)=>{const n=Number.parseInt(v??'',10);return Number.isFinite(n)?Math.min(max,Math.max(min,n)):d};
function settings(){
 return {
  max:int(process.env.DB_POOL_MAX,10,1,50),
  connectionTimeoutMillis:int(process.env.DB_CONNECT_TIMEOUT_MS,5000,1000,30000),
  statementMs:int(process.env.DB_STATEMENT_TIMEOUT_MS,12000,1000,600000),
  lockMs:int(process.env.DB_LOCK_TIMEOUT_MS,5000,500,60000),
  idleTxMs:int(process.env.DB_IDLE_TX_TIMEOUT_MS,20000,1000,600000)
 };
}
// Startup timeouts are sent as connection parameters on direct connections. Pooled endpoints
// (PgBouncer, host contains "-pooler") may reject unknown startup parameters, so there the
// role-level defaults from migrations/20261216_02_role_timeouts.sql apply instead.
function usesStartupTimeouts(connectionString){
 if(process.env.DB_STARTUP_TIMEOUTS==='off')return false;
 try{return !/-pooler\./i.test(new URL(connectionString).hostname)}catch{return false}
}
let pool;
function db(){
 if(!pool){
  const s=settings(),connectionString=verifiedConnectionString();
  const timeouts=usesStartupTimeouts(connectionString)?{statement_timeout:s.statementMs,lock_timeout:s.lockMs,idle_in_transaction_session_timeout:s.idleTxMs}:{};
  pool=new Pool({connectionString,max:s.max,connectionTimeoutMillis:s.connectionTimeoutMillis,idleTimeoutMillis:10000,...timeouts});
  pool.on('error',e=>console.error(JSON.stringify({event:'db_pool_error',code:e.code||e.name})));
 }
 return pool;
}
// Longer statement limit for one transaction (used by exports). SET LOCAL ends with the
// transaction, so it is safe on pooled (transaction-mode) connections too.
async function setLocalTimeout(client,ms){
 const v=int(ms,12000,1000,600000);
 await client.query("SELECT set_config('statement_timeout',$1,true)",[String(v)]);
}
module.exports={db,setLocalTimeout,settings};
