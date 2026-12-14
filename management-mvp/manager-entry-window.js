;(()=>{'use strict';
const host=document.getElementById('root');if(!host)return;
const ist=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const min=()=>{const d=new Date(ist()+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-3);return d.toISOString().slice(0,10)};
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
 for(const [label,x] of [['Activity date',ad],['Activity name',title],['Remarks (optional)',notes]])form.append(labelFor(label,x.id),x);
 form.append(submit,status);mount.append(form,heading,list);
 let seq=0;
 async function load(){const token=++seq,day=ad.value;list.textContent='Loading saved activities…';try{const r=await api('daily_activity_list',{work_date:day});if(!mount.isConnected||token!==seq)return;list.replaceChildren();const entries=Array.isArray(r.entries)?r.entries:[];if(!entries.length){list.textContent='No activities saved for this date.';return}for(const entry of entries){const item=E('article');item.append(E('strong',entry.title||'Activity'));if(entry.notes)item.append(E('p',entry.notes));list.append(item)}}catch(e){if(mount.isConnected&&token===seq)list.textContent='Unable to load saved activities. Change the date or return to try again.'}}
 ad.addEventListener('change',()=>{if(ad.checkValidity())load()});
 form.addEventListener('submit',async e=>{e.preventDefault();e.stopPropagation();if(!manager()||page!=='Activities'||submit.disabled||!form.reportValidity())return;if(!title.value.trim()&&!notes.value.trim()){title.setCustomValidity('Enter an activity name or a remark.');title.reportValidity();return}const payload={work_date:ad.value,title:title.value.trim()||'Remarks',notes:notes.value};submit.disabled=true;form.setAttribute('aria-busy','true');ad.disabled=true;title.disabled=true;notes.disabled=true;status.textContent='Saving…';try{const r=await api('daily_activity',payload);if(!mount.isConnected)return;status.textContent=r.replayed?'Already saved.':'Activity saved.';title.value='';notes.value='';delete form.dataset.uxDirty;await load()}catch(e){if(mount.isConnected)status.textContent=e.message||'Could not save. Try again.'}finally{form.removeAttribute('aria-busy');submit.disabled=false;ad.disabled=false;title.disabled=false;notes.disabled=false}});
 form.addEventListener('input',()=>{title.setCustomValidity('');if(title.value.trim()||notes.value.trim())form.dataset.uxDirty='1';else delete form.dataset.uxDirty});title.addEventListener('input',()=>title.setCustomValidity(''));load();
}
function refresh(){if(!manager()){account=null;saved=ist();return}const id=String(user.id??user.username);if(id!==account){account=id;saved=ist()}const workspace=host.querySelector('.manager-layout .workspace');if(!workspace)return;if(page==='Tasks')work(workspace);if(page==='Activities')activities(workspace)}
let queued=false;function schedule(){if(queued)return;queued=true;queueMicrotask(()=>{queued=false;refresh()})}
new MutationObserver(schedule).observe(host,{subtree:true,childList:true});schedule();
})();