import React from 'react';
import {useQuery} from '../../components/use-query';
import {Heading,Metric,DataTable,Busy,ErrorMessage} from '../../components/ui';
const num=x=>Number(x||0).toLocaleString('en-IN');
export default function Integrity(){
 const q=useQuery('data_integrity',{}), checks=q.data?.checks||[], studios=q.data?.studios||[];
 const items=severity=>checks.filter(c=>c.severity===severity);
 const issues=severity=>items(severity).reduce((n,c)=>n+Number(c.count),0);
 return <>
  <Heading title="Data integrity" description="Live database checks, record routing and centre coverage." action={<button disabled={q.loading} onClick={q.reload}>Run checks</button>}/>
  {q.loading?<Busy/>:q.error?<ErrorMessage error={q.error}/>:<>
   <div className="metrics"><Metric label="Integrity checks" value={checks.length}/><Metric label="Integrity violations" value={num(issues('error'))}/><Metric label="Review candidates" value={num(issues('review'))}/><Metric label="Coverage exceptions" value={num(issues('coverage'))}/></div>
   <section className="panel"><h2>Centre data coverage</h2><p>Archived rows and live production are separate sources. No records are automatically merged or deleted.</p><DataTable rows={studios} columns={[{key:'name',label:'Centre'},{key:'active',label:'Status',render:r=>r.active?'Active':'Inactive'},{key:'beneficiaries',label:'Beneficiaries'},{key:'managers',label:'Managers'},{key:'batches',label:'Batches'},{key:'attendance',label:'Attendance'},{key:'orders',label:'Orders'},{key:'production',label:'Production'},{key:'pending_income',label:'Missing self-income'},{key:'archived',label:'Archive rows'}]}/></section>
   {['error','review','coverage'].map(severity=><section className="panel" key={severity}><h2>{{error:'Integrity rules',review:'Potential duplicates — review only',coverage:'Operational coverage'}[severity]}</h2><DataTable rows={items(severity)} columns={[{key:'label',label:'Check'},{key:'count',label:'Count',render:r=>num(r.count)},{key:'state',label:'Status',render:r=>Number(r.count)===0?'Clear':severity==='error'?'Action required':'Review'}]}/></section>)}
   <p>Checked {new Date(q.data.checked_at).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})} IST</p>
  </>}
 </>
}
