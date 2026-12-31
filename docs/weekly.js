/* Baghdad weekly draft scheduler, no external service. Never sends reports. */
(function(g){
'use strict';
function week(now=new Date()){
 const p=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Baghdad',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'}).formatToParts(now).filter(x=>x.type!=='literal').map(x=>[x.type,x.value]));
 const date=new Date(Date.UTC(+p.year,+p.month-1,+p.day));const dow=date.getUTCDay();
 let days=(dow+7-4)%7;if(dow===4&&+p.hour<20)days=7;
 date.setUTCDate(date.getUTCDate()-days);const end=date.toISOString().slice(0,10);date.setUTCDate(date.getUTCDate()-6);
 return {week_start:date.toISOString().slice(0,10),week_end:end};
}
async function prepare(api,now=new Date()){
 const range=week(now),[students,reports]=await Promise.all([api('students'),api('reports')]),ids=students.filter(x=>!x.archived).map(x=>x.id);
 const same=r=>r.week_start===range.week_start&&r.week_end===range.week_end;
 if(ids.some(id=>!reports.some(r=>r.student_id===id&&same(r)))){
  try{await api('reports/generate',range)}catch(e){if(!/CONFLICT|تعارض|تغيرت البيانات/.test(e.message))throw e;}
  return {range,count:(await api('reports')).filter(r=>same(r)&&r.status==='draft').length};
 }
 return {range,count:reports.filter(r=>same(r)&&r.status==='draft').length};
}
const api={week,prepare};if(typeof module!=='undefined'&&module.exports)module.exports=api;else g.OmarWeekly=api;
})(globalThis);
