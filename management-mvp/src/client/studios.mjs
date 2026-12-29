// The master studio list is authoritative. Do not derive studio choices from records.
export const isActive=s=>s?.active===true;
export function studioList(studios=[], {includeInactive=false}={}) {
  return [...new Map(studios.filter(s=>s?.id!=null && (includeInactive||isActive(s))).map(s=>[String(s.id),{...s,id:String(s.id)}])).values()].sort((a,b)=>a.name.localeCompare(b.name));
}
export const sameId=(a,b)=>String(a)===String(b);
export function studioMetrics(studios, attendance=[], orders=[]) {
  return studioList(studios).map(s=>{
    const roster=attendance.filter(b=>sameId(b.studio_id,s.id)&&b.active);
    const people=roster.filter(b=>b.status==='present').length;
    const marked=roster.filter(b=>b.status).length;
    const work=orders.filter(x=>sameId(x.studio_id,s.id));
    return {...s,roster:roster.length,present:people,marked,orders:work.length,completed:work.reduce((n,x)=>n+Number(x.accepted_today||0),0)};
  });
}
