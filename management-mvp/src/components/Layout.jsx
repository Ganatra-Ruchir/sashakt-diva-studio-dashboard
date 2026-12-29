import React,{useState} from 'react';
import Link from 'next/link';
import {useRouter} from 'next/router';
import {useSession} from '../client/session';
import Login from '../features/auth/Login';
import ChangePassword from '../features/auth/ChangePassword';
import RoleWorkspace from '../features/operations/RoleWorkspace';
import {Busy,ErrorMessage} from './ui';
const nav=[['/','Studio monitor','◉'],['/studios','Studios','▦'],['/batches','Batches','▤'],['/attendance','Attendance','✓'],['/work','Work & vendors','▧'],['/reports','Reports','▥'],['/integrity','Data integrity','◎']];
export default function Layout({children,adminOnly=true}){
 const session=useSession(), router=useRouter(), [error,setError]=useState(''),[busy,setBusy]=useState(false);
 if(session.status==='loading')return <main className="login-wrap"><Busy/></main>;
 if(session.status==='error')return <main className="login-wrap"><ErrorMessage error={session.error}/><button onClick={session.bootstrap}>Retry</button></main>;
 if(session.status==='guest')return <Login/>;
 const admin=['owner','admin'].includes(session.user.role);
 if(session.user.must_change_password)return <ChangePassword/>;
 if(!admin&&adminOnly)return <RoleWorkspace/>;
 async function logout(){setBusy(true);setError('');try{await session.logout();router.replace('/')}catch(e){setError(e.message)}finally{setBusy(false)}}
 return <div className="shell"><aside className="sidebar"><Link href="/" className="brand"><div className="brand-mark">D</div><div><b>Diva Studio</b><small>Project Sashakt</small></div></Link><nav aria-label="Main navigation">{nav.map(([href,label,icon])=><Link key={href} href={href} className={router.pathname===href?'nav-item active':'nav-item'} aria-current={router.pathname===href?'page':undefined}><span aria-hidden="true">{icon}</span>{label}</Link>)}</nav><a href="/legacy/index.html" className="nav-item legacy">Full operations ↗</a><div className="profile"><div><strong>{session.user.display_name||session.user.username}</strong><small>{session.user.role==='owner'?'Owner':'Administrator'}</small></div><button disabled={busy} onClick={logout}>Sign out</button></div></aside><main className="workspace"><div className="topbar"><span>Management workspace</span><span className="status-dot">Secure session</span></div><ErrorMessage error={error}/>{children}</main></div>
}
