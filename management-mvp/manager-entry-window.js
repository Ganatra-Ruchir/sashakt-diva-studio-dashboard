;(()=>{'use strict';
const host=document.getElementById('root');if(!host)return;
const ist=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const min=()=>{const d=new Date(ist()+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-2);return d.toISOString().slice(0,10)};
const manager=()=>typeof user!=='undefined'&&user?.role==='manager'&&!user.must_change_password&&typeof page!=='undefined';
const E=(tag,t)=>{const n=document.createElement(tag);if(t!==undefined)n.textContent=t;return n};
let saved=ist(),account=null;
const valid=d=>d>=min()&&d<=ist();
window.divaManagerWorkDate=()=>manager()&&valid(saved)?saved:ist();
function dateField(id,value){const x=E('input');x.id=id;x.type='date';x.min=min();x.max=ist();x.value=valid(value)?value:ist();x.required=true;return x}
function labelFor(text,id){const l=E('label',text);l.htmlFor=id;return l}
function work(workspace){
 for(const f of workspace.querySelectorAll('form[data-action="assign_work"],form[data-progress-form]'))for(const x of f.querySelectorAll('input[type=date][name=work_date]')){if(!x.min||x.min<min())x.min=min();x.max=ist()}
 const queue=workspace.querySelector('#managerTasks'),modern=workspace.querySelector('.wo-panel');if(!queue)return;const existing=workspace.querySelector('.manager-completion-field');if(existing){if(modern&&!modern.contains(existing))modern.prepend(existing);return;}
 const wrap=E('div');wrap.className='manager-completion-field';const d=dateField('managerCompletionDay',saved);wrap.append(labelFor('Completion date',d.id),d);d.addEventListener('change',()=>{if(d.checkValidity())saved=d.value});if(modern)modern.prepend(wrap);else queue.closest('.card')?.before(wrap);
}
function activities(workspace){
 const mount=workspace.querySelector('#managerActivityScreen');if(!mount||mount.dataset.ready)return;mount.dataset.ready='1';
 const form=E('form');form.className='manager-activity-form';
 const ad=dateField('managerActivityDay',ist()),title=E('input'),notes=E('textarea'),submit=E('button','Save activity'),status=E('p'),list=E('div'),heading=E('h2','Saved activities');
 title.id='managerActivityTitle';title.placeholder='Leave blank for a general remark';title.maxLength=150;notes.id='managerActivityNotes';notes.maxLength=2000;submit.type='submit';status.setAttribute('role','status');list.setAttribute('aria-live','polite');
 for(const [label,x] of [['Activity name',title],['Remarks (optional)',notes]])form.append(labelFor(label,x.id),x);
 form.append(submit,status);const panel=E('section');
 const dirty=new Set();
 let selectedDay=ad.value;
 mount.append(labelFor('Activity date',ad.id),ad,panel,E('h2','General activity'),form,heading,list);
 const style=E('style');
 style.textContent=`
 #managerActivityScreen .daily-person{padding:12px 0;border-bottom:1px solid #ddd;display:grid;gap:8px;grid-template-columns:minmax(0,1fr) auto;align-items:center}
 #managerActivityScreen .daily-person[hidden]{display:none}
 #managerActivityScreen .daily-person strong{overflow-wrap:anywhere}
 #managerActivityScreen .daily-person textarea{min-width:0;width:100%;min-height:44px;resize:vertical;box-sizing:border-box}
 #managerActivityScreen .daily-person button{width:auto;margin:0}
 #managerActivityScreen .daily-person small{grid-column:1/-1;overflow-wrap:anywhere}
 `;
 mount.append(style);
 function renderPeople(people,day){
   panel.replaceChildren(E('h2','Completed pieces & remarks'));
   if(!people.length){panel.append(E('p','No beneficiaries for this date.'));return}
   const search=E('input');
   search.type='search';
   search.placeholder='Search name, code or batch';
   search.setAttribute('aria-label',search.placeholder);
   const rows=E('div'),empty=E('p','No matching beneficiaries.');
   empty.hidden=true;
   panel.append(search,rows,empty);
   for(const person of people){
     const row=E('div'),input=E('textarea'),save=E('button','Save'),hint=E('small');
     row.className='daily-person';
     const label=[person.name,person.code,person.batch].filter(Boolean).join(' · ');
     row.dataset.search=label.toLowerCase();
     input.rows=1;
     input.maxLength=1000;
     input.value=person.remark;
     input.placeholder='Add remark';
     input.setAttribute('aria-label','Remark for '+label);
     save.type='button';
     save.disabled=true;
     save.setAttribute('aria-label','Save remark for '+label);
     hint.setAttribute('role','status');
     hint.hidden=true;
     row.append(E('strong',label),E('span',person.pieces+' pcs'),input,save,hint);
     rows.append(row);
     input.addEventListener('input',()=>{
       const changed=input.value.trim()!==person.remark;
       save.disabled=!changed;
       hint.hidden=true;
       if(changed)dirty.add(row);else dirty.delete(row);
       if(changed)row.dataset.uxDirty='1';else delete row.dataset.uxDirty;
     });
     save.addEventListener('click',async()=>{
       if(save.disabled||day!==ad.value||!manager()||!row.isConnected)return;
       input.disabled=save.disabled=true;
       hint.hidden=false;
       hint.textContent='Saving…';
       const remark=input.value.trim();
       try{
         const result=await api('save_daily_remark',{work_date:day,beneficiary_id:person.beneficiary_id,remark,revision:person.revision});
         person.revision=result.revision;
         person.remark=input.value=remark;
         dirty.delete(row);
         delete row.dataset.uxDirty;
         hint.textContent=remark?'Saved':'Remark cleared';
       }catch(error){
         hint.textContent=error.message||'Unable to save. Try again.';
         save.disabled=false;
       }finally{input.disabled=false}
     });
   }
   search.addEventListener('input',()=>{
     const query=search.value.trim().toLowerCase();
     let matches=0;
     for(const row of rows.children){
       row.hidden=!row.dataset.search.includes(query);
       if(!row.hidden)matches++;
     }
     empty.hidden=matches>0;
   });
 }
 let seq=0;
 async function load(reloadPeople=true){if(reloadPeople){submit.disabled=true;panel.textContent='Loading completed pieces…';}const token=++seq,day=ad.value;list.textContent='Loading saved activities…';try{const r=await api('daily_activity_list',{work_date:day});if(!mount.isConnected||token!==seq)return;if(reloadPeople){submit.disabled=false;renderPeople(r.people,day);}list.replaceChildren();const entries=Array.isArray(r.entries)?r.entries:[];if(!entries.length){list.textContent='No activities saved for this date.';return}for(const entry of entries){const item=E('article');item.append(E('strong',entry.title||'Activity'));if(entry.notes)item.append(E('p',entry.notes));list.append(item)}}catch(e){if(reloadPeople&&token===seq)submit.disabled=false;if(reloadPeople&&token===seq)panel.textContent='Could not load beneficiaries. Reopen Daily Activity to retry.';if(mount.isConnected&&token===seq)list.textContent='Unable to load saved activities. Change the date or return to try again.'}}
 ad.addEventListener('change',()=>{if(!ad.checkValidity()){ad.value=selectedDay;return}
   if(dirty.size&&!confirm('Discard unsaved beneficiary remarks and change date?')){ad.value=selectedDay;return}
   dirty.clear();
   selectedDay=ad.value;
   load()});
 form.addEventListener('submit',async e=>{e.preventDefault();e.stopPropagation();if(!manager()||page!=='Activities'||submit.disabled||!ad.reportValidity()||!form.reportValidity())return;if(!title.value.trim()&&!notes.value.trim()){title.setCustomValidity('Enter an activity name or a remark.');title.reportValidity();return}const payload={work_date:ad.value,title:title.value.trim()||'Remarks',notes:notes.value};submit.disabled=true;form.setAttribute('aria-busy','true');ad.disabled=true;title.disabled=true;notes.disabled=true;status.textContent='Saving…';try{const r=await api('daily_activity',payload);if(!mount.isConnected)return;status.textContent=r.replayed?'Already saved.':'Activity saved.';title.value='';notes.value='';delete form.dataset.uxDirty;await load(false)}catch(e){if(mount.isConnected)status.textContent=e.message||'Could not save. Try again.'}finally{form.removeAttribute('aria-busy');submit.disabled=false;ad.disabled=false;title.disabled=false;notes.disabled=false}});
 form.addEventListener('input',()=>{title.setCustomValidity('');if(title.value.trim()||notes.value.trim())form.dataset.uxDirty='1';else delete form.dataset.uxDirty});title.addEventListener('input',()=>title.setCustomValidity(''));load();
}
function refresh(){if(!manager()){account=null;saved=ist();return}const id=String(user.id??user.username);if(id!==account){account=id;saved=ist()}const workspace=host.querySelector('.manager-layout .workspace');if(!workspace)return;if(page==='Tasks')work(workspace);if(page==='Activities')activities(workspace)}
let queued=false;function schedule(){if(queued)return;queued=true;queueMicrotask(()=>{queued=false;refresh()})}
new MutationObserver(schedule).observe(host,{subtree:true,childList:true});schedule();
})();