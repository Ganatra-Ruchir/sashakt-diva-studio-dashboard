import React from 'react';
import {studioList} from '../client/studios.mjs';
export function StudioSelect({studios=[],value,onChange,all=false,includeInactive=false,required=false,name='studio_id'}){
  return <select name={name} value={value??''} onChange={e=>onChange?.(e.target.value)} required={required} aria-label="Studio">
    <option value="" disabled={!all&&required}>{all?'All studios':'Choose a studio'}</option>
    {studioList(studios,{includeInactive}).map(s=><option value={s.id} key={s.id}>{s.name}{!s.active?' (inactive)':''}</option>)}
  </select>;
}
