import React,{useState} from 'react';
import {request} from '../../client/api';
import {useSession} from '../../client/session';
import {Field,ErrorMessage} from '../../components/ui';
export default function ChangePassword(){const {bootstrap}=useSession(),[error,setError]=useState(''),[busy,setBusy]=useState(false);
async function submit(e){e.preventDefault();let v=Object.fromEntries(new FormData(e.currentTarget));if(v.password!==v.confirm_password){setError('Passwords do not match.');return}setBusy(true);setError('');try{await request('change_password',v);await bootstrap()}catch(e){setError(e.message)}finally{setBusy(false)}}
return <main className="login-wrap"><section className="login-panel"><h1>Set your password</h1><p>Change your temporary password before proceeding.</p><form onSubmit={submit}><Field label="Current password"><input name="current_password" type="password" autoComplete="current-password" required/></Field><Field label="New password"><input name="password" type="password" autoComplete="new-password" minLength={12} maxLength={64} required/></Field><Field label="Confirm password"><input name="confirm_password" type="password" autoComplete="new-password" minLength={12} maxLength={64} required/></Field><ErrorMessage error={error}/><button className="primary" disabled={busy}>Change password</button></form></section></main>}
