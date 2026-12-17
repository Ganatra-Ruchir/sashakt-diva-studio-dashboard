
;(()=>{
'use strict';
const host=document.getElementById('root');if(!host)return;
const E=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
const fmt=n=>Number(n||0).toLocaleString('en-IN'),N=v=>Number(v)||0;
const role=()=>typeof user!=='undefined'&&user&&!user.must_change_password;
const key=(v,p,d)=>JSON.stringify([String(v||''),String(p||''),String(d||'').slice(0,10)]);
const valid=(q,max)=>Number.isSafeInteger(q)&&q>0&&q<=max;
// PERF-03: orders come from per-order totals (work_order_summary); each order's people load when it is opened.
function group(stock,summary){
 const orders=new Map(),blank=(id,src,x)=>({id,source:src,vendor:x.vendor,product:x.product,date:x.received_date,openTasks:0,pending:0,tasks:null});
 for(const o of stock){const id=String(o.id);orders.set(id,blank(id,o,o))}
 for(const s of summary){const id=String(s.order_id);if(!orders.has(id))orders.set(id,blank(id,null,s));const o=orders.get(id);o.openTasks=N(s.open_tasks);o.pending=N(s.pending)}
 return [...orders.values()].filter(o=>o.source||o.openTasks>0).sort((a,b)=>String(a.date).localeCompare(String(b.date)));
}
function peopleFor(o){const m=new Map();for(const t of o.tasks){const k=t.beneficiary_id!=null?'id:'+String(t.beneficiary_id):'assignment:'+String(t.id);if(!m.has(k))m.set(k,{name:t.name,id:t.beneficiary_id!=null?String(t.beneficiary_id):null,tasks:[]});m.get(k).tasks.push(t)}return [...m.values()]}
function btn(text,fn){const b=E('button',text,'secondary wo-button');b.type='button';b.onclick=fn;return b}
function label(text,input){const l=E('label',text);l.append(input);return l}
function number(max){const x=E('input');x.type='number';x.min='1';x.step='1';x.max=String(Math.max(0,max));x.required=true;x.inputMode='numeric';return x}
function money(v){return '₹'+N(v).toLocaleString('en-IN',{maximumFractionDigits:2})}
function activePeople(){return (data.beneficiaries||[]).filter(b=>b.active&&String(b.studio_id)===String(user.studio_id)&&!String(b.code).startsWith('DEMO-'))}
function resolvePerson(p,people){return p.id!=null&&people.some(b=>String(b.id)===String(p.id))?String(p.id):''}
const states=new WeakMap(),histSeen=new WeakSet(),storageSeen=new WeakSet();
function setupWork(){
 const old=host.querySelector('#managerTasks'),receipt=host.querySelector('#addWork');if(!old||!receipt)return;
 if(states.has(old))return;
 const card=old.closest('.card');if(!card)return;
 const panel=E('section',undefined,'wo-panel'),header=E('div',undefined,'wo-top'),status=E('p','Loading orders…','wo-status'),list=E('div',undefined,'wo-list'),search=E('input');search.type='search';search.placeholder='Find vendor, operation or beneficiary';search.setAttribute('aria-label','Search work orders');
 const heading=E('h2','Pending work'),back=btn('‹ Back',()=>{});back.classList.add('wo-back');back.hidden=true;header.append(back,heading);panel.append(header,search,status,list);card.before(panel);card.hidden=true;card.classList.add('wo-native-hidden');search.disabled=true;panel.dataset.view='loading';panel.setAttribute('aria-busy','true');
 let current=[],seq=0,busy=false,vendorChoice=null,operationChoice=null,hits={term:'',ids:new Set()},hitSeq=0,hitTimer=0;const expanded=new Set();states.set(old,panel);
 const session=user;
 const live=()=>panel.isConnected&&user===session&&page==='Tasks';
 async function loadOrders(){
  const n=++seq;status.textContent='Loading orders…';panel.setAttribute('aria-busy','true');search.disabled=true;
  try{const [a,b]=await Promise.all([api('storage_list',{studio_id:''}),api('work_order_summary',{})]);if(!live()||n!==seq)return;if(!Array.isArray(a.rows)||!Array.isArray(b.orders))throw Error('Unexpected order response');
   current=group(a.rows,b.orders);card.hidden=true;card.classList.add('wo-native-hidden');const guide=host.querySelector('.cf-guide');if(guide)guide.hidden=true;search.disabled=false;panel.removeAttribute('aria-busy');show();return true;
  }catch(e){console.error('Work orders could not be shown:',e);if(live()&&n===seq){card.hidden=false;card.classList.remove('wo-native-hidden');const guide=host.querySelector('.cf-guide');if(guide)guide.hidden=true;panel.removeAttribute('aria-busy');search.disabled=true;panel.dataset.view='fallback';back.hidden=true;status.textContent='Could not load the vendor list. Retry or use the pending assignments below.';list.replaceChildren(btn('Retry',loadOrders))}return false}
 }
 async function write(action,payload,button,message,feedback){
  if(busy||!live())return;busy=true;button.disabled=true;status.textContent='Saving…';if(feedback)feedback.textContent='Saving…';
  try{await api(action,payload);if(!live())return;const refreshed=await loadOrders();if(live()&&refreshed)status.textContent=message;else if(live())status.textContent='Saved. Refresh the order list before entering more work.';return true}
  catch(e){if(live()){status.textContent='Not confirmed: '+e.message+'. Retry the same entry or refresh before re-entering.';button.disabled=false;if(feedback)feedback.textContent=status.textContent}return false}finally{busy=false}
 }
 function show(){
  if(!live())return;list.replaceChildren();const term=search.value.trim().toLowerCase();
  const groups=(rows,field)=>{const m=new Map();for(const o of rows){const k=String(o[field]||'Unspecified');if(!m.has(k))m.set(k,[]);m.get(k).push(o)}return [...m.entries()].sort((a,b)=>a[0].localeCompare(b[0],'en',{sensitivity:'base'}))};
  const displayVendor=v=>/^garishbhai$/i.test(v)?'Girishbhai':v;
  const displayProduct=p=>String(p).replace(/\(Girishbhai\)/gi,'').trim();
  const filtered=current.filter(o=>!term||[o.vendor,displayVendor(String(o.vendor)),o.product,o.date].join(' ').toLowerCase().includes(term)||(hits.term===term&&hits.ids.has(o.id)));
  const navigate=(v,p)=>{vendorChoice=v;operationChoice=p;search.value='';show();panel.scrollIntoView({block:'start',behavior:'auto'})};
  const tile=(title,sub,action)=>{const b=btn('',action);b.classList.add('wo-nav-tile');const label=E('span',undefined,'wo-nav-text');label.append(E('strong',title),E('small',sub));b.append(label,E('span','›','wo-chevron'));return b};
  const all=vendorChoice===null;panel.dataset.view=all?'vendors':operationChoice===null?'operations':'orders';heading.textContent=all?'Choose vendor':operationChoice===null?displayVendor(vendorChoice):displayProduct(operationChoice);
  search.placeholder=all?'Search vendor or work':operationChoice===null?'Search operation':'Search order or beneficiary';
  back.hidden=all;back.textContent=operationChoice===null?'‹ All vendors':'‹ '+displayVendor(vendorChoice);back.onclick=()=>navigate(operationChoice===null?null:vendorChoice,null);
  const scoped=filtered.filter(o=>all||String(o.vendor||'Unspecified')===vendorChoice);
  if(all){const vendors=groups(scoped,'vendor');status.textContent=fmt(vendors.length)+' vendors';for(const [v,orders] of vendors){list.append(tile(displayVendor(v),fmt(groups(orders,'product').length)+' work types · '+fmt(orders.length)+' orders',()=>navigate(v,null)))}if(!vendors.length)list.append(E('p','No matching vendors.','help'));return}
  if(operationChoice===null){const ops=groups(scoped,'product');status.textContent=fmt(ops.length)+' work types';for(const [p,orders] of ops){list.append(tile(displayProduct(p),fmt(orders.length)+' orders',()=>navigate(vendorChoice,p)))}if(!ops.length)list.append(E('p','No matching work types.','help'));return}
  const rows=scoped.filter(o=>String(o.product||'Unspecified')===operationChoice);status.textContent=fmt(rows.length)+' orders · '+displayVendor(vendorChoice);
  if(!rows.length){list.append(E('p','No matching active work.','help'));return}
  const people=activePeople();
  for(const o of rows){
   const d=E('details',undefined,'wo-order'),sum=E('summary'),name=E('strong',/^\d{4}-\d{2}-\d{2}/.test(String(o.date))?new Intl.DateTimeFormat('en-IN',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(String(o.date).slice(0,10)+'T00:00:00Z')):String(o.date||'')),meta=E('span',o.id.startsWith('unlinked:')?'Assignment '+o.tasks[0]?.id:'Order #'+o.id,'wo-meta');
   const totals=E('div',undefined,'wo-counts');
   const metric=(label,value,cls)=>{const cell=E('span',undefined,cls);cell.append(E('small',label),E('b',fmt(value)));return cell};
   if(o.source){const x=o.source;totals.append(metric('Received',x.received),metric('Assigned',x.assigned),metric('Available',x.stored,'wo-available'))}
   else totals.append(metric('Pending',o.pending));
   const orderTitle=E('div',undefined,'wo-order-title');orderTitle.append(name,meta);sum.append(orderTitle,totals);d.append(sum);d.open=expanded.has(o.id);d.addEventListener('toggle',()=>{if(d.open)expanded.add(o.id);else expanded.delete(o.id)});
   const content=E('div',undefined,'wo-body'),stored=o.source?N(o.source.stored):0;
   const editor=E('div',undefined,'wo-editor');editor.hidden=true;const dialog=E('dialog',undefined,'wo-allocation-dialog');dialog.setAttribute('aria-label','Add pieces');dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault()});dialog.addEventListener('close',()=>{editor.hidden=true;dialog.before(editor)});
   function allocation(person){
    if(!o.source||stored<=0)return;const pid=person?resolvePerson(person,people):'';if(person&&!pid){status.textContent='This beneficiary is not available for allocation.';return}editor.replaceChildren();editor.dataset.mode=person?'fixed-person':'choose-person';editor.hidden=false;
    const title=E('h3',person?'Add pieces for '+person.name:'Assign beneficiary'),sel=person?null:E('select'),qty=number(stored),rate=E('input');rate.type='number';rate.min='0';rate.step='.01';rate.required=true;
    if(sel){const listPeople=people.slice().sort((a,b)=>String(a.name).localeCompare(String(b.name)));sel.name='beneficiary_id';sel.append(new Option('Select beneficiary',''));for(const b of listPeople)sel.append(new Option(b.name,String(b.id)));sel.required=true;}
    const existing=person?.tasks?.at(-1);rate.value=String(existing?.rate??o.source.vendor_rate??'');
    const info=E('p','Available: '+fmt(stored)+' pieces','help');info.setAttribute('role','status');
    let requestKey='',fingerprint='';
    const save=btn(person?'Add pieces':'Assign pieces',async()=>{const beneficiaryId=person?pid:sel.value,q=Number(qty.value),r=Number(rate.value);if(!beneficiaryId||!people.some(b=>String(b.id)===beneficiaryId)||!valid(q,stored)||rate.value===''||!Number.isFinite(r)||r<0){info.textContent=person?'Enter a valid quantity and rate.':'Select a beneficiary and enter a valid quantity and rate.';return}const payload={order_id:o.id,beneficiary_id:beneficiaryId,pieces:q,rate:r};const fp=JSON.stringify(payload);if(fp!==fingerprint){fingerprint=fp;requestKey=crypto.randomUUID()}const ok=await write('assign_stock',{...payload,request_key:requestKey},save,'Pieces added to existing order. Received quantity unchanged.',info);if(ok&&dialog.open)dialog.close()});
    qty.name='pieces';rate.name='rate';qty.placeholder='Enter pieces';if(person){const top=E('div',undefined,'wo-editor-top'),close=btn('×',()=>{if(!busy)dialog.close()});close.classList.add('wo-close');close.setAttribute('aria-label','Close add pieces');title.textContent='Add pieces';top.append(title,close);editor.append(top,E('div',person.name,'wo-fixed-name'),info)}else editor.append(title,info);if(sel)editor.append(label('Beneficiary',sel));editor.append(label('Additional pieces',qty),label('Rate per piece (₹)',rate));const actions=E('div',undefined,'wo-editor-actions');save.classList.add('wo-save');actions.append(btn('Cancel',()=>{if(busy)return;if(dialog.open)dialog.close();else editor.hidden=true}),save);editor.append(actions);if(person&&typeof dialog.showModal==='function'){dialog.append(editor);dialog.showModal()}else editor.scrollIntoView({block:'nearest',behavior:'auto'});
   }
   const rosterBox=E('div',undefined,'wo-roster-box');content.append(rosterBox);
   const renderRoster=()=>{
   const roster=E('div',undefined,'wo-roster');const columns=E('div',undefined,'wo-roster-head');for(const text of ['Beneficiary','Assigned','Done','Pending'])columns.append(E('span',text));roster.append(columns);rosterBox.replaceChildren(roster);
   let openPerson=null;
   for(const p of peopleFor(o)){
    const line=E('details',undefined,'wo-person wo-compact-person'),pending=p.tasks.reduce((n,t)=>n+N(t.remaining),0),assigned=p.tasks.reduce((n,t)=>n+N(t.pieces),0),completed=p.tasks.reduce((n,t)=>n+N(t.accepted),0);
    const summary=E('summary',undefined,'wo-person-summary'),nameCell=E('span',undefined,'wo-person-name');const caret=E('span','›','wo-person-caret');caret.setAttribute('aria-hidden','true');nameCell.append(E('strong',p.name),caret);summary.append(nameCell,E('span',fmt(assigned),'wo-person-number'),E('span',fmt(completed),'wo-person-number wo-done'),E('span',fmt(pending),'wo-person-number wo-pending'));summary.setAttribute('aria-label',p.name+', '+fmt(assigned)+' assigned, '+fmt(completed)+' completed, '+fmt(pending)+' pending');line.append(summary);const actions=E('div',undefined,'wo-person-actions');line.append(actions);line.addEventListener('toggle',()=>{if(line.open){if(openPerson&&openPerson!==line)openPerson.open=false;openPerson=line}else if(openPerson===line){openPerson=null}});
    if(stored>0){const add=btn('+ Add pieces',()=>allocation(p));add.classList.add('wo-add-pieces');if(!resolvePerson(p,people)){add.disabled=true;actions.append(add,E('p','Beneficiary is not available for this studio. Contact your administrator if this is unexpected.','wo-add-note'))}else actions.append(add)}
    const pendingTasks=p.tasks.filter(x=>!x.completed_date&&N(x.remaining)>0);
    if(pendingTasks.length){
     const total=pendingTasks.reduce((n,t)=>n+N(t.remaining),0);
     const complete=btn('Mark complete',async()=>{
      if(busy||!live())return;
      const workDate=typeof window.divaManagerWorkDate==='function'?window.divaManagerWorkDate():today();
      if(pendingTasks.some(t=>!valid(N(t.remaining),N(t.remaining))||workDate<String(t.received_date).slice(0,10))){status.textContent='Check the order date and outstanding quantity before completing.';return}
      if(!window.confirm('Mark all '+fmt(total)+' pending pieces for '+p.name+' as complete?'))return;
      busy=true;complete.disabled=true;status.textContent='Saving completion…';
      let saved=0;
      try{
       if(pendingTasks.length>100)throw Error('Choose a smaller group using the pending assignments list.');
        await api('complete_work_batch',{studio_id:pendingTasks[0].studio_id,items:pendingTasks.map(t=>({id:t.id,work_date:workDate,accepted:N(t.remaining),rejected:0,request_key:crypto.randomUUID()}))});saved=pendingTasks.length;
       if(live()){const refreshed=await loadOrders();if(live()&&refreshed)status.textContent='All pending pieces marked complete. Earnings updated.';else if(live())status.textContent='Completion saved. Refresh before entering more work.'}
      }catch(e){
       if(live()){const refreshed=await loadOrders();if(live())status.textContent=(saved?'Some assignments saved. ':'Completion not confirmed. ')+(refreshed?'Check the refreshed pending balance before trying again.':'Refresh the page before trying again.')+' '+e.message;}
      }finally{busy=false}
     });complete.classList.add('wo-complete');actions.append(complete);
    }else actions.append(E('p','All assigned work complete.','help'));
    roster.append(line);
   }
   if(!o.tasks.length){roster.hidden=true;rosterBox.append(E('p','No beneficiaries assigned yet.','help'))}
   if(o.truncated){const more=btn('Load more assignments',async()=>{more.disabled=true;try{const r=await api('manager_tasks',{demo:false,studio_id:'',batch:'',order_id:o.id,page_size:500,page:o.nextPage||1});if(!d.isConnected)return;const known=new Set(o.tasks.map(t=>String(t.id)));o.tasks.push(...r.tasks.filter(t=>!known.has(String(t.id))));o.nextPage=(o.nextPage||1)+1;o.truncated=o.nextPage*500<N(r.total)&&r.tasks.length>0;renderRoster()}catch(e){more.disabled=false;status.textContent=e.message}});rosterBox.append(E('p','Showing '+fmt(o.tasks.length)+' assignments. Load more to see all records.','help'),more);}
   };
   if(stored>0){const assign=btn('+ Assign beneficiary',()=>allocation(null));assign.classList.add('wo-assign-person');content.append(assign,editor,dialog);}
   if(!o.source)content.append(E('p','No confirmed available stock for this order. Use the existing receipt in Storage to assign more pieces.','help'));
   d.append(content);list.append(d);
   const fill=async()=>{
    if(rosterBox.dataset.state==='loading'||rosterBox.dataset.state==='done')return;
    if(!o.tasks&&o.openTasks===0)o.tasks=[];
    if(!o.tasks){rosterBox.dataset.state='loading';rosterBox.replaceChildren(E('p','Loading beneficiaries…','help'));
     try{const r=await api('manager_tasks',{demo:false,studio_id:'',batch:'',order_id:o.id,page_size:500});if(!Array.isArray(r.tasks))throw Error('Unexpected response');o.tasks=r.tasks;o.truncated=N(r.total)>r.tasks.length}
     catch(e){rosterBox.dataset.state='';if(d.isConnected){rosterBox.replaceChildren(E('p','Could not load beneficiaries: '+e.message,'help'),btn('Retry',fill))}return}
     if(!live()||!d.isConnected)return}
    rosterBox.dataset.state='done';renderRoster();
   };
   d.addEventListener('toggle',()=>{if(d.open)fill()});if(d.open)fill();
  }
 }
 // Beneficiary names are searched on the server, so the screen never needs every assignment at once.
 const lookup=()=>{const term=search.value.trim().toLowerCase();clearTimeout(hitTimer);if(term.length<2){hits={term:'',ids:new Set()};return}if(hits.term===term)return;const n=++hitSeq;hitTimer=setTimeout(async()=>{try{const r=await api('work_order_summary',{search:term});if(n!==hitSeq||!live())return;hits={term,ids:new Set((r.orders||[]).map(x=>String(x.order_id)))};if(search.value.trim().toLowerCase()===term)show()}catch{}},350)};
 search.addEventListener('input',()=>{show();lookup()});loadOrders();
}
function compactHistory(){
 const out=host.querySelector('#historyResults');if(!out)return;
 for(const table of out.querySelectorAll('table')){if(histSeen.has(table))continue;histSeen.add(table);
 const headers=Array.from(table.querySelectorAll('thead th')),index=headers.findIndex(h=>h.textContent.trim()==='Rejected'),accepted=headers.findIndex(h=>h.textContent.trim()==='Accepted');if(accepted>=0)headers[accepted].textContent='Completed pieces';
 if(index>=0){let historic=0;for(const tr of table.querySelectorAll('tbody tr'))historic+=N(tr.children[index]?.textContent);if(historic===0){headers[index].remove();for(const tr of table.querySelectorAll('tbody tr'))tr.children[index]?.remove()}else headers[index].textContent='Historical rejected'}
 table.classList.add('wo-history-table');const wrap=table.closest('.scroll');if(wrap){wrap.classList.add('wo-history-scroll');wrap.tabIndex=0;wrap.setAttribute('aria-label','Scrollable compact work history')}
 }
 for(const c of out.querySelectorAll('.metric-card')){const h=c.querySelector('h2');if(h?.textContent==='Pieces'){h.textContent='Completed pieces';const note=c.querySelector('.kpi-note');if(note?.textContent.trim()==='0 rejected')note.remove()}}
}

