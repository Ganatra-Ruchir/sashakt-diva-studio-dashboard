import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import Module from 'node:module';
const require=createRequire(import.meta.url);
const {batchMatches}=require('../lib/reporting-scope.js');
const integrity=require('../lib/data-integrity.js');
const filename=resolve('api/index.js'),m=new Module(filename);
m.filename=filename;m.paths=Module._nodeModulePaths(dirname(filename));
m._compile(readFileSync(filename,'utf8')+'\nmodule.exports.testRun=run;',filename);
const run=m.exports.testRun;
const admin={id:'1',role:'admin'},manager={id:'1',role:'manager',studio_id:'2'};
async function captured(user,action,params){
 const queries=[];
 const result=await run({query:async(sql,args)=>{queries.push({sql,args});return {rows:[{payload:{checks:[]}}]}}},user,action,params);
 return {queries,result};
}
const month={month:'2026-12-01',batch:'Batch-1',studio_id:'1'};
test('normalization preserves Unicode and uses bound batch parameters',()=>{
 const s=batchMatches('f.batch_at_work','$3');
 assert.match(s,/\$3::text IS NULL/);assert.match(s,/\[\[:space:\]_-\]/);assert.doesNotMatch(s,/a-z0-9/);
});
test('manager history summary and detail use immutable work batch and manager studio',async()=>{
 const {queries}=await captured(manager,'manager_history',month);
 assert.equal(queries.length,2);
 for(const {sql,args} of queries){assert.match(sql,/regexp_replace\(btrim\(coalesce\(f\.batch_at_work/);assert.equal(args[0],'2');assert.doesNotMatch(sql,/coalesce\(b\.batch/)}
});
test('monthly dashboard independently slices earnings and pending by snapshots',async()=>{
 const {queries}=await captured(admin,'admin_live_dashboard',month);
 assert.match(queries[0].sql,/coalesce\(f\.batch_at_work/);
 assert.match(queries[0].sql,/coalesce\(w\.batch_at_assignment/);
 assert.match(queries[1].sql,/coalesce\(f\.batch_at_work/);
});
test('impact report includes historical batches and matches snapshots',async()=>{
 const {queries}=await captured(admin,'impact_live',{...month,start:'2026-12-01',end:'2026-12-28'});
 assert.match(queries[0].sql,/coalesce\(f\.batch_at_work/);
 assert.match(queries[0].sql,/coalesce\(w\.batch_at_assignment/);
 assert.match(queries[0].sql,/UNION SELECT f\.batch_at_work/);
});
test('operations retains historical-only beneficiaries without counting them as active',async()=>{
 const {queries}=await captured(admin,'operational_dashboard',month);
 const sql=queries[0].sql;
 assert.match(sql,/EXISTS \(SELECT 1 FROM diva_production_fact f/);
 assert.match(sql,/\(b.active AND b.current_batch_match\) active/);
 assert.match(sql,/coalesce\(f\.batch_at_work/);
 assert.match(sql,/b.current_batch_match WHERE a.work_date/);
});
test('manager earnings includes historical facts and filters pending independently',async()=>{
 const {queries}=await captured(manager,'manager_dashboard',month);
 assert.match(queries[0].sql,/coalesce\(f\.batch_at_work/);
 assert.match(queries[0].sql,/OR f.allocation_id IS NOT NULL/);
 assert.match(queries[1].sql,/coalesce\(a\.batch_at_assignment/);
});
test('integrity monitor is read-only and owner/admin scoped',async()=>{
 const {queries}=await captured(admin,'data_integrity',{});
 assert.equal(queries.length,1);assert.equal(queries[0].sql,integrity.SQL);
 for (const role of ['manager','beneficiary']) await assert.rejects(()=>captured({role,studio_id:'1'},'data_integrity',{}),e=>e.status===403);
 assert.ok(integrity.checks.length>=20);
 assert.equal(new Set(integrity.checks.map(c=>c[0])).size,integrity.checks.length);
});
