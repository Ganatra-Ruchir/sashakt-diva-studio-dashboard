import {useState,useEffect,useCallback} from 'react';
import {request} from '../client/api';
export function useQuery(action,params,enabled=true){
 const key=JSON.stringify(params), [result,setResult]=useState({data:null,error:'',loading:true}),[revision,setRevision]=useState(0);
 const reload=useCallback(()=>setRevision(v=>v+1),[]);
 useEffect(()=>{if(!enabled){setResult({data:null,error:'',loading:false});return}const controller=new AbortController();let active=true;setResult({data:null,error:'',loading:true});request(action,JSON.parse(key),{signal:controller.signal}).then(data=>{if(active)setResult({data,error:'',loading:false})}).catch(error=>{if(active&&error.name!=='AbortError')setResult({data:null,error:error.message,loading:false})});return()=>{active=false;controller.abort()}},[action,key,enabled,revision]);
 return {...result,reload};
}
