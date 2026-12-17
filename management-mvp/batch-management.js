(function(global){
'use strict';
const e=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const option=(v,t)=>'<option value="'+e(v)+'">'+e(t)+'</option>';
function mount(el,{api,studios,beneficiaries,onUpdated}){
 if(!el)return;let records={batches:[],history:[]},studio='',batch='',busy=false,people=beneficiaries||[];
 el.innerHTML='<section class="card batch-manager"><div class="batch-toolbar"><label>Studio<select data-bm="studio">'+option('','Select studio')+studios.filter(s=>s.active!==false).map(s=>option(s.id,s.name)).join('')+'</select></label><label>New batch name<input data-bm="name" placeholder="e.g. Batch 8" maxlength="100"></label><button type="button" data-bm="create">Add batch</button></div><p class="batch-msg" role="status"></p><div data-bm="batches"></div></section><section class="card batch-manager" data-bm="enrol-panel" hidden><h2 data-bm="heading">Enrol beneficiary</h2><label>Enrolment type<select data-bm="type"><option value="returning">Returning beneficiary</option><option value="new">New beneficiary</option></select></label><div data-bm="returning"><label>Select existing person<select data-bm="person"></select></label><p class="help" data-bm="origin"></p></div><div data-bm="new" hidden><div class="batch-toolbar"><label>Unique beneficiary code<input data-bm="code" maxlength="100"></label><label>Full name<input data-bm="person-name" maxlength="200"></label><label>Partner (optional)<input data-bm="partner" maxlength="150"></label></div></div><button type="button" data-bm="enrol">Enrol in selected batch</button><div data-bm="members"></div></section>';
 const get=k=>el.querySelector('[data-bm="'+k+'"]'),msg=el.querySelector('.batch-msg');
 const note=(text,error=false)=>{msg.textContent=text;msg.dataset.kind=error?'error':'success'};
 function draw(){
  const list=records.batches.filter(x=>String(x.studio_id)===studio);
  get('batches').innerHTML=list.length?'<div class="batch-cards">'+list.map(x=>'<button type="button" class="batch-card '+(String(x.id)===batch?'selected':'')+'" data-batch-id="'+e(x.id)+'"><strong>'+e(x.name)+'</strong><span>'+e(x.enrolled)+' enrolled · '+e(x.alumni)+' alumni</span></button>').join('')+'</div>':'<p class="help">'+(studio?'No batches yet. Add a batch above.':'Choose a studio to see its batches.')+'</p>';
  const selected=list.find(x=>String(x.id)===batch);get('enrol-panel').hidden=!selected;if(!selected)return;
  get('heading').textContent=selected.studio+' · '+selected.name;
  const person=get('person'),old=person.value,available=people.filter(x=>String(x.studio_id)===studio&&!/^DEMO-/i.test(String(x.code))).sort((a,b)=>String(a.name).localeCompare(String(b.name)));
  person.innerHTML=option('','Select existing person')+available.map(x=>option(x.id,x.name+' · '+x.code+(x.batch?' · '+x.batch:''))).join('');person.value=available.some(x=>String(x.id)===old)?old:'';
  origin();
  const members=records.history.filter(x=>String(x.batch_id)===batch);
  get('members').innerHTML='<h3>Batch members ('+members.length+')</h3>'+(members.length?'<div class="batch-members">'+members.map(x=>'<div><strong>'+e(x.name)+'</strong><small>'+e(x.code)+' · '+(x.category==='alumni'?'Alumni':'Regular')+(x.current_batch?' · Current':' · Historical')+'</small><small>Original batch: '+e(x.origin_batch||'Unknown')+' · '+e(x.enrolled_on||'Date not recorded')+'</small></div>').join('')+'</div>':'<p class="help">No beneficiaries enrolled yet.</p>');
 }
 function origin(){const id=get('person').value,prior=records.history.filter(x=>String(x.beneficiary_id)===id&&String(x.studio_id)===studio);get('origin').textContent=id?(prior.length?'This person has a previous enrolment at this studio. A new batch will mark them Alumni. Original batch: '+(prior[0].origin_batch||'Unknown'):'No earlier batch record at this studio; will be Regular unless already recorded Alumni.'):'Select the existing person to preserve their identity and work history.'}
 async function refresh(){records=await api('batch_list');if(el.isConnected)draw()}
 async function action(fn){if(busy)return;busy=true;get('create').disabled=get('enrol').disabled=true;try{await fn()}catch(err){note(err.message||'Unable to save batch',true)}finally{busy=false;get('create').disabled=get('enrol').disabled=false}}
 get('studio').onchange=()=>{studio=get('studio').value;batch='';draw()};
 get('batches').onclick=event=>{const b=event.target.closest('[data-batch-id]');if(b){batch=b.dataset.batchId;draw()}};
 get('create').onclick=()=>action(async()=>{if(!studio||!get('name').value.trim())throw Error('Select a studio and enter a batch name.');const r=await api('batch_create',{studio_id:studio,name:get('name').value});batch=String(r.batch_id);get('name').value='';await refresh();note('Batch created. You can now enrol beneficiaries.')});
 get('type').onchange=()=>{const returning=get('type').value==='returning';get('returning').hidden=!returning;get('new').hidden=returning};
 get('person').onchange=origin;
 get('enrol').onclick=()=>action(async()=>{if(!batch)throw Error('Choose a batch.');const returning=get('type').value==='returning',payload={batch_id:batch};if(returning){if(!get('person').value)throw Error('Select a beneficiary.');payload.beneficiary_id=get('person').value}else{payload.code=get('code').value;payload.name=get('person-name').value;payload.partner=get('partner').value;if(!payload.code.trim()||!payload.name.trim())throw Error('Enter a code and full name.');}
 const r=await api('batch_enrol',payload);
 // Fetch refreshed roster without replacing the current screen.
 const fresh=await api('data');people=fresh.beneficiaries||people;onUpdated?.(fresh);await refresh();
 if(!returning){get('code').value='';get('person-name').value='';get('partner').value='';}
 note(r.unchanged?'Already enrolled in this batch.':'Enrolled as '+(r.category==='alumni'?'Alumni':'Regular')+'.');
 });
 refresh().catch(err=>note(err.message||'Could not load batches',true));
}
global.DivaBatchManagement={mount};
})(window);
