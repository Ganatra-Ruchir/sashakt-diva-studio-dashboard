import React,{useState} from 'react';
import {useSession} from '../../client/session';
import {request} from '../../client/api';
import {Field,ErrorMessage} from '../../components/ui';
export default function Login(){
 const {login}=useSession(); const [error,setError]=useState(''),[busy,setBusy]=useState(false),[recovery,setRecovery]=useState(false),[message,setMessage]=useState('');
 async function submit(e){e.preventDefault();setBusy(true);setError('');setMessage('');try{const values=Object.fromEntries(new FormData(e.currentTarget));if(recovery){const r=await request('password_reset_request',values);setMessage(r.message);setRecovery(false)}else await login(values)}catch(e){setError(e.message)}finally{setBusy(false)}}
 return <main className="login-wrap"><section className="login-panel"><div className="brand"><div className="brand-mark">D</div><div><b>Diva Studio</b><small>Project Sashakt</small></div></div><h1>{recovery?'Reset password':'Welcome back'}</h1><p>{recovery?'Send a password reset request to the owner.':'Sign in to your management workspace.'}</p><form onSubmit={submit}><Field label="Username"><input name="username" autoComplete="username" required maxLength={100}/></Field>{!recovery&&<Field label="Password"><input type="password" name="password" autoComplete="current-password" required maxLength={128}/></Field>}<ErrorMessage error={error}/>{message&&<p role="status">{message}</p>}<button className="primary" disabled={busy}>{busy?'Please wait…':recovery?'Send reset request':'Sign in'}</button></form><button className="link" onClick={()=>{setRecovery(!recovery);setError('');setMessage('')}}>{recovery?'Back to sign in':'Forgot password?'}</button></section><footer>Elixir Foundation · Diva Studio Management</footer></main>
}
