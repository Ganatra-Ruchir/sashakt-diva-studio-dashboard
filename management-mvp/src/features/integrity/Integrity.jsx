import React from 'react';
import {useQuery} from '../../components/use-query';
import {Heading,Metric,DataTable,Busy,ErrorMessage,Status,PanelHeading} from '../../components/ui';
import Icon from '../../components/Icon';
const num=x=>Number(x||0).toLocaleString('en-IN');
export default function Integrity(){
 const q=useQuery('data_integrity',{}), checks=q.data?.checks||[], studios=q.data?.studios||[];
 const items=severity=>checks.filter(c=>c.severity===severity);
 const issues=severity=>items(severity).reduce((n,c)=>n+Number(c.count),0);
 return <>
  <Heading title="Data integrity" description="Live database checks, record routing and centre coverage." action={<button disabled={q.loading} onClick={q.reload}><Icon name="refresh" size={17}/>Run checks</button>}/>
  {q.loading?<Busy/>:q.error?<ErrorMessage error={q.error}/>:<>
   <div className="metrics"><Metric icon="shield" label="Integrity checks" value={checks.length}/><Metric icon="alert" tone={issues('error')?'danger':'success'} label="Integrity violations" value={num(issues('error'))}/><Metric icon="layers" tone={issues('review')?'warning':'success'} label="Review candidates" value={num(issues('review'))}/><Metric icon="building" tone={issues('coverage')?'warning':'success'} label="Coverage exceptions" value={num(issues('coverage'))}/></div>
   <section className="panel"><PanelHeading title="Centre data coverage"/><div className="integrity-note"><Icon name="shield" size={17}/>Archived rows and live production are separate sources. No records are automatically merged or deleted.</div><DataTable rows={studios} columns={[{key:'name',label:'Centre'},{key:'active',label:'Status',render:r=><Status value={r.active?'active':'inactive'}/>},{key:'beneficiaries',label:'Beneficiaries'},{key:'managers',label:'Managers'},{key:'batches',label:'Batches'},{key:'attendance',label:'Attendance'},{key:'orders',label:'Orders'},{key:'production',label:'Production'},{key:'pending_income',label:'Missing self-income'},{key:'archived',label:'Archive rows'}]}/></section>
   {['error','review','coverage'].map(severity=><section className="panel" key={severity}><h2>{{error:'Integrity rules',review:'Potential duplicates — review only',coverage:'Operational coverage'}[severity]}</h2><DataTable rows={items(severity)} columns={[{key:'label',label:'Check'},{key:'count',label:'Count',render:r=>num(r.count)},{key:'state',label:'Status',render:r=><Status value={Number(r.count)===0?'clear':severity==='error'?'action required':'review'}/>}]}/></section>)}
   <p className="section-meta">Checked {new Date(q.data.checked_at).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})} IST</p>
  </>}
 </>
}
