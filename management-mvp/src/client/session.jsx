import React,{createContext,useContext,useEffect,useCallback,useState,useRef} from 'react';
import {request} from './api';
const SessionContext=createContext(null);
export function SessionProvider({children}){
  const [state,setState]=useState({status:'loading',user:null,data:null,error:''});
  const seq=useRef(0);
  const accept=useCallback((result)=>setState({status:'ready',user:result.user,data:result.data||{},error:''}),[]);
  const clear=useCallback(()=>{seq.current++;setState({status:'guest',user:null,data:null,error:''})},[]);
  const bootstrap=useCallback(async()=>{let n=++seq.current;try{const r=await request('bootstrap');if(n===seq.current)accept(r)}catch(e){if(n===seq.current)setState({status:e.status===401?'guest':'error',user:null,data:null,error:e.status===401?'':e.message})}},[accept]);
  useEffect(()=>{bootstrap();const end=()=>clear();window.addEventListener('diva:session-expired',end);return()=>{seq.current++;window.removeEventListener('diva:session-expired',end)}},[bootstrap,clear]);
  const refresh=useCallback(async()=>{const n=seq.current, data=await request('data');if(n===seq.current)setState(s=>({...s,data}));return data},[]);
  const login=async(values)=>{const n=++seq.current;const r=await request('login',values);if(n===seq.current)accept(r)};
  const logout=async()=>{try{await request('logout')}catch(e){if(e.status!==401)throw e}clear()};
  return <SessionContext.Provider value={{...state,bootstrap,refresh,login,logout}}>{children}</SessionContext.Provider>;
}
export const useSession=()=>useContext(SessionContext);
