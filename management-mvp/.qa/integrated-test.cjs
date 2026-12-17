'use strict';const assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm'),p=require('../lib/manager-policy.js');let pass=0;
function t(name,fn){fn();pass++;console.log('INTEGRATED_TEST PASS '+name)}
const before=new Date('2026-12-08T18:29:59Z'),after=new Date('2026-12-08T18:30:00Z');
t('IST midnight previous',()=>assert.equal(p.istDay(before),'2026-12-08'));
t('IST midnight next',()=>assert.equal(p.istDay(after),'2026-12-09'));
for(const d of ['2026-12-07','2026-12-08','2026-12-09'])t('manager accepts '+d,()=>assert.equal(p.managerDay(d,'manager',after),d));
for(const d of ['2026-12-06','2026-12-10','2026-02-30','',null])t('manager rejects '+d,()=>assert.throws(()=>p.managerDay(d,'manager',after)));
t('admin historical date',()=>assert.equal(p.managerDay('2025-01-01','admin',after),'2025-01-01'));
t('admin rejects future',()=>assert.throws(()=>p.managerDay('2026-12-10','admin',after)));
t('year boundary',()=>assert.equal(p.shiftDay('2027-01-01',-2),'2026-12-30'));
t('leap boundary',()=>assert.equal(p.shiftDay('2028-03-01',-2),'2028-02-28'));
t('username case and trim',()=>assert.equal(p.username('  TeST  '),'test'));
for(const u of [null,{},'', ' '.repeat(5)])t('invalid username',()=>assert.throws(()=>p.username(u)));
const core=fs.readFileSync('api/index.js','utf8'),storage=fs.readFileSync('api/storage.js','utf8');t('studio scoping remains',()=>assert.ok(core.includes('admin(u)?id(b.studio_id):id(u.studio_id)')));t('attendance duplicate protection remains',()=>assert.ok(core.includes('ON CONFLICT(beneficiary_id,studio_id,work_date) DO NOTHING')));t('storage lock remains',()=>assert.ok(storage.includes('FOR UPDATE')));t('completion receipt guard remains',()=>assert.ok(core.includes('Completion date cannot precede receipt')));t('activity transaction lock',()=>assert.ok(core.includes("'activity:'+sid+':'+d+':'+title.toLowerCase()")));t('admin reset session revocation remains',()=>assert.ok(core.includes("DELETE FROM sessions WHERE user_id=$1")&&core.includes('password_reset:!!pw')));t('login failure monitoring uses event only',()=>{const s=p.loginFailure.toString();assert.ok(!/username|password|token/i.test(s))});t('single app shell loads core script',()=>{assert.ok(!fs.existsSync('app/index.html'));const h=fs.readFileSync('index.html','utf8');assert.ok(h.includes('<script src="/erp-core.js"></script>'));assert.ok(!/<script(?![^>]*\ssrc=)[^>]*>/.test(h),'no inline scripts (CSP)')});
t('manager date field erp-core.js',()=>assert.ok(fs.readFileSync('erp-core.js','utf8').includes("day.min=user?.role==='manager'?managerMinDay():today()")));
t('front-end two-day window',()=>{for(const f of ['erp-core.js','manager-entry-window.js'])assert.ok(fs.readFileSync(f,'utf8').includes('d.setUTCDate(d.getUTCDate()-2)'),f)});
for(const f of ['api/index.js','api/storage.js','api/export.js','lib/manager-policy.js','work-order-flow.js','manager-entry-window.js','erp-core.js','erp-ui.js'])new vm.Script(fs.readFileSync(f,'utf8'),{filename:f});
t('daily activity manager allowlist',()=>assert.ok(core.includes("'attendance','attendance_day','daily_activity','daily_activity_list','save_daily_remark','manager_history','update_profile'")));
t('manager tasks returns canonical beneficiary ID',()=>{const q=core.slice(core.indexOf("if(a==='manager_tasks'){"),core.indexOf("if(a==='assign_work'){"));assert.match(q,/a\.beneficiary_id::text AS beneficiary_id/);assert.match(q,/a\.studio_id=\$1/);assert.ok(q.includes("coalesce(a.batch_at_assignment,'Unassigned')"));});
t('additional allocation uses explicit active scoped beneficiary ID',()=>{const flow=fs.readFileSync('work-order-flow.js','utf8');assert.ok(flow.includes('person?pid:sel.value'));assert.ok(flow.includes('String(b.studio_id)===String(user.studio_id)'));assert.ok(flow.includes('add.disabled=true'));});
t('manager dashboard is authorized and excludes demo roster',()=>{const allow=core.slice(core.indexOf("if(u.role==='manager'"),core.indexOf("b.demo=false;"));assert.ok(allow.includes("'manager_dashboard'"));const branch=core.slice(core.indexOf("if(a==='manager_dashboard'){"),core.indexOf("if(a==='manager_tasks'){"));assert.ok(branch.includes("b.code NOT LIKE 'DEMO-%'"));});
t('admin orders includes unallocated receipts and honors state',()=>{const branch=core.slice(core.indexOf("if(a==='admin_orders'){"),core.indexOf("if(a==='historical_income'){"));assert.ok(branch.includes('LEFT JOIN a ON a.order_id=o.id'));assert.ok(branch.includes("OR status=$3"));});
t('storage owner is read-only',()=>{const storage=fs.readFileSync('api/storage.js','utf8');assert.ok(storage.includes("b.action!=='storage_list'&&auth.role==='owner'"));});
t('completion replay validates original quantity and date',()=>assert.ok(core.includes("Request reference already used for different completion details.")));

