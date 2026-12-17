const assert=require('node:assert/strict');
const {summarize,render}=require('../daily-monitor.js');
const day='2026-12-17';
const r={day,attendance:[{id:'1',studio_id:'1',studio:'Narol',name:'Test <name>',category:'regular',active:true,status:'present'},{id:'2',studio_id:'1',studio:'Narol',name:'Test 2',category:'regular',active:true,status:null}],
orders:[{id:'1',studio_id:'1',studio:'Narol',vendor:'Vendor A',product:'Kurti',received_date:day,received:100,assigned:70,assigned_today:70,accepted:20,accepted_today:20,rejected:5,rejected_today:5,workers:[{beneficiary_id:'1',name:'Test <name>',assigned:70,assigned_today:70,accepted:20,accepted_today:20,rejected:5,rate:2,batch:'7'}]},{id:'2',studio_id:'1',studio:'Narol',vendor:'Vendor B',product:'Pant',received_date:'2026-12-16',received:80,assigned:50,assigned_today:10,accepted:40,accepted_today:10,rejected:0,workers:[{beneficiary_id:'1',name:'Test <name>',assigned:50,assigned_today:10,accepted:40,accepted_today:10,rejected:0,rate:3,batch:'7'}]}],activities:[],remarks:[]};
assert.deepEqual(summarize(r),{marked:1,present:1,people:1,received:100,assigned:80,accepted:30,rejected:5,pending:55,stored:60,earned:70});
assert.match(render(r),/Test &lt;name&gt;/);
assert.doesNotMatch(render(r),/Test <name>/);
assert.doesNotMatch(render(r,{vendor:'Vendor B'}),/Vendor A/);
assert.match(render(r,{search:'missing'}),/No matching work orders/);
assert.equal(summarize({day,orders:[],attendance:[]}).people,0);
console.log('6 daily monitor regression assertions passed');
module.exports=r;
