'use strict';
const {check}=require('./report-data');
const {client}=require('./report-google');
const RECIPIENT='ruchir.ganatra@elixirindia.org';
const LINK='https://docs.google.com/spreadsheets/d/1yQhEga7RTa4iYNrgCVe-8vL4ZDMMoWK4xwTTqoyErE0/edit#gid=710301';
const base='https://gmail.googleapis.com/gmail/v1/users/me/';
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const rupee=n=>'₹'+Number(n).toLocaleString('en-IN',{minimumFractionDigits:Number.isInteger(n)?0:2,maximumFractionDigits:2});
const messageId=date=>'<diva-daily-'+date+'@elixirindia.org>';
const subject=date=>'[TEST] Diva Daily Work & Income | '+date;
function render(snapshot,date){
 check(/^\d{4}-\d{2}-\d{2}$/.test(date),'REPORT_DATE');
 const summary=snapshot.data[710301].filter(r=>r[0]===date),detail=snapshot.data[710302].filter(r=>r[0]===date);
 const names=[...new Set([...snapshot.data[0].filter(r=>r[1]==='Active').map(r=>r[0]),...summary.map(r=>r[1])])].sort();
 const plain=['Project Sashakt · Elixir Foundation','Daily work & income',date];
 const th='background:#362C28;color:#fff;font-size:12px;padding:10px 6px;border:1px solid #D9D0C8;';
 const td='font-size:13px;padding:11px 6px;border:1px solid #D9D0C8;';
 const num='text-align:right;white-space:nowrap;';
 let html='<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;background:#fff;font-family:Arial,Helvetica,sans-serif;color:#25201D;"><tr><td align="center"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;border-top:4px solid #8B0D1A;"><tr><td style="padding:16px 10px;"><div style="font-size:12px;">Project Sashakt · Elixir Foundation</div><h1 style="font-size:23px;margin:8px 0;">Daily work &amp; income</h1><p style="font-size:13px;">As of '+esc(date)+' IST</p>';
 for(const name of names){
  const s=summary.find(r=>r[1]===name),rows=detail.filter(r=>r[1]===name);
  html+='<h2 style="font-size:16px;margin:20px 0 5px;">'+esc(name)+'</h2>';
  plain.push('',name+' · '+date);
  if(!s){html+='<p style="font-size:13px;">No work assigned that day.</p>';plain.push('No work assigned that day.');continue;}
  html+='<p style="font-size:12px;margin:4px 0 10px;">'+esc(date)+' · Women assigned work: '+s[4]+'</p>';
  plain.push('Women assigned work: '+s[4]);
  html+='<table width="100%" cellpadding="0" cellspacing="0" style="table-layout:fixed;border-collapse:collapse;width:100%;"><tr>'+['Job work','Assigned pieces','Rate','Work value'].map((x,i)=>'<th width="'+[37,19,17,27][i]+'%" style="'+th+(i?num:'text-align:left;')+'">'+x+'</th>').join('')+'</tr>';
  for(const [i,r] of rows.entries()){
   const cells=[r[2]+' · '+r[3],r[5].toLocaleString('en-IN'),rupee(r[4]),rupee(r[6])];
   html+='<tr>'+cells.map((x,j)=>'<td style="'+td+(j?num:'')+'background:'+(i%2?'#fff':'#F5F2ED')+';">'+esc(x)+'</td>').join('')+'</tr>';
   plain.push(cells.join(' | '));
  }
  const total=['Total',s[2].toLocaleString('en-IN'),'—',rupee(s[3])];
  html+='<tr>'+total.map((x,j)=>'<td style="'+td+(j?num:'')+'background:#E8DFD8;font-weight:bold;">'+esc(x)+'</td>').join('')+'</tr></table>';
  plain.push(total.join(' | '));
 }
 const note='Work value = pieces assigned × rate; not confirmed earnings or cash paid.';
 plain.push('',note,'Source: Diva ERP · '+snapshot.stamp+' IST',LINK);
 html+='<p style="font-size:12px;margin-top:20px;">'+esc(note)+'</p><p style="font-size:12px;">Source: Diva ERP · '+esc(snapshot.stamp)+' IST</p><p><a style="color:#8B0D1A;" href="'+LINK+'">View daily income tracker</a></p></td></tr></table></td></tr></table>';
 return {html,text:plain.join('\n'),subject:subject(date),messageId:messageId(date)};
}
function mime(report){
 const boundary='diva-'+require('node:crypto').randomBytes(16).toString('hex');
 const enc=s=>Buffer.from(s,'utf8').toString('base64').match(/.{1,76}/g).join('\r\n');
 return Buffer.from(['From: '+RECIPIENT,'To: '+RECIPIENT,'Subject: '+report.subject,'Message-ID: '+report.messageId,'MIME-Version: 1.0','Content-Type: multipart/alternative; boundary="'+boundary+'"','','--'+boundary,'Content-Type: text/plain; charset=UTF-8','Content-Transfer-Encoding: base64','',enc(report.text),'--'+boundary,'Content-Type: text/html; charset=UTF-8','Content-Transfer-Encoding: base64','',enc(report.html),'--'+boundary+'--',''].join('\r\n')).toString('base64url');
}
async function findSent(date,api){
 const query='in:sent to:'+RECIPIENT+' {subject:"'+subject(date)+'" rfc822msgid:'+messageId(date)+'}';
 let pageToken,found=[];do{
  const r=await api(base,'messages',{q:query,maxResults:100,...(pageToken?{pageToken}:{})});
  for(const m of r.messages||[]){
   const d=await api(base,'messages/'+encodeURIComponent(m.id),{format:'metadata',metadataHeaders:['Subject','To','Message-ID']});
   const h=Object.fromEntries((d.payload?.headers||[]).map(x=>[x.name.toLowerCase(),x.value]));
   if(h.subject===subject(date)&&h.to?.trim().toLowerCase()===RECIPIENT&&d.labelIds?.includes('SENT'))found.push(m.id);
  }
  pageToken=r.nextPageToken;check(found.length<=1,'DUPLICATE_SENT_MAIL');
 }while(pageToken);
 return found[0]||null;
}
async function deliver(db,snapshot,api=client('MAIL')){
 const date=snapshot.stamp.slice(0,10);
 if(snapshot.stamp.slice(11,16)<'20:00')return 'not_due';
 const profile=await api(base,'profile');check(profile.emailAddress?.toLowerCase()===RECIPIENT,'MAIL_ACCOUNT');
 const current=(await db.query('SELECT status FROM diva_reliability.email_delivery WHERE report_date=$1',[date])).rows[0];
 if(current?.status==='sent')return 'already_sent';
 const sent=await findSent(date,api);
 if(sent){await db.query("INSERT INTO diva_reliability.email_delivery(report_date,message_id,status,verified_at,gmail_id) VALUES($1,$2,'sent',now(),$3) ON CONFLICT(report_date) DO UPDATE SET status='sent',verified_at=now(),gmail_id=$3,last_error_code=NULL",[date,messageId(date),sent]);return 'already_sent'}
 // A previous ambiguous send is never automatically repeated, even when Gmail indexing is delayed.
 if(current)throw Object.assign(new Error('EMAIL_UNCERTAIN'),{code:'EMAIL_UNCERTAIN'});
 const report=render(snapshot,date);
 await db.query("INSERT INTO diva_reliability.email_delivery(report_date,message_id,status) VALUES($1,$2,'sending')",[date,messageId(date)]);
 try{
  const r=await api(base,'messages/send',{}, {raw:mime(report)});
  check(typeof r.id==='string','EMAIL_ACK');
  const verified=await findSent(date,api);
  check(verified===r.id,'EMAIL_READBACK');
  await db.query("UPDATE diva_reliability.email_delivery SET status='sent',verified_at=now(),gmail_id=$2 WHERE report_date=$1",[date,r.id]);return 'sent';
 }catch(e){await db.query("UPDATE diva_reliability.email_delivery SET status='uncertain',last_error_code='EMAIL_UNCERTAIN' WHERE report_date=$1",[date]);throw e}
}
module.exports={render,mime,findSent,deliver,subject,messageId};
