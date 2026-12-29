import React,{useState} from 'react';
import {useSession} from '../../client/session';
import {istToday} from '../../client/api';
import {studioMetrics} from '../../client/studios.mjs';
import {useQuery} from '../../components/use-query';
import {StudioSelect} from '../../components/studio-select';
import {Heading,Metric,DataTable,ErrorMessage,Busy,Empty,Field} from '../../components/ui';
export default function Monitor({attendanceOnly=false}){
 const {data,refresh}=useSession(),[day,setDay]=useState(istToday),[studio,setStudio]=useState(''),[error,setError]=useState('');
 const q=useQuery('daily_monitor',{day,studio_id:studio});
 const visible=studioMetrics(data.studios,q.data?.attendance,q.data?.orders).filter(s=>!studio||s.id===studio);
 const sum=k=>visible.reduce((n,s)=>n+s[k],0);
 return <><Heading title={attendanceOnly?'Daily attendance':'Studio monitor'} description="Live operational records across active studios." action={<button onClick={async()=>{try{await refresh();q.reload()}catch(e){setError(e.message)}}}>Refresh</button>}/>
 <section className="filters"><Field label="Date"><input type="date" max={istToday()} value={day} onChange={e=>e.target.value&&setDay(e.target.value)}/></Field><Field label="Studio"><StudioSelect studios={data.studios} all value={studio} onChange={setStudio}/></Field></section>
 <ErrorMessage error={error||q.error}/>{q.loading?<Busy/>:q.data&&<><div className="metrics"><Metric label="Active studios" value={visible.length}/><Metric label="Active roster" value={sum('roster')}/><Metric label="Present" value={sum('present')} detail={sum('marked')+' attendance marked'}/><Metric label="Pieces completed" value={sum('completed')} detail="Selected date"/></div>
 <section className="panel"><h2>Studio overview</h2><DataTable columns={[{key:'name',label:'Studio'},{key:'roster',label:'Roster'},{key:'present',label:'Present'},{key:'marked',label:'Marked'},{key:'orders',label:'Work orders'},{key:'completed',label:'Completed today'}]} rows={visible} empty="No active studios." /></section>
 <section className="panel"><h2>Attendance records</h2><DataTable rows={q.data.attendance||[]} columns={[{key:'studio',label:'Studio'},{key:'name',label:'Beneficiary'},{key:'batch',label:'Batch'},{key:'category',label:'Category'},{key:'status',label:'Attendance',render:r=>r.status||'Not marked'}]} empty="No attendance records for the selection."/></section>
 {!attendanceOnly&&<section className="panel"><h2>Work orders</h2><DataTable rows={q.data.orders||[]} columns={[{key:'studio',label:'Studio'},{key:'vendor',label:'Vendor'},{key:'product',label:'Product'},{key:'pieces_received',label:'Received'},{key:'accepted_today',label:'Completed today'}]}/></section>}</>}
 {attendanceOnly&&<a className="button" href="/legacy/index.html">Attendance entry and corrections ↗</a>}</>
}
