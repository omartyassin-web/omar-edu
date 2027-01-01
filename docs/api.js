/* Firebase Spark path: deploy only after strict Firestore rules are reviewed and installed. */
(function(global){
'use strict';
const cfg=global.OMAR_MANAGEMENT_FIREBASE;
if(!cfg?.enabled)return;
if(!/^[a-z][a-z0-9-]{4,29}$/.test(cfg.projectId)||!cfg.apiKey){global.omarCloudApi=async()=>{throw Error('لم يُربط مشروع Firebase المستقل بعد')};return;}
const core=global.OmarManagementCore, root='projects/'+cfg.projectId+'/databases/(default)/documents',base='https://firestore.googleapis.com/v1/'+root,authBase='https://identitytoolkit.googleapis.com/v1/accounts:',key='?key='+encodeURIComponent(cfg.apiKey);
let auth=null,role='',snapshot=null,revision=null,access=null,labAttempt=false,remembered=false,restoreAttempt=false,refreshJob=null,epoch=0;
const REMEMBER_KEY='omar_edu_session_v1:'+cfg.projectId+':'+(cfg.entry||'staff-parent'), MIGRATED_KEY=REMEMBER_KEY+':migrated';
const err=m=>{throw Error(m)},enc=encodeURIComponent,now=()=>new Date().toISOString(),normalize=v=>String(v??'').trim().toUpperCase().replaceAll('-',''),parentEmail=v=>'parent.'+normalize(v).toLowerCase()+'@omar-edu.invalid';
function val(v){if(typeof v==='string')return {stringValue:v};if(typeof v==='boolean')return {booleanValue:v};if(typeof v==='number')return Number.isSafeInteger(v)?{integerValue:String(v)}:{doubleValue:v};if(v==null)return {nullValue:null};if(Array.isArray(v))return {arrayValue:{values:v.map(val)}};return {mapValue:{fields:fields(v)}}}
function fields(o){return Object.fromEntries(Object.entries(o).map(([k,v])=>[k,val(v)]))}
function unval(v){if('stringValue'in v)return v.stringValue;if('booleanValue'in v)return v.booleanValue;if('integerValue'in v)return Number(v.integerValue);if('doubleValue'in v)return v.doubleValue;if('arrayValue'in v)return (v.arrayValue.values||[]).map(unval);if('mapValue'in v)return unfields(v.mapValue.fields||{});if('timestampValue'in v)return v.timestampValue;return null}
function unfields(x){return Object.fromEntries(Object.entries(x).map(([k,v])=>[k,unval(v)]))}
function fromDoc(d){return d?{id:d.name.split('/').pop(),updated:d.updateTime,...unfields(d.fields||{})}:null}
async function jsonFetch(url,opts){
 let r;try{r=await fetch(url,opts)}catch(_){throw Error('تعذر الاتصال بخدمة Firebase؛ تحقق من اتصال الإنترنت (NETWORK_ERROR)')}
 let b;try{b=await r.json()}catch{b={}}
 if(!r.ok){
  const f=b.error||{},tag=[f.message,f.status,...(Array.isArray(f.details)?f.details.map(x=>x?.reason):[]),...(Array.isArray(f.errors)?f.errors.map(x=>x?.reason):[])].filter(Boolean).join(' ').toUpperCase();
  const matches=(...codes)=>codes.some(c=>tag.includes(c));
  let code='',message='';
  if(matches('API_KEY_INVALID','API KEY NOT VALID','INVALID_API_KEY')){code='API_KEY_INVALID';message='مفتاح ربط Firebase غير صحيح؛ يلزم مراجعة إعدادات المشروع'}
  else if(matches('API_KEY_SERVICE_BLOCKED','API_KEY_HTTP_REFERRER_BLOCKED','API_KEY_ANDROID_APP_BLOCKED','API_KEY_IOS_APP_BLOCKED','SERVICE_DISABLED')){code='API_RESTRICTED';message='خدمة Firebase أو مفتاح الربط غير متاح لهذا الموقع؛ راجع إعدادات المشروع'}
  else if(matches('EMAIL_EXISTS','EMAIL_ALREADY_EXISTS')){code='EMAIL_EXISTS';message='كود ولي الأمر مسجل مسبقاً في Firebase'}
  else if(matches('WEAK_PASSWORD','PASSWORD_DOES_NOT_MEET_REQUIREMENTS','PASSWORD_POLICY')){code='WEAK_PASSWORD';message='كلمة المرور لا تحقق شروط القوة في Firebase؛ اختر كلمة أطول مع حروف وأرقام ورموز'}
  else if(matches('INVALID_LOGIN_CREDENTIALS','INVALID_PASSWORD','EMAIL_NOT_FOUND','INVALID_EMAIL','MISSING_PASSWORD','INVALID_CREDENTIAL')){code='INVALID_LOGIN_CREDENTIALS';message='البريد أو كلمة المرور غير صحيحة؛ تأكد من حسابك في Authentication للمشروع الجديد'}
  else if(matches('USER_DISABLED')){code='USER_DISABLED';message='هذا الحساب معطل في Firebase'}
  else if(matches('OPERATION_NOT_ALLOWED','PASSWORD_LOGIN_DISABLED','ADMIN_ONLY_OPERATION')){code='AUTH_DISABLED';message='طريقة تسجيل الدخول غير مفعلة أو غير مسموحة في إعدادات Authentication'}
  else if(matches('CONFIGURATION_NOT_FOUND','PROJECT_NOT_FOUND')){code='PROJECT_CONFIG';message='إعدادات مشروع Firebase أو خدمة Authentication غير مكتملة'}
  else if(matches('TOO_MANY_ATTEMPTS_TRY_LATER','TOO_MANY_REQUESTS')||r.status===429){code='RATE_LIMIT';message='بلغت حد المحاولات أو الخدمة المجانية؛ حاول لاحقاً'}
  else if(matches('CREDENTIAL_TOO_OLD_LOGIN_AGAIN','TOKEN_EXPIRED','INVALID_REFRESH_TOKEN','INVALID_ID_TOKEN')||r.status===401){code='SESSION_EXPIRED';message='انتهت جلسة الدخول؛ سجل دخولك مجدداً'}
  else if(r.status===403){code='PERMISSION_DENIED';message='لا توجد صلاحية للوصول؛ تحقق من قواعد Firestore وربط الحساب'}
  else if(r.status===404){code='NOT_FOUND';message='المورد المطلوب غير موجود'}
  else if(r.status===409||r.status===412){code='CONFLICT';message='تغيرت البيانات أو تعارضت العملية؛ حدّث الصفحة وحاول مرة أخرى'}
  else{const raw=typeof f.message==='string'?f.message.match(/^([A-Z][A-Z0-9_]{2,63})(?=$|\s|:)/)?.[1]:null;const safe=typeof f.status==='string'&&/^[A-Z][A-Z0-9_]{2,63}$/.test(f.status)?f.status:null;code=raw||safe||'HTTP_'+r.status;message=url.includes('identitytoolkit.googleapis.com')?'تعذّر إتمام تسجيل الحساب في Firebase Authentication':url.includes('firestore.googleapis.com')?'تعذّر إتمام العملية في قاعدة Firestore':'تعذّر إتمام الطلب السحابي'}
  const e=Error(message+' ('+code+')');e.status=r.status;e.firebaseStatus=code;throw e;
 }
 return b;
}
async function signIn(email,password){const r=await jsonFetch(authBase+'signInWithPassword'+key,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password,returnSecureToken:true})});return {uid:r.localId,tok:r.idToken,rt:r.refreshToken,exp:Date.now()+Number(r.expiresIn)*1000}}
async function anonymous(){const r=await jsonFetch(authBase+'signUp'+key,{method:'POST',headers:{'Content-Type':'application/json'},body:'{"returnSecureToken":true}'});return {uid:r.localId,tok:r.idToken,rt:r.refreshToken,exp:Date.now()+Number(r.expiresIn)*1000}}
function validSaved(x){return !!(x&&typeof x.uid==='string'&&x.uid.length>0&&x.uid.length<200&&typeof x.email==='string'&&x.email.length<320&&typeof x.rt==='string'&&x.rt.length>0&&x.rt.length<=16384)}
async function savedSession(action,value){
 if(cfg.entry==='student'&&cfg.bridgeNonce){
  return new Promise(resolve=>{
   const channel=new MessageChannel(),timer=setTimeout(()=>done({ok:false}),5000);let settled=false;
   function done(result){if(settled)return;settled=true;clearTimeout(timer);channel.port1.close();resolve(result||{ok:false});}
   channel.port1.onmessage=e=>done(e.data);
   try{window.parent.postMessage({type:'omar-edu-student-session',nonce:cfg.bridgeNonce,action,value},'*',[channel.port2]);}catch(_){done({ok:false});}
  });
 }
 try{
  if(action==='read'){const fallback=['admin','parent'].includes(cfg.entry)&&!localStorage.getItem(MIGRATED_KEY)?localStorage.getItem('omar_edu_session_v1:'+cfg.projectId+':staff-parent'):null;const x=JSON.parse(localStorage.getItem(REMEMBER_KEY)||fallback||'null');return {ok:true,value:validSaved(x)?x:null}}
  if(action==='write'&&validSaved(value)){localStorage.setItem(REMEMBER_KEY,JSON.stringify(value));localStorage.setItem(MIGRATED_KEY,'1');return {ok:true}}
  if(action==='clear'){localStorage.removeItem(REMEMBER_KEY);localStorage.setItem(MIGRATED_KEY,'1');return {ok:true}}
 }catch(_){}return {ok:false};
}
async function rememberAuth(){if(!auth||!validSaved(auth)||!['admin','parent','student'].includes(role))return false;
 const r=await savedSession('write',{uid:auth.uid,email:auth.email,rt:auth.rt});return !!r.ok}
