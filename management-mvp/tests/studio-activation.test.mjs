import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const path=require.resolve('../api/studio.js');
const dbPath=require.resolve('../lib/db.js'),authPath=require.resolve('../lib/auth.js');
async function invoke({role='admin',active=false,studioId='4',session=true}={}){
 const queries=[];let status=200,payload;
 const client={release(){},async query(sql,args){queries.push({sql,args});if(sql.startsWith('SELECT id,role,active'))return {rows:[{id:'9',role,active:true,must_change_password:false}]};if(sql.startsWith('SELECT id,name,active'))return {rows:[{id:4,name:'Sabarmati',active}]};if(sql.startsWith('UPDATE studios'))return {rows:[{id:4,name:'Sabarmati',active:true}]};return {rows:[],rowCount:1}}};
 const originalDb=require.cache[dbPath],originalAuth=require.cache[authPath],originalHandler=require.cache[path];
 require.cache[dbPath]={id:dbPath,filename:dbPath,loaded:true,exports:{db:()=>({connect:async()=>client})}};
 require.cache[authPath]={id:authPath,filename:authPath,loaded:true,exports:{sessionUser:async()=>{if(!session)throw Object.assign(new Error('Sign in required'),{status:401});return {id:'9',role,must_change_password:false}}}};
 delete require.cache[path];
 const handler=require(path),res={setHeader(){},status(code){status=code;return this},json(obj){payload=obj;return this}};
 try{await handler({method:'POST',headers:{host:'example.com',origin:'https://example.com'},body:{action:'studio_activate',studio_id:studioId}},res)}finally{if(originalDb)require.cache[dbPath]=originalDb;else delete require.cache[dbPath];if(originalAuth)require.cache[authPath]=originalAuth;else delete require.cache[authPath];if(originalHandler)require.cache[path]=originalHandler;else delete require.cache[path]}
 return {queries,status,payload};
}
test('admin activation is atomic, scoped to the existing studio ID, and audited',async()=>{const r=await invoke();assert.equal(r.status,200);assert.equal(r.payload.studio.active,true);assert.equal(r.queries.find(q=>q.sql.startsWith('UPDATE studios')).args[0],'4');assert.ok(r.queries.some(q=>q.sql.includes('INSERT INTO audit_log')));assert.equal(r.queries.at(-1).sql,'COMMIT')});
test('already active studio does not write another activation',async()=>{const r=await invoke({active:true});assert.equal(r.status,200);assert.equal(r.payload.unchanged,true);assert.equal(r.queries.some(q=>q.sql.startsWith('UPDATE studios')),false)});
test('manager activation is rejected',async()=>{const r=await invoke({role:'manager'});assert.equal(r.status,403);assert.equal(r.queries.length,0)});
test('unauthenticated activation is rejected',async()=>{const r=await invoke({session:false});assert.equal(r.status,401);assert.equal(r.queries.length,0)});
test('invalid studio ID is rejected before any studio update',async()=>{const r=await invoke({studioId:'abc'});assert.equal(r.status,400);assert.ok(!r.queries.some(q=>q.sql.startsWith('UPDATE studios')))});
