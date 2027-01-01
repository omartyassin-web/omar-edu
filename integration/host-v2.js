/* OMAR EDU bridge: student stays in Lab; teacher and parent use independent EDU. */
(function(){
'use strict';
if(window.__omarManagementInstall)return;
const PORTAL=__OMAR_STUDENT_PORTAL__,EDU='https://omartyassin-web.github.io/omar-edu/',FIREBASE=__OMAR_EDU_CONFIG__;
let current=null,tag='',overlay=null,frame=null,nonce='',scope='',card=null,lastFocus=null,epoch=0,timer=null,pollBusy=false,cache=null;
const nativeAlerts=()=>typeof window.OmarLabNative?.enableStudentAlerts==='function';
const disableNative=()=>{try{window.OmarLabNative?.disableStudentAlerts()}catch(_){}};
const STORAGE='omar_edu_lab_student_v2:',SEEN='omar_edu_lab_seen_v2:';
const modeFor=s=>s&&!s.trial&&Array.isArray(s.groups)&&s.groups.length?(s.groups.includes('wb')?'admin':'student'):'';
const alive=s=>!!(s&&(!s.exp||Date.parse(s.exp)>Date.now()));
const normalized=s=>String(s||'').trim().toUpperCase().replace(/-/g,'');
async function makeTag(code){const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('omar-edu-lab-code-v1:'+normalized(code)));return Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('')}
function validSaved(v){return !!(v&&typeof v.uid==='string'&&v.uid.length>0&&v.uid.length<200&&v.email===''&&typeof v.rt==='string'&&v.rt.length>0&&v.rt.length<=16384)}
function stored(k){try{const v=JSON.parse(localStorage.getItem(STORAGE+k)||'null');return validSaved(v)?v:null}catch(_){return null}}
function readSeen(k){try{return localStorage.getItem(SEEN+k)||''}catch(_){return ''}}
function badge(n){if(!card||modeFor(current)!=='student')return;card.querySelector('small').textContent=n>0?'لديك '+n+' إشعاراً غير مقروء':'درجاتي وغياباتي وأقساطي';card.querySelector('b').textContent=n>0?'ملفي الدراسي ('+n+')':'ملفي الدراسي'}
function close(){if(!overlay)return false;overlay.remove();overlay=null;frame=null;nonce='';scope='';try{lastFocus?.focus()}catch(_){}lastFocus=null;return true}
window.__omarCloseManagement=close;
window.__omarAllowNativeVoice=()=>false;window.__omarNativeVoiceResult=()=>{};
function box(title){
 close();lastFocus=document.activeElement;const d=document.createElement('section');d.id='omarManagementOverlay';d.setAttribute('role','dialog');d.setAttribute('aria-modal','true');d.setAttribute('aria-label',title);
 const bar=document.createElement('div');bar.className='om-management-bar';const b=document.createElement('button');b.type='button';b.textContent='→ رجوع إلى المختبر';b.onclick=close;const h=document.createElement('strong');h.textContent=title;bar.append(b,h);
 d.append(bar);document.body.appendChild(d);overlay=d;b.focus();return d;
}
function external(entry,voice=false){
 if(entry==='admin'&&(modeFor(current)!=='admin'||!alive(current)))return;
 const url=EDU+'?entry='+entry+(voice?'&voice=1':'');
 if(typeof window.OmarLabNative?.openEdu==='function'){try{window.OmarLabNative.openEdu(entry,!!voice);return}catch(_){}}
 if(!window.OmarLabNative){window.open(url,'_blank','noopener,noreferrer');return;}
 // Installed legacy APKs have no external-browser bridge; preserve their back button.
 // The remote EDU page is a separate trusted site and receives no Lab credentials.
 const d=box(entry==='admin'?'OMAR EDU — الإدارة':'OMAR EDU — ولي الأمر');const f=document.createElement('iframe');f.title='OMAR EDU';f.referrerPolicy='no-referrer';f.setAttribute('sandbox','allow-scripts allow-same-origin allow-forms allow-downloads allow-popups allow-popups-to-escape-sandbox');f.src=url;d.append(f);frame=f;
}
function openStudent(){if(modeFor(current)!=='student'||!alive(current)||!tag)return;
 const d=box('ملفي الدراسي — OMAR EDU');scope=tag;nonce=Array.from(crypto.getRandomValues(new Uint32Array(4))).map(x=>x.toString(16)).join('-');
 const f=document.createElement('iframe');f.title='ملفي الدراسي';f.referrerPolicy='no-referrer';f.setAttribute('sandbox','allow-scripts allow-same-origin allow-forms');f.srcdoc=PORTAL.replace('__EDU_NONCE__',nonce).replace('__EDU_CODE_TAG__',scope).replace('__EDU_NATIVE_ALERTS__',nativeAlerts()?'yes':'no');d.append(f);frame=f;badge(0);
}
window.addEventListener('message',e=>{
 if(!frame||!nonce||!scope||e.source!==frame.contentWindow||e.data?.nonce!==nonce||modeFor(current)!=='student'||!alive(current)||scope!==tag)return;
 if(e.data.type==='omar-edu-student-read'){
  const latest=e.data.latest;if(typeof latest==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d/.test(latest)&&latest>readSeen(scope)){try{localStorage.setItem(SEEN+scope,latest)}catch(_){}}
  badge(0);return;
 }
 if(e.data.type==='omar-edu-student-alerts'){
  if(!nativeAlerts())return;
  if(e.data.action==='disable'){disableNative();return;}
  const saved=stored(scope);if(e.data.action==='enable'&&saved)try{window.OmarLabNative.enableStudentAlerts(scope,saved.uid,saved.rt)}catch(_){}
  return;
 }
 if(e.data.type!=='omar-edu-student-session'||e.ports.length!==1)return;
 const port=e.ports[0];let reply={ok:false};
 try{const {action,value}=e.data;if(action==='read')reply={ok:true,value:stored(scope)};
  else if(action==='write'&&validSaved(value)){localStorage.setItem(STORAGE+scope,JSON.stringify({uid:value.uid,email:'',rt:value.rt}));cache=null;reply={ok:true}}
  else if(action==='clear'){localStorage.removeItem(STORAGE+scope);disableNative();cache=null;reply={ok:true};badge(0)}
 }catch(_){}finally{try{port.postMessage(reply)}finally{port.close()}}
});
async function request(url,options){const r=await fetch(url,options);if(!r.ok){const e=Error('Firebase');e.status=r.status;throw e}return r.json()}
// Same shared reminder algorithm as the independent EDU API.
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
async function pollTaskNotices(base,sid,opts){
 const path=base+'eduTaskGrantsV1/'+encodeURIComponent(sid)+'/tasks',grants=[];let token='';
 do{const r=await request(path+'?pageSize=300'+(token?'&pageToken='+encodeURIComponent(token):''),opts);
  for(const d of r.documents||[]){grants.push({id:d.name.split('/').pop(),...JSON.parse(d.fields?.payload?.stringValue||'{}')});}
  if(grants.length>5000)throw Error('Too many grants');token=r.nextPageToken||'';
 }while(token);
 const now=Date.now(),tasks=noticeCandidates(grants,now).slice(0,60),subs=Object.create(null);
 for(let i=0;i<tasks.length;i+=6)await Promise.all(tasks.slice(i,i+6).map(async t=>{
  try{const d=await request(base+'eduTaskSubmissionsV1/'+encodeURIComponent(sid)+'/tasks/'+encodeURIComponent(t.id)+'?mask.fieldPaths=created',opts);subs[t.id]={created:d.fields?.created?.timestampValue||''};}
  catch(e){if(e.status===404)subs[t.id]=null;}
 }));
 return taskNotices(tasks,subs,now);
}
async function poll(){
 if(pollBusy||overlay||document.hidden||modeFor(current)!=='student'||!alive(current)||!tag||document.getElementById('view')?.classList.contains('on'))return;
 const key=tag,ver=epoch,saved=stored(key);if(!saved){badge(0);return}pollBusy=true;
 try{
  if(!cache||cache.key!==key||cache.uid!==saved.uid||cache.exp<Date.now()+60000){
   const a=await request('https://securetoken.googleapis.com/v1/token?key='+encodeURIComponent(FIREBASE.apiKey),{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:'grant_type=refresh_token&refresh_token='+encodeURIComponent(saved.rt)});
   if(a.user_id!==saved.uid||epoch!==ver||tag!==key||overlay||stored(key)?.rt!==saved.rt)return;
   cache={key,uid:saved.uid,tok:a.id_token,exp:Date.now()+Number(a.expires_in)*1000};
   if(a.refresh_token&&a.refresh_token!==saved.rt)try{localStorage.setItem(STORAGE+key,JSON.stringify({uid:saved.uid,email:'',rt:a.refresh_token}))}catch(_){}
  }
  if(epoch!==ver||tag!==key||overlay)return;
  const opts={headers:{Authorization:'Bearer '+cache.tok}},base='https://firestore.googleapis.com/v1/projects/'+FIREBASE.projectId+'/databases/(default)/documents/';
  const a=await request(base+'eduAccessV1/'+encodeURIComponent(saved.uid),opts),f=a.fields||{},ids=f.studentIds?.arrayValue?.values||[];
  if(f.role?.stringValue!=='student'||f.active?.booleanValue!==true||ids.length!==1||typeof ids[0].stringValue!=='string')throw Object.assign(Error('Access'),{status:403});
  const doc=await request(base+'eduStudentV1/'+encodeURIComponent(ids[0].stringValue),opts),p=JSON.parse(doc.fields?.payload?.stringValue||'{}');
  if(epoch!==ver||tag!==key||stored(key)?.uid!==saved.uid||overlay)return;
  let notices=[];try{notices=await pollTaskNotices(base,ids[0].stringValue,opts)}catch(_){}
  if(epoch!==ver||tag!==key||stored(key)?.uid!==saved.uid||overlay)return;
  const seen=readSeen(key),n=[...(Array.isArray(p.notifications)?p.notifications:[]),...notices].filter(x=>typeof x.created==='string'&&x.created>seen).length;badge(n);
 }catch(e){if(epoch===ver&&tag===key&&[401,403,404].includes(e.status)){cache=null;badge(0)}}
 finally{pollBusy=false;}
}
function makeCard(id,title,detail,click,icon){
 const b=document.createElement('button');b.id=id;b.type='button';b.className='cc';
 b.innerHTML='<svg viewBox="0 0 26 26" aria-hidden="true" style="color:var(--ac,#4cc9f0)">'+icon+'</svg><span><b></b><small></small></span>';
 b.querySelector('b').textContent=title;b.querySelector('small').textContent=detail;b.addEventListener('click',click);return b;
}
const person='<rect x="3" y="4" width="20" height="18" rx="3" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="9" cy="10" r="2.2" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M5 17c0-4 8-4 8 0M16 9h4m-4 5h4" fill="none" stroke="currentColor" stroke-width="1.7"/>';
const admin='<path d="M4 21v-8h5v8m2 0V4h5v17m2 0V9h5v12M2 21h22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>';
const voice='<rect x="9" y="2" width="6" height="12" rx="3" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M6 10v1a6 6 0 0 0 12 0v-1M12 17v5m-4 0h8" fill="none" stroke="currentColor" stroke-width="1.7"/>';
window.__omarManagementInstall=function(session){
 ++epoch;close();current=session;tag='';cache=null;card=null;if(timer){clearInterval(timer);timer=null}
 document.getElementById('omarManagementCard')?.remove();document.getElementById('omarManagementVoice')?.remove();
 const entry=modeFor(session),cls=document.getElementById('cls');if(!entry||!alive(session)||!cls){disableNative();return;}
 if(entry==='admin'){disableNative();cls.append(makeCard('omarManagementCard','إدارة المركز','OMAR EDU — الطلاب والحسابات',()=>external('admin'),admin));cls.append(makeCard('omarManagementVoice','الأوامر الصوتية','OMAR EDU — إدارة بالصوت',()=>external('admin',true),voice));return}
 card=makeCard('omarManagementCard','ملفي الدراسي','درجاتي وغياباتي وأقساطي',openStudent,person);card.disabled=true;cls.append(card);
 const ver=epoch;makeTag(session.code).then(k=>{if(epoch!==ver)return;tag=k;try{window.OmarLabNative?.syncStudentAlerts(k)}catch(_){};card.disabled=false;poll();timer=setInterval(poll,300000)}).catch(()=>{if(epoch===ver)card.querySelector('small').textContent='التفعيل يحتاج متصفحاً أحدث'});
};
const parent=document.getElementById('omarManagementParent');if(parent)parent.addEventListener('click',()=>external('parent'));
document.addEventListener('visibilitychange',()=>{if(!document.hidden)poll()});document.addEventListener('keydown',e=>{if(e.key==='Escape'&&overlay){e.preventDefault();close()}});
})();