function clearAuth(){noticeCache.clear();epoch++;auth=null;role='';snapshot=revision=access=null;refreshJob=null;remembered=false;}
async function fresh(){
 if(!auth)err('سجل الدخول');if(auth.exp>Date.now()+60000)return auth.tok;if(!auth.rt)err('انتهت الجلسة');
 if(refreshJob)return refreshJob;const original=auth,version=epoch;
 const job=(async()=>{try{
  const r=await jsonFetch('https://securetoken.googleapis.com/v1/token'+key,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:'grant_type=refresh_token&refresh_token='+enc(original.rt)});
  if(epoch!==version||!auth||r.user_id!==original.uid)err('الجلسة غير مطابقة');
  auth={...original,tok:r.id_token,rt:r.refresh_token||original.rt,exp:Date.now()+Number(r.expires_in)*1000};
  if(remembered)await rememberAuth();return auth.tok;
 }catch(e){if(epoch===version&&[400,401,403].includes(e.status)){if(remembered)await savedSession('clear');clearAuth();}throw e}})();
 refreshJob=job;try{return await job}finally{if(refreshJob===job)refreshJob=null}
}
async function restoreRemembered(){
 if(restoreAttempt)return false;restoreAttempt=true;
 const s=await savedSession('read');if(!s.ok||!validSaved(s.value))return false;
 auth={...s.value,tok:'',exp:0};remembered=true;
 try{const who=await identity();if(cfg.entry?who.role!==cfg.entry:!['admin','parent'].includes(who.role)){await savedSession('clear');clearAuth();return false}
  remembered=await rememberAuth();return true;
 }catch(e){if([400,401,403].includes(e.status)||/الحساب غير مرتبط/.test(e.message)){await savedSession('clear');clearAuth();return false}
  clearAuth();throw Error('تعذّر استعادة الدخول المحفوظ؛ تحقق من الاتصال وأعد فتح البوابة.');}
}

