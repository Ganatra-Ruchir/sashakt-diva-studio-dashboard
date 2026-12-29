import React,{useState} from 'react';
import Icon from './Icon';
export const currency = v => v===null||v===undefined?'—':new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:2}).format(Number(v));
export const number = v => v===null||v===undefined?'—':new Intl.NumberFormat('en-IN',{maximumFractionDigits:2}).format(Number(v));
export function Heading({title,description,action}) { return <header className="heading"><div><h1>{title}</h1>{description&&<p>{description}</p>}</div>{action}</header> }
export function Metric({label,value,detail,icon,tone}){if(!icon)return <article className="metric"><span>{label}</span><strong>{value}</strong>{detail&&<small>{detail}</small>}</article>;return <article className={'metric metric-icon'+(tone?' metric-'+tone:'')}><div className="metric-symbol"><Icon name={icon} size={22}/></div><div className="metric-content"><span>{label}</span><strong>{typeof value==='number'?number(value):value}</strong>{detail&&<small>{detail}</small>}</div></article>}
export function ErrorMessage({error}){return error?<div className="error" role="alert">{error}</div>:null}
export function Empty({children,icon}){return icon?<div className="empty"><Icon name={icon} size={30}/><span>{children}</span></div>:<div className="empty">{children}</div>}
export function Busy(){return <div className="busy" role="status">Loading…</div>}
export function Field({label,children}){return <label className="field"><span>{label}</span>{children}</label>}
export function Status({value,tone,children}){const v=String(value??'').toLowerCase().replaceAll('_',' '),kind=tone||(['active','present','completed','clear','saved','approved'].includes(v)?'success':['inactive','absent','action required','mismatch'].includes(v)?'danger':['open','review','pending','half day'].includes(v)?'warning':'neutral');return <span className={'status-pill status-'+kind}><span className="status-indicator"/>{children|| (v?v[0].toUpperCase()+v.slice(1):'Not marked')}</span>}
export function PanelHeading({title,description,action}){return <div className="panel-heading"><div><h2>{title}</h2>{description&&<p>{description}</p>}</div>{action}</div>}
export function DataTable({columns,rows,empty='No records yet.',pageSize=0,emptyIcon,caption}){
 const [index,setIndex]=useState(0),total=rows.length,limit=pageSize>0?pageSize:Math.max(total,1),pages=Math.max(1,Math.ceil(total/limit)),page=Math.min(index,pages-1),first=page*limit,last=Math.min(first+limit,total);
 if(!total)return <Empty icon={emptyIcon}>{empty}</Empty>;
 const displayed=pageSize>0?rows.slice(first,last):rows;
 return <><div className="table-scroll"><table aria-label={caption}><thead><tr>{columns.map(c=><th key={c.key} scope="col" className={c.numeric?'numeric':undefined}>{c.label}</th>)}</tr></thead><tbody>{displayed.map((r,i)=><tr key={(r.id??r.beneficiary_id??'row')+'-'+(first+i)}>{columns.map(c=><td key={c.key} className={c.numeric?'numeric':undefined}>{c.render?c.render(r):r[c.key]??'—'}</td>)}</tr>)}</tbody></table></div>{pages>1&&<div className="pagination"><span>{number(first+1)}–{number(last)} of {number(total)} records</span><div><button className="icon-button" aria-label="Previous page" disabled={page===0} onClick={()=>setIndex(page-1)}><Icon name="left" size={17}/></button><span>Page {page+1} of {pages}</span><button className="icon-button" aria-label="Next page" disabled={page===pages-1} onClick={()=>setIndex(page+1)}><Icon name="right" size={17}/></button></div></div>}</>
}
export function ComparisonBars({rows,nameKey='name',valueKey='roster',format=number,denominator,totalLabel}){
 const max=denominator??Math.max(0,...rows.map(r=>Number(r[valueKey]||0)));
 return <div className="comparison-bars">{rows.map((r,i)=>{const raw=r[valueKey],v=Number(raw||0),width=max>0?Math.min(100,Math.max(0,v/max*100)):0;return <div className="bar-row" key={r.id??i}><span className="bar-name">{r[nameKey]}</span><div className="bar-track" aria-hidden="true"><div className="bar-fill" style={{width:width+'%'}}/></div><strong className="bar-value">{raw==null?'—':format(v)}{totalLabel&&raw!=null&&<small> / {format(max)}</small>}</strong></div>})}</div>
}
