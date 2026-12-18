(function(global){
'use strict';
const e=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=v=>Number(v||0).toLocaleString('en-IN');
const money=v=>v==null?'—':'₹'+Number(v).toLocaleString('en-IN',{maximumFractionDigits:2});
const norm=v=>String(v||'').trim().toLowerCase().replace(/\s+/g,' ');
const badge=v=>'<span class="bm-status">'+e(v==='alumni'?'Alumni':v==='regular'?'Regular':v==='unknown'?'Unrecorded':v)+'</span>';
const sum=(rows,k)=>rows.reduce((s,r)=>s+Number(r[k]||0),0);
const income=rows=>rows.some(r=>r.income!=null)?money(sum(rows,'income')):'—';
const metrics=xs=>'<div class="bm-metrics">'+xs.map(([l,v])=>'<div><span>'+e(l)+'</span><strong>'+e(v)+'</strong></div>').join('')+'</div>';
const table=(heads,rows)=>'<div class="bm-scroll"><table><thead><tr>'+heads.map(x=>'<th>'+e(x)+'</th>').join('')+'</tr></thead><tbody>'+rows.join('')+'</tbody></table></div>';
const cell=v=>'<td>'+e(v)+'</td>';
const btn=(label,action,value='',secondary=false)=>'<button type="button" '+(secondary?'class="secondary" ':'')+'data-bm-action="'+action+'" data-value="'+e(value)+'">'+e(label)+'</button>';
function mount(el,{api,studios,beneficiaries,onUpdated}){
 if(!el)return;
 let studio='',page='list',batch='',person='',overview=null,detail=null,profile=null,filter='all',search='',seq=0,busy=false,roster=[],formName='',message='',error=false,people=beneficiaries||[];
 const activeStudios=studios.filter(s=>s.active!==false);
 const studioName=()=>studios.find(s=>String(s.id)===studio)?.name||'';
 const shell=()=>'<div class="bm-head"><div class="bm-studios" aria-label="Select studio">'+activeStudios.map(s=>'<button type="button" data-bm-action="studio" data-value="'+e(s.id)+'" aria-pressed="'+(studio===String(s.id))+'">'+e(s.name)+'</button>').join('')+'</div>'+(page==='list'&&studio?btn('+ Add batch','create'):'')+'</div>';
 const note=()=>message?'<p class="batch-msg" role="status" data-kind="'+(error?'error':'success')+'">'+e(message)+'</p>':'';
 const bread=()=>'<div class="bm-crumb">'+btn('Batches','list','',true)+(batch&&detail?' <span>/</span> '+btn(detail.batch.name,'batch',batch,true):'')+'</div>';
 const drawList=()=>shell()+note()+(!studio?'<div class="card empty">Select a studio to view its batches.</div>':!overview?'<div class="card empty">Loading batches…</div>':metrics([['Batches',fmt(overview.batches.length)],['Beneficiaries',fmt(overview.people)],['Completed pieces',fmt(sum(overview.batches,'pieces'))],['Total work income',income(overview.batches)]])+'<section class="card bm-panel"><h2>'+e(studioName())+' batches</h2>'+(overview.batches.length?table(['Batch','Current members','Beneficiaries','Alumni','Completed pieces','Work income'],overview.batches.map(b=>'<tr><td>'+btn(b.name,'batch',b.id,true)+'</td>'+cell(fmt(b.active))+cell(fmt(b.enrolled))+cell(fmt(b.alumni))+cell(fmt(b.pieces))+cell(money(b.income))+'</tr>')):'<p class="empty">No batches yet. Add your first batch.</p>')+'</section>');
 function drawDetail(){if(!detail)return bread()+note()+'<div class="card empty">Loading batch…</div>';const p=detail.people,filtered=p.filter(x=>(filter==='all'||x.category===filter)&&norm(x.name+' '+x.code).includes(norm(search)));
 return bread()+note()+'<div class="bm-title"><h2>'+e(detail.batch.name)+' · '+e(detail.batch.studio)+'</h2>'+btn('+ Add beneficiaries','add')+'</div>'+metrics([['Beneficiaries',fmt(p.length)],['Completed pieces',fmt(sum(p,'pieces'))],['Work income',income(p)],['Worked beneficiaries',fmt(p.filter(x=>x.work_days>0).length)]])+'<section class="card bm-panel"><div class="bm-head"><input type="search" data-bm-search aria-label="Search beneficiary" placeholder="Search name or code" value="'+e(search)+'"><div class="bm-studios">'+['all','regular','alumni'].map(f=>'<button type="button" data-bm-action="filter" data-value="'+f+'" aria-pressed="'+(f===filter)+'">'+e(f==='all'?'All':f==='regular'?'Regular':'Alumni')+' ('+p.filter(x=>f==='all'||x.category===f).length+')</button>').join('')+'</div></div><div data-bm-results>'+memberTable(filtered)+'</div></section>'}
 const memberTable=p=>p.length?table(['Beneficiary','Code','Status','Completed pieces','Work income','Last work'],p.map(x=>'<tr><td>'+btn(x.name,'person',x.id,true)+'</td>'+cell(x.code)+'<td>'+badge(x.category)+'</td>'+cell(fmt(x.pieces))+cell(money(x.income))+cell(x.last_work||'—')+'</tr>')):'<p class="empty">No matching beneficiaries.</p>';
 function drawProfile(){if(!profile)return bread()+note()+'<div class="card empty">Loading beneficiary…</div>';const p=profile,att=p.attendance,s=p.summary,months=p.monthly;const max=Math.max(1,...months.map(x=>Number(x.income||0)));
 return bread()+note()+'<div class="bm-title"><h2>'+e(p.person.name)+' <small>'+e(p.person.code)+'</small></h2>'+badge(p.person.category)+'</div>'+metrics([['Work income',money(s.income)],['Completed pieces',fmt(s.pieces)],['Work days',fmt(s.work_days)],['Present / marked',att.marked?fmt(att.present)+' / '+fmt(att.marked):'—']])+'<section class="card bm-panel"><h2>Monthly income</h2>'+(months.length?'<div class="bm-chart">'+months.map(x=>'<div><span>'+e(x.month)+'</span><div class="bm-track"><i style="width:'+Math.max(0,Number(x.income||0)/max*100)+'%"></i></div><strong>'+e(money(x.income))+'</strong></div>').join('')+'</div>':'<p class="empty">No recorded work income.</p>')+'</section><section class="card bm-panel"><h2>Work history</h2>'+(p.rows.length?table(['Date','Vendor','Product','Completed pieces','Rejected','Rate','Income'],p.rows.map(x=>'<tr>'+cell(x.work_date)+cell(x.vendor)+cell(x.product)+cell(fmt(x.pieces))+cell(fmt(x.rejected))+cell(money(x.rate))+cell(money(x.earned))+'</tr>')):'<p class="empty">No recorded completed work.</p>')+'<div class="bm-pager">'+(p.page>0?btn('Previous','profilepage',p.page-1,true):'')+'<span>'+e(s.records?((p.page*50+1)+'–'+Math.min((p.page+1)*50,s.records)+' of '+s.records):'0 records')+'</span>'+((p.page+1)*50<s.records?btn('Next','profilepage',p.page+1,true):'')+'</div></section>'}
 function match(row){
 const same=people.find(x=>norm(x.code)===norm(row.code)&&row.code.trim());
 if(!same)return {status:'Regular',hint:'New beneficiary'};
 if(String(same.studio_id)!==studio)return {status:'Review',hint:'Code belongs to another studio'};
 if(row.name.trim()&&norm(same.name)!==norm(row.name))return {status:'Review',hint:'Name differs from existing record'};
 return {status:same.batch||same.category==='alumni'?'Alumni':'Regular',hint:'Existing same-studio record'};
 }
 function drawForm(){const add=page==='add';return bread()+note()+'<section class="card bm-panel"><h2>'+e(add?'Add beneficiaries · '+detail.batch.name:'Create batch · '+studioName())+'</h2>'+(!add?'<label>Batch name<input data-bm-name maxlength="100" value="'+e(formName)+'" placeholder="e.g. Batch 10"></label>':'')+'<h3>Beneficiary roster</h3><div class="bm-scroll"><table><thead><tr><th>Name</th><th>Code</th><th>Partner (optional)</th><th>Classification</th><th></th></tr></thead><tbody>'+roster.map((r,i)=>'<tr><td><input aria-label="Beneficiary name" data-row="'+i+'" data-field="name" value="'+e(r.name)+'" maxlength="200"></td><td><input aria-label="Beneficiary code" data-row="'+i+'" data-field="code" value="'+e(r.code)+'" maxlength="100"></td><td><input aria-label="Partner" data-row="'+i+'" data-field="partner" value="'+e(r.partner)+'" maxlength="150"></td><td data-bm-class="'+i+'">'+badge(match(r).status)+'<small>'+e(match(r).hint)+'</small></td><td>'+btn('Remove','remove',i,true)+'</td></tr>').join('')+'</tbody></table></div><div class="bm-head">'+btn('+ Add beneficiary','row','',true)+btn(busy?'Saving…':add?'Save beneficiaries':'Create batch','save')+'</div><p class="help">Matching code and name at the same studio reuses the beneficiary record. Final classification is verified by the server.</p></section>'}
 function render(){if(!el.isConnected)return;el.innerHTML=page==='list'?drawList():page==='detail'?drawDetail():page==='profile'?drawProfile():drawForm();if(busy)el.querySelectorAll('button,input').forEach(x=>x.disabled=true)}
 async function load(which,id,num=0){const n=++seq;message='';error=false;page=which; if(which==='list')overview=null;else if(which==='detail'){batch=id;detail=null;filter='all';search=''}else{person=id;profile=null}render();try{const r=await (which==='list'?api('batch_overview',{studio_id:studio}):which==='detail'?api('batch_detail',{batch_id:batch}):api('batch_profile',{batch_id:batch,beneficiary_id:person,page:num}));if(n!==seq||!el.isConnected)return;if(which==='list')overview=r;else if(which==='detail')detail=r;else profile=r;render()}catch(err){if(n!==seq)return;message=err.message||'Unable to load records';error=true;render()}}
 const newRow=()=>({name:'',code:'',partner:''});
 el.oninput=event=>{const t=event.target;if(t.matches('[data-bm-search]')){search=t.value;const out=el.querySelector('[data-bm-results]');out.innerHTML=memberTable(detail.people.filter(x=>(filter==='all'||x.category===filter)&&norm(x.name+' '+x.code).includes(norm(search))));return}if(t.matches('[data-bm-name]')){formName=t.value;return}if(t.dataset.field){const r=roster[Number(t.dataset.row)];r[t.dataset.field]=t.value;const m=match(r);el.querySelector('[data-bm-class="'+t.dataset.row+'"]').innerHTML=badge(m.status)+'<small>'+e(m.hint)+'</small>'}};
 el.onclick=async event=>{const b=event.target.closest('[data-bm-action]');if(!b||busy)return;const a=b.dataset.bmAction,v=b.dataset.value;
 if(a==='studio'){studio=v;batch='';detail=null;return load('list')}
 if(a==='list'){batch='';detail=null;return load('list')}
 if(a==='batch')return load('detail',v);
 if(a==='person')return load('profile',v);
 if(a==='profilepage')return load('profile',person,Number(v));
 if(a==='filter'){filter=v;render();return}
 if(a==='create'||a==='add'){++seq;page=a;formName='';message='';roster=[newRow()];render();return}
 if(a==='row'){if(roster.length<150){roster.push(newRow());render()}return}
 if(a==='remove'){roster.splice(Number(v),1);render();return}
 if(a==='save'){const add=page==='add',filled=roster.filter(r=>r.name.trim()||r.code.trim()||r.partner.trim());if((!add&&!formName.trim())||(add&&!filled.length)||filled.some(r=>!r.name.trim()||!r.code.trim())){message='Enter batch name and complete each beneficiary name and code.';error=true;render();return}busy=true;message='';render();let saved=false;try{const r=await api(add?'batch_add_roster':'batch_create_roster',{studio_id:studio,name:formName,batch_id:batch,roster:filled});saved=true;batch=String(r.batch_id);try{const fresh=await api('data');people=fresh.beneficiaries||people;onUpdated?.(fresh)}catch{}busy=false;await load('detail',batch);message='Saved successfully.';error=false;render()}catch(err){busy=false;message=saved?'Saved, but reload the batch to view it.':err.message||'Unable to save';error=true;render()}}
 };
 render();
}
global.DivaBatchManagement={mount};
})(window);