async function rest(url,method='GET',body){return jsonFetch(url,{method,headers:{Authorization:'Bearer '+await fresh(),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})})}
async function get(col,id,hide403=false){try{return fromDoc(await rest(base+'/'+col+'/'+enc(id)))}catch(e){if(e.status===404||(hide403&&e.status===403))return null;throw e}}
async function list(col){let pageToken='',out=[];do{const r=await rest(base+'/'+col+'?pageSize=300'+(pageToken?'&pageToken='+enc(pageToken):''));out.push(...(r.documents||[]).map(fromDoc));pageToken=r.nextPageToken||'';if(out.length>5000)err('البيانات كبيرة؛ يلزم توسيع طبقة الأرشفة')}while(pageToken);return out}
const write=(col,id,data,pre)=>({update:{name:root+'/'+col+'/'+id,fields:fields(data)},...(pre?{currentDocument:pre}:{})});
const remove=(col,id)=>({delete:root+'/'+col+'/'+id});
async function commit(writes){if(writes.length>450)err('قسّم العملية إلى دفعات أصغر');const body={writes};if(new TextEncoder().encode(JSON.stringify(body)).length>8000000)err('العملية كبيرة جداً');return rest(base+':commit','POST',body)}
const PRIVATE='eduPrivateV1',ACCESS='eduAccessV1',STUDENT='eduStudentV1',INVITES='eduInvitesV1',BINDINGS='eduBindingsV1';
async function loadState(){const rev=await get(PRIVATE,'revision');if(snapshot&&revision?.updated===rev?.updated)return snapshot;for(let tries=0;tries<3;tries++){const before=await get(PRIVATE,'revision'),docs=await list(PRIVATE),after=await get(PRIVATE,'revision');if(before?.updated!==after?.updated)continue;const payloads=Object.fromEntries(docs.filter(d=>d.id!=='revision'&&typeof d.payload==='string').map(d=>[d.id,d.payload]));snapshot=core.unshard(payloads);revision=after;return snapshot}err('تغيرت البيانات أثناء التحميل؛ حاول مجدداً')}
function payload(value){const text=JSON.stringify(value);if(new TextEncoder().encode(text).length>600000)err('هذا السجل بلغ حد حجم النسخة؛ أرشف البيانات قبل المتابعة');return {payload:text}}
async function saveState(old,result,extra=[]){const before=core.shards(old),next=core.shards(result.state),writes=[];for(const [id,s] of Object.entries(next)){if(before[id]===s)continue;if(new TextEncoder().encode(s).length>600000)err('بلغ أحد أقسام الأرشيف الحد التجريبي');writes.push(write(PRIVATE,id,{payload:s}))}for(const id of Object.keys(before))if(!(id in next))writes.push(remove(PRIVATE,id));for(const sid of new Set(result.affected))writes.push(write(STUDENT,sid,{...payload(core.profile(result.state,sid)),archived:!!result.state.students.find(x=>x.id===sid)?.archived}));writes.push(write(PRIVATE,'revision',{nonce:crypto.randomUUID()},revision?{updateTime:revision.updated}:{exists:false}));try{await commit([...writes,...extra])}catch(e){snapshot=revision=null;throw e}snapshot=revision=null;return {ok:true,id:result.id}}
async function identity(){
 if(!auth)err('سجل الدخول');
 // The existing password-authenticated administrator is authorized by Rules,
 // including before an optional managementControlV1/owner or revision document exists.
 if(auth.email){
   let permitted=false;
   try{await get(PRIVATE,'revision');permitted=true}catch(e){if(e.status!==403)throw e}
   if(permitted){role='admin';return {role,login:auth.email,students:[]}}
 }
 access=await get(ACCESS,auth.uid,true);
 if(!access?.active||!['student','parent'].includes(access.role)){role='';err('الحساب غير مرتبط؛ راجع الإدارة')}
 role=access.role;const profiles=await Promise.all(access.studentIds.map(id=>get(STUDENT,id)));
 return {role,login:access.login||'',students:profiles.filter(Boolean).map(x=>{const p=JSON.parse(x.payload);return {id:p.student.id,name:p.student.name}})}
}
async function labCodeTag(value){const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('omar-edu-lab-code-v1:'+normalize(value)));return Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('')}
function newToken(){return Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,'0')).join('')}
async function activateStudent(value){
 if(cfg.entry!=='student')err('التفعيل مخصص لملف الطالب');
 const token=String(value||'').trim().replace(/^EDU1-/i,'').toLowerCase();
 if(!/^[0-9a-f]{64}$/.test(token))err('رمز التفعيل غير صالح');
 await savedSession('clear');clearAuth();auth={...await anonymous(),email:''};
 try{
  const inv=await get(INVITES,token);if(!inv||inv.usedBy||inv.expires<=Date.now())err('الرمز منتهي أو مستخدم');
  if(cfg.expectedLabCodeTag&&inv.labCodeTag!==cfg.expectedLabCodeTag)err(inv.labCodeTag?'هذه البطاقة ليست للكود الحالي في المختبر؛ راجع الأستاذ':'أصدر بطاقة QR جديدة للطالب بعد تحديث OMAR EDU');
  const sid=inv.studentId;
  await commit([write(INVITES,token,{studentId:sid,expires:inv.expires,usedBy:auth.uid,...(inv.labCodeTag?{labCodeTag:inv.labCodeTag}:{})},{updateTime:inv.updated}),
   write(ACCESS,auth.uid,{role:'student',login:'',studentIds:[sid],active:true,inviteId:token},{exists:false}),
   {update:{name:root+'/'+BINDINGS+'/'+sid,fields:fields({uid:auth.uid})},updateMask:{fieldPaths:['uid']},currentDocument:{exists:true}}]);
  const who=await identity();remembered=await rememberAuth();return {...who,remembered};
 }catch(e){clearAuth();throw e}
}
async function issueInvite(b){
 const d=await loadState(),s=d.students.find(x=>x.id===b.student_id&&!x.archived);
 if(!s||!s.group_id||d.groups.find(g=>g.id===s.group_id)?.archived)err('حدد مجموعة الطالب أولاً');
 const token=newToken(),expires=Date.now()+7*86400000,binding=await get(BINDINGS,s.id),labCodeHash=await labCodeTag(s.code);
 const pre=binding?{updateTime:binding.updated}:{exists:false};
 await commit([write(INVITES,token,{studentId:s.id,expires,usedBy:'',labCodeTag:labCodeHash},{exists:false}),write(BINDINGS,s.id,{inviteId:token,uid:''},pre)]);
 return {token:'EDU1-'+token,expires,student:s.name,code:s.code,group:d.groups.find(g=>g.id===s.group_id)?.name||''};
}
async function revokeBinding(b){
 const bind=await get(BINDINGS,b.student_id);if(!bind)return {ok:true};
 await commit([{delete:root+'/'+BINDINGS+'/'+b.student_id,currentDocument:{updateTime:bind.updated}}]);return {ok:true};
}
async function labLogin(){return null}
const noticeCache=new Map();
async function sharedTaskNotices(sid){
 const T=global.OmarTasks;if(!T?.taskNotices)return {notices:[],partial:true};
 const k=epoch+':'+auth.uid+':'+sid,old=noticeCache.get(k),at=Date.now();
 if(old&&at-old.at<120000)return old.value;
 const job=(async()=>{try{
  const grants=(await list(child(GRANT,sid))).map(d=>({id:d.id,...readData(d)}));
  const candidates=T.noticeCandidates(grants,at),limited=candidates.slice(0,60),submissions=Object.create(null);let partial=candidates.length>60;
  // Existing rules allow each authorized student/parent to get only their child's submissions.
  // Field mask prevents retrieving private answer text or images.
  for(let i=0;i<limited.length;i+=6)await Promise.all(limited.slice(i,i+6).map(async t=>{
   try{const d=await rest(base+'/'+child(SUB,sid)+'/'+enc(t.id)+'?mask.fieldPaths=created');submissions[t.id]=fromDoc(d);}
   catch(e){if(e.status===404)submissions[t.id]=null;else partial=true;}
  }));
  return {notices:T.taskNotices(limited,submissions,at),partial};
 }catch(_){return {notices:[],partial:true}}})();
 noticeCache.set(k,{at,value:job});if(noticeCache.size>40)noticeCache.delete(noticeCache.keys().next().value);
 return job;
}
async function getProfile(id){
 if(!access?.studentIds?.includes(id))err('غير مصرح');const d=await get(STUDENT,id);if(!d)err('الطالب غير موجود');
 const profile=JSON.parse(d.payload),r=await sharedTaskNotices(id);profile.notifications=[...(profile.notifications||[]),...r.notices].sort((a,b)=>String(b.created).localeCompare(String(a.created)));profile.notificationPartial=r.partial;return profile;
}
async function managedAccounts(){const docs=await list(ACCESS);return docs.flatMap(d=>(d.studentIds.length?d.studentIds:[null]).map(student_id=>({id:d.id,login:d.login,role:d.role,disabled:!d.active,student_id})))}
async function accountCreate(b){
 const d=await loadState(),s=d.students.find(v=>v.id===b.student_id);
 if(!s||s.archived)err('اختر طالباً موجوداً وغير مؤرشف');
 if(b.role!=='parent')err('حساب الطالب يفعّل برمز QR خاص');
 const login=normalize(b.login);if(!/^[A-Z0-9]{6,24}$/.test(login)||typeof b.password!=='string'||b.password.length<12)err('كود ولي الأمر أو كلمة المرور غير صالح');
 const email=parentEmail(login);let uid;
 try{
  const r=await jsonFetch(authBase+'signUp'+key,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password:b.password,returnSecureToken:true})});uid=r.localId;
 }catch(e){
  if(e.firebaseStatus!=='EMAIL_EXISTS')throw e;
  // A previous attempt may have created the Auth user but not its access document.
  // Prove knowledge of this exact account password; do not change the admin session.
  try{const existing=await signIn(email,b.password);uid=existing.uid;}
  catch(cause){if(cause.firebaseStatus==='INVALID_LOGIN_CREDENTIALS')err('كود ولي الأمر مستخدم مسبقاً وكلمة المرور لا تطابق حسابه. أدخل الكلمة الأصلية أو اختر كوداً جديداً');throw cause;}
 }
 if(typeof uid!=='string'||!uid)err('لم يرجع Firebase معرّف الحساب؛ حاول مجدداً');
 const prior=await get(ACCESS,uid);
 if(prior){
  if(prior.role!=='parent'||prior.login!==login)err('هذا الحساب مرتبط بصلاحية أخرى؛ اختر كوداً جديداً');
  if(prior.active!==true)err('الحساب موجود ولكنه معطّل. فعّله من قائمة الحسابات');
  if(Array.isArray(prior.studentIds)&&prior.studentIds.includes(s.id))return {ok:true,existing:true};
  err('حساب ولي الأمر موجود بالفعل. استخدم خيار ربط ولي الأمر بابن آخر');
 }
 try{await commit([write(ACCESS,uid,{role:'parent',login,studentIds:[s.id],active:true},{exists:false})]);}
 catch(e){const failure=Error('تم إنشاء حساب ولي الأمر، لكن لم يكتمل ربطه بالطالب. أعد المحاولة بالكود وكلمة المرور نفسها. '+e.message);failure.status=e.status;failure.firebaseStatus=e.firebaseStatus;throw failure;}
 return {ok:true};
}
async function accountChange(p,b){const a=await get(ACCESS,b.id);if(!a)err('الحساب غير موجود');let studentIds=a.studentIds,active=a.active;
 if(p==='accounts/reset'){if(a.role!=='parent'||!a.active||typeof b.password!=='string'||b.password.length<12||!b.current)err('أدخل كلمة المرور الحالية والجديدة');const session=await signIn(parentEmail(a.login),b.current);if(session.uid!==a.id)err('الحساب غير مطابق');await jsonFetch(authBase+'update'+key,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({idToken:session.tok,password:b.password,returnSecureToken:false})});return {ok:true}}
 if(p==='accounts/link'||p==='accounts/unlink'){if(a.role!=='parent')err('خاص بحساب ولي الأمر');const d=await loadState();if(!d.students.some(s=>s.id===b.student_id))err('طالب غير موجود');studentIds=p.endsWith('/link')?[...new Set([...studentIds,b.student_id])]:studentIds.filter(x=>x!==b.student_id)}
 else if(p==='accounts/disable'||p==='accounts/enable'){if(a.role==='student'&&p.endsWith('/enable')){const binding=await get(BINDINGS,a.studentIds[0]);if(binding?.uid!==a.id||binding?.inviteId!==a.inviteId)err('أصدر رمز تفعيل جديداً للطالب')}active=p.endsWith('/enable')}
 else err('تغيير كلمة المرور من Firebase Console');
 await commit([write(ACCESS,b.id,{role:a.role,login:a.login,studentIds,active,...(a.inviteId?{inviteId:a.inviteId}:{})},{updateTime:a.updated})]);return {ok:true}}

