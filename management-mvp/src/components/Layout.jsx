import React,{useState,useEffect} from 'react';
import Link from 'next/link';
import {useRouter} from 'next/router';
import {useSession} from '../client/session';
import Login from '../features/auth/Login';
import ChangePassword from '../features/auth/ChangePassword';
import RoleWorkspace from '../features/operations/RoleWorkspace';
import {Busy,ErrorMessage} from './ui';
import Icon from './Icon';
import Brand from './Brand';
const nav=[['/','Studio monitor','monitor'],['/studios','Studios','building'],['/batches','Batches','people'],['/attendance','Attendance','calendar'],['/work','Work & vendors','layers'],['/reports','Reports','chart'],['/integrity','Data integrity','shield']];

export default function Layout({children,adminOnly=true}){
 const session=useSession(),router=useRouter(),[error,setError]=useState(''),[busy,setBusy]=useState(false),[menu,setMenu]=useState(false);
 useEffect(()=>{setMenu(false)},[router.pathname]);
 useEffect(()=>{if(!menu)return;const close=e=>{if(e.key==='Escape')setMenu(false)};window.addEventListener('keydown',close);return()=>window.removeEventListener('keydown',close)},[menu]);
 if(session.status==='loading')return <main className="login-wrap"><Busy/></main>;
 if(session.status==='error')return <main className="login-wrap"><ErrorMessage error={session.error}/><button onClick={session.bootstrap}>Retry</button></main>;
 if(session.status==='guest')return <Login/>;
 const admin=['owner','admin'].includes(session.user.role);
 if(session.user.must_change_password)return <ChangePassword/>;
 if(!admin&&adminOnly)return <RoleWorkspace/>;
 const display=session.user.display_name||session.user.username||'Account',initials=display.trim().split(/\s+/).slice(0,2).map(x=>x[0]?.toUpperCase()).join(''),role=session.user.role==='owner'?'Owner':'Administrator',pageTitle=nav.find(([href])=>href===router.pathname)?.[1]||'Management';
 async function logout(){setBusy(true);setError('');try{await session.logout();router.replace('/')}catch(e){setError(e.message)}finally{setBusy(false)}}
 return <div className="shell admin-shell"><aside className={'sidebar admin-sidebar'+(menu?' menu-open':'')}><div className="sidebar-head"><Link href="/" onClick={()=>setMenu(false)} aria-label="Diva Studio home"><Brand/></Link><button className="mobile-menu icon-button" aria-label={menu?'Close navigation':'Open navigation'} aria-expanded={menu} aria-controls="admin-navigation" onClick={()=>setMenu(v=>!v)}><Icon name={menu?'close':'menu'}/></button></div><div className="sidebar-content" id="admin-navigation"><nav aria-label="Main navigation">{nav.map(([href,label,icon])=><Link key={href} onClick={()=>setMenu(false)} href={href} className={router.pathname===href?'nav-item active':'nav-item'} aria-current={router.pathname===href?'page':undefined}><Icon name={icon}/>{label}</Link>)}</nav><a href="/legacy/index.html" className="nav-item legacy"><Icon name="grid"/>Full operations<Icon name="arrow" size={15} className="legacy-arrow"/></a><div className="profile"><div className="avatar" aria-hidden="true">{initials}</div><div className="profile-copy"><strong title={display}>{display}</strong><small>{role}</small></div><button className="icon-button sign-out" disabled={busy} onClick={logout} title="Sign out" aria-label="Sign out"><Icon name="logout" size={19}/></button></div></div></aside><main className="workspace admin-workspace"><header className="topbar"><div className="breadcrumb"><span>Workspace</span><Icon name="right" size={14}/><strong>{pageTitle}</strong></div><span className="secure-session"><Icon name="lock" size={15}/>Secure session</span></header><div className="page-content"><ErrorMessage error={error}/>{children}</div></main></div>
}
