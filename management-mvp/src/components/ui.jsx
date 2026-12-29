import React from 'react';
export const currency = v => v===null||v===undefined?'—':new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:2}).format(Number(v));
export function Heading({title,description,action}) { return <header className="heading"><div><h1>{title}</h1>{description&&<p>{description}</p>}</div>{action}</header> }
export function Metric({label,value,detail}){return <article className="metric"><span>{label}</span><strong>{value}</strong>{detail&&<small>{detail}</small>}</article>}
export function ErrorMessage({error}){return error?<div className="error" role="alert">{error}</div>:null}
export function Empty({children}){return <div className="empty">{children}</div>}
export function Busy(){return <div className="busy" role="status">Loading…</div>}
export function Field({label,children}){return <label className="field"><span>{label}</span>{children}</label>}
export function DataTable({columns,rows,empty='No records yet.'}){return rows.length?<div className="table-scroll"><table><thead><tr>{columns.map(c=><th key={c.key}>{c.label}</th>)}</tr></thead><tbody>{rows.map((r,i)=><tr key={r.id??i}>{columns.map(c=><td key={c.key}>{c.render?c.render(r):r[c.key]??'—'}</td>)}</tr>)}</tbody></table></div>:<Empty>{empty}</Empty>}