async function chatRoute(q,b){
 if(!auth)err('سجل الدخول');
 const sid=String(b?.student_id||q.id||''),uid=role==='admin'?String(b?.account_id||q.uid||''):auth.uid;
 if(!/^[A-Za-z0-9_-]{1,160}$/.test(sid)||!/^[A-Za-z0-9_-]{1,160}$/.test(uid))err('حدد حساباً وطالباً');
 const route='eduChatV1/'+enc(uid)+'/students/'+enc(sid)+'/messages';
 if(role!=='admin'){
  access=await get(ACCESS,auth.uid);if(!access?.active||!access.studentIds?.includes(sid)||access.role!==role)err('غير مصرح');
 }
 if(b===undefined){
  try{const r=await rest(base+'/'+route+'?pageSize=100&orderBy='+enc('created desc'));return (r.documents||[]).map(fromDoc).reverse()}
  catch(e){if(e.status===403)err('المراسلات غير متاحة لهذا الحساب أو تحتاج تفعيل قواعد OMAR EDU الجديدة.');throw e}
 }
 const body=String(b.body||'').trim();if(!body||body.length>2000)err('الرسالة فارغة أو أطول من 2000 حرف');
 const name=root+'/'+route+'/'+crypto.randomUUID();
 await commit([{update:{name,fields:fields({sender:role,body})},updateTransforms:[{fieldPath:'created',setToServerValue:'REQUEST_TIME'}],currentDocument:{exists:false}}]);return {ok:true};
}

