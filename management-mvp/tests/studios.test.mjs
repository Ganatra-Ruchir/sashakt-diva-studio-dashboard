import test from 'node:test';
import assert from 'node:assert/strict';
import {studioList,studioMetrics} from '../src/client/studios.mjs';
const rows=[{id:1,name:'Narol',active:true},{id:'4',name:'Sabarmati',active:false},{id:5,name:'Memnagar',active:true}];
test('inactive centre remains visible in the administrative master list',()=>assert.equal(studioList(rows,{includeInactive:true}).length,3));
test('inactive centre cannot be selected for new operations',()=>assert.equal(studioList(rows).some(s=>s.name==='Sabarmati'),false));
test('newly activated empty studio appears with zero figures in the monitor',()=>{const studios=rows.map(s=>s.name==='Sabarmati'?{...s,active:true}:s);const s=studioMetrics(studios,[],[]).find(x=>x.name==='Sabarmati');assert.deepEqual([s.roster,s.present,s.marked,s.orders,s.completed],[0,0,0,0,0]);});
test('studio IDs are normalized and attendance cannot leak between centres',()=>{const s=studioMetrics(rows,[{studio_id:'1',active:true,status:'present'},{studio_id:5,active:true,status:'absent'}]);assert.equal(s.find(x=>x.id==='1').present,1);assert.equal(s.find(x=>x.id==='5').present,0)});
