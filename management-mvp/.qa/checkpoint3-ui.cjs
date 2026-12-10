'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
for(const file of ['index.html','app/index.html']){
 const src=fs.readFileSync(path.join(__dirname,'..',file),'utf8');
 const scripts=[...src.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)].filter(x=>!(/\bsrc\s*=|type\s*=\s*["'](?:application\/json|module)/i.test(x[1])));
 assert.ok(scripts.length>0);
 for(const [i,s] of scripts.entries())new vm.Script(s[2],{filename:file+':'+i});
 assert.match(src,/if\(a&&page==='System Health'\)bindSystemHealth\(\)/);
 assert.match(src,/user\.role==='owner'&&x\.phase==='idle'/);
 assert.match(src,/No automatic replay/);
 console.log('HEALTH_UI_PASS '+file+' parses; role and recovery guard present');
}
console.log('HEALTH_UI_TOTAL 2 passed; static browser-script parsing and guard checks');