let storageResume=null;
function compactStorage(){
 const out=host.querySelector('#storageResults');if(!out)return;
 const rows=Array.from(out.querySelectorAll('.storage-order'));
 for(const r of rows){
  if(storageSeen.has(r))continue;storageSeen.add(r);r.classList.add('wo-storage-row');
  for(const n of r.querySelectorAll('.order-counts span'))if(n.textContent.trim().startsWith('In progress'))n.remove();
  const badge=r.querySelector('.order-head .statuschip');if(badge)badge.hidden=true;
  const f=r.querySelector('form[data-action="assign_stock"]'),id=f?.querySelector('[name=order_id]')?.value;
  const qty=f?.querySelector('[name=pieces]'),save=f?.querySelector('button[type=submit]'),details=r.querySelector('.storage-assignment');
  if(!id||!qty||!save||!details)continue;
  const maximum=Number(qty.max);if(!Number.isSafeInteger(maximum)||maximum<=0)continue;
  r.dataset.storageOrderId=id;
  const note=E('span','Order #'+id,'wo-stock-id');r.querySelector('.order-head')?.append(note);
  const summary=details.querySelector('summary');if(summary)summary.setAttribute('aria-label','Assign available pieces from order '+id);
  save.textContent='Assign from this order';
  const preview=E('div',undefined,'wo-stock-preview'),before=E('strong','Available now: '+fmt(maximum)),after=E('span','Remaining after assignment: '+fmt(maximum));
  preview.append(before,after);save.before(preview);
  const update=()=>{const q=Number(qty.value),ok=qty.value===''||valid(q,maximum);after.textContent='Remaining after assignment: '+(ok?fmt(maximum-(qty.value===''?0:q)):'Enter 1–'+fmt(maximum));qty.setCustomValidity(ok?'':'Enter whole pieces within this order’s available balance.')};
  qty.addEventListener('input',update);update();
  f.addEventListener('submit',e=>{if(!valid(Number(qty.value),maximum)){e.preventDefault();e.stopImmediatePropagation();qty.reportValidity();return}storageResume={session:user,id,previous:maximum};},{capture:true});
  if(storageResume?.session===user&&storageResume.id===id&&maximum<storageResume.previous){details.open=true;storageResume=null;requestAnimationFrame(()=>{if(r.isConnected&&page==='Storage')r.scrollIntoView({block:'nearest',behavior:'auto'})})}
 }
 if(storageResume?.session!==user)storageResume=null;
}
const nativeSeen=new WeakSet();function simplifyFallback(){const out=host.querySelector('#managerTasks');if(!out)return;for(const f of out.querySelectorAll('form[data-progress-form]')){if(nativeSeen.has(f))continue;nativeSeen.add(f);const a=f.querySelector('[name=accepted]'),r=f.querySelector('[name=rejected]'),date=f.querySelector('[name=work_date]'),save=f.querySelector('button[type=submit]');if(!a||!r||!save)continue;const n=Number(a.max);if(!valid(n,n)){save.disabled=true;continue}for(const x of [a,r,date]){if(!x)continue;const l=x.previousElementSibling;if(l?.tagName==='LABEL')l.hidden=true;x.type='hidden'}a.value=String(n);r.value='0';if(date)date.value=today();for(const p of f.querySelectorAll('.help,.cf-balance'))p.hidden=true;save.textContent='Mark complete';f.addEventListener('submit',e=>{a.value=String(n);r.value='0';if(date)date.value=typeof window.divaManagerWorkDate==='function'?window.divaManagerWorkDate():today();if(!window.confirm('Mark all '+fmt(n)+' pending pieces as complete?')){e.preventDefault();e.stopImmediatePropagation()}},{capture:true})}}function run(){if(!role()||typeof page==='undefined')return;if(user.role==='manager'&&page==='Tasks'){setupWork();simplifyFallback()}if(page==='History')compactHistory();if(page==='Storage')compactStorage();else storageResume=null}
const style=E('style');style.textContent='.wo-native-hidden,.cf-guide[hidden]{display:none!important}.wo-panel{padding:12px;border:1px solid #dcd8cb;border-radius:12px;background:white;margin:0 0 12px}.wo-top{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}.wo-top h2{margin:0;font-size:17px}.wo-button{width:auto!important;min-height:40px;margin:4px 0!important}.wo-status{font-size:12px;color:#605744;margin:6px 0}.wo-order{border:1px solid #deded7!important;border-radius:9px;margin:6px 0!important;padding:0!important;background:white}.wo-order>summary{display:block!important;padding:9px 12px!important;cursor:pointer;position:relative}.wo-order>summary:after{content:"⌄";position:absolute;right:12px;top:10px}.wo-order[open]>summary:after{content:"⌃"}.wo-order>summary strong{display:block;padding-right:24px;font-size:14px}.wo-meta{display:block;color:#62625d;font-size:12px;margin:3px 0}.wo-counts{display:flex;gap:6px 12px;flex-wrap:wrap;font-size:12px;font-weight:650}.wo-body{padding:0 10px 10px}.wo-person{border-top:1px solid #e7e5de;padding:8px 0}.wo-person strong{font-size:14px}.wo-progress{padding:0!important;margin:5px 0!important}.wo-progress summary{font-size:12px;padding:6px!important}.wo-progress label,.wo-editor label{display:block;font-size:12px;font-weight:600;margin:6px 0}.wo-editor{background:#faf9f5;padding:10px;border-radius:8px}.wo-editor[hidden]{display:none!important}.wo-editor h3{font-size:14px}.wo-history-scroll{overflow-x:auto!important;width:100%;max-width:100%;overscroll-behavior-inline:contain}.wo-history-table{display:table!important;min-width:740px!important;width:100%!important;border-collapse:collapse!important}.wo-history-table thead{display:table-header-group!important}.wo-history-table tbody{display:table-row-group!important}.wo-history-table tr{display:table-row!important;border:0!important;padding:0!important;box-shadow:none!important;background:white!important}.wo-history-table th,.wo-history-table td{display:table-cell!important;white-space:nowrap!important;padding:7px 8px!important;font-size:12px!important;border-bottom:1px solid #e4e4df!important}.wo-history-table td:before{display:none!important;content:none!important}.wo-storage-row{padding:8px 0!important}.wo-storage-row .order-counts{grid-template-columns:repeat(3,minmax(0,1fr))!important}.wo-storage-row .charttrack{height:6px!important}.wo-storage-row .storage-assignment{margin:5px 0!important}@media(max-width:700px){.wo-panel{padding:9px}.wo-top .wo-button{min-height:40px}.wo-order>summary strong{font-size:13px}.wo-storage-row .order-counts span{font-size:11px}}';style.textContent+='.wo-nav-tile{display:flex!important;align-items:center;justify-content:space-between;text-align:left;width:100%!important;padding:12px!important;min-height:60px;margin:6px 0!important;border:1px solid #dfddd5!important;border-radius:10px;background:#fff!important;color:#25241f!important}.wo-nav-text{display:flex;flex-direction:column;gap:3px;min-width:0}.wo-nav-text strong{font-size:15px}.wo-nav-text small{font-size:12px;font-weight:400;color:#68665e}.wo-chevron{font-size:24px;color:#80724c;margin-left:10px}.wo-back{font-size:13px!important;margin:5px 0 10px!important}.wo-panel>input{margin:8px 0!important}.wo-order>summary strong{font-size:14px!important}.wo-order .wo-counts{font-weight:500!important}.wo-top h2{font-size:18px!important}';style.textContent+='.wo-roster{border:1px solid #e5e2da;border-radius:8px;margin:8px 0;overflow:hidden}.wo-roster-head,.wo-person-summary{display:grid!important;grid-template-columns:minmax(0,1fr) repeat(3,minmax(42px,0.37fr));align-items:center;gap:5px;text-align:right}.wo-roster-head{padding:8px 7px;background:#f5f4ef;color:#666257;font-size:10px;font-weight:600}.wo-roster-head span:first-child{text-align:left}.wo-compact-person{border:0!important;border-top:1px solid #e9e7e0!important;border-radius:0!important;padding:0!important;margin:0!important;box-shadow:none!important;background:white!important}.wo-compact-person>summary{padding:9px 7px!important;min-height:44px;list-style:none;cursor:pointer;border:0!important;margin:0!important}.wo-compact-person>summary::-webkit-details-marker{display:none}.wo-person-name{text-align:left;min-width:0}.wo-person-name strong{font-size:13px!important;line-height:1.3!important;display:block!important;overflow-wrap:anywhere}.wo-person-name small{font-size:10px;color:#777263;display:block;margin-top:2px;font-weight:400}.wo-person-number{font-size:13px;font-weight:600;font-variant-numeric:tabular-nums}.wo-done{color:#287b60}.wo-pending{color:#7f6834}.wo-compact-person[open]>summary{background:#f7f5ed!important}.wo-person-actions{padding:6px 8px 9px;background:#faf9f5}.wo-person-actions .wo-button{font-size:13px!important;padding:8px 12px!important;min-height:40px!important}.wo-person-actions .wo-progress summary{font-size:12px!important;min-height:40px;display:flex;align-items:center}.wo-body>.wo-button{font-size:13px!important}.wo-roster[hidden]{display:none!important}@media(max-width:400px){.wo-roster-head,.wo-person-summary{grid-template-columns:minmax(0,1fr) repeat(3,minmax(34px,.36fr));gap:3px}.wo-roster-head{font-size:9px}.wo-person-name strong,.wo-person-number{font-size:12px!important}}';style.textContent+='.wo-complete{background:#24765b!important;color:white!important;border-color:#24765b!important;font-weight:650!important}';style.textContent+='.wo-stock-id{font-size:11px;color:#686258;display:inline-block;font-weight:500;white-space:nowrap;margin-left:6px}.wo-stock-preview{display:grid;gap:5px;background:#f4f5ee;border:1px solid #e0e3d8;padding:10px;border-radius:8px;font-size:13px;margin:10px 0}.wo-stock-preview span{color:#286c50;font-weight:600}';document.head.append(style);
let scheduled=false;const schedule=()=>{if(!scheduled){scheduled=true;requestAnimationFrame(()=>{scheduled=false;run()})}};window.divaRenderWork=run;new MutationObserver(schedule).observe(host,{childList:true,subtree:true});schedule();
})();