const {verifiedConnectionString}=require('../lib/db-config.js'),{Client}=require('pg');
for(const mode of ['prefer','require','verify-ca','verify-full','disable','no-verify'])t('TLS full verification replaces '+mode,()=>{const uri=verifiedConnectionString('postgresql://fixture:p%40ss@db.example.test/app?application_name=fixture&sslmode='+mode);const u=new URL(uri);assert.equal(u.searchParams.get('sslmode'),'verify-full');assert.equal(u.searchParams.get('application_name'),'fixture');assert.equal(u.password,'p%40ss');const cp=new Client({connectionString:uri}).connectionParameters;assert.ok(cp.ssl);assert.notEqual(cp.ssl.rejectUnauthorized,false);assert.equal(cp.host,'db.example.test')});
t('TLS configuration missing is rejected',()=>assert.throws(()=>verifiedConnectionString('')));
t('TLS configuration wrong scheme is rejected',()=>assert.throws(()=>verifiedConnectionString('https://example.test/db')));
t('TLS applied in shared pool',()=>{const s=fs.readFileSync('lib/db.js','utf8');assert.ok(s.includes("require('./db-config.js')")&&s.includes('connectionString=verifiedConnectionString()')&&s.includes('new Pool({connectionString,'))});
for(const f of ['index','storage','admin-kpis','catalog','roster','studio','export'])t('shared TLS pool used '+f,()=>{const s=fs.readFileSync('api/'+f+'.js','utf8');assert.ok(s.includes("require('../lib/db.js')")&&!s.includes('new Pool('))});

t('rollback-compatible credential writes',()=>{for(const f of ['api/index.js','api/roster.js','api/studio.js','scripts/owner-reset.js']){const s=fs.readFileSync(f,'utf8');assert.ok(s.includes('hashForRelease'));assert.ok(!s.includes('passwords.hashPassword('))}});
t('login rechecks locked credentials',()=>assert.ok(core.includes('locked.password_hash!==stored')&&core.includes('FROM app_users WHERE id=$1 FOR UPDATE')));
console.log('INTEGRATED_TEST_TOTAL '+pass+' passed; no database or HTTP tests performed');