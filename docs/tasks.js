/* Assessment validation and scoring. Keys stay in admin-only task documents. */
(function(g){'use strict';
const fail=m=>{throw Error(m)}, str=(v,n)=>{v=String(v??'').trim();if(!v||v.length>n)fail('تحقق من النص وطوله');return v};
const score=(v,max)=>{if(typeof v!=='number'||!Number.isFinite(v)||v<0||v>max||Math.round(v*100)!==v*100&&Math.abs(Math.round(v*100)-v*100)>1e-7)fail('درجة غير صالحة');return v};
const round=v=>Math.round(v*100)/100;
function task(b){
 if(!['exam','homework'].includes(b.kind))fail('حدد النوع');
 const opens=Number(b.opens),closes=Number(b.closes);
 if(!Number.isSafeInteger(opens)||!Number.isSafeInteger(closes)||closes<=opens||closes<=Date.now())fail('حدد فترة صحيحة في المستقبل');
 const title=str(b.title,150),instructions=str(b.instructions,5000);
 const raw=b.kind==='homework'?[{kind:'written',prompt:instructions,max:Number(b.max),rubric:b.rubric}]:b.questions;
 if(!Array.isArray(raw)||!raw.length||raw.length>30)fail('من سؤال واحد إلى 30 سؤالاً');
 const questions=raw.map((q,i)=>{
   if(!['mcq','written'].includes(q.kind))fail('نوع السؤال غير صحيح');
   const max=score(Number(q.max),1000);if(!max)fail('درجة السؤال يجب أن تكون أكبر من صفر');
   const r={id:String(i+1),kind:q.kind,prompt:str(q.prompt,2000),max};
   if(q.kind==='mcq'){
     if(!Array.isArray(q.options)||q.options.length<2||q.options.length>6)fail('من خيارين إلى ستة');
     r.options=q.options.map(x=>str(x,500));r.correct=Number(q.correct);
     if(!Number.isInteger(r.correct)||r.correct<0||r.correct>=r.options.length)fail('حدد الخيار الصحيح');
   }
   r.rubric=String(q.rubric||'').trim();if(r.rubric.length>3000)fail('سلم التصحيح طويل');
   return r;
 });
 return {kind:b.kind,title,instructions,opens,closes,max:round(questions.reduce((n,q)=>n+q.max,0)),questions};
}
function publicTask(t){return {kind:t.kind,title:t.title,instructions:t.instructions,opens:t.opens,closes:t.closes,max:t.max,questions:t.questions.map(({id,kind,prompt,max,options})=>({id,kind,prompt,max,...(kind==='mcq'?{options}:{} )}))}}
function answers(t,b){const raw=b.answers||{};const result={};for(const q of t.questions){
 const v=raw[q.id];
 if(q.kind==='mcq'){if(v===''||v===undefined||v===null){result[q.id]=null;continue}if(!Number.isInteger(v)||v<0||v>=q.options.length)fail('خيار غير صحيح');result[q.id]=v}
 else {const s=String(v??'').trim();if(s.length>4000)fail('الإجابة طويلة');result[q.id]=s}
 }const photos=b.photos||[];
 if(!Array.isArray(photos)||photos.length>2||photos.some(s=>typeof s!=='string'||s.length>245000||!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(s)))fail('صورتان JPEG مضغوطتان فقط');
 if(t.kind==='homework'&&!photos.length)fail('أرفق صورة الحل');
 if(t.kind==='exam'&&!photos.length&&!Object.values(result).some(v=>v!==null&&v!==''))fail('أجب عن سؤال واحد على الأقل أو أرفق صورة الحل');
 if(JSON.stringify(result).length>16000)fail('الإجابات طويلة');return {answers:JSON.stringify(result),photos}
}
function assess(t,sub,manual={},comment=''){const a=JSON.parse(sub.answers),items=t.questions.map(q=>{
 const v=a[q.id];const mark=q.kind==='mcq'?(v===q.correct?q.max:0):score(Number(manual[q.id]),q.max);
 return {id:q.id,prompt:q.prompt,kind:q.kind,answer:q.kind==='mcq'?(q.options[v]??'لم يجب'):(v||'لم يكتب إجابة'),...(q.kind==='mcq'?{correct:q.options[q.correct]}:{}),rubric:q.rubric||'',score:mark,max:q.max}
 });comment=String(comment||'').trim();if(comment.length>4000)fail('الملاحظات طويلة');return {items,score:round(items.reduce((n,x)=>n+x.score,0)),max:t.max,comment};}
// Shared student/parent task reminders: stable event IDs, never infer absence from a failed read.
function noticeCandidates(grants,now){
 const cutoff=now-30*86400000;
 return (Array.isArray(grants)?grants:[]).filter(t=>t&&typeof t.id==='string'&&['exam','homework'].includes(t.kind)&&Number.isFinite(t.opens)&&Number.isFinite(t.closes)&&t.closes>t.opens&&t.opens<=now&&t.closes>=cutoff).sort((a,b)=>b.closes-a.closes);
}
function taskNotices(grants,submissions,now){
 const out=[];
 for(const t of noticeCandidates(grants,now)){
  // undefined means verification did not complete; null means verified not submitted.
  if(!Object.prototype.hasOwnProperty.call(submissions,t.id)||submissions[t.id]===undefined)continue;
  const sub=submissions[t.id],home=t.kind==='homework',name=String(t.title||'').slice(0,150);
  const event=(suffix,title,body,created)=>out.push({id:'task:'+t.id+':'+suffix,title,body,created,kind:t.kind==='homework'?'homework':'exam'});
  if(sub){if(typeof sub.created==='string'&&Number.isFinite(Date.parse(sub.created)))event('submitted',home?'تم تسليم الواجب':'تم تسليم الامتحان',name,sub.created);continue;}
  if(now>t.closes)event('missed',home?'واجب غير مسلّم':'امتحان بلا تسليم',name+' — انتهى موعد التسليم دون تسجيل تسليم.',new Date(t.closes).toISOString());
  else if(now>=Math.max(t.opens,t.closes-86400000))event('due',home?'تذكير بتسليم الواجب':'تذكير بأداء الامتحان',name+' — لم يُسجّل التسليم بعد؛ الموعد النهائي: '+new Date(t.closes).toLocaleString('ar-IQ',{timeZone:'Asia/Baghdad'}),new Date(Math.max(t.opens,t.closes-86400000)).toISOString());
 }
 return out.sort((a,b)=>b.created.localeCompare(a.created));
}
async function photo(file){
 if(!file||file.size>12000000||!/^image\/(jpeg|png|webp)$/.test(file.type))fail('اختر صورة JPEG أو PNG أو WebP لا تتجاوز 12 MB');
 const image=await createImageBitmap(file);try{
 for(const side of [1600,1300,1000]){const scale=Math.min(1,side/Math.max(image.width,image.height));const c=document.createElement('canvas');c.width=Math.max(1,Math.round(image.width*scale));c.height=Math.max(1,Math.round(image.height*scale));let x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(image,0,0,c.width,c.height);for(const quality of [.83,.73,.63]){const s=c.toDataURL('image/jpeg',quality);if(s.length<=245000)return s}}
 fail('الصورة معقدة جداً؛ قصّ مساحة الحل وصوّرها بوضوح');
 }finally{image.close()}
}
const api={task,publicTask,answers,assess,photo,noticeCandidates,taskNotices};if(typeof module!=='undefined'&&module.exports)module.exports=api;else g.OmarTasks=api;
})(globalThis);
