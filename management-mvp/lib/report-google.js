'use strict';
const {books,choose,width,range,makePlan,verifyPlan,recoveryManifest,verifyRecovery}=require('./report-sheets');
const {check}=require('./report-data');
const crypto=require('node:crypto');
const code=(name)=>Object.assign(new Error(name),{code:name});
const oauthCache=new Map();
async function request(url,options={},timeout=25000){
 let res;
 try{res=await fetch(url,{...options,redirect:'error',signal:AbortSignal.timeout(timeout)})}
 catch{throw code('GOOGLE_TRANSPORT')}
 if(!res.ok)throw code('GOOGLE_HTTP_'+res.status);
 try{return await res.json()}catch{throw code('GOOGLE_BAD_RESPONSE')}
}
async function accessToken(account){
 check(['ELIXIR','GIFTING','MAIL'].includes(account),'GOOGLE_ACCOUNT');
 const cached=oauthCache.get(account);if(cached&&cached.expires>Date.now()+60000)return cached.token;
 const prefix='DIVA_GOOGLE_'+account+'_';
 const client=process.env[prefix+'CLIENT_ID'],secret=process.env[prefix+'CLIENT_SECRET'],refresh=process.env[prefix+'REFRESH_TOKEN'];
 check(client&&secret&&refresh,'GOOGLE_AUTH_NOT_CONFIGURED');
 const result=await request('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:client,client_secret:secret,refresh_token:refresh,grant_type:'refresh_token'})});
 check(typeof result.access_token==='string'&&result.expires_in>0,'GOOGLE_TOKEN');
 oauthCache.set(account,{token:result.access_token,expires:Date.now()+Number(result.expires_in)*1000});return result.access_token;
}
const query=params=>{const q=new URLSearchParams();for(const [k,v] of Object.entries(params))for(const i of Array.isArray(v)?v:[v])q.append(k,String(i));return q};
function client(account,transport=request,tokenProvider=accessToken){
 return async(base,path,params={},body)=>{
  check(['https://sheets.googleapis.com/v4/spreadsheets/','https://gmail.googleapis.com/gmail/v1/users/me/'].includes(base),'GOOGLE_BASE');
  const token=await tokenProvider(account);
  const url=base+path+(Object.keys(params).length?'?'+query(params):'');
  return transport(url,{method:body===undefined?'GET':'POST',headers:{Authorization:'Bearer '+token,...(body===undefined?{}:{'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)})});
 };
}
const sheetBase='https://sheets.googleapis.com/v4/spreadsheets/';
const metaFields='spreadsheetId,sheets(properties(sheetId,title,index,hidden,gridProperties(rowCount,columnCount)),basicFilter)';
const gridFields='spreadsheetId,sheets(properties(sheetId,title,index,hidden,gridProperties(rowCount,columnCount)),basicFilter,data(startRow,startColumn,rowData(values(userEnteredValue,dataValidation,chipRuns)))';
const gridFieldsCorrect=gridFields+')';
async function grids(api,id,ranges){
 // Bounded batches to avoid oversized URLs and responses. No identity values are logged.
 const map=new Map();
 for(let i=0;i<ranges.length;i+=5){
  const r=await api(sheetBase,id,{ranges:ranges.slice(i,i+5),fields:gridFieldsCorrect});
  check(r.spreadsheetId===id&&Array.isArray(r.sheets),'GRID_RESPONSE');
  for(const s of r.sheets){
   const old=map.get(s.properties.sheetId);
   if(old)old.data.push(...(s.data||[]));else map.set(s.properties.sheetId,{...s,data:s.data||[]});
  }
 }
 return {spreadsheetId:id,sheets:[...map.values()]};
}
async function prepare(target,snapshot,api=client(target.toUpperCase())){
 const id=books[target];check(id,'TARGET');
 const meta=await api(sheetBase,id,{fields:metaFields});
 const ss=choose(target),ranges=[];
 for(const s of ss){
  const p=meta.sheets?.find(x=>x.properties.sheetId===s.id)?.properties;
  check(p&&p.title===s.title&&p.gridProperties.columnCount>=width(s),'SHEET_IDENTITY');
  const n=p.gridProperties.rowCount;check(n>=3&&n<=30000,'GRID_LIMIT');
  // Read all owned columns in bounded chunks, including stale rows beyond the filter.
  for(let start=1;start<=n;start+=1000)ranges.push(range(s,Math.min(n,start+999)).replace('!A1:','!A'+start+':'));
 }
 const grid=await grids(api,id,ranges);
 return makePlan(target,snapshot,meta,grid);
}
async function publish(target,plan,api=client(target.toUpperCase())){
 const id=books[target];check(id,'TARGET');
 await api(sheetBase,id+':batchUpdate',{}, {requests:plan.requests});
}
async function verify(target,plan,api=client(target.toUpperCase())){
 const id=books[target];const ranges=[];
 for(const e of plan.expected){
  const s=choose(target).find(s=>s.id===e.id);
  for(let start=1;start<=e.last;start+=1000)ranges.push(range(s,Math.min(e.last,start+999)).replace('!A1:','!A'+start+':'));
 }
 return verifyPlan(plan,await grids(api,id,ranges));
}
async function recover(target,manifest,api=client(target.toUpperCase())){
 const id=books[target];check(id,'TARGET');
 const meta=await api(sheetBase,id,{fields:metaFields});
 check(meta.spreadsheetId===id&&Array.isArray(meta.sheets),'WORKBOOK_ID');
 const ranges=[];
 for(const s of choose(target)){
  const p=meta.sheets.find(x=>x.properties.sheetId===s.id)?.properties;
  check(p&&p.title===s.title&&p.gridProperties.columnCount>=width(s),'SHEET_IDENTITY');
  const n=p.gridProperties.rowCount;check(n>=3&&n<=30000,'GRID_LIMIT');
  for(let start=1;start<=n;start+=1000)ranges.push(range(s,Math.min(n,start+999)).replace('!A1:','!A'+start+':'));
 }
 const grid=await grids(api,id,ranges);
 return verifyRecovery(target,manifest,grid);
}
const digest=plan=>crypto.createHash('sha256').update(JSON.stringify(plan.expected)).digest('hex');
module.exports={request,accessToken,client,prepare,publish,verify,digest,grids,gridFieldsCorrect,recoveryManifest,recover};
