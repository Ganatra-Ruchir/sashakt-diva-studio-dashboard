;(()=>{
'use strict';
const root=document.getElementById('root');if(!root)return;
const mobile=matchMedia('(max-width:760px)'),months=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const iso=d=>d.toISOString().slice(0,10);
const now=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()).slice(0,7);
const E=(tag,txt,cls)=>{const x=document.createElement(tag);if(txt!==undefined)x.textContent=txt;if(cls)x.className=cls;return x};
const button=(txt,cls,fn)=>{const b=E('button',txt,cls);b.type='button';b.addEventListener('click',fn);return b};
const states=new WeakMap();
const press=(b,v)=>{if(b.getAttribute('aria-pressed')!==String(v))b.setAttribute('aria-pressed',String(v))};
const disable=(b,v)=>{if(b.disabled!==!!v)b.disabled=!!v};
const label=(b,v)=>{if(b.textContent!==v)b.textContent=v};
function change(x,v){if(x.disabled||x.value===v)return;x.value=v;x.dispatchEvent(new Event('change',{bubbles:true}));}
function dateRow(x){
 const start=new Date(x.min+'T00:00:00Z'),end=new Date(x.max+'T00:00:00Z');if(x.readOnly||+end-+start!==172800000)return;
 let s=states.get(x);if(!s){const row=E('div',undefined,'purpose-days');row.setAttribute('role','group');row.setAttribute('aria-label','Attendance date');const buttons=Array.from({length:3},()=>{const b=button('', 'purpose-day',()=>{if(!mobile.matches||b.dataset.day<x.min||b.dataset.day>x.max)return;change(x,b.dataset.day);schedule()});row.append(b);return b});x.after(row);x.classList.add('purpose-date-source');s={row,buttons};states.set(x,s)}
 x.tabIndex=mobile.matches?-1:0;if(mobile.matches)x.setAttribute('aria-hidden','true');else x.removeAttribute('aria-hidden');
 s.buttons.forEach((b,i)=>{const d=new Date(+start+i*86400000),day=iso(d);label(b,i===2?'Today · '+d.getUTCDate():d.getUTCDate()+' '+months[d.getUTCMonth()]);b.dataset.day=day;b.setAttribute('aria-label',day+(i===2?', today':''));press(b,x.value===day);disable(b,x.disabled)});
}
function category(x){
 let s=states.get(x);if(!s){const row=E('div',undefined,'purpose-category');row.setAttribute('role','group');row.setAttribute('aria-label','Beneficiary category');const buttons=[...x.options].map(o=>{const b=button(o.value==='__all'?'All':o.textContent,'purpose-segment',()=>{change(x,o.value);schedule()});b.dataset.value=o.value;row.append(b);return b});x.parentElement.append(row);x.classList.add('purpose-category-source');s={row,buttons};states.set(x,s)}
 s.buttons.forEach(b=>{press(b,x.value===b.dataset.value);disable(b,x.disabled||!![...x.options].find(o=>o.value===b.dataset.value)?.disabled)});
}
function month(y,m){
 let s=states.get(y);const parent=y.parentElement;
 const valid=v=>/^\d{4}-\d{2}$/.test(v)&&v<=now()&&[...y.options].some(o=>o.value===v.slice(0,4)&&!o.disabled);
 const current=()=>y.value+'-'+m.value;
 const shift=(v,n)=>{const d=new Date(v+'-01T00:00:00Z');d.setUTCMonth(d.getUTCMonth()+n);return iso(d).slice(0,7)};
 const set=v=>{if(!valid(v)||v===current())return;y.value=v.slice(0,4);m.value=v.slice(5,7);m.dispatchEvent(new Event('change',{bubbles:true}));schedule()};
 if(!s){const row=E('div',undefined,'purpose-month'),prev=button('‹','purpose-month-step',()=>set(shift(current(),-1))),next=button('›','purpose-month-step',()=>set(shift(current(),1))),center=button('','purpose-month-center',()=>open());prev.setAttribute('aria-label','Previous month');next.setAttribute('aria-label','Next month');center.setAttribute('aria-haspopup','dialog');row.append(prev,center,next);parent.prepend(row);y.classList.add('purpose-month-source');m.classList.add('purpose-month-source');parent.classList.add('purpose-month-parent');s={row,prev,next,center};states.set(y,s);
 function open(){if(!mobile.matches||!y.isConnected)return;const dlg=E('dialog',undefined,'purpose-month-dialog');dlg.setAttribute('aria-label','Choose month and year');const head=E('div',undefined,'purpose-month-head'),title=E('strong','Choose month'),close=button('×','purpose-close',()=>dlg.close());close.setAttribute('aria-label','Close month picker');head.append(title,close);const yr=E('div',undefined,'purpose-year'),grid=E('div',undefined,'purpose-month-grid');let draft=Number(y.value);const low=Math.min(...[...y.options].map(o=>Number(o.value))),high=Number(now().slice(0,4)),back=button('‹','purpose-year-step',()=>{draft--;paint()}),forward=button('›','purpose-year-step',()=>{draft++;paint()}),year=E('strong');back.setAttribute('aria-label','Previous year');forward.setAttribute('aria-label','Next year');yr.append(back,year,forward);dlg.append(head,yr,grid);function paint(){year.textContent=String(draft);back.disabled=draft<=low;forward.disabled=draft>=high;grid.replaceChildren();months.forEach((n,i)=>{const v=draft+'-'+String(i+1).padStart(2,'0'),b=button(n,'purpose-month-option',()=>{set(v);dlg.close()});b.disabled=!valid(v);press(b,current()===v);grid.append(b)})}dlg.addEventListener('close',()=>{dlg.remove();if(center.isConnected)center.focus({preventScroll:true})});document.body.append(dlg);paint();dlg.showModal()}
 }
 const v=current(),txt=months[Number(m.value)-1]+' '+y.value;label(s.center,txt);s.center.setAttribute('aria-label','Choose month: '+txt);disable(s.prev,!valid(shift(v,-1)));disable(s.next,!valid(shift(v,1)));
}
function batch(x){const b=x.nextElementSibling;if(!b?.classList.contains('diva-picker-trigger')||b.classList.contains('purpose-batch'))return;b.classList.add('purpose-batch');const c=b.querySelector('.diva-picker-chevron');if(c)c.innerHTML='<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16M9 5v4M15 10v4M11 15v4"/></svg>'}
function run(){if(!root.querySelector('.manager-layout'))return;const x=root.querySelector('#managerAttendanceDate');if(x&&!x.closest('form[data-action=attendance]'))dateRow(x);root.querySelectorAll('.manager-layout select[aria-label="Select beneficiary category"]').forEach(x=>{if(!x.closest('form[data-action=attendance]'))category(x)});for(const id of ['adminMonth','historyMonth']){const y=root.querySelector('#'+id+'Year'),m=root.querySelector('#'+id+'Part');if(y&&m)month(y,m)}root.querySelectorAll('.manager-layout select[aria-label="Select batch"],.manager-layout #adminBatch,.manager-layout #historyBatch').forEach(batch)}
let frame=0;function schedule(){if(!frame)frame=requestAnimationFrame(()=>{frame=0;run()})}
new MutationObserver(schedule).observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:['disabled','min','max','selected']});root.addEventListener('change',schedule);mobile.addEventListener('change',schedule);schedule();
})();