const CONTENT='eduTaskContentV1';
async function secureRules(){try{await get(CONTENT,'rules-probe-v18');return true}catch(e){if(e.status===403)return false;throw e}}
const TASK='eduTasksV1', GRANT='eduTaskGrantsV1', SUB='eduTaskSubmissionsV1', RESULT='eduTaskResultsV1', REG='eduRegistrationV1', REGINV='eduRegInvitesV1';
const child=(c,s)=>c+'/'+s+'/tasks';
const safeId=v=>{if(typeof v!=='string'||! /^[A-Za-z0-9_-]{1,160}$/.test(v))err('معرف غير صالح');return v};
const readData=d=>{if(!d)err('السجل غير موجود');return JSON.parse(d.payload)};
const timestampWrite=(w,field='created')=>({...w,updateTransforms:[{fieldPath:field,setToServerValue:'REQUEST_TIME'}]});
async function taskRoute(p,q,b){
 const T=global.OmarTasks;if(!T)err('أعد تحميل التطبيق');
 const sid=q.sid||b?.sid, tid=q.tid||b?.tid;
 if(role!=='admin'){
  access=await get(ACCESS,auth.uid);if(!access?.active||access.role!==role||!access.studentIds?.includes(sid))err('غير مصرح');
  safeId(sid);
  if(p==='tasks'&&b===undefined)return (await list(child(GRANT,sid))).map(g=>({id:g.id,...readData(g)})).sort((a,b)=>b.opens-a.opens);
  safeId(tid);
  const grant=readData(await get(child(GRANT,sid),tid));
  if(grant.secure&&Date.now()>=grant.opens&&role==='student'&&(p==='tasks/submit'||p==='tasks/detail')){const content=await get(CONTENT+'/'+sid+'/tasks',tid);if(content){Object.assign(grant,readData(content));}}
  if(p==='tasks/start'&&role==='student'){if(Date.now()<grant.opens||Date.now()>grant.closes)return {ok:false};try{await commit([timestampWrite(write(child('eduTaskStartedV1',sid),tid,{}, {exists:false}))]);}catch(e){if(![403,409,412].includes(e.status)&&e.firebaseStatus!=='ALREADY_EXISTS')throw e}return {ok:true};}
  if(p==='tasks/detail'&&b===undefined){
   const [sub,result]=await Promise.all([get(child(SUB,sid),tid),get(child(RESULT,sid),tid,true)]);
   return {task:grant,submitted:!!sub,submission:sub?{answers:sub.answers,photos:sub.photos,created:sub.created}:null,result:result?.published?readData(result):null};
  }
  if(p==='tasks/submit'&&role==='student'){
   if(Date.now()<grant.opens||Date.now()>grant.closes)err('الامتحان أو الواجب خارج موعد التسليم');
   const a=T.answers(grant,b);await commit([timestampWrite(write(child(SUB,sid),tid,a,{exists:false}))]);noticeCache.clear();return {ok:true};
  }err('غير مصرح');
 }
 if(p==='tasks'&&b===undefined)return (await list(TASK)).map(d=>({id:d.id,...readData(d),active:d.active,opens:d.opens,closes:d.closes})).filter(t=>!sid||t.student_ids.includes(sid)).sort((a,b)=>b.opens-a.opens);
 if(p==='tasks/create'){
  const state=await loadState(),group=state.groups.find(x=>x.id===b.group_id&&!x.archived);if(!group)err('حدد مجموعة نشطة');
  const students=state.students.filter(x=>x.group_id===group.id&&!x.archived);
  if(!students.length||students.length>100)err('يلزم من 1 إلى 100 طالب في دفعة المهمة');
  const t=T.task(b),id=crypto.randomUUID(),ids=students.map(s=>s.id),pub=T.publicTask(t),secure=t.kind==='exam'&&await secureRules();
  if(t.kind==='exam'&&t.opens>Date.now()&&!secure)err('لحماية أسئلة الامتحان المجدول، يجب نشر قواعد Firebase الجديدة أولاً. لا تُنشر الأسئلة مبكراً.');
  const meta=secure?{kind:t.kind,title:t.title,instructions:'تظهر الأسئلة عند بدء الامتحان.',opens:t.opens,closes:t.closes,max:t.max,secure:true}:pub;
  const writes=[write(TASK,id,{...payload({...t,group_id:group.id,student_ids:ids}),kind:t.kind,active:true,opens:t.opens,closes:t.closes},{exists:false}),...ids.map(s=>write(child(GRANT,s),id,payload(meta),{exists:false})),...(secure?ids.map(s=>write(child(CONTENT,s),id,payload({questions:pub.questions,instructions:pub.instructions}),{exists:false})):[])];
  await saveState(state,core.mutate(state,'tasks/assigned',{group_id:group.id,kind:t.kind,title:t.title,student_ids:ids}),writes);return {ok:true,id};
 }
 safeId(tid);const d=await get(TASK,tid),t=readData(d);
 if(p==='tasks/protect'){
  if(!await secureRules())err('انشر قواعد Firebase الجديدة أولاً');
  if(t.kind!=='exam'||Date.now()>=d.opens)err('الحماية للمواعيد المستقبلية فقط');
  const pub=T.publicTask(t),writes=[];for(const s of t.student_ids){const gd=await get(child(GRANT,s),tid),g=readData(gd);if(g.secure)continue;writes.push(write(child(GRANT,s),tid,payload({kind:t.kind,title:t.title,instructions:'تظهر الأسئلة عند بدء الامتحان.',opens:t.opens,closes:g.closes,max:t.max,secure:true}),{updateTime:gd.updated}),write(child(CONTENT,s),tid,payload({questions:pub.questions,instructions:pub.instructions}),{exists:false}));}if(writes.length)await commit(writes);return {ok:true};
 }
 if(p==='tasks/export'&&b===undefined){const entries=[];for(const s of t.student_ids){const [sub,res]=await Promise.all([get(child(SUB,s),tid),get(child(RESULT,s),tid)]);entries.push({student_id:s,submission:sub,result:res});}return {task:t,entries}}
 if(p==='tasks/analytics'&&b===undefined){
  const counts=t.questions.map(q=>({id:q.id,prompt:q.prompt,max:q.max,graded:0,earned:0,full:0}));let total=0,sum=0,partial=false;
  for(let i=0;i<t.student_ids.length;i+=8)await Promise.all(t.student_ids.slice(i,i+8).map(async sid=>{try{const r=await get(child(RESULT,sid),tid);if(!r?.published)return;const result=readData(r);total++;sum+=result.score;for(const q of counts){const item=result.items.find(x=>x.id===q.id);if(!item)continue;q.graded++;q.earned+=item.score;if(item.score===item.max)q.full++;}}catch(_){partial=true}}));
  return {total,max:t.max,average:total?sum/total:null,partial,questions:counts.map(q=>({...q,percent:q.graded?Math.round(q.earned/(q.graded*q.max)*100):null})).sort((a,b)=>(a.percent??101)-(b.percent??101))};
 }
 if(p==='tasks/roster'&&b===undefined){
  const state=await loadState();const rows=[];for(let i=0;i<t.student_ids.length;i+=8)await Promise.all(t.student_ids.slice(i,i+8).map(async s=>{let submitted=null,created='';try{const doc=await rest(base+'/'+child(SUB,s)+'/'+enc(tid)+'?mask.fieldPaths=created');created=fromDoc(doc)?.created||'';submitted=true}catch(e){if(e.status===404)submitted=false;}rows.push({id:s,name:state.students.find(x=>x.id===s)?.name||'طالب مؤرشف',submitted,created})}));return rows.sort((a,b)=>a.name.localeCompare(b.name,'ar'));
 }
 safeId(sid);if(!t.student_ids.includes(sid))err('الطالب غير معيّن للمهمة');
 const [sub,r]=await Promise.all([get(child(SUB,sid),tid),get(child(RESULT,sid),tid)]);
 if(p==='tasks/detail'&&b===undefined)return {task:T.publicTask(t),submitted:!!sub,submission:sub,result:r?.published?readData(r):null};
 if(p==='tasks/review'&&b===undefined){const grant=readData(await get(child(GRANT,sid),tid));let started=null;try{started=!!await get(child('eduTaskStartedV1',sid),tid)}catch(e){if(e.status!==403)throw e}return {task:{...t,closes:grant.closes,publishAfter:d.publishAfter||d.closes},submission:sub,result:r?readData(r):null,published:!!r?.published,started};}
 if(p==='tasks/extension'){
  if(!await secureRules())err('يلزم نشر قواعد Firebase الجديدة أولاً');
  if(r?.published)err('لا تمدد مهمة بعد نشر النتيجة');
  const closes=Number(b.closes),reason=String(b.reason||'').trim();if(!Number.isSafeInteger(closes)||closes<=Date.now()||closes<=d.opens||!reason||reason.length>500)err('حدد موعداً مستقبلياً وسبباً');
  const grantDoc=await get(child(GRANT,sid),tid),grant=readData(grantDoc);if(closes<=grant.closes)err('الموعد الجديد يجب أن يكون بعد الموعد السابق');
  const published=await Promise.all(t.student_ids.map(s=>get(child(RESULT,s),tid)));if(published.some(x=>x?.published))err('لا يمكن إعادة فتح الامتحان بعد نشر نموذج الإجابة لأي طالب');
  if(sub&&!b.retry)err('الطالب سلّم بالفعل؛ اختر إعادة محاولة صراحة');
  const writes=[write(child(GRANT,sid),tid,{...payload({...grant,closes}),closes},{updateTime:grantDoc.updated}),{update:{name:root+'/'+TASK+'/'+tid,fields:fields({publishAfter:Math.max(d.publishAfter||d.closes,closes)})},updateMask:{fieldPaths:['publishAfter']},currentDocument:{updateTime:d.updated}}];
  if(sub){const history='eduTaskAttemptsV1/'+sid+'/tasks/'+tid+'/history';writes.push(write(history,crypto.randomUUID(),{answers:sub.answers,photos:sub.photos,originalCreated:sub.created,reason},{exists:false}),{delete:root+'/'+child(SUB,sid)+'/'+tid,currentDocument:{updateTime:sub.updated}});const started=await get(child('eduTaskStartedV1',sid),tid);if(started)writes.push({delete:root+'/'+child('eduTaskStartedV1',sid)+'/'+tid,currentDocument:{updateTime:started.updated}});}
  await commit(writes);noticeCache.clear();return {ok:true};
 }
 if(p==='tasks/publish'||p==='tasks/correct'){
  if(!sub)err('لم يسلّم الطالب');if(Date.now()<=(d.publishAfter||d.closes))err('لا تنشر نموذج الإجابة قبل انتهاء وقت التسليم');
  if(p==='tasks/publish'&&r?.published)err('هذه النتيجة منشورة بالفعل');if(p==='tasks/correct'&&(!r?.published||!String(b.reason||'').trim()))err('حدد سبب تصحيح النتيجة المنشورة');
  const result=T.assess(t,sub,b.manual,b.comment),state=await loadState();
  const day=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Baghdad'});
  await saveState(state,core.mutate(state,'tasks/result',{student_id:sid,task_id:tid,title:t.title,kind:t.kind,day,score:result.score,max:result.max,reason:p==='tasks/correct'?b.reason:''}),[write(child(RESULT,sid),tid,{...payload(result),published:true},r?{updateTime:r.updated}:{exists:false}),{update:{name:root+'/'+TASK+'/'+tid,fields:fields({publishAfter:d.publishAfter||d.closes})},updateMask:{fieldPaths:['publishAfter']},currentDocument:{updateTime:d.updated}}]);return {ok:true};
 }err('مسار غير صالح');
}
let registrationAuth=null, registrationToken='';
async function invitationRoute(p,q,b){
 if(p==='registration/open'||p==='registration/apply'){
  const token=String(b?.token||q.token||'');if(!/^[a-f0-9]{64}$/.test(token))err('رابط الدعوة غير صالح');
  if(!registrationAuth||registrationToken!==token||registrationAuth.exp<Date.now()+30000){registrationAuth=await anonymous();registrationToken=token}
  const headers={Authorization:'Bearer '+registrationAuth.tok,'Content-Type':'application/json'};
  const invite=fromDoc(await jsonFetch(base+'/'+REGINV+'/'+token,{headers}));
  if(invite.usedBy||invite.expires<=Date.now())err('الدعوة مستعملة أو منتهية');
  if(p==='registration/open')return {group:invite.group};
  const name=String(b.name||'').trim(),contact=String(b.contact||'').trim();
  if(!name||name.length>150||contact.length>100||!b.consent)err('تحقق من البيانات والموافقة');
  const w=[timestampWrite(write(REG,token,{uid:registrationAuth.uid,name,contact,group_id:invite.group_id,status:'pending'},{exists:false})),{update:{name:root+'/'+REGINV+'/'+token,fields:fields({usedBy:registrationAuth.uid})},updateMask:{fieldPaths:['usedBy']},currentDocument:{updateTime:invite.updated}}];
  await jsonFetch(base+':commit',{method:'POST',headers,body:JSON.stringify({writes:w})});registrationAuth=null;registrationToken='';return {ok:true};
 }
 if(role!=='admin')err('غير مصرح');
 if(p==='applications'&&b===undefined)return list(REG);
 if(p==='registration/invite'){
  const state=await loadState(),group=state.groups.find(x=>x.id===b.group_id&&!x.archived);if(!group)err('حدد مجموعة نشطة');
  const token=newToken();await commit([write(REGINV,token,{group_id:group.id,group:group.name,expires:Date.now()+7*86400000,usedBy:''},{exists:false})]);return {url:'https://omartyassin-web.github.io/omar-edu/#register='+token};
 }
 if(p==='applications/status'){
  const id=safeId(b.id),r=await get(REG,id);if(!r||r.status!=='pending')err('الطلب غير قابل للمراجعة');
  const record={uid:r.uid,name:r.name,contact:r.contact,group_id:r.group_id,status:b.status};
  // Preserve original timestamp; avoid losing the requested date.
  const w=write(REG,id,record,{updateTime:r.updated});if(r.created)w.update.fields.created={timestampValue:r.created};
  if(b.status==='rejected'){await commit([w]);return {ok:true}}
  if(b.status==='approved'){
   const state=await loadState(),result=core.mutate(state,'students',{name:r.name,group_id:r.group_id,code:b.code,total:Number(b.total)});
   w.update.fields.student_id=val(result.id);return saveState(state,result,[w]);
  }err('حالة غير صالحة');
 }err('مسار غير صالح');
}

