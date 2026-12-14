'use strict';
const istDay=(clock=new Date())=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(clock);
const shiftDay=(day,n)=>{const d=new Date(day+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
function managerDay(value,role,clock=new Date()){
 const day=String(value??''),today=istDay(clock);
 if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(Date.parse(day))||new Date(day).toISOString().slice(0,10)!==day||day>today||(role==='manager'&&day<shiftDay(today,-3)))throw Object.assign(new Error('Choose a valid date. Managers may enter today and the previous three calendar days (IST).'),{status:400});
 return day;
}
function username(value){if(typeof value!=='string')throw Object.assign(new Error('Invalid credentials'),{status:400});const name=value.trim().toLowerCase();if(!name||name.length>100)throw Object.assign(new Error('Invalid credentials'),{status:400});return name}
function loginFailure(reason){console.warn(JSON.stringify({event:'diva_login_failed',reason,at:new Date().toISOString()}))}
module.exports={istDay,shiftDay,managerDay,username,loginFailure};