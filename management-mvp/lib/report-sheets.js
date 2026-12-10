'use strict';
const {specs,check}=require('./report-data');
const books={elixir:'1eJzLugaR_tg0jdLd-J0W03nPfvmL5YEYUtlhGoA_xVM',gifting:'1yQhEga7RTa4iYNrgCVe-8vL4ZDMMoWK4xwTTqoyErE0'};
const headers={
710120:'Month|Studio|Attendance entries|Beneficiaries marked|Attendance days|Work orders|Pieces received|Assignments|Pieces assigned|Assigned value (INR)|Pending assignments|Pending pieces|Pending value (INR)|Completed pieces|Earned income (INR)|Earners|Verified income (INR)|Verified beneficiaries|Unresolved income days|Logged activities',
710121:'Month|Studio|Active beneficiaries (current)|Attendance entries|Beneficiaries marked|Attendance days|Present entries|Absent entries|Other attendance entries|Attendance (%)|Unique present|Latest attendance date|Latest-day present|Latest-day absent|Work orders|Pieces received|Assignments|Pieces assigned|Assigned value (INR)|Pending assignments|Pending pieces|Pending value (INR)|Unassigned received pieces|Completed pieces|Earned income (INR)|Earners|Verified income (INR)|Verified beneficiaries|Unresolved days|Activities',
710122:'Work date|Studio|Beneficiary code|Beneficiary name|Current batch|Current category|Attendance status|Saved at (IST)',
710123:'Work date|Studio|Beneficiary code|Beneficiary name|Manager income (INR)|Beneficiary income (INR)|Verified income (INR)|Verification status',
710124:'Month|Studio|Beneficiary code|Beneficiary name|Manager income (INR)|Beneficiary income (INR)|Verified income (INR)|Unresolved mismatches|Pending days',
710125:'Month|FY start year|Studio|Beneficiary code|Beneficiary name|Batch at work|Category at work|Partner at work|Completed pieces|Manager income (INR)',
710126:'Order ID|Received date|Studio|Vendor|Product|Received pieces|Vendor rate (INR)|Assigned pieces|Stored pieces|Accepted pieces|Rejected pieces|Pending assigned pieces|Saved at (IST)',
710127:'Assignment ID|Order ID|Studio|Beneficiary code|Beneficiary name|Batch at assignment|Category at assignment|Partner at assignment|Assigned pieces|Rate (INR)|Accepted|Rejected|Remaining|Pending value (INR)|Earned (INR)|Completion date',
710128:'Progress ID|Assignment ID|Order ID|Work date|Studio|Beneficiary code|Beneficiary name|Batch at assignment|Accepted pieces|Rejected pieces|Rate (INR)|Recorded earnings (INR)|Saved at (IST)',
710129:'Activity ID|Activity date|Studio|Activity|Notes',
710130:'Record key|Date|Studio|Record type|Beneficiary code|Beneficiary name|Amount (INR)|Outside income (INR)|Category|Reference / approval reason',
710201:'Date|Studio|Vendor|Product|Rate per piece (₹)|Completed pieces|Rejected pieces|Earned income (₹)|Women completing work',
710202:'Date|Studio|Completed pieces|Rejected pieces|Earned income (₹)|Women completing work',
710301:'Date (IST)|Studio|Assigned pieces|Assigned work value (₹)|Women assigned work',
710302:'Date (IST)|Studio|Vendor|Product|Rate (₹)|Assigned pieces|Assigned work value (₹)|Women assigned work',
0:'Studio|ERP status|Reported days|Assigned pieces|Assigned work value (₹)|Reporting status'
};
const choose=target=>{check(Object.hasOwn(books,target),'TARGET');return specs.filter(s=>target==='gifting'?[0,710301,710302].includes(s.id):![0,710301,710302].includes(s.id))};
const col=n=>{let t='';while(n){n--;t=String.fromCharCode(65+n%26)+t;n=Math.floor(n/26)}return t};
const width=s=>s.id===0?6:s.columns.length;
const range=(s,last)=>"'"+s.title.replaceAll("'","''")+"'!A1:"+col(width(s))+last;
const entry=v=>v==null?{}:{userEnteredValue:typeof v==='number'?{numberValue:v}:typeof v==='object'?v:{stringValue:v}};
const value=c=>c?.userEnteredValue||null;
const canonical=v=>v==null||Object.keys(v).length===0?null:v;
const stable=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
function formulas(row,end){return [
 {formulaValue:"=COUNTIF('Daily Income'!$B$4:$B$"+end+",A"+row+")"},
 {formulaValue:"=IF(C"+row+'=0,"",SUMIF(\'Daily Income\'!$B$4:$B$'+end+',A'+row+",'Daily Income'!$C$4:$C$"+end+"))"},
 {formulaValue:"=IF(C"+row+'=0,"",SUMIF(\'Daily Income\'!$B$4:$B$'+end+',A'+row+",'Daily Income'!$D$4:$D$"+end+"))"},
 {formulaValue:'=IF(C'+row+'=0,"No assignments recorded","Records available")'}
]}
function indexed(sheet){
 const rows=new Map();
 for(const g of sheet.data||[]){check((g.startColumn||0)===0,'GRID_OFFSET');for(const [i,r] of (g.rowData||[]).entries())rows.set((g.startRow||0)+i,r?.values||[])}
 return rows;
}
function verifyHeader(s,sheet){
 check(sheet?.properties?.sheetId===s.id&&sheet.properties.title===s.title,'SHEET_IDENTITY');
 const rows=indexed(sheet),h=headers[s.id].split('|');
 check(h.length===width(s)&&h.every((v,i)=>value(rows.get(2)?.[i])?.stringValue===v),'HEADER_MISMATCH');
 check(typeof value(rows.get(1)?.[0])?.stringValue==='string','MISSING_NOTE');
 return rows;
}
function makePlan(target,snapshot,meta,grid){
 const ss=choose(target),requests=[],expected=[],byId=new Map(grid.sheets.map(x=>[x.properties.sheetId,x]));
 check(meta.spreadsheetId===books[target]&&grid.spreadsheetId===books[target],'WORKBOOK_ID');
 const metadata=new Map(meta.sheets.map(x=>[x.properties.sheetId,x]));
 const dailyEnd=target==='gifting'?Math.max(metadata.get(710301)?.properties.gridProperties.rowCount||0,3+snapshot.data[710301].length):0;
 if(target==='gifting'){
  check(meta.sheets.filter(x=>!x.properties.hidden).length===1&&metadata.get(710301)?.properties.index===0&&!metadata.get(710301)?.properties.hidden,'TRACKER_VISIBILITY');
 }
 for(const s of ss){
  const m=metadata.get(s.id),sheet=byId.get(s.id),rows=verifyHeader(s,sheet);
  check(m?.properties.title===s.title&&m.properties.gridProperties.columnCount>=width(s),'SHEET_WIDTH');
  const gridRows=m.properties.gridProperties.rowCount,w=width(s);
  check(gridRows>=3&&gridRows<=30000,'GRID_LIMIT');
  let oldLast=3;
  for(const [i,cs] of rows)if(i>=3){
   for(let j=0;j<w;j++){const c=cs[j];check(!c?.dataValidation&&!c?.chipRuns?.length,'VALIDATION_OR_CHIP');if(value(c)!=null)oldLast=Math.max(oldLast,i+1);
    if(value(c)?.formulaValue){check(s.id===0&&j>=2,'UNEXPECTED_FORMULA');
      const old=value(c).formulaValue,match=old.match(/\$B\$4:\$B\$(\d+)/),bound=match?Number(match[1]):dailyEnd;
      check(stable(value(c),formulas(i+1,bound)[j-2]),'UNEXPECTED_SUMMARY_FORMULA');
    }
   }
  }
  const source=snapshot.data[s.id];check(Array.isArray(source),'MISSING_DATASET');
  const next=source.map((r,i)=>s.id===0?[...r,...formulas(i+4,dailyEnd)]:r);
  const last=Math.max(oldLast,3+next.length),newGrid=Math.max(gridRows,last);
  if(newGrid>gridRows)requests.push({appendDimension:{sheetId:s.id,dimension:'ROWS',length:newGrid-gridRows}});
  const timestamp=(target==='gifting'?'Assignment report':'Neon CRM export')+' · '+snapshot.stamp+' IST · '+next.length+' records'+(snapshot.publicationId?' · sync '+snapshot.publicationId:'');
  if(s.id!==0)requests.push({updateCells:{start:{sheetId:s.id,rowIndex:0,columnIndex:0},rows:[{values:[entry(timestamp)]}],fields:'userEnteredValue'}});
  if(last>3){
   const cells=Array.from({length:last-3},(_,i)=>({values:Array.from({length:w},(_,j)=>entry(next[i]?.[j]??null))}));
   requests.push({updateCells:{range:{sheetId:s.id,startRowIndex:3,endRowIndex:last,startColumnIndex:0,endColumnIndex:w},rows:cells,fields:'userEnteredValue'}});
  }
  if(s.id!==0){const old=m.basicFilter||{};requests.push({setBasicFilter:{filter:{...old,range:{sheetId:s.id,startRowIndex:2,endRowIndex:Math.max(3,3+next.length),startColumnIndex:0,endColumnIndex:w}}}})}
  expected.push({id:s.id,last,range:range(s,last),title:s.title,width:w,header:headers[s.id],note:value(rows.get(1)?.[0]),timestamp:s.id===0?null:timestamp,rows:next.map(r=>r.map(v=>value(entry(v)))),filter:s.id!==0?{sheetId:s.id,startRowIndex:2,endRowIndex:Math.max(3,3+next.length),startColumnIndex:0,endColumnIndex:w}:null});
 }
 check(Buffer.byteLength(JSON.stringify({requests}))<=1800000,'BATCH_LIMIT');
 return {requests,expected};
}
function verifyPlan(plan,grid){
 const byId=new Map(grid.sheets.map(x=>[x.properties.sheetId,x]));
 for(const e of plan.expected){
  const s=specs.find(s=>s.id===e.id),sheet=byId.get(e.id),rows=verifyHeader(s,sheet);
  check(stable(value(rows.get(1)?.[0]),e.note),'NOTE_CHANGED');
  if(e.timestamp)check(value(rows.get(0)?.[0])?.stringValue===e.timestamp,'TIMESTAMP_MISMATCH');
  if(e.filter)check(Object.entries(e.filter).every(([k,v])=>sheet.basicFilter?.range?.[k]===v),'FILTER_MISMATCH');
  for(let i=3;i<e.last;i++)for(let j=0;j<e.width;j++)check(stable(value(rows.get(i)?.[j]),e.rows[i-3]?.[j]??null),'READBACK_MISMATCH');
 }
 return true;
}
const crypto=require('node:crypto');
const hashExpected=e=>crypto.createHash('sha256').update(JSON.stringify({note:canonical(e.note),timestamp:e.timestamp,rows:e.rows.map(r=>r.map(canonical)),filter:e.filter})).digest('hex');
function recoveryManifest(plan){return plan.expected.map(e=>({id:e.id,last:e.last,width:e.width,count:e.rows.length,hash:hashExpected(e)}))}
function verifyRecovery(target,manifest,grid){
 const specs=choose(target),byId=new Map(grid.sheets.map(s=>[s.properties.sheetId,s]));
 check(grid.spreadsheetId===books[target]&&Array.isArray(manifest)&&manifest.length===specs.length&&new Set(manifest.map(e=>e.id)).size===specs.length,'RECOVERY_MANIFEST');
 if(target==='gifting')check(grid.sheets.filter(s=>!s.properties.hidden).length===1&&byId.get(710301)?.properties.index===0&&!byId.get(710301)?.properties.hidden,'TRACKER_VISIBILITY');
 for(const s of specs){
  const m=manifest.find(e=>e.id===s.id),sheet=byId.get(s.id),rows=verifyHeader(s,sheet),w=width(s);
  check(m&&m.width===w&&Number.isSafeInteger(m.count)&&m.count>=0&&Number.isSafeInteger(m.last)&&m.last>=m.count+3&&m.last<=30000&&/^[a-f0-9]{64}$/.test(m.hash),'RECOVERY_MANIFEST');
  check(sheet.properties.gridProperties.rowCount>=m.last,'RECOVERY_GRID');
  const filter=s.id===0?null:{sheetId:s.id,startRowIndex:2,endRowIndex:Math.max(3,3+m.count),startColumnIndex:0,endColumnIndex:w};
  if(filter)check(Object.entries(filter).every(([k,v])=>sheet.basicFilter?.range?.[k]===v),'RECOVERY_FILTER');
  const actual={note:value(rows.get(1)?.[0]),timestamp:s.id===0?null:value(rows.get(0)?.[0])?.stringValue,rows:Array.from({length:m.count},(_,i)=>Array.from({length:w},(_,j)=>value(rows.get(i+3)?.[j]))),filter};
  check(hashExpected(actual)===m.hash,'RECOVERY_HASH_MISMATCH');
  for(const [i,cs] of rows)if(i>=3+m.count)for(let j=0;j<w;j++)check(value(cs[j])==null,'RECOVERY_STALE_ROWS');
 }
 return true;
}
module.exports={books,headers,choose,width,range,formulas,makePlan,verifyPlan,recoveryManifest,verifyRecovery};
