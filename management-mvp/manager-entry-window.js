;(()=>{'use strict';
const host=document.getElementById('root');if(!host)return;
const ist=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const min=()=>{const d=new Date(ist()+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-2);return d.toISOString().slice(0,10)};
const manager=()=>typeof user!=='undefined'&&user?.role==='manager'&&!user.must_change_password;
const E=(tag,t)=>{const n=document.createElement(tag);if(t!==undefined)n.textContent=t;return n};
let saved=ist(),panel;
window.divaManagerWorkDate=()=>manager()&&saved>=min()&&saved<=ist()?saved:ist();
function dateField(){const x=E('input');x.type='date';x.min=min();x.max=ist();x.value=window.divaManagerWorkDate();x.required=true;return x}
function refresh(){if(!manager()){if(panel?.isConnected)panel.remove();saved=ist();return}
 for(const f of host.querySelectorAll('form[data-action="assign_work"],form[data-action="daily_activity"],form[data-progress-form]'))for(const x of f.querySelectorAll('input[type=date][name=work_date]')){if(!x.min||x.min<min())x.min=min();x.max=ist()}
 if(panel?.isConnected)return;
 panel=E('details');panel.className='card';const summary=E('summary','Manager entry dates & daily activities');panel.append(summary);
 panel.append(E('p','Today and previous two calendar days (IST). Choose a completion date before marking work complete.'));
 const l=E('label','Work completion date'),d=dateField();l.append(d);panel.append(l);d.addEventListener('change',()=>{if(d.checkValidity())saved=d.value});
 const form=E('form'),ad=dateField(),title=E('input'),notes=E('textarea'),submit=E('button','Save daily activity'),status=E('p');title.required=true;title.maxLength=150;notes.maxLength=2000;submit.type='submit';status.setAttribute('role','status');
 for(const [name,x] of [['Activity date',ad],['Activity title',title],['Notes',notes]]){const l=E('label',name);l.append(x);form.append(l)}
 form.append(submit,status);form.addEventListener('submit',async e=>{e.preventDefault();e.stopPropagation();if(!manager()||submit.disabled||!form.reportValidity())return;submit.disabled=true;try{const r=await api('daily_activity',{work_date:ad.value,title:title.value,notes:notes.value});status.textContent=r.replayed?'Already saved.':'Activity saved.';title.value='';notes.value=''}catch(e){status.textContent=e.message||'Could not save activity.'}finally{submit.disabled=false}});panel.append(form);host.prepend(panel);
}
let queued=false;function schedule(){if(queued)return;queued=true;queueMicrotask(()=>{queued=false;refresh()})}
new MutationObserver(schedule).observe(host,{subtree:true,childList:true});schedule();
})();