// Read-only notification aggregation. Existing Firestore access rules remain unchanged.
async function eduNotificationFeed(){
 if(!auth||!['admin','parent'].includes(role))err('غير مصرح');
 const items=[],failures=[];let refreshMs=300000;const now=Date.now(),cutoff=new Date(now-30*86400000).toISOString();
 const add=(id,title,body,date,sid,kind)=>items.push({id,title,body,date:date||'',sid:sid||'',kind});
 const work=async(jobs)=>{for(let i=0;i<jobs.length;i+=6)await Promise.all(jobs.slice(i,i+6).map(async fn=>{try{await fn()}catch(e){failures.push('تعذّر تحميل بعض الإشعارات')}}))};
 // Filter by server timestamps and fetch only required fields; never load submission photos.
 const recent=async(parent,collection,fields)=>{const response=await rest(base+'/'+parent+':runQuery','POST',{structuredQuery:{select:{fields:fields.map(fieldPath=>({fieldPath}))},from:[{collectionId:collection}],where:{fieldFilter:{field:{fieldPath:'created'},op:'GREATER_THAN_OR_EQUAL',value:{timestampValue:cutoff}}},orderBy:[{field:{fieldPath:'created'},direction:'DESCENDING'}]}});return response.filter(r=>r.document).map(r=>fromDoc(r.document));};
 if(role==='parent'){
  access=await get(ACCESS,auth.uid);if(!access?.active||access.role!=='parent')err('انتهت صلاحية الحساب');
  const jobs=access.studentIds.map(sid=>async()=>{
   const d=await getProfile(sid),duplicates=new Map();if(d.notificationPartial)failures.push('تعذّر التحقق من المهام');
   for(const n of d.notifications){if(n.id&&['homework','exam'].includes(n.kind)){add(sid+':'+n.id,n.title,d.student.name+' — '+n.body,n.created,sid,n.kind);continue;}const key=JSON.stringify([sid,n.created,n.title,n.body]),i=(duplicates.get(key)||0)+1;duplicates.set(key,i);add('record:'+key+':'+i,n.title,d.student.name+' — '+n.body,n.created,sid,'record');}
   for(const m of await recent('eduChatV1/'+enc(auth.uid)+'/students/'+enc(sid),'messages',['sender','body','created']))if(m.sender==='admin')add('message:'+sid+':'+m.id,'رسالة من الأستاذ',d.student.name+' — '+m.body,m.created,sid,'message');
  });await work(jobs);
 }else{
  const state=await loadState(),lookup=new Map(state.students.map(s=>[s.id,s.name])),duplicates=new Map();
  for(const n of state.notifications){const key=JSON.stringify([n.student_id,n.created,n.title,n.body]),i=(duplicates.get(key)||0)+1;duplicates.set(key,i);add('record:'+key+':'+i,n.title,(lookup.get(n.student_id)||'طالب')+' — '+n.body,n.created,n.student_id,'record');}
  const groups=new Map();for(const r of state.reports.filter(r=>r.status==='draft')){const k=r.week_end;groups.set(k,(groups.get(k)||0)+1);}
  for(const [k,count] of groups)add('weekly:'+k,'تقارير أسبوعية جاهزة',count+' تقرير بانتظار المراجعة',k+'T21:00:00+03:00','','reports');
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Baghdad',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  for(const e of state.events.filter(e=>e.start.startsWith(today)))add('event:'+e.id,'موعد اليوم',e.title+' — '+e.start.replace('T',' '),e.start,'','events');
  const [accounts,tasks,applications]=await Promise.all([list(ACCESS).catch(()=>{failures.push('الحسابات');return []}),list(TASK).catch(()=>{failures.push('المهام');return []}),list(REG).catch(()=>{failures.push('طلبات الانضمام');return []})]);
  for(const a of applications.filter(a=>a.status==='pending'))add('application:'+a.id,'طلب انضمام جديد',a.name,a.created,'','registration');
  const taskMap=new Map(tasks.map(t=>[t.id,readData(t)])),jobs=[];
  for(const a of accounts.filter(a=>a.active))for(const sid of a.studentIds)jobs.push(async()=>{for(const m of await recent('eduChatV1/'+enc(a.id)+'/students/'+enc(sid),'messages',['sender','body','created']))if(m.sender!=='admin')add('message:'+a.id+':'+sid+':'+m.id,m.sender==='parent'?'رسالة من ولي الأمر':'رسالة من طالب',(lookup.get(sid)||'طالب')+' — '+m.body,m.created,sid,'message');});
  const assigned=new Set(tasks.flatMap(t=>readData(t)?.student_ids||[]));for(const sid of assigned)jobs.push(async()=>{for(const sub of await recent(SUB+'/'+enc(sid),'tasks',['created'])){const t=taskMap.get(sub.id);if(t)add('submission:'+sid+':'+sub.id,t.kind==='homework'?'تسليم واجب':'تسليم امتحان',(lookup.get(sid)||'طالب')+' — '+t.title,sub.created,sid,'submission');}});
  refreshMs=Math.min(1200000,Math.max(300000,jobs.length*3000));await work(jobs);
 }
 return {items,partial:failures.length>0,refreshMs};
}

