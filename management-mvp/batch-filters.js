
;(()=>{
'use strict';
const host=document.getElementById('root');if(!host)return;
const all='__all',none='__unassigned';
const state=new WeakMap(), attendanceState=new WeakMap();
const el=(tag,text,cls)=>{const x=document.createElement(tag);if(text!==undefined)x.textContent=text;if(cls)x.className=cls;return x};
const manager=()=>typeof user!=='undefined'&&user?.role==='manager'&&!user.must_change_password;
const people=()=>Array.isArray(data?.beneficiaries)?data.beneficiaries.filter(b=>b.active&&String(b.studio_id)===String(user.studio_id)&&!String(b.code).startsWith('DEMO-')):[];
const batchKey=b=>String(b.batch||'').trim()||none;
const batchLabel=b=>b===none?'No batch':b.replace(/^BATCH[-\s]*/i,'Batch ');
const matches=(b,s)=>!!b&&(s.batch.value===all||batchKey(b)===s.batch.value)&&(s.category.value===all||b.category===s.category.value);
function controls(onChange,attendanceOnly=false){
 const bar=el('div',undefined,'bf-controls'),batch=el('select'),category=el('select'),a=el('label','Batch'),b=el('label','Category');
 batch.setAttribute('aria-label','Select batch');category.setAttribute('aria-label','Select beneficiary category');
 batch.append(new Option('All batches',all));for(const k of [...new Set(people().map(batchKey))].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true})))batch.append(new Option(batchLabel(k),k));
 for(const [label,value] of (attendanceOnly?[['Regular','regular'],['Alumni','alumni']]:[['All beneficiaries',all],['Regular','regular'],['Alumni','alumni']]))category.append(new Option(label,value));
 a.append(batch);b.append(category);bar.append(a,b);const s={bar,batch,category};batch.addEventListener('change',()=>onChange(s));category.addEventListener('change',()=>onChange(s));return s;
}
const originalScope=attendanceScopeMatch;
attendanceScopeMatch=function(row,sid,isManager,group){
 if(!originalScope(row,sid,isManager,group))return false;
 if(!isManager||!manager()||page!=='Attendance')return true;
 const f=host.querySelector('form[data-action="attendance"]'),s=f&&attendanceState.get(f);
 if(!s)return true;
 return (s.batch.value===all||row.filterBatch===s.batch.value)&&(s.category.value===all||row.filterCategory===s.category.value);
};
function attendance(){
 const f=host.querySelector('form[data-action="attendance"]');if(!f||attendanceState.has(f))return;
 const rows=Array.from(f.querySelectorAll('.attrow'));if(!rows.length)return;
 const byId=new Map(people().map(b=>[String(b.id),b]));
 for(const row of rows){const p=byId.get(String(row.querySelector('[data-attendance]')?.dataset.attendance));if(p){row.dataset.filterBatch=batchKey(p);row.dataset.filterCategory=p.category}}
 const refresh=s=>{
  const scoped=rows.filter(r=>(s.batch.value===all||r.dataset.filterBatch===s.batch.value)&&(s.category.value===all||r.dataset.filterCategory===s.category.value));
  const count=f.querySelector('.attendance-roster-size strong'),detail=f.querySelector('.attendance-roster-size span');
  if(count)count.textContent=scoped.length+' beneficiaries';
  if(detail)detail.textContent=scoped.filter(r=>r.dataset.filterCategory==='regular').length+' regular · '+scoped.filter(r=>r.dataset.filterCategory==='alumni').length+' alumni';
  const pending=f.querySelector('.smart-attendance-filter input');if(f.refreshAttendanceScope)f.refreshAttendanceScope();else if(pending)pending.dispatchEvent(new Event('change'));
  else for(const row of rows){const included=scoped.includes(row);row.dataset.inScope=String(included);row.hidden=!included}
 };
 const s=controls(refresh,true);attendanceState.set(f,s);const anchor=f.querySelector('.attendance-filters'),search=f.querySelector('#attSearch');if(anchor&&search){const batchWrap=el('div',undefined,'att-compact-batch'),catWrap=el('div',undefined,'att-compact-category'),searchWrap=el('div',undefined,'att-compact-search');batchWrap.append(s.batch);catWrap.append(s.category);anchor.append(batchWrap);search.before(searchWrap);searchWrap.append(search,catWrap);search.setAttribute('aria-label','Search name or code');f.classList.add('att-compact-ready');}else f.prepend(s.bar);refresh(s);
}
function applyChoices(s,selects){
 const byId=new Map(people().map(b=>[String(b.id),b]));let retained=0;
 for(const sel of selects){const selected=sel.value;
  for(const opt of Array.from(sel.options)){
   if(!opt.value)continue;
   const p=byId.get(String(opt.value));if(!p)continue;
   const allowed=matches(p,s),keep=opt.value===selected;
   opt.hidden=!allowed&&!keep;opt.disabled=!allowed&&!keep;
   if(keep&&!allowed)retained++;
  }
 }
 if(s.note){const msg=retained?'Existing selection outside the filter is retained.':'Choose a batch to narrow the beneficiary list.';if(s.note.textContent!==msg)s.note.textContent=msg}
}
function attach(scope,getSelects,anchor){
 let s=state.get(scope);
 if(!s||!s.bar.isConnected){
  s=controls(v=>applyChoices(v,getSelects()));s.note=el('p','Choose a batch to narrow the beneficiary list.','help bf-note');s.bar.append(s.note);state.set(scope,s);
  if(anchor)anchor.before(s.bar);else scope.prepend(s.bar);
  if(!scope.dataset.batchFilterListener){scope.dataset.batchFilterListener='1';scope.addEventListener('change',()=>{const current=state.get(scope);if(current)applyChoices(current,getSelects())});scope.addEventListener('input',()=>{const current=state.get(scope);if(current)applyChoices(current,getSelects())})}
 }
 applyChoices(s,getSelects());
}
function work(){
 const form=host.querySelector('form[data-action="assign_work"]');
 if(form){const wrap=form.querySelector('#allocations');if(wrap)attach(form,()=>Array.from(wrap.querySelectorAll('.bid')),form.querySelector('.allocation-labels')||wrap)}
 for(const editor of host.querySelectorAll('.wo-editor')){if(editor.hidden||editor.dataset.mode!=='choose-person')continue;const select=editor.querySelector('select[name=beneficiary_id]');if(select)attach(editor,()=>Array.from(editor.querySelectorAll('select[name=beneficiary_id]')),select.closest('label')||select)}
}
function storage(){
 for(const f of host.querySelectorAll('#storageResults form[data-action="assign_stock"]')){const sel=f.querySelector('[name=beneficiary_id]');if(sel)attach(f,()=>Array.from(f.querySelectorAll('select[name=beneficiary_id]')),sel.previousElementSibling?.tagName==='LABEL'?sel.previousElementSibling:sel)}
}
function run(){if(!manager()||typeof page==='undefined')return;if(page==='Attendance')attendance();if(page==='Tasks')work();if(page==='Storage')storage()}
const style=el('style');style.textContent='.bf-controls{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;padding:10px;margin:8px 0;border:1px solid #e0ddd1;border-radius:8px;background:#faf9f5}.bf-controls label{font-size:12px;font-weight:600;display:flex;flex-direction:column;gap:4px;min-width:0;margin:0!important}.bf-controls select{width:100%;min-width:0;margin:0!important;font-size:13px!important}.bf-note{grid-column:1/-1;margin:0!important;font-size:11px!important}.attrow[hidden]{display:none!important}@media(max-width:360px){.bf-controls{gap:5px;padding:7px}}';document.head.append(style);
let scheduled=false;const schedule=()=>{if(!scheduled){scheduled=true;requestAnimationFrame(()=>{scheduled=false;run()})}};new MutationObserver(schedule).observe(host,{childList:true,subtree:true});schedule();
})();
