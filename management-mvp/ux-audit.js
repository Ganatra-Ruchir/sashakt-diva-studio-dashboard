;(()=>{const head=document.head;const link=(rel,href)=>{if(!head.querySelector('link[rel="'+rel+'"]')){const l=document.createElement('link');l.rel=rel;l.href=href;head.append(l)}};link('manifest','/mobile.webmanifest');link('apple-touch-icon','/mobile-icon-192.png');if(!head.querySelector('meta[name="theme-color"]')){const m=document.createElement('meta');m.name='theme-color';m.content='#232320';head.append(m)}if('serviceWorker'in navigator){navigator.serviceWorker.register('/mobile-sw.js',{scope:'/',updateViaCache:'none'}).catch(e=>console.warn('Diva installation registration:',e.message))}})();
(()=>{'use strict';const root=document.getElementById('root');if(!root)return;const progress=document.createElement('div');progress.id='ux-progress';progress.setAttribute('aria-hidden','true');document.body.prepend(progress);let counter=0,scheduled=false;const mobile=location.pathname.startsWith('/app/');const idFor=el=>{if(!el.id){let id;do{id='ux-control-'+(++counter)}while(document.getElementById(id));el.id=id}return el.id};function enhance(){scheduled=false;root.querySelectorAll('label:not([for])').forEach(label=>{if(label.querySelector('input,select,textarea'))return;const next=label.nextElementSibling;if(!next)return;const field=next.matches('input:not([type=hidden]),select,textarea')?next:next.matches('.password-field')?next.querySelector('input'):null;if(field)label.htmlFor=idFor(field)});root.querySelectorAll('table thead th').forEach(th=>{if(!th.hasAttribute('scope'))th.scope='col'});root.querySelectorAll('.scroll:has(table)').forEach(sc=>{if(sc.scrollWidth>sc.clientWidth+2){sc.tabIndex=0;sc.setAttribute('role','region');sc.setAttribute('aria-label','Scrollable data table')}});root.querySelectorAll('.navgroup button[data-page]').forEach(b=>{if(b.classList.contains('active'))b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')});root.querySelectorAll('input[type=number]').forEach(i=>{if(!i.hasAttribute('inputmode'))i.inputMode=i.step==='1'?'numeric':'decimal'});if(mobile)root.querySelectorAll('.navgroup:not(.secondarynav)').forEach(n=>{const active=n.querySelector('button.active');if(active&&n.scrollWidth>n.clientWidth){const left=active.offsetLeft-n.offsetLeft; if(left<n.scrollLeft||left+active.offsetWidth>n.scrollLeft+n.clientWidth)n.scrollLeft=Math.max(0,left-8)}})}
const schedule=()=>{if(!scheduled){scheduled=true;requestAnimationFrame(enhance)}};new MutationObserver(schedule).observe(root,{childList:true,subtree:true});addEventListener('resize',schedule,{passive:true});root.addEventListener('input',e=>{const f=e.target.closest('form[data-action]');if(f&&f.dataset.action!=='login'&&f.dataset.action!=='change_password'&&e.isTrusted)f.dataset.uxDirty='1'});root.addEventListener('click',e=>{const nav=e.target.closest('[data-page]');if(nav&&!nav.classList.contains('active')&&root.querySelector('form[data-ux-dirty="1"]:not([aria-busy=true])')&&!confirm('You have unsaved changes. Leave this page?')){e.preventDefault();e.stopImmediatePropagation()}},true);root.addEventListener('invalid',e=>{if(e.target instanceof HTMLElement)e.target.setAttribute('aria-invalid','true')},true);root.addEventListener('input',e=>{if(e.target.hasAttribute('aria-invalid')&&e.target.validity?.valid)e.target.removeAttribute('aria-invalid')});addEventListener('pageshow',schedule);schedule()})();

;(()=>{
'use strict';
const root=document.getElementById('root');if(!root)return;
const el=(tag,t,c)=>{const n=document.createElement(tag);if(t!==undefined)n.textContent=t;if(c)n.className=c;return n};
const fmt=n=>new Intl.NumberFormat('en-IN',{maximumFractionDigits:2}).format(Number(n)||0);
const set=(n,v)=>{if(n&&n.textContent!==v)n.textContent=v};
const role=()=>typeof user!=='undefined'&&user&&['admin','owner'].includes(user.role)&&!user.must_change_password;
let seen=null,serial=0;
function studio(){
 const target=root.querySelector('#studioDaily'),month=root.querySelector('#detailMonth'),tile=root.querySelector('[data-studio-open][aria-pressed="true"]'),grid=target?.querySelector('.live-kpis');
 if(!grid||!month||!tile||grid===seen||!/^\d{4}-\d{2}$/.test(month.value))return;
 const cards=Array.from(grid.querySelectorAll(':scope > .card'));if(cards.length!==3)return;seen=grid;const seq=++serial,id=tile.dataset.studioOpen;
 set(cards[0].querySelector('h2'),'Earned income');set(cards[1].querySelector('h2'),'Completed pieces');
 grid.classList.add('dvr-studio-grid');
 const values={};for(const name of ['Attendance rate','Received pieces','Work orders']){const c=el('section',undefined,'card metric-card');c.append(el('h2',name),values[name]=el('div','Loading…','kpi'));grid.append(c)}
 const summary=el('section',undefined,'dvr-summary');summary.append(el('p','Loading work and attendance details…','help'));grid.after(summary);
 fetch('/api/admin-kpis',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({month:month.value})}).then(async res=>{const p=await res.json();if(!res.ok)throw Error('Metrics unavailable');return p}).then(p=>{
 if(seq!==serial||!grid.isConnected)return;const r=(Array.isArray(p.rows)?p.rows:[]).find(x=>String(x.studio_id)===id);if(!r)throw Error('No studio records for this month');
 const n=Number(r.attendance_entries)||0,a=Number(r.present_entries)||0,b=Number(r.absent_entries)||0,received=Number(r.received_pieces)||0,stored=Number(r.unassigned_received_pieces)||0,assigned=Math.max(0,received-stored);
 set(values['Attendance rate'],n?(a/n*100).toFixed(1)+'%':'No records');set(values['Received pieces'],fmt(received));set(values['Work orders'],fmt(r.work_orders));set(cards[1].querySelector('.kpi'),fmt(r.completed_pieces));set(cards[0].querySelector('.kpi'),'₹'+fmt(r.earned_income));set(cards[2].querySelector('.kpi'),fmt(r.earners));
 summary.replaceChildren(el('h3','Attendance and work allocation'),el('p',n?fmt(a)+' present · '+fmt(b)+' absent · '+fmt(n)+' marked entries':'No attendance marked.','help'));
 function track(total,parts,label){if(!total)return;const bar=el('div',undefined,'dvr-track');bar.setAttribute('role','img');bar.setAttribute('aria-label',label);for(const [v,c] of parts){const s=el('span');s.style.width=(Math.max(0,v)/total*100)+'%';s.style.background=c;bar.append(s)}summary.append(bar)}
 track(n,[[a,'#258467'],[b,'#c76b62'],[n-a-b,'#9299a3']],fmt(a)+' present and '+fmt(b)+' absent');
 summary.append(el('p','Received-month allocation','dvr-label'));track(received,[[assigned,'#b99b55'],[stored,'#deded8']],fmt(assigned)+' assigned and '+fmt(stored)+' stored');
 summary.append(el('p','Assigned: '+fmt(assigned)+' · Stored: '+fmt(stored)+' · Pending assigned: '+fmt(r.currently_pending_pieces)+' · Pending value: ₹'+fmt(r.currently_pending_value),'dvr-label'),el('p','Receipts and assignments use order month; completed pieces and earnings use work date. Pending value is not earned income.','help'));
 }).catch(e=>{if(seq!==serial||!grid.isConnected)return;Object.values(values).forEach(v=>set(v,'Unavailable'));summary.replaceChildren(el('p',e.message+' · change month to retry.','help'))});
}
const states=new WeakMap(),num=s=>Number(String(s||'').replace(/[^\d.-]/g,''))||0;
function list(mode){
 const out=root.querySelector(mode==='Orders'?'#adminOrders':'#storageResults');if(!out)return;let s=states.get(out);
 if(!s){const bar=el('div',undefined,'dvr-tools'),search=mode==='Orders'?el('input'):null,sort=el('select'),note=el('p',undefined,'help');
 if(search){search.type='search';search.placeholder='Search vendor or product';search.setAttribute('aria-label','Search orders');bar.append(search)}sort.setAttribute('aria-label','Sort work');for(const [l,v] of [['Default order',''],['Oldest received','old'],['Newest received','new'],['Largest pending quantity','qty']])sort.add(new Option(l,v));bar.append(sort);
 const dates=[];if(mode==='Storage')for(const l of ['From','Through']){const label=el('label',l),input=el('input');input.type='date';input.setAttribute('aria-label',l+' receipt date');label.append(input);bar.append(label);dates.push(input)}
 out.before(bar,note);s={search,sort,note,dates};states.set(out,s);for(const input of [search,sort,...dates])if(input){input.addEventListener('input',()=>apply());input.addEventListener('change',()=>apply())}}
 function apply(){const rows=Array.from(out.querySelectorAll('.order-card'));const term=(s.search?.value||'').trim().toLowerCase();const date=r=>(r.querySelector('.help')?.textContent||'').match(/\d{4}-\d{2}-\d{2}/)?.[0]||'';const qty=r=>num(Array.from(r.querySelectorAll('.order-counts > span')).find(n=>/^(Pending|Stored)\b/.test(n.textContent.trim()))?.querySelector('strong')?.textContent);const filtered=rows.filter(r=>(!term||r.textContent.toLowerCase().includes(term))&&(!s.dates[0]?.value||date(r)>=s.dates[0].value)&&(!s.dates[1]?.value||date(r)<=s.dates[1].value));for(const r of rows){r.hidden=!filtered.includes(r);for(const v of r.querySelectorAll('.order-counts strong'))if(/^\d+$/.test(v.textContent))set(v,fmt(v.textContent))}
 const sorted=rows.slice();if(s.sort.value==='old')sorted.sort((a,b)=>date(a).localeCompare(date(b)));if(s.sort.value==='new')sorted.sort((a,b)=>date(b).localeCompare(date(a)));if(s.sort.value==='qty')sorted.sort((a,b)=>qty(b)-qty(a));if(s.sort.value&&rows.length&&sorted.every(r=>r.parentElement===rows[0].parentElement)&&sorted.some((r,i)=>r!==rows[i]))for(const r of sorted)rows[0].parentElement.append(r);
 const oldest=filtered.map(date).filter(Boolean).sort()[0];set(s.note,fmt(filtered.length)+' of '+fmt(rows.length)+' displayed orders · '+fmt(filtered.reduce((n,r)=>n+qty(r),0))+(mode==='Storage'?' stored pieces · Gold = assigned; grey = stored':' unfinished pieces')+(oldest?' · oldest receipt '+oldest:'')+'. List filters do not change overall KPIs.');
 for(const c of out.querySelectorAll('.live-kpis .card')){const h=c.querySelector('h2'),v=c.querySelector('.kpi');if(h?.textContent==='Remaining pieces')set(h,'Unfinished pieces');if(v&&/^\d+$/.test(v.textContent))set(v,fmt(v.textContent))}}
 apply();
}
const style=el('style');style.textContent='.dvr-studio-grid{grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:10px!important}.dvr-summary{margin:10px 0 16px;padding:12px;background:#faf9f5;border:1px solid #deded7;border-radius:10px}.dvr-summary h3{font-size:14px;margin:0 0 5px}.dvr-track{height:10px;display:flex;overflow:hidden;background:#e6e5e1;border-radius:20px;margin:7px 0}.dvr-label{font-size:12px;font-weight:650;margin:8px 0}.dvr-tools{display:flex;gap:8px;flex-wrap:wrap;align-items:end;margin:8px 0}.dvr-tools input,.dvr-tools select{width:auto;min-width:140px;max-width:100%;margin:0}.dvr-tools input[type=search]{flex:1 1 220px}.dvr-tools label{display:flex;flex-direction:column;margin:0;font-size:12px}.order-card[hidden]{display:none!important}.order-card{padding:9px 0!important}.order-card .order-counts{margin:5px 0!important}#storageSearch,#storageStudio{max-width:460px}@media(max-width:700px){.dvr-studio-grid{grid-template-columns:repeat(2,minmax(0,1fr))!important}.dvr-tools input,.dvr-tools select{min-width:0;flex:1 1 130px}}';document.head.append(style);
 function run(){root.querySelectorAll('.owner-tabs button[data-page]').forEach(b=>{if(!b.textContent.trim())set(b,b.dataset.page)});if(!role()||typeof page==='undefined')return;if(page==='Studios')studio();if(page==='Orders'||page==='Storage')list(page)}
 let scheduled=false;const schedule=()=>{if(!scheduled){scheduled=true;requestAnimationFrame(()=>{scheduled=false;run()})}};new MutationObserver(schedule).observe(root,{childList:true,subtree:true});schedule();
})();

;(()=>{
'use strict';
const root=document.getElementById('root');if(!root)return;
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
const fmt=n=>new Intl.NumberFormat('en-IN').format(Number(n)||0);
const set=(n,t)=>{if(n&&n.textContent!==t)n.textContent=t};
const isManager=()=>typeof user!=='undefined'&&user?.role==='manager'&&!user.must_change_password&&typeof page!=='undefined'&&page==='Tasks';
const state=new WeakMap(),forms=new WeakSet(),progress=new WeakSet();
function receiptAllowed(checked){return checked===true}
function openStorage(){const nav=root.querySelector('.sidebar [data-page="Storage"]')||root.querySelector('[data-page="Storage"]');if(nav)nav.click()}
function setup(){
 if(!isManager())return;
 const out=root.querySelector('#managerTasks'),receipt=root.querySelector('#addWork'),form=receipt?.querySelector('form[data-action="assign_work"]');if(!out||!receipt||!form)return;
 let st=state.get(out);
 if(!st){
  const box=el('section',undefined,'cf-guide'),h=el('h3','Continue existing work (daily)'),help=el('p','If yesterday’s work is still pending, do not receive the same pieces again. Record only today’s accepted and rejected pieces against the existing assignment.','cf-help'),actions=el('div',undefined,'cf-actions'),cont=el('button','Continue pending work','secondary'),stock=el('button','Assign existing stored pieces','secondary'),newBtn=el('button','Receive a NEW delivery','secondary');
  for(const b of [cont,stock,newBtn])b.type='button';actions.append(cont,stock,newBtn);box.append(h,help,actions);
  const search=el('input');search.type='search';search.placeholder='Find pending work by vendor, product or beneficiary';search.setAttribute('aria-label','Find pending work');box.append(search);
  const count=el('p',undefined,'cf-help');box.append(count);const parent=out.closest('.card')||out;parent.before(box);
  const summary=receipt.querySelector('summary');if(summary){const title=Array.from(summary.querySelectorAll('strong,span')).find(x=>x.textContent.trim()==='Receive / assign work');if(title)set(title,'Receive NEW delivery only');else summary.setAttribute('aria-label','Receive NEW delivery only')}
  receipt.classList.add('cf-receipt');parent.after(receipt);receipt.open=false;
  cont.onclick=()=>{receipt.open=false;out.scrollIntoView({block:'start',behavior:'smooth'});search.focus({preventScroll:true})};
  stock.onclick=openStorage;newBtn.onclick=()=>{receipt.open=true;receipt.scrollIntoView({block:'start',behavior:'smooth'});form.querySelector('[name=provided]')?.focus({preventScroll:true})};
  st={search,count,receipt};state.set(out,st);search.addEventListener('input',()=>filter(out,st));
 }
 if(!forms.has(form)){
  forms.add(form);const panel=el('div',undefined,'cf-confirm'),warning=el('p','NEW DELIVERY ONLY: received pieces increase the original stock. For yesterday’s balance, close this form and continue pending work or assign stored pieces.','cf-help'),label=el('label'),confirm=el('input');
  confirm.type='checkbox';confirm.required=true;confirm.setAttribute('aria-label','Confirm these are newly received pieces');label.append(confirm,el('span','I confirm these pieces physically arrived as a new delivery, not previous pending work.'));panel.append(warning,label);
  const save=form.querySelector('button[type=submit]');if(save){set(save,'Save NEW delivery');save.before(panel)}else form.append(panel);
  form.addEventListener('submit',e=>{if(!receiptAllowed(confirm.checked)){e.preventDefault();e.stopImmediatePropagation();confirm.reportValidity();return}},{capture:true});
  for(const n of ['vendor_id','product_id','provided','work_date'])form.querySelector('[name='+n+']')?.addEventListener('change',()=>{confirm.checked=false});
  receipt.addEventListener('toggle',()=>{if(!receipt.open)confirm.checked=false});
  const qty=form.querySelector('[name=provided]');if(qty){qty.min='1';qty.step='1'}
 }
 filter(out,st);
 for(const btn of out.querySelectorAll('button[data-progress]'))set(btn,'Continue / record today’s work');
 for(const f of out.querySelectorAll('form[data-progress-form]')){
  if(progress.has(f))continue;progress.add(f);
  const a=f.querySelector('[name=accepted]'),r=f.querySelector('[name=rejected]'),save=f.querySelector('button[type=submit]');if(!a||!r||!save)continue;
  const remaining=Number(a.max);if(!Number.isFinite(remaining)||remaining<0)continue;
  const note=el('p','', 'cf-balance');f.prepend(note);set(save,'Save today’s progress');
  const render=()=>{const accepted=Number(a.value),rejected=Number(r.value),valid=Number.isInteger(accepted)&&Number.isInteger(rejected)&&accepted>=0&&rejected>=0&&accepted+rejected<=remaining;set(note,'Before: '+fmt(remaining)+' pending · Today: '+fmt(accepted)+' accepted + '+fmt(rejected)+' rejected · After: '+(valid?fmt(remaining-accepted-rejected):'Invalid quantity')+' pending');r.setCustomValidity(valid?'':'Enter whole pieces, within the remaining balance.');};
  a.addEventListener('input',render);r.addEventListener('input',render);render();
 }
}
function filter(out,st){const term=st.search.value.trim().toLowerCase();let total=0,shown=0;for(const row of out.querySelectorAll('.task-row')){const btn=row.querySelector('button[data-progress]');if(!btn)continue;total++;const show=!term||row.textContent.toLowerCase().includes(term);if(row.hidden===show)row.hidden=!show;const f=row.nextElementSibling;if(!show&&f?.matches('form[data-progress-form]'))f.hidden=true;if(show)shown++}set(st.count,total?fmt(shown)+' of '+fmt(total)+' pending assignments. Unfinished pieces remain available on future days.':'No pending assignments currently shown. Use Storage for unassigned pieces or receive a genuinely new delivery.')}
const css=el('style');css.textContent='.cf-guide{padding:15px;border:1px solid #d8c89e;border-radius:12px;background:#faf8f0;margin:0 0 12px}.cf-guide h3{margin:0 0 7px;font-size:16px}.cf-help{font-size:13px;line-height:1.45;color:#5c5547;margin:6px 0}.cf-actions{display:flex;flex-wrap:wrap;gap:7px;margin:10px 0}.cf-actions button{margin:0;width:auto;flex:1 1 150px;min-height:42px}.cf-actions button:first-child{background:#e9dfc2;border-color:#9e8245;color:#48391d;font-weight:700}.cf-guide input{margin:6px 0;width:100%}.cf-confirm{padding:10px;margin:12px 0;background:#fff8e6;border:1px solid #d8b46c;border-radius:9px}.cf-confirm label{display:flex;align-items:flex-start;gap:8px;margin:8px 0;font-weight:600}.cf-confirm input[type=checkbox]{width:18px!important;height:18px!important;min-height:18px!important;margin:2px 0 0!important;flex:0 0 18px}.cf-balance{padding:8px 10px;background:#f5f7ef;border-radius:8px;font-size:13px;font-weight:650}.cf-receipt{margin-top:12px}.task-row[hidden]{display:none!important}';
document.head.append(css);let scheduled=false;const schedule=()=>{if(!scheduled){scheduled=true;requestAnimationFrame(()=>{scheduled=false;setup()})}};new MutationObserver(schedule).observe(root,{childList:true,subtree:true});schedule();
})();

;(()=>{
'use strict';
const host=document.getElementById('root');if(!host)return;
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
const set=(n,t)=>{if(n&&n.textContent!==t)n.textContent=t};
const done=new WeakSet();
const permitted=()=>typeof user!=='undefined'&&user&&!user.must_change_password&&typeof page!=='undefined';
function go(p){if(!permitted())return;page=p;render()}
function link(text,p){const b=el('button',text,'secondary dd-link');b.type='button';b.onclick=()=>go(p);return b}
function notice(text,button){const n=el('div',undefined,'dd-notice');n.append(el('p',text));if(button)n.append(button);return n}
function account(){
 const create=host.querySelector('form[data-action="create_user"]');if(!create||done.has(create))return;
 const role=create.querySelector('[name=role]'),manager=Array.from(role?.options||[]).find(o=>o.value==='manager');if(!manager)return;
 done.add(create);
 const accountRows=Array.from(host.querySelectorAll('details.account-card'));
 const accounts=Array.isArray(data?.accounts)?data.accounts:[];
 // Only remove a confirmed manager account row by its stable account ID.
 const managerIds=new Set(accounts.filter(x=>x.role==='manager').map(x=>String(x.id)));
 const first=accountRows[0]?.parentElement||host.querySelector('.workspace');
 for(const row of accountRows){const id=row.querySelector('form[data-action="manage_account"] [name=id]')?.value;if(id&&managerIds.has(String(id)))row.remove()}
 if(first&&!first.querySelector('.dd-manager-link')){const b=link('Manage studio managers','Managers');b.classList.add('dd-manager-link');const n=notice('Manager registration, studio assignments, login IDs and password changes are managed in Manage Studios → Managers. This page is for beneficiary and admin login accounts.',b);const heading=first.querySelector('h2');if(heading)heading.after(n);else first.prepend(n)}
 const wasManager=role.value==='manager';manager.remove();if(wasManager){role.value='beneficiary';role.dispatchEvent(new Event('change'))}
 const heading=create.closest('.card')?.querySelector('h2');set(heading,user.role==='owner'?'Create beneficiary or admin login':'Create beneficiary login');
}
function studio(){
 const body=host.querySelector('#studioDetailContent'),head=body?.querySelector('.studio-roster-head'),manage=body?.querySelector('#studioManagePeople');if(!head||!manage||done.has(head))return;
 done.add(head);
 for(const row of body.querySelectorAll('details.studio-person'))row.remove();
 head.after(notice('Open the dedicated directory to view, search, add or edit these records. The current studio filter is carried over.'));
}
function catalog(){
 const out=host.querySelector('#catalogReport'),manage=host.querySelector('#ownerManageRoster'),roster=host.querySelector('#ownerRosterPanel');if(!out||!manage||!roster||done.has(manage))return;
 done.add(manage);const buttons=Array.from(host.querySelectorAll('[data-catalog-kind]'));
 for(const b of buttons){const names={beneficiaries:'Beneficiary income report',vendors:'Vendor performance',products:'Product performance'};const span=b.querySelector('span');if(names[b.dataset.catalogKind])set(span,names[b.dataset.catalogKind]);
 b.addEventListener('click',()=>{if(!roster.hidden)manage.click();out.hidden=false})}
 const sync=()=>{out.hidden=!roster.hidden;if(!roster.hidden){for(const b of buttons)b.setAttribute('aria-pressed','false')}};
 manage.addEventListener('click',sync);sync();
 const heading=out.closest('.card')?.querySelector('h2');set(heading,'Income and catalogue reports');
}
function overview(){
 const out=host.querySelector('#adminMetrics');if(!out)return;
 for(const section of out.querySelectorAll('.card')){
 const h=section.querySelector('h2');if(!h)continue;
 // A manager has one studio. The same totals are already in the KPI row.
 if(h.textContent==='Studio performance'||h.textContent==='Pending work'){section.remove();continue}
 if(h.textContent==='Beneficiary performance')set(h,'Monthly beneficiary performance');
 }
}
function storage(){
 const result=host.querySelector('#storageResults');if(!result||done.has(result))return;done.add(result);
 if(user.role==='manager')for(const b of host.querySelectorAll('button[data-page="Tasks"]'))if(b.textContent.trim()==='+ Receive work')set(b,'Go to Work');
}
function run(){
 if(!permitted())return;const admin=['admin','owner'].includes(user.role);
 if(admin&&page==='Accounts')account();
 if(admin&&page==='Studios')studio();
 if(user.role==='owner'&&page==='Master data')catalog();
 if(user.role==='manager'&&page==='Dashboard')overview();
 if(page==='Storage')storage();
}
const css=el('style');css.textContent='.dd-notice{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:10px 12px;border:1px solid #e3ddce;border-radius:9px;background:#faf9f5;margin:8px 0 12px}.dd-notice p{font-size:13px;line-height:1.45;margin:0;flex:1 1 220px}.dd-link{margin:0!important;width:auto!important;min-height:40px}.dd-notice+.studio-roster-head{margin-top:10px}#catalogReport[hidden],#ownerRosterPanel[hidden]{display:none!important}';document.head.append(css);
let scheduled=false;const schedule=()=>{if(!scheduled){scheduled=true;requestAnimationFrame(()=>{scheduled=false;run()})}};new MutationObserver(schedule).observe(host,{childList:true,subtree:true});schedule();
})();

;(()=>{const s=document.createElement('script');s.src='/work-order-flow.js';s.defer=true;document.head.append(s)})();
