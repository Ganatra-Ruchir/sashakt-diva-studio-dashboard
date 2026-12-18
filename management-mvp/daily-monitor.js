(function(global){
'use strict';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const n=v=>Number(v)||0, fmt=v=>n(v).toLocaleString('en-IN'), money=v=>'₹'+n(v).toLocaleString('en-IN',{maximumFractionDigits:2});
const sum=(a,k)=>a.reduce((t,x)=>t+n(x[k]),0);
const rem=w=>Math.max(0,n(w.assigned)-n(w.accepted)-n(w.rejected));
const stock=o=>Math.max(0,n(o.received)-n(o.assigned));
const time=v=>v?new Date(v).toLocaleTimeString('en-IN',{timeZone:'Asia/Kolkata',hour:'2-digit',minute:'2-digit'}):'';
const dateLabel=v=>v?new Date(v+'T12:00:00+05:30').toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Kolkata'}):'';
const status=v=>({present:'Present',absent:'Absent',half_day:'Half day',leave:'Leave',home_based:'Home based'}[v]||'Not marked');
const opt=(v,t)=>'<option value="'+esc(v)+'">'+esc(t)+'</option>';
function summarize(r){
 const a=r.attendance||[],o=r.orders||[],w=o.flatMap(x=>x.workers||[]);
 const marked=a.filter(x=>x.status),present=a.filter(x=>x.status==='present');
 return {marked:marked.length,present:present.length,people:new Set(w.filter(x=>rem(x)>0||n(x.assigned_today)>0||n(x.accepted_today)+n(x.rejected_today)>0).map(x=>x.beneficiary_id)).size,
 received:sum(o.filter(x=>x.received_date===r.day),'received'),assigned:sum(o,'assigned_today'),accepted:sum(o,'accepted_today'),rejected:sum(o,'rejected_today'),
 pending:w.reduce((t,x)=>t+rem(x),0),stored:o.reduce((t,x)=>t+stock(x),0),earned:w.reduce((t,x)=>t+n(x.accepted_today)*n(x.rate),0)};
}
function production(r){
 const rows=(r.orders||[]).filter(o=>o.received_date===r.day);
 const total=sum(rows,'received'),accepted=sum(rows,'accepted'),rejected=sum(rows,'rejected');
 const pending=rows.reduce((t,o)=>t+rem(o),0),stored=rows.reduce((t,o)=>t+stock(o),0);
 return {total,accepted,rejected,pending,stored};
}
const pct=(x,total)=>total>0?Math.round(n(x)/total*100):null;
const pctText=(x,total)=>total>0?pct(x,total)+'%':'—';
const meter=(val,total)=>'<div class="dm-bar"><i style="width:'+Math.max(0,Math.min(100,pct(val,total)||0))+'%"></i></div>';
function productionCard(r){
 const p=production(r),parts=[['Completed',p.accepted,'#169447'],['Pending',p.pending,'#deb946'],['Storage',p.stored,'#aab0b8'],['Historical adjustments',p.rejected,'#bd635e']].filter(x=>(x[0]!=='Historical adjustments'||x[1]>0)&&(!r.batchScoped||x[0]!=='Storage'));
 let cursor=0;const stops=parts.map(x=>{const start=cursor;cursor+=p.total?Math.max(0,x[1]/p.total*100):0;return x[2]+' '+Math.min(100,start)+'% '+Math.min(100,cursor)+'%';});
 const background=p.total&&parts.reduce((t,x)=>t+x[1],0)===p.total?'conic-gradient('+stops.join(',')+')':'#e5e7eb';
 return '<section class="dm-panel dm-production"><div class="dm-heading"><h2>'+(r.batchScoped?'Batch production':'Received work status')+'</h2></div><div class="dm-donut-wrap"><div class="dm-donut" role="img" aria-label="'+esc(parts.map(x=>x[0]+': '+fmt(x[1])).join(', '))+'" style="background:'+background+'"><div><strong>'+fmt(p.total)+'</strong><small>'+(r.batchScoped?'Batch assigned':'Total received')+'</small></div></div><div class="dm-production-legend">'+parts.map(x=>'<div><span><i style="background:'+x[2]+'"></i>'+esc(x[0])+'</span><b>'+fmt(x[1])+' <small>('+pctText(x[1],p.total)+')</small></b></div>').join('')+'</div></div><p class="dm-note">'+(r.batchScoped?'Assigned batch pieces from work received on the selected date.':'Status of work received on the selected date.')+'</p></section>';
}
function snapshot(r,studios){
 const a=r.attendance||[],orders=r.orders||[];
 const rows=studios.filter(s=>s.active!==false).map(s=>{const id=String(s.id),people=a.filter(x=>String(x.studio_id)===id),jobs=orders.filter(x=>String(x.studio_id)===id),m=summarize({day:r.day,attendance:people,orders:jobs}),p=production({day:r.day,orders:jobs}),reg=people.filter(x=>x.active&&x.category==='regular'),marked=reg.filter(x=>x.status).length;return '<div class="dm-snapshot-row"><div><strong>'+esc(s.name)+'</strong><small>'+fmt(marked)+' / '+fmt(reg.length)+' regular marked</small></div><span data-label="Attendance">'+fmt(m.present)+' / '+fmt(m.marked)+'</span><span data-label="Received">'+(r.batchScoped?'—':fmt(m.received))+'</span><span data-label="Assigned">'+fmt(m.assigned)+'</span><span data-label="Completed">'+fmt(m.accepted)+'</span><div class="dm-snapshot-progress" data-label="Receipt progress">'+meter(p.accepted,p.total)+'<b>'+pctText(p.accepted,p.total)+'</b></div></div>';}).join('');
 return '<section class="dm-panel dm-snapshot"><div class="dm-heading"><h2>Studio-wise snapshot</h2></div><div class="dm-snapshot-head"><span>Studio</span><span>Present / marked</span><span>Received</span><span>Assigned</span><span>Completed</span><span>Progress</span></div>'+(rows||'<p class="dm-empty">No active studios.</p>')+'<p class="dm-note">'+(r.batchScoped?'Batch activity totals · receipt and stock quantities are shared across batches.':'Daily activity totals · progress is completed pieces from work received on this date.')+'</p></section>';
}
const batchKey=v=>String(v||'Unassigned').trim().toLowerCase().replace(/[\s_-]+/g,'');
function scopeBatch(r,batch){
 if(!batch)return r;
 const match=w=>batchKey(w.batch)===batchKey(batch);
 return {...r,batchScoped:true,attendance:(r.attendance||[]).filter(match),orders:(r.orders||[]).map(o=>{
  const workers=(o.workers||[]).filter(match);
  return {...o,workers,received:sum(workers,'assigned'),assigned:sum(workers,'assigned'),assigned_today:sum(workers,'assigned_today'),accepted:sum(workers,'accepted'),rejected:sum(workers,'rejected'),accepted_today:sum(workers,'accepted_today'),rejected_today:sum(workers,'rejected_today')};
 }).filter(o=>o.workers.length)};
}
function render(r,filters={},studios=[],mode='monitor'){
 r=scopeBatch(r,filters.batch);
 const a=r.attendance||[],orders=r.orders||[],m=summarize(r);
 const names=filters.search?.trim().toLowerCase()||'',batch=filters.batch||'',vendor=filters.vendor||'';
 const match=w=>(!batch||batchKey(w.batch)===batchKey(batch))&&(!names||[w.name,w.code].some(x=>String(x||'').toLowerCase().includes(names)));
 const attendance=a.filter(match);
 const orderRows=orders.filter(o=>(!vendor||o.vendor===vendor)&&(!(batch||names)||(o.workers||[]).some(match)));
 const metric=(label,val,small,variant='',extra='')=>'<div class="dm-kpi '+variant+'"><span>'+esc(label)+'</span><strong>'+esc(val)+'</strong><small>'+esc(small)+'</small>'+extra+'</div>';
 const regular=a.filter(x=>x.active&&x.category==='regular'),regMarked=regular.filter(x=>x.status).length;
 const assignedEstimate=orders.flatMap(o=>o.workers||[]).reduce((t,w)=>t+n(w.assigned_today)*n(w.rate),0);
 const stats='<div class="dm-kpis">'+metric('Attendance',fmt(m.present)+' / '+fmt(m.marked),'Present / marked','dm-kpi-att',meter(m.present,m.marked))+metric('Active workers',fmt(m.people),'Assigned or ongoing work')+metric('Pieces received',r.batchScoped?'—':fmt(m.received),r.batchScoped?'Shared across batches':'On selected date')+metric('Pieces assigned',fmt(m.assigned),'On selected date')+metric('Pieces completed',fmt(m.accepted),'On selected date')+metric('Estimated earning',money(assignedEstimate),'Assigned on date','dm-kpi-money')+'</div>';
 const attRows=attendance.map(x=>'<div class="dm-person"><div><strong>'+esc(x.name)+'</strong><small>'+esc([x.studio,x.code,x.batch,x.category].filter(Boolean).join(' · '))+'</small>'+(x.marked_by?'<small>Marked by '+esc(x.marked_by)+' '+esc(time(x.marked_at))+'</small>':'')+'</div><span class="dm-pill '+(x.status==='present'?'good':x.status==='absent'?'warn':'neutral')+'">'+esc(status(x.status))+'</span></div>').join('');
 const att='<section class="dm-panel"><h2>Attendance</h2><div class="dm-att-meta"><strong>'+fmt(regMarked)+' / '+fmt(regular.length)+'</strong><span>Regular roster marked</span></div><div class="dm-bar"><i style="width:'+(regular.length?Math.min(100,regMarked/regular.length*100):0)+'%"></i></div><div class="dm-statuses">'+['present','absent','half_day','leave','home_based'].map(k=>'<span>'+esc(status(k))+' <b>'+fmt(a.filter(x=>x.status===k).length)+'</b></span>').join('')+'</div><details data-key="attendance"><summary>View beneficiary attendance <span>'+fmt(attendance.length)+'</span></summary><div class="dm-list">'+(attRows||'<p class="dm-empty">No matching beneficiaries.</p>')+'</div></details></section>';
 if(mode==='attendance')return att.replace('<details data-key="attendance">','<details open data-key="attendance">')+'<p class="dm-note">Historical enrolment dates are unavailable for some legacy records. Current roster status is shown.</p>';
 const orderCards=orderRows.map(o=>{
  const workers=(o.workers||[]).filter(match),pending=rem(o),stored=stock(o),received=n(o.received),accepted=n(o.accepted),rejected=n(o.rejected),pc=x=>Math.min(100,Math.max(0,received?x/received*100:0));
  const active=workers.filter(w=>rem(w)>0||n(w.assigned_today)>0||n(w.accepted_today)+n(w.rejected_today)>0);
  return '<details class="dm-order" data-key="order-'+esc(o.id)+'"><summary><div class="dm-order-head"><div><strong>'+esc(o.vendor)+'</strong><small>'+esc(o.product)+(o.work_detail?' · '+esc(o.work_detail):'')+'</small><small>'+esc(o.studio)+' · '+esc(dateLabel(o.received_date))+'</small></div><span class="dm-pill '+(pending||stored?'warn':'good')+'">'+(pending||stored?'Open':'Completed')+'</span></div><div class="dm-order-numbers"><span><b>'+fmt(received)+'</b> '+(r.batchScoped?'batch pieces':'received')+'</span><span><b>'+fmt(o.assigned)+'</b> assigned</span><span><b>'+fmt(accepted)+'</b> completed</span></div><div class="dm-bar dm-order-bar"><i style="width:'+pc(accepted)+'%"></i><i class="reject" style="width:'+pc(rejected)+'%"></i><i class="pending" style="width:'+pc(pending)+'%"></i></div><div class="dm-order-foot"><span>'+fmt(active.length)+' active / daily workers · '+fmt(stored)+' stored</span><span class="dm-order-progress">'+pctText(accepted,received)+' · View details ▾</span></div></summary><div class="dm-order-detail"><p>Received by <b>'+esc(o.receiver)+'</b> · Vendor rate '+money(o.vendor_rate)+'</p><p>'+fmt(o.assigned_today)+' assigned on date · '+fmt(o.accepted_today)+' completed on date</p>'+ (workers.map(w=>'<div class="dm-person"><div><strong>'+esc(w.name)+'</strong><small>'+esc([w.code,w.batch,w.category].filter(Boolean).join(' · '))+'</small><small>Assigned by '+esc(w.daily_actors||w.actors||'Unknown')+(n(w.legacy)>0?' · Includes legacy allocation':'')+'</small><small>Rate '+money(w.rate)+' · Assigned earnings on date '+money(n(w.assigned_today)*n(w.rate))+'</small></div><div class="dm-worker-qty"><strong>'+fmt(w.assigned)+' pcs</strong><small>'+fmt(w.assigned_today)+' assigned on date</small><small>'+fmt(w.accepted)+' completed · '+fmt(rem(w))+' pending</small></div></div>').join('')||'<p class="dm-empty">No allocated workers match.</p>')+'</div></details>';
 });
 const cards=orderCards.slice(0,3).join('')+(orderCards.length>3?'<details class="dm-more-orders" data-key="more-orders"><summary>View all '+fmt(orderCards.length)+' orders</summary><div class="dm-more-content">'+orderCards.slice(3).join('')+'</div></details>':'');
 const rawEvents=[...(r.batchScoped?[]:(r.activities||[])).map(x=>({title:x.title,detail:x.notes,studio:x.studio,actor:x.actor,at:x.created_at,kind:'note'})),...(r.batchScoped?[]:(r.remarks||[])).map(x=>({title:x.name,detail:x.remark,studio:x.studio,actor:x.actor,at:x.updated_at,kind:'note'}))];
 const marks=new Map();for(const x of attendance.filter(x=>x.status)){const key=x.studio_id+'|'+(x.marked_by||'');const o=marks.get(key)||{title:'Attendance recorded',studio:x.studio,actor:x.marked_by,at:'',count:0,kind:'attendance'};o.count++;if(String(x.marked_at||'')>o.at)o.at=x.marked_at;marks.set(key,o);}
 for(const o of marks.values())rawEvents.push({...o,detail:fmt(o.count)+' attendance records (latest mark)'});
 for(const o of orderRows){
  if(!r.batchScoped&&o.received_date===r.day)rawEvents.push({title:'Work received · '+o.vendor,detail:fmt(o.received)+' pieces · '+o.product,studio:o.studio,actor:o.receiver,kind:'receipt'});
  if(n(o.assigned_today)>0)rawEvents.push({title:'Work distributed · '+o.vendor,detail:fmt(o.assigned_today)+' pieces · '+o.product,studio:o.studio,kind:'assigned'});
  if(n(o.accepted_today)>0)rawEvents.push({title:'Work completed · '+o.vendor,detail:fmt(o.accepted_today)+' pieces completed',studio:o.studio,kind:'processed'});
 }
 const activities=rawEvents.sort((x,y)=>String(y.at||'').localeCompare(String(x.at||'')));
 const glyph={attendance:'✓',receipt:'▣',assigned:'↔',processed:'✓',note:'·'};
 const act='<section class="dm-panel dm-activity"><div class="dm-heading"><h2>Recent studio activity</h2><span>'+fmt(activities.length)+' events</span></div>'+ (activities.length?'<div class="dm-timeline">'+activities.map(x=>'<div class="dm-event '+esc(x.kind)+'"><span class="dm-event-icon" aria-hidden="true">'+glyph[x.kind]+'</span><div><strong>'+esc(x.title)+'</strong><p>'+esc(x.detail||'')+'</p><small>'+esc([x.studio,x.actor,time(x.at)].filter(Boolean).join(' · '))+'</small></div></div>').join('')+'</div><p class="dm-note">Work events with no timestamp are grouped by selected date.</p>':'<p class="dm-empty">No activity recorded for this date.</p>')+'</section>';
 return stats+'<div class="dm-overview">'+productionCard(r)+snapshot(r,studios)+'</div><div class="dm-columns"><div class="dm-main"><section class="dm-panel"><div class="dm-heading"><h2>Work orders</h2><span>'+fmt(orderRows.length)+' orders</span></div><div class="dm-legend"><span>■ Completed</span><span>■ Pending</span><span>□ Storage</span></div><div class="dm-orders">'+(cards||'<p class="dm-empty">No matching work orders.</p>')+'</div><p class="dm-note">All orders in scope: '+fmt(m.pending)+' pending'+(r.batchScoped?' · shared storage excluded':' · '+fmt(m.stored)+' in storage')+' as of selected date.</p></section></div><div class="dm-side">'+act+att+'</div></div><p class="dm-note">Historical attendance uses recorded batch enrolments; legacy enrolment dates are unknown. Active roster status is current. Older allocations lacking a distribution audit are attributed to receipt date. “Working” means work is assigned, not verified physical presence.</p>';

}
function mount(el,{api,today,studios,mode='monitor'}){
 if(!el)return;const state={day:today(),studio:'',data:null,seq:0,pending:0,filters:{}};let timer;
 el.innerHTML='<div class="dm-top"><div><h1>'+ (mode==='attendance'?'Daily attendance':'Studio Monitor') +'</h1><p>Daily operations · '+esc(dateLabel(state.day))+'</p></div><span class="dm-fresh" role="status">Loading…</span></div><div class="dm-controls"><div class="dm-studio-tabs" role="group" aria-label="Filter by studio">'+[{id:'',name:'All studios'},...studios.filter(s=>s.active!==false)].map(s=>'<button type="button" data-dm-studio="'+esc(s.id)+'" aria-pressed="'+(String(s.id)===''?'true':'false')+'">'+esc(s.name)+'</button>').join('')+'</div><div class="dm-date-nav"><button type="button" data-dm-step="-1" aria-label="Previous date">‹</button><label class="dm-date-label"><span class="dm-sr">Selected date</span><input data-dm="day" type="date" max="'+esc(today())+'" value="'+esc(state.day)+'"></label><button type="button" data-dm-step="1" aria-label="Next date" disabled>›</button></div><button type="button" class="dm-refresh" aria-label="Refresh monitor">Refresh</button></div><div class="dm-batch-scope"><label><span>Batch</span><select data-dm="batch">'+opt('','All batches')+'</select></label></div><details class="dm-filters"><summary>Filter work & attendance details</summary><div class="dm-filter-grid"><label>Vendor<select data-dm="vendor">'+opt('','All vendors')+'</select></label><label>Beneficiary<input data-dm="search" type="search" placeholder="Name or code"></label></div></details><div class="dm-content" aria-live="polite"></div>';

 if(mode==='attendance'){el.querySelector('.dm-filters summary').textContent='Find beneficiary';el.querySelector('[data-dm="vendor"]').closest('label').hidden=true;}
 const get=k=>el.querySelector('[data-dm="'+k+'"]'),out=el.querySelector('.dm-content'),fresh=el.querySelector('.dm-fresh');
 function draw(){if(!state.data)return;const opened=new Set([...out.querySelectorAll('details[open]')].map(x=>x.dataset.key));out.innerHTML=render(state.data,state.filters,studios.filter(s=>!state.studio||String(s.id)===state.studio),mode);out.querySelectorAll('details[data-key]').forEach(x=>x.open=mode==='attendance'||opened.has(x.dataset.key));}
 function options(){const r=state.data, batches=[...new Set([...r.attendance,...r.orders.flatMap(o=>o.workers||[])].map(x=>x.batch||'Unassigned'))].sort(),vendors=[...new Set(r.orders.map(x=>x.vendor))].sort();for(const [key,items] of [['batch',batches],['vendor',vendors]]){const x=get(key),current=state.filters[key]||'';x.innerHTML=opt('','All '+(key==='batch'?'batches':'vendors'))+items.map(v=>opt(v,v)).join('');x.value=items.includes(current)?current:'';state.filters[key]=x.value;}}
 async function load(quiet=false){if(quiet&&state.pending)return;const ticket=++state.seq;state.pending=ticket;fresh.textContent='Refreshing…';fresh.dataset.state='loading';if(!quiet){state.data=null;out.innerHTML='<p class="dm-empty">Loading daily operations…</p>';}try{const r=await api('daily_monitor',{day:state.day,studio_id:state.studio});if(ticket!==state.seq||!el.isConnected)return;state.data=r;options();draw();fresh.textContent='Updated '+time(new Date());fresh.dataset.state='ready';}catch(e){if(ticket!==state.seq||!el.isConnected)return;fresh.textContent=state.data?'Refresh failed · last data shown':'Could not load';fresh.dataset.state='error';if(!state.data)out.innerHTML='<p class="dm-empty">'+esc(e.message||'Unable to load daily operations')+'</p>';}finally{if(state.pending===ticket)state.pending=0;}}
 function setDay(day){if(!day||day>today())return;state.day=day;get('day').value=day;el.querySelector('.dm-top p').textContent='Daily operations · '+dateLabel(day);el.querySelector('[data-dm-step="1"]').disabled=day>=today();load();}
 get('day').onchange=()=>{if(!get('day').value||get('day').value>today()){get('day').value=state.day;return;}setDay(get('day').value)};
 el.querySelectorAll('[data-dm-step]').forEach(b=>b.onclick=()=>{const d=new Date(state.day+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+Number(b.dataset.dmStep));setDay(d.toISOString().slice(0,10))});
 el.querySelectorAll('[data-dm-studio]').forEach(b=>b.onclick=()=>{const id=b.dataset.dmStudio;if(id===state.studio)return;state.studio=id;el.querySelectorAll('[data-dm-studio]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));load()});

 for(const k of ['batch','vendor','search'])get(k).addEventListener(k==='search'?'input':'change',()=>{state.filters[k]=get(k).value;draw()});
 el.querySelector('.dm-refresh').onclick=()=>load(!!state.data);
 load();timer=setInterval(()=>{if(!el.isConnected){clearInterval(timer);return;}if(!document.hidden&&state.day===today())load(true);},30000);
}
global.DivaDailyMonitor={mount,render,summarize,production,scopeBatch};
if(typeof module==='object')module.exports=global.DivaDailyMonitor;
})(typeof window==='undefined'?globalThis:window);
