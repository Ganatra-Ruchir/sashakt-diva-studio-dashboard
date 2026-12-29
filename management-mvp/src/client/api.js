// Cookie-based, same-origin transport; no tokens or PII in localStorage.
const endpoint = (action) => {
  if (['studio_people','studio_create_with_manager','studio_activate'].includes(action)) return '/api/studio';
  if (action.startsWith('roster_') && action !== 'roster_readiness') return '/api/roster';
  if (['storage_list','assign_stock','assign_work'].includes(action)) return '/api/storage';
  if (action === 'catalog_report') return '/api/catalog';
  return '/api';
};
export class ApiError extends Error {
  constructor(message, status) { super(message); this.status = status; }
}
export async function request(action, values = {}, {signal} = {}) {
  const response = await fetch(endpoint(action), {
    method:'POST', credentials:'same-origin', cache:'no-store',
    headers:{'Content-Type':'application/json'}, body: JSON.stringify({...values,action}), signal
  });
  let payload; try { payload = await response.json(); } catch { throw new ApiError('Unexpected server response. Try again.', response.status); }
  if (!response.ok) {
    if (response.status === 401 && !['login','bootstrap','logout'].includes(action) && typeof window !== 'undefined') window.dispatchEvent(new Event('diva:session-expired'));
    throw new ApiError(payload.error || 'Request could not be completed.', response.status);
  }
  return payload;
}
export const istToday = () => new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
export async function downloadReport(values) {
  const response = await fetch('/api/export',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(values)});
  if (!response.ok) { if(response.status===401) window.dispatchEvent(new Event('diva:session-expired')); let error;try{error=(await response.json()).error}catch{}throw new ApiError(error||'Export failed',response.status); }
  const file=await response.blob(), name=(/filename="([^"]+)"/.exec(response.headers.get('Content-Disposition')||'')||[])[1]||'Diva-Export.xlsx';
  const url=URL.createObjectURL(file), a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
