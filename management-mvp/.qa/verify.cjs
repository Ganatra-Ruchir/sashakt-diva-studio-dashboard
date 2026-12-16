'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const m=JSON.parse(fs.readFileSync('.qa/original-hashes.json','utf8'));
// Reviewed changes: TLS (earlier) and the Dec 2026 audit fixes (shared pool, Node password hashing, error logging, studio-vendor table, binary export).
const reviewedTlsHashes={"api/admin-kpis.js":"016d2f0ba20c2edfa38fcd7e2a01d5a0ad797812","api/catalog.js":"4c8ac9458b480727245cf91a4099d273903dc16b","api/roster.js":"8692b7cf4a7f04486864228217abf8bb1561a811","api/studio.js":"dee92671563fedfcca5afac2b8369f7462433eab","lib/report-xlsx.js":"522672bf13e03e9bb00cf9f267ec1a97ca28987f"};
for(const {file,sha} of m){if(file==='app/index.html'){assert.ok(!fs.existsSync(file),'app/index.html must stay removed: index.html is the single app shell');continue}if(!['lib/report-details.js','package.json','vercel.json','api/index.js','api/storage.js','index.html','work-order-flow.js','ux-audit.js','README.md','api/roster.js','api/studio.js'].includes(file))assert.equal(crypto.createHash('sha1').update(fs.readFileSync(file)).digest('hex'),file==='batch-filters.js'?'105114c26f41b493be315eee6bc6f0be28439e78':(reviewedTlsHashes[file]||sha),'Unexpected source change: '+file);if(file.endsWith('.js'))new vm.Script(fs.readFileSync(file,'utf8'),{filename:file})}
for(const file of ['api/export.js','lib/auth.js','lib/db.js','lib/errors.js','lib/password.js','lib/schema.js','lib/throttle.js','lib/manager-policy.js','erp-core.js','erp-ui.js','manager-entry-window.js','scripts/owner-reset.js'])new vm.Script(fs.readFileSync(file,'utf8').replace(/^#!.*\n/,''),{filename:file});
const s=fs.readFileSync('lib/report-details.js','utf8');const ctx={module:{exports:{}},require};vm.runInNewContext(s+'\nmodule.exports.__qa={normal,cents,addCents};',ctx,{filename:'report-details.js'});
const {normal,cents,addCents}=ctx.module.exports.__qa;let pass=0;
function test(name,fn){fn();pass++;console.log('DIVA_TEST PASS '+name)}
for(const [a,b] of [['Batch-7','batch7'],[' BATCH_7 ','batch7'],['બેચ ૭','બેચ૭'],['बैच ७','बैच७'],['E\u0301','é'],[null,'']])test('batch normalization '+String(a),()=>assert.equal(normal(a),b));
test('distinct Gujarati batch labels',()=>assert.notEqual(normal('બેચ એક'),normal('બેચ બે')));
for(const [a,b] of [['2.50',250],['1.255',126],['1.005',101],['0',0],['0.0049',0],['0.005',1],['-1.255',-125],['-1.256',-126],['1e-2',1],['999999999.99',99999999999],['90071992547409.91',9007199254740991],[1.255,126]])test('exact cents '+a,()=>assert.equal(cents(a),b));
for(const v of [null,undefined,'','NaN',Infinity,'1.2.3','90071992547409.92','1e101'])test('invalid amount rejected',()=>assert.throws(()=>cents(v)));
test('safe addition',()=>assert.equal(addCents(125,125),250));
test('unsafe total rejected',()=>assert.throws(()=>addCents(Number.MAX_SAFE_INTEGER,1)));
test('null verification excluded',()=>assert.ok(s.includes('rows.length&&v.verified_income!=null&&total===cents(v.verified_income)')));
test('large export guard preserved',()=>assert.ok(s.includes('opts.maxRows:20000')&&s.includes('all[name].length>cap')&&s.includes('balances.length>cap')));
test('storage transaction markers preserved',()=>{const v=fs.readFileSync('api/storage.js','utf8');assert.ok(v.includes('FOR UPDATE')&&v.includes("c.query('BEGIN')")&&v.includes("c.query('COMMIT')")&&v.includes("c.query('ROLLBACK')"))});
test('zero-based pagination retained',()=>assert.ok(fs.readFileSync('api/index.js','utf8').includes('count(b.page??0)')));
test('explicit category matching retained',()=>assert.ok(fs.readFileSync('batch-filters.js','utf8').includes('b.category===s.category.value')));
console.log('DIVA_TEST_TOTAL '+pass+' passed; no database or HTTP requests');
console.log('DIVA_UNCHANGED_SOURCE_HASHES_OK');
