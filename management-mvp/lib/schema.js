'use strict';
// Detects optional columns added by migrations/20261216_01_audit_fixes.sql, so a deploy that
// reaches production before the migration keeps working with the previous behaviour.
// Positive answers are cached for the life of the instance, negative ones for one minute.
const cache=new Map();
async function hasColumn(q,table,column){
 const k=table+'.'+column,hit=cache.get(k);
 if(hit&&(hit.ok||Date.now()-hit.at<60000))return hit.ok;
 const r=await q('SELECT 1 FROM information_schema.columns WHERE table_schema=current_schema() AND table_name=$1 AND column_name=$2',[table,column]);
 cache.set(k,{ok:r.rowCount>0,at:Date.now()});
 return r.rowCount>0;
}
async function hasTable(q,table){
 const k='table:'+table,hit=cache.get(k);
 if(hit&&(hit.ok||Date.now()-hit.at<60000))return hit.ok;
 const r=await q('SELECT to_regclass($1) IS NOT NULL AS ok',[table]);
 cache.set(k,{ok:r.rows[0].ok===true,at:Date.now()});
 return r.rows[0].ok===true;
}
module.exports={hasColumn,hasTable};
