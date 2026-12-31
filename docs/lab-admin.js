/* Old Lab access gateway; only runs after independent administrator authorization.
   Never copies EDU grades, fees, passwords, or Firebase tokens into the old project. */
(function(g){
'use strict';
const PROJECT='omar-lab-1',KEY='AIzaSyDmICb0DuiGDgOrX_F9W4OGRDZUZSBRAZM',BASE='https://firestore.googleapis.com/v1/projects/'+PROJECT+'/databases/(default)/documents',STORE='omar_edu_lab_owner_session_v1:'+PROJECT;
const stages={six:'السادس العلمي',voc:'الثالث المهني',mid:'الثالث المتوسط',r4:'الرابع العلمي',r5:'الخامس العلمي'};
const boards={sci_m:'طلاب الخصوصي العلمي',win:'طلاب الدورة الشتوية',sci_f:'طالبات العلمي',voc_f:'طالبات المهني',int_m:'طلاب الدورة المكثفة 2027',int_f:'طالبات الدورة المكثفة 2027'};
let auth=null,remember=false;
const norm=v=>String(v??'').trim().replace(/[٠-٩]/g,d=>String(d.charCodeAt(0)-1632)).toUpperCase().replace(/[^A-Z0-9]/g,'');
const code=v=>{const c=norm(v);if(!/^[A-Z0-9]{8,24}$/.test(c))throw Error('كود المختبر غير صالح');return c;};
function assertAdmin(){if(!auth)throw Error('اربط حساب إدارة المختبر أولاً');}
const sv=stringValue=>({stringValue}),iv=n=>({integerValue:String(n)}),bv=booleanValue=>({booleanValue}),av=a=>({arrayValue:{values:a.map(sv)}});
const value=(f,k)=>f[k]?.stringValue||'',groups=f=>(f.groups?.arrayValue?.values||[]).map(x=>x.stringValue).filter(Boolean);
async function req(url,options){let r;try{r=await fetch(url,options)}catch(_){throw Error('تعذّر الاتصال بقاعدة المختبر')};let data={};try{data=await r.json()}catch(_){}if(!r.ok){const e=Error(r.status===403?'حساب المختبر غير مخوّل بإدارة الأكواد':r.status===404?'الكود غير موجود':r.status===409?'الكود موجود مسبقاً؛ لم يتغير':'تعذّر الطلب من المختبر ('+r.status+')');e.status=r.status;throw e}return data}
function keep(){if(remember&&auth?.rt)try{localStorage.setItem(STORE,JSON.stringify({uid:auth.uid,rt:auth.rt}));}catch(_){}}
function logout(){auth=null;remember=false;try{localStorage.removeItem(STORE)}catch(_){}}
async function refresh(s){const r=await req('https://securetoken.googleapis.com/v1/token?key='+KEY,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:'grant_type=refresh_token&refresh_token='+encodeURIComponent(s.rt)});if(r.user_id!==s.uid)throw Error('الجلسة غير مطابقة');return {uid:r.user_id,rt:r.refresh_token||s.rt,tok:r.id_token,exp:Date.now()+Number(r.expires_in)*1000}}
async function fresh(){assertAdmin();if(auth.exp>Date.now()+60000)return auth.tok;const s=auth;try{const a=await refresh(s);if(auth!==s)throw Error('تغيرت الجلسة');auth=a;keep();return a.tok}catch(e){if([400,401,403].includes(e.status))logout();throw e}}
async function rest(path,method='GET',body){return req(BASE+path,{method,headers:{Authorization:'Bearer '+await fresh(),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})})}
async function prove(){await rest('/codes?pageSize=1&mask.fieldPaths=locked');return true;} // Old rules: list is admin-only.
async function login(email,password,save){
 logout();const r=await req('https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key='+KEY,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password,returnSecureToken:true})});
 auth={uid:r.localId,tok:r.idToken,rt:r.refreshToken,exp:Date.now()+Number(r.expiresIn)*1000};
 try{await prove();remember=!!save;keep();return true}catch(e){logout();throw e}
}
async function restore(){if(auth){try{await prove();return true}catch(e){logout();return false}}
 try{const s=JSON.parse(localStorage.getItem(STORE)||'null');if(!s||typeof s.uid!=='string'||typeof s.rt!=='string'||s.rt.length>16384)return false;auth=await refresh(s);await prove();remember=true;keep();return true}catch(e){if(!e.status||[400,401,403].includes(e.status))logout();return false}}
async function getCode(c){try{return (await rest('/codes/'+encodeURIComponent(code(c)))).fields||{}}catch(e){if(e.status===404)return null;throw e}}
function describe(f){if(!f)return null;return {name:value(f,'name'),groups:groups(f),locked:f.locked?.booleanValue===true,max:Number(f.max?.integerValue||0),devices:(f.devices?.arrayValue?.values||[]).length,exp:f.exp?.timestampValue||'',perm:value(f,'perm')||'sh'};}
async function inspect(c){assertAdmin();return describe(await getCode(c));}
function planFields(template,student,opts){
 const stage=opts.stage,board=opts.board||'',n=Number(opts.max),name=String(student.name||'').trim();
 if(!Object.hasOwn(stages,stage)||board&&!Object.hasOwn(boards,board)||!Number.isSafeInteger(n)||n<1||n>5||!name||name.length>100)throw Error('تحقق من الاختيارات');
 if(!template||template.locked?.booleanValue===true||!groups(template).includes(stage))throw Error('الكود المرجعي لا يتضمن المرحلة المطلوبة أو موقوف');
 const k=template.keys?.mapValue?.fields?.[stage]?.stringValue;
 // Existing Lab decrypts AES-GCM using an actual 32-byte key, not a fabricated key.
 if(typeof k!=='string'||!/^[A-Za-z0-9+/]{43}=$/.test(k))throw Error('مفتاح المرحلة غير متاح في الكود المرجعي');
 const gs=[stage,...(board?[board]:[])],perm=opts.perm==='s'?'s':'sh';
 const f={name:sv(name),groups:av(gs),keys:{mapValue:{fields:{[stage]:sv(k)}}},devices:av([]),max:iv(n),locked:bv(false),grace:iv(7),wm:bv(true),perm:sv(perm),trial:iv(0),used:sv(''),last:sv(''),dinfo:sv('')};
 if(opts.exp){const raw=String(opts.exp);if(!/^\d{4}-\d\d-\d\d$/.test(raw)||Number.isNaN(Date.parse(raw+'T00:00:00+03:00')))throw Error('تاريخ غير صالح');const end=new Date(raw+'T23:59:59+03:00');if(end<=new Date())throw Error('اختر تاريخاً مستقبلياً');f.exp={timestampValue:end.toISOString()};}
 return f;
}
async function issue(student,opts){
 assertAdmin();await prove();
 const c=code(student.code);if(student.archived||!student.group_id)throw Error('حدد طالباً ومجموعة نشطة');if(await getCode(c))throw Error('الكود موجود أصلاً. لن نعدله أو نعيد ربطه تلقائياً.');
 const template=await getCode(opts.template);const fields=planFields(template,student,opts);
 // POST with explicit documentId creates only; Firestore will reject a race or duplicate.
 await rest('/codes?documentId='+encodeURIComponent(c),'POST',{fields});return describe(await getCode(c));
}
const lib={stages,boards,norm,code,describe,planFields,login,restore,logout,inspect,issue};
if(typeof module!=='undefined'&&module.exports)module.exports=lib;else g.OmarLabAdmin=lib;
})(globalThis);