global.omarCloudApi=async function(route,b){
 const u=new URL(route,'https://local.invalid/'),p=u.pathname.slice(1),q=Object.fromEntries(u.searchParams);
 if(p==='login'){
  if(typeof b.login!=='string'||cfg.entry==='student')err('هذا المدخل مخصص لصاحب الحساب');
  const isEmail=b.login.includes('@');
  if(cfg.entry==='admin'&&!isEmail)err('أدخل البريد الإداري');
  if(cfg.entry==='parent'&&isEmail)err('أدخل كود ولي الأمر');
  const login=isEmail?b.login.trim():parentEmail(b.login);try{global.OmarEduNative?.disableAlerts()}catch(_){};clearAuth();auth={...await signIn(login,b.password),email:login};restoreAttempt=true;
  try{const who=await identity();if(cfg.entry&&who.role!==cfg.entry)err('الحساب لا يملك صلاحية هذا المدخل');
   if(b.remember===true||b.remember==='on')remembered=await rememberAuth();else await savedSession('clear');
   return {...who,remembered};
  }catch(e){clearAuth();throw e}
 }
 if(p==='activate-student')return activateStudent(b.token);
 if(p==='retry-student'&&cfg.entry==='student'){clearAuth();restoreAttempt=false;await restoreRemembered();return identity()}
 if(p==='logout'){try{global.OmarEduNative?.disableAlerts()}catch(_){};try{global.OmarLabAdmin?.logout()}catch(_){};const result=await savedSession('clear');clearAuth();restoreAttempt=true;return {ok:true,cleared:result.ok}}
 if(p==='device/alerts-enable'){if(!auth||!['admin','parent'].includes(role)||!global.OmarEduNative?.enableAlerts)err('التنبيهات للتطبيق المثبت فقط');await identity();if(!['admin','parent'].includes(role))err('غير مصرح');global.OmarEduNative.enableAlerts(role,role==='parent'?auth.uid:'',role==='parent'?auth.rt:'');return {ok:true}}
 if(p==='me'){if(!auth)await restoreRemembered();return {...await identity(),remembered}}
 if(p==='apply')err('التسجيل العام مغلق؛ يلزم رابط دعوة من الإدارة');
 if(p==='registration/open'||p==='registration/apply')return invitationRoute(p,q,b);
 if(p==='messages')return chatRoute(q,b);
 if(p==='notification-feed'&&b===undefined)return eduNotificationFeed();
 if(!auth)err('سجل الدخول');
 if(p==='tasks'||p.startsWith('tasks/'))return taskRoute(p,q,b);
 if(p==='applications'||p.startsWith('applications/')||p.startsWith('registration/'))return invitationRoute(p,q,b);
 if(role!=='admin'){access=await get(ACCESS,auth.uid);if(!access?.active)err('انتهت صلاحية الحساب');if(p==='student'&&b===undefined)return getProfile(q.id);err('غير مصرح')}
 if(p==='accounts'&&b===undefined)return managedAccounts();
 if(p==='accounts')return accountCreate(b);
 if(p.startsWith('accounts/'))return accountChange(p,b);
 if(p==='invites/issue')return issueInvite(b);
 if(p==='invites/revoke')return revokeBinding(b);
 const state=await loadState();if(b===undefined)return core.read(state,p,q);if(p==='students/archive'){const binding=await get(BINDINGS,b.id);return saveState(state,core.mutate(state,p,b),binding?[{delete:root+'/'+BINDINGS+'/'+b.id,currentDocument:{updateTime:binding.updated}}]:[])}return saveState(state,core.mutate(state,p,b));
};
})(globalThis);
