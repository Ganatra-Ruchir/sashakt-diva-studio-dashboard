import React,{useState} from 'react';
import {useSession} from '../../client/session';
import {istToday} from '../../client/api';
import {studioMetrics} from '../../client/studios.mjs';
import {useQuery} from '../../components/use-query';
import {StudioSelect} from '../../components/studio-select';
import {Heading,Metric,DataTable,ErrorMessage,Busy,Field,Status,PanelHeading,ComparisonBars,number} from '../../components/ui';
import Icon from '../../components/Icon';
export default function Monitor({attendanceOnly=false}){
 const {data,refresh}=useSession(),[day,setDay]=useState(istToday),[studio,setStudio]=useState(''),[error,setError]=useState(''),[refreshing,setRefreshing]=useState(false),[tab,setTab]=useState('attendance');
 const q=useQuery('daily_monitor',{day,studio_id:studio});
 const visible=studioMetrics(data.studios,q.data?.attendance,q.data?.orders).filter(s=>!studio||s.id===studio);
 const sum=k=>visible.reduce((n,s)=>n+s[k],0);
 async function reload(){setRefreshing(true);setError('');try{await refresh();q.reload()}catch(e){setError(e.message)}finally{setRefreshing(false)}}
 const toolbar=<div className="heading-tools"><button onClick={reload} disabled={refreshing||q.loading}><Icon name="refresh" size={17}/>{refreshing?'Refreshing…':'Refresh'}</button><Field label="Date"><input type="date" max={istToday()} value={day} onChange={e=>e.target.value&&setDay(e.target.value)}/></Field><Field label="Studio"><StudioSelect studios={data.studios} all value={studio} onChange={setStudio}/></Field></div>;
 const attendanceRows=q.data?.attendance||[],orderRows=q.data?.orders||[],selectedTab=attendanceOnly?'attendance':tab;
 return <><Heading title={attendanceOnly?'Daily attendance':'Studio monitor'} description={attendanceOnly?'Attendance marks for the selected date and studio.':'Daily operations across active studios.'} action={toolbar}/>
 <ErrorMessage error={error||q.error}/>{q.loading?<Busy/>:q.data&&<><div className="metrics"><Metric label="Active studios" value={visible.length} detail="Studios in selection" icon="building"/><Metric label="Active roster" value={sum('roster')} detail="Active beneficiaries" icon="people"/><Metric label="Present" value={sum('present')} detail={number(sum('marked'))+' attendance marked'} icon="checkCalendar"/><Metric label={attendanceOnly?'Attendance marked':'Pieces completed'} value={sum(attendanceOnly?'marked':'completed')} detail="Selected date" icon={attendanceOnly?'calendar':'box'}/></div>
 <div className="monitor-grid"><section className="panel overview-panel"><PanelHeading title="Studio overview"/><DataTable caption="Studio overview" columns={[{key:'name',label:'Centre'},{key:'roster',label:'Active roster',numeric:true},{key:'present',label:'Present',numeric:true},{key:'marked',label:'Marked',numeric:true},...(!attendanceOnly?[{key:'orders',label:'Work orders',numeric:true},{key:'completed',label:'Completed',numeric:true}]:[])]} rows={visible} empty="No active studios." emptyIcon="building"/></section>
 <section className="panel roster-panel"><PanelHeading title="Roster by studio"/><ComparisonBars rows={visible} denominator={sum('roster')} totalLabel/></section></div>
 <section className="panel register-panel"><PanelHeading title={attendanceOnly?'Attendance records':'Daily records'} description={attendanceOnly?undefined:'Attendance and work orders for the current selection.'}/>
 {!attendanceOnly&&<div className="record-tabs" aria-label="Daily record type"><button type="button" aria-pressed={selectedTab==='attendance'} onClick={()=>setTab('attendance')}>Attendance records <span>{number(attendanceRows.length)}</span></button><button type="button" aria-pressed={selectedTab==='work'} onClick={()=>setTab('work')}>Work orders <span>{number(orderRows.length)}</span></button></div>}
 {selectedTab==='attendance'?<DataTable key={'attention-'+day+studio} pageSize={12} caption="Attendance records" rows={attendanceRows} columns={[{key:'studio',label:'Studio'},{key:'name',label:'Beneficiary'},{key:'batch',label:'Batch'},{key:'category',label:'Category'},{key:'status',label:'Attendance',render:r=><Status value={r.status}/> }]} empty="No attendance records for the selection." emptyIcon="calendar"/>:<DataTable key={'work-'+day+studio} pageSize={12} caption="Work orders" rows={orderRows} columns={[{key:'studio',label:'Studio'},{key:'vendor',label:'Vendor'},{key:'product',label:'Product'},{key:'received',label:'Received',numeric:true},{key:'assigned',label:'Assigned',numeric:true},{key:'accepted_today',label:'Completed today',numeric:true}]} empty="No work orders for the selection." emptyIcon="box"/>}</section></>}
 {attendanceOnly&&<a className="button" href="/legacy/index.html">Attendance entry and corrections <Icon name="arrow" size={15}/></a>}</>
}
