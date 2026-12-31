/* Local-only speech input and deterministic, reviewable Iraqi Arabic commands. */
(function(g){
'use strict';
const normal=s=>String(s??'').normalize('NFKC').replace(/[\u064B-\u065F\u0670ـ]/g,'').replace(/[أإآٱ]/g,'ا').replace(/ى/g,'ي').replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632)).replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-1776)).replace(/[،٬]/g,' ').replace(/\s+/g,' ').trim();
const dict={صفر:0,واحد:1,واحدة:1,اثنين:2,اثنان:2,ثلاثة:3,ثلاث:3,ثلاثه:3,اربعة:4,اربع:4,اربعه:4,خمسة:5,خمس:5,خمسه:5,ستة:6,ست:6,سته:6,سبعة:7,سبع:7,سبعه:7,ثمانية:8,ثمان:8,ثمانيه:8,تسعة:9,تسع:9,تسعه:9,عشرة:10,عشر:10,احدعشر:11,احدعش:11,اثناعشر:12,اثنعش:12,ثلثعش:13,ثلطعش:13,اربعتعش:14,خمستعش:15,ستعش:16,سبعتعش:17,ثمنتعش:18,ثمانتعش:18,تسعتعش:19,عشرين:20,عشرون:20,ثلاثين:30,ثلاثون:30,اربعين:40,اربعون:40,خمسين:50,خمسون:50,ستين:60,ستون:60,سبعين:70,سبعون:70,ثمانين:80,ثمانون:80,تسعين:90,تسعون:90,مئة:100,مائة:100,مية:100,ميه:100,مئتين:200,مائتين:200,ميتين:200,ثلاثمئة:300,ثلاثمية:300,اربعمئة:400,اربعمية:400,خمسمئة:500,خمسمية:500,ستمئة:600,ستمية:600,سبعمئة:700,سبعمية:700,ثمانمئة:800,ثمانمية:800,تسعمئة:900,تسعمية:900,نص:0.5,نصف:0.5,ربع:0.25};
function amount(raw){
 let t=normal(raw).replace(/\s*(دينار(?:ا|ات)?|د\.ع)\s*$/,'').replace(/(\d)[,\s](?=\d{3}(?:\D|$))/g,'$1').trim();
 if(/^\d+(?:[.٫]\d+)?$/.test(t))return Number(t.replace('٫','.'));
 t=t.replace(/(احد|اثنا|اثني|ثلاثة|اربعة|خمسة|ستة|سبعة|ثمانية|تسعة) عشر/g,(_,x)=>({احد:'11',اثنا:'12',اثني:'12',ثلاثة:'13',اربعة:'14',خمسة:'15',ستة:'16',سبعة:'17',ثمانية:'18',تسعة:'19'}[x]));
 let total=0,part=0,seen=false,segment=false,scale=Infinity;
 for(let word of t.split(' ')){
  if(!word||word==='و')continue;
  if(word[0]==='و'&&word.length>1&&word!=='واحد'&&word!=='واحدة')word=word.slice(1);
  if(word==='الف'||word==='الاف'||word==='مليون'){const n=word==='مليون'?1e6:1000;if(n>=scale)return null;total+=(segment?part:1)*n;part=0;segment=false;scale=n;seen=true;continue}
  if(word==='الفين'){if(2000>=scale)return null;total+=2000;scale=1000;seen=true;continue}
  if(word==='مليونين'){if(1e6>=scale)return null;total+=2e6;scale=1e6;seen=true;continue}
  const v=/^\d+(?:[.٫]\d+)?$/.test(word)?Number(word.replace('٫','.')):dict[word];
  if(v===undefined)return null;part+=v;seen=true;segment=true;
 }
 const value=total+part;return seen&&Number.isFinite(value)&&value>=0&&value<=1e9?value:null;
}
const navigation={الطلاب:'students',الطالب:'students',المجموعات:'groups',المجاميع:'groups',الدرجات:'grades',الامتحانات:'grades',الحسابات:'finance',الاقساط:'finance',الغيابات:'absence',الغياب:'absence',الحضور:'absence',المواعيد:'events',الجدول:'events',التقارير:'reports',الملاحظات:'notes',الرئيسية:'home',الاعدادات:'settings'};
const escapeRe=s=>s.replace(/[.*+?^$(){}|[\]\\]/g,'\\$&');
function findStudent(t,students){
 const active=students.filter(s=>!s.archived),matches=active.filter(s=>{const name=normal(s.name),code=normal(s.code).toUpperCase();return new RegExp('(?:^| )'+escapeRe(name)+'(?: |$)').test(t)||code&&new RegExp('(?:^| )'+escapeRe(code)+'(?: |$)','i').test(t)});
 const maximal=matches.filter(s=>!matches.some(x=>x!==s&&normal(x.name).length>normal(s.name).length&&normal(x.name).includes(normal(s.name))));
 return maximal.length===1?maximal[0]:null;
}
function relativeDate(t,today){const m=t.match(/\b(\d{4}-\d{2}-\d{2})\b/);if(m)return m[1];const dt=new Date(today+'T12:00:00Z');if(/(?:امس|البارحة)/.test(t))dt.setUTCDate(dt.getUTCDate()-1);else if(/(?:غدا|باجر|بكره|بكرة)/.test(t))dt.setUTCDate(dt.getUTCDate()+1);return dt.toISOString().slice(0,10)}
function command(raw,students,today){
 const t=normal(raw).replace(/[.!؟?]+$/,'');if(!t||t.length>300)return {kind:'unknown'};
 const n=t.replace(/^(?:افتح|روح(?: الي| الى)?|انتقل(?: الي| الى)?|اعرض|اظهر)\s+/,'');
 if(navigation[n])return {kind:'navigation',target:navigation[n]};
 let kind=/غياب|غايب|غائب|غاب/.test(t)?'absence':/(?:درجة|درجه|حصل على)/.test(t)?'grade':/(?:دفعة|دفعه|دفع|قسط|تسديد|سدد)/.test(t)?'payment':/(?:موعد|ذكرني|تذكير|محاضرة|امتحان).*(?:الساعة|ساعه|غدا|باجر|اليوم|\d{4}-\d{2}-\d{2})/.test(t)?'event':'unknown';
 if(kind==='unknown')return {kind};
 if(kind==='event'){
  const day=relativeDate(t,today),clock=t.match(/(?:الساعة|الساعه|ساعة|ساعه)\s+([^\s]+)(?::(\d{1,2}))?(?:\s+(صباحا|صباح|مساء|مساءا|ليلا|بالليل|عصرا))?/);
  let hh=null,mm=0;if(clock){const parts=clock[1].split(':');hh=amount(parts[0]);mm=Number(parts[1]||clock[2]||0);if(hh!==null&&/(مساء|ليلا|بالليل|عصرا)/.test(clock[3]||'')&&hh<12)hh+=12;if(hh===12&&/صباح/.test(clock[3]||''))hh=0}
  const start=Number.isInteger(hh)&&hh>=0&&hh<=23&&Number.isInteger(mm)&&mm>=0&&mm<60?day+'T'+String(hh).padStart(2,'0')+':'+String(mm).padStart(2,'0'):'';
  const title=t.replace(/^(?:(?:سجل|اضف|ضيف) )?(?:موعد|تذكير|ذكرني)\s*/,'').replace(/(?:غدا|باجر|بكره|بكرة|اليوم|\d{4}-\d{2}-\d{2}).*$/,'').replace(/(?:الساعة|الساعه|ساعة|ساعه).*$/,'').trim();
  return {kind,title,start};
 }
 const student=findStudent(t,students);let value=null;
 if(kind==='payment'||kind==='grade'){
  let tail=t;if(student){const nm=normal(student.name),cd=normal(student.code);const label=t.includes(nm)?nm:cd;const i=t.indexOf(label);tail=t.slice(i+label.length).trim();}
  else tail=t;
  tail=tail.replace(/^(?:مبلغ|قيمه|قيمة|قدره|حصل على|درجة|درجه|دفع|دفعة|دفعه|قسط|هو)\s+/,'').replace(/\s+(?:اليوم|امس|البارحة|غدا|باجر|\d{4}-\d{2}-\d{2})$/,'').trim();
  if(student)value=amount(tail);
 }
 return {kind,studentId:student?.id||'',value,day:relativeDate(t,today)};
}
async function nativeSpeech(lang,cfg){
 if(!cfg?.entry||cfg.entry!=='admin'||typeof window==='undefined'||window.parent===window)return {ok:false};
 return new Promise(resolve=>{const c=new MessageChannel();let settled=false;const done=x=>{if(settled)return;settled=true;clearTimeout(timer);c.port1.close();resolve(x||{ok:false})};
 const timer=setTimeout(()=>done({ok:false,error:'انتهت مهلة التسجيل، جرّب مرة أخرى أو اكتب الأمر.'}),45000);
 c.port1.onmessage=e=>done(e.data);
 try{window.parent.postMessage({type:'omar-management-native-voice',nonce:cfg.nonce,lang},'*',[c.port2])}catch(_){done({ok:false})}
 });
}
// Use only verified on-device APIs; never fall back to the cloud engine.
const voiceLanguages=['ar-IQ','ar-SA','ar-EG','ar-AE','ar-JO','ar-LB','ar'];
const statusText={
 available:'الحزمة مثبتة وجاهزة للتحدث دون إرسال الصوت إلى الإنترنت.',
 downloadable:'الحزمة متاحة للتنزيل. اضغط تنزيل حزمة اللغة المحلية.',
 downloading:'تم طلب التنزيل أو أن الحزمة قيد التنزيل. انتظر ثم اضغط فحص الحزمة.',
 unavailable:'هذه اللغة غير متاحة للتعرف المحلي على هذا الجهاز. اختر لغة عربية أخرى وافحصها.',
 unsupported:'هذا الجهاز أو المتصفح لا يدعم تنزيل حزم التعرف المحلي. جرّب تحديث التطبيق أو المتصفح أو اكتب الأمر.',
 unknown:'تعذر التحقق من الحزمة. يمكنك محاولة التحدث بالمحرك المحلي أو تنزيلها إذا كان النظام يدعم ذلك.',
 error:'تعذر فحص الحزمة المحلية. تأكد من اتصال الإنترنت ثم أعد المحاولة.'
};
const packResult=(status,extra={})=>({status,ok:status==='available',downloadable:status==='downloadable'||status==='downloading',message:statusText[status]||statusText.error,...extra});
const platformNative=()=>typeof g.OmarEduNative?.voiceLocal==='function';
let nativePending=null,nativeSeq=0;
function nativeRequest(action,lang){
 return new Promise(resolve=>{
  if(nativePending)return resolve(packResult('error',{error:'عملية صوتية أخرى قيد التنفيذ؛ انتظر قليلاً.'}));
  const id='eduvoice-'+Date.now()+'-'+(++nativeSeq);
  const timer=setTimeout(()=>{if(nativePending?.id!==id)return;nativePending=null;try{g.OmarEduNative.cancelVoice?.()}catch(_){};resolve(packResult('error',{error:'انتهت مهلة العملية. افحص الحزمة مجدداً.'}))},action==='install'?90000:action==='speak'?45000:20000);
  nativePending={id,resolve,timer};
  try{g.OmarEduNative.voiceLocal(id,action,lang)}catch(_){clearTimeout(timer);nativePending=null;resolve(packResult('error'))}
 });
}
function nativeReply(id,result){if(nativePending?.id!==id)return;const p=nativePending;nativePending=null;clearTimeout(p.timer);const status=result?.status||'error';p.resolve(packResult(status,{...result,error:result?.error||((status!=='available'&&!result?.text)?statusText[status]:undefined)}))}
function browserRecognizer(){const R=g.SpeechRecognition||g.webkitSpeechRecognition;if(!R||typeof R.available!=='function')return null;try{if(!('processLocally' in new R()))return null}catch(_){return null}return R}
async function packStatus(lang){
 if(!voiceLanguages.includes(lang))return packResult('unavailable');
 if(platformNative())return nativeRequest('check',lang);
 const R=browserRecognizer();if(!R)return packResult('unsupported');
 try{const s=await R.available({langs:[lang],processLocally:true});return packResult(Object.hasOwn(statusText,s)?s:'unknown')}catch(_){return packResult('error')}
}
async function installLocal(lang){
 if(!voiceLanguages.includes(lang))return packResult('unavailable');
 if(platformNative())return nativeRequest('install',lang);
 const R=browserRecognizer();if(!R)return packResult('unsupported');
 if(typeof R.install!=='function')return packResult('unsupported');
 // Invoke install immediately from the user's click, preserving transient activation.
 // Recheck after installation, so success is never inferred solely from install's return value.
 try{const installed=await R.install({langs:[lang],processLocally:true});const state=await packStatus(lang);
  if(state.status==='available'||state.status==='downloading'||state.status==='unavailable')return state;
  return installed?packResult('downloading'):packResult(state.status==='downloadable'?'downloadable':state.status)
 }catch(_){const state=await packStatus(lang);return state.status==='available'||state.status==='unavailable'||state.status==='downloading'?state:packResult('error',{message:'لم يكتمل التنزيل. افحص الحزمة أو اختر لغة عربية أخرى.'})}
}
async function speakToText(lang,cfg){
 if(!voiceLanguages.includes(lang))return {ok:false,error:statusText.unavailable};
 if(platformNative())return nativeRequest('speak',lang);
 // Retain the original trusted Lab native bridge if an older host provides it.
 if(cfg?.entry==='admin'&&typeof window!=='undefined'&&window.parent!==window){
  try{if(typeof window.parent.OmarLabNative?.startManagementVoice==='function')return await nativeSpeech(lang,cfg)}catch(_){}
 }
 const R=browserRecognizer();if(!R)return {ok:false,error:statusText.unsupported,status:'unsupported'};
 let r;try{const state=await packStatus(lang);if(!state.ok)return {...state,error:state.message};r=new R();r.processLocally=true;r.lang=lang;r.continuous=false;r.interimResults=false;r.maxAlternatives=1;
 }catch(_){return {ok:false,error:statusText.error}}
 return new Promise(resolve=>{let finished=false;const done=x=>{if(finished)return;finished=true;clearTimeout(timer);try{r.abort()}catch(_){}resolve(x)};
 const timer=setTimeout(()=>done({ok:false,error:'انتهت مهلة الاستماع.'}),25000);
 r.onresult=e=>done({ok:true,text:String(e.results?.[0]?.[0]?.transcript||'').slice(0,300)});
 r.onerror=e=>done({ok:false,error:e.error==='not-allowed'?'لم يُسمح باستخدام الميكروفون.':e.error==='language-not-supported'||e.error==='service-not-allowed'?'حزمة اللغة غير جاهزة؛ اضغط تنزيل الحزمة أو اختر لغة أخرى.':'تعذّر التعرّف المحلي؛ جرّب كتابة الأمر.'});
 r.onend=()=>done({ok:false,error:'لم يتم التقاط كلام واضح.'});try{r.start()}catch(_){done({ok:false,error:'تعذّر تشغيل التعرّف المحلي.'})}
 });
}
const api={normal,amount,command,speakToText,installLocal,packStatus,voiceLanguages,_nativeReply:nativeReply};if(typeof module!=='undefined'&&module.exports)module.exports=api;else g.OmarVoice=api;
})(typeof globalThis!=='undefined'?globalThis:this);
