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
const core=fs.readFileSync('api/index.js','utf8'),storage=fs.readFileSync('api/storage.js','utf8');t('studio scoping remains',()=>assert.ok(core.includes('admin(u)?id(b.studio_id):id(u.studio_id)')));t('attendance duplicate protection remains',()=>assert.ok(core.includes('ON CONFLICT(beneficiary_id,studio_id,work_date) DO NOTHING')));t('storage lock remains',()=>assert.ok(storage.includes('FOR UPDATE')));t('completion receipt guard remains',()=>assert.ok(core.includes('Completion date cannot precede receipt')));t('activity transaction lock',()=>assert.ok(core.includes("'activity:'+sid+':'+d+':'+title.toLowerCase()")));t('admin reset session revocation remains',()=>assert.ok(core.includes("DELETE FROM sessions WHERE user_id=$1")&&core.includes('password_reset:!!pw')));t('login failure monitoring uses event only',()=>{const s=p.loginFailure.toString();assert.ok(!/username|password|token/i.test(s))});for(const f of ['index.html','app/index.html'])t('manager date field '+f,()=>assert.ok(fs.readFileSync(f,'utf8').includes("day.min=user?.role==='manager'?managerMinDay():today()")));
for(const f of ['api/index.js','api/storage.js','lib/manager-policy.js','work-order-flow.js','manager-entry-window.js'])new vm.Script(fs.readFileSync(f,'utf8'),{filename:f});
t('daily activity manager allowlist',()=>assert.ok(core.includes("'attendance','attendance_day','daily_activity','daily_activity_list','manager_history','update_profile'")));
t('manager tasks returns canonical beneficiary ID',()=>{const q=core.slice(core.indexOf("if(a==='manager_tasks'){"),core.indexOf("if(a==='assign_work'){"));assert.match(q,/a\.beneficiary_id::text AS beneficiary_id/);assert.match(q,/a\.studio_id=\$1/);});
t('additional allocation uses explicit active scoped beneficiary ID',()=>{const flow=fs.readFileSync('work-order-flow.js','utf8');assert.ok(flow.includes('person?pid:sel.value'));assert.ok(flow.includes('String(b.studio_id)===String(user.studio_id)'));assert.ok(flow.includes('add.disabled=true'));});
console.log('INTEGRATED_TEST_TOTAL '+pass+' passed; no database or HTTP tests performed');