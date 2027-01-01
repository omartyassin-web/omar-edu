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
async function restore(){if(auth){try{await prove();return true}catch(e){if([400,401,403].includes(e.status)){logout();return false;}throw e;}}
 let s;try{s=JSON.parse(localStorage.getItem(STORE)||'null')}catch{return false}
 if(!s||typeof s.uid!=='string'||typeof s.rt!=='string'||s.rt.length>16384)return false;
 try{auth=await refresh(s);await prove();remember=true;keep();return true}catch(e){auth=null;if([400,401,403].includes(e.status)){logout();return false;}throw e;}}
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
// Additional administrator operations operate only on the original Lab project.
const legacyBoards={...boards},allGroups={...stages,wb:'السبورة للمدرسين',...boards};
const CAT='__edu_group_catalog_v1';
let retiredBoards=new Set();
function setGroupCatalog(catalog){
 const next={...legacyBoards},retired=new Set();
 for(const g of catalog){if(!g.a)retired.add(g.k);else next[g.k]=g.n;}
 for(const k of retired)delete next[k];
 for(const k of Object.keys(boards)){delete boards[k];delete allGroups[k];}
 Object.assign(boards,next);Object.assign(allGroups,next);retiredBoards=retired;return catalog;
}
function validBoard(k){return Object.hasOwn(legacyBoards,k)||/^edu_[A-Za-z0-9_-]{1,90}$/.test(k);}
function boardOptions(current=[]){const out={...boards};for(const k of current)if(validBoard(k)&&!Object.hasOwn(out,k))out[k]=(legacyBoards[k]||k)+(retiredBoards.has(k)?' (مؤرشفة)':' (سابقة)');return out;}
function replaceBoardGroups(current,selected){
 if(!Array.isArray(selected)||selected.some(k=>!validBoard(k)||(!Object.hasOwn(boards,k)&&!current.includes(k))))throw Error('مجموعة مشاركة غير صالحة');
 return [...new Set([...current.filter(k=>!validBoard(k)),...selected])];
}
async function syncGroupCatalog(groups){
 assertAdmin();await prove();const catalog=g.OmarManagementCore.groupCatalog(groups);
 if(catalog.length>300)throw Error('الحد الأقصى لكتالوج المختبر 300 مجموعة');
 const raw=JSON.stringify(catalog);let old=null;
 try{old=await rest('/ann/'+CAT)}catch(e){if(e.status!==404)throw e}
 if(old&&old.fields?.type?.stringValue!=='edu_group_catalog_v1')throw Error('تعارض وثيقة كتالوج المجموعات؛ لم تُستبدل');
 if(old?.fields?.catalog?.stringValue!==raw){
  const fields={type:sv('edu_group_catalog_v1'),catalog:sv(raw)};
  const q=new URLSearchParams(old?{'currentDocument.updateTime':old.updateTime}:{'currentDocument.exists':'false'});
  for(const k of Object.keys(fields))q.append('updateMask.fieldPaths',k);
  await rest('/ann/'+CAT+'?'+q,'PATCH',{fields});
 }
 return setGroupCatalog(catalog);
}
const codeFields=['name','label','groups','devices','max','locked','grace','wm','perm','trial','used','last','dinfo','created','exp','wel','st'];
const docId=d=>String(d.name||'').split('/').pop();
const safeId=id=>{id=String(id||'');if(!/^[a-zA-Z0-9_-]{1,128}$/.test(id))throw Error('معرّف غير صالح');return id;};
function uv(f){if(!f)return null;if('stringValue'in f)return f.stringValue;if('integerValue'in f)return Number(f.integerValue);if('booleanValue'in f)return f.booleanValue;if('timestampValue'in f)return f.timestampValue;if('arrayValue'in f)return (f.arrayValue.values||[]).map(uv);if('mapValue'in f)return Object.fromEntries(Object.entries(f.mapValue.fields||{}).map(([k,x])=>[k,uv(x)]));return null;}
function fv(v){if(typeof v==='boolean')return bv(v);if(typeof v==='number'&&Number.isSafeInteger(v))return iv(v);if(typeof v==='string')return sv(v);if(Array.isArray(v))return {arrayValue:{values:v.map(fv)}};if(v&&typeof v==='object')return {mapValue:{fields:Object.fromEntries(Object.entries(v).map(([k,x])=>[k,fv(x)]))}};throw Error('حقل غير صالح');}
const ts=v=>({timestampValue:new Date(v).toISOString()});
function row(d){const f=d.fields||{};const fields=Object.fromEntries(Object.entries(f).filter(([k])=>k!=='keys').map(([k,v])=>[k,uv(v)]));return {...fields,id:docId(d),updateTime:d.updateTime||''};}
async function listCollection(collection,mask=[]){
 assertAdmin();const allowed=['codes','ann','honor','trials'];if(!allowed.includes(collection))throw Error('مجموعة غير مسموحة');
 const out=[],seen=new Set();let token='';
 do{const q=new URLSearchParams({pageSize:'300'});for(const k of mask)q.append('mask.fieldPaths',k);if(token)q.set('pageToken',token);
 const r=await rest('/'+collection+'?'+q);out.push(...(r.documents||[]).map(row));token=r.nextPageToken||'';if(token&&seen.has(token))throw Error('تعذّر استكمال القائمة');seen.add(token);
 }while(token);return out;
}
async function listCodes(){return listCollection('codes',codeFields);}
async function readCodeRow(id){const r=await rest('/codes/'+encodeURIComponent(code(id)));return row(r);}
async function masterKeyStatus(){assertAdmin();try{const f=(await rest('/master/keys')).fields||{};return Object.keys(allGroups).filter(g=>typeof f[g]?.stringValue==='string'&&/^[A-Za-z0-9+/]{43}=$/.test(f[g].stringValue));}catch(e){if(e.status===404)return [];throw e;}}
async function masterKeys(){const f=(await rest('/master/keys')).fields||{};return Object.fromEntries(Object.entries(f).filter(([k,v])=>(Object.hasOwn(stages,k)||k==='wb')&&typeof v.stringValue==='string'&&/^[A-Za-z0-9+/]{43}=$/.test(v.stringValue)).map(([k,v])=>[k,v.stringValue]));}
function bounded(v,min,max,label){const n=Number(v);if(!Number.isSafeInteger(n)||n<min||n>max)throw Error('تحقق من '+label);return n;}
function planNew(name,opts,keys){
 name=String(name||'').trim();if(!name||name.length>100)throw Error('اسم غير صالح');
 const levels=[...new Set(opts.levels||[])],extra=[...new Set(opts.boards||[])];
 if(!levels.length||levels.some(g=>!Object.hasOwn(stages,g)&&g!=='wb')||extra.some(g=>!Object.hasOwn(boards,g)))throw Error('حدد الصلاحيات الصحيحة');
 if(levels.includes('wb')&&!opts.teacherApproved)throw Error('صلاحية السبورة للمدرسين تحتاج تأكيداً مستقلاً');
 if(levels.some(g=>!/^[A-Za-z0-9+/]{43}=$/.test(keys[g]||'')))throw Error('مفتاح إحدى المراحل غير محفوظ في لوحة المختبر الأصلية');
 const max=bounded(opts.max,1,10,'عدد الأجهزة'),grace=bounded(opts.grace??7,1,60,'مدة العمل دون إنترنت'),trial=bounded(opts.trial??0,0,365,'مدة التجربة');
 const perm=['s','h','sh'].includes(opts.perm)?opts.perm:'sh',label=String(opts.label||'').trim().slice(0,100),wel=String(opts.wel||'').trim().slice(0,500);
 let f={name:fv(name),label:fv(label||levels.map(g=>allGroups[g]).join(' + ')),groups:fv([...levels,...extra]),keys:fv(Object.fromEntries(levels.map(g=>[g,keys[g]]))),devices:fv([]),locked:fv(false),max:fv(max),grace:fv(grace),wm:fv(opts.wm!==false),perm:fv(perm),used:fv(''),created:fv(new Date().toISOString())};
 if(trial)f.trial=fv(trial);if(wel)f.wel=fv(wel);if(opts.exp){if(!/^\d{4}-\d\d-\d\d$/.test(opts.exp)||!Number.isFinite(Date.parse(opts.exp+'T23:59:59+03:00')))throw Error('تاريخ غير صالح');f.exp=ts(opts.exp+'T23:59:59+03:00');if(Date.parse(f.exp.timestampValue)<=Date.now())throw Error('اختر تاريخ انتهاء مستقبلياً');}
 return f;
}
const gen=()=>Array.from(crypto.getRandomValues(new Uint8Array(10)),n=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[n%32]).join('');
async function previewCodes(entries,opts){assertAdmin();await prove();const keys=await masterKeys();for(const x of entries)planNew(x.name,opts,keys);return true;}
async function createCodes(entries,opts){
 assertAdmin();await prove();if(!Array.isArray(entries)||!entries.length||entries.length>200)throw Error('أصدر حتى 200 كود في المرة الواحدة');
 const keys=await masterKeys(),plans=entries.map(x=>({id:x.code?code(x.code):gen(),fields:planNew(x.name,opts,keys)})),ids=new Set();
 for(const x of plans){if(ids.has(x.id))throw Error('كود مكرر داخل القائمة');ids.add(x.id);}
 // Atomic create-only write: no existing codes can be overwritten.
 await req(BASE+':commit',{method:'POST',headers:{Authorization:'Bearer '+await fresh(),'Content-Type':'application/json'},body:JSON.stringify({writes:plans.map(x=>({update:{name:'projects/'+PROJECT+'/databases/(default)/documents/codes/'+x.id,fields:x.fields},currentDocument:{exists:false}}))})});
 return plans.map(x=>x.id);
}
async function editCode(id,action,value,expected){
 assertAdmin();await prove();id=code(id);const current=await readCodeRow(id);if(expected&&expected!==current.updateTime)throw Error('تغيّر الكود منذ عرضه. حدّث القائمة وأعد المحاولة.');
 let f={},remove=[];
 if(action==='unlink'){f={devices:fv([]),locked:fv(false),used:fv(''),last:fv(''),dinfo:fv('')};}
 else if(action==='lock'||action==='unlock'){f={locked:fv(action==='lock')};}
 else if(action==='max'){const n=bounded(value,1,10,'عدد الأجهزة');if(n<(current.devices||[]).length)throw Error('العدد أقل من الأجهزة المرتبطة؛ افصل الربط أولاً');f={max:fv(n)};}
 else if(action==='extend'){const n=bounded(value,0,3650,'عدد الأيام');if(n===0)remove=['exp','trial'];else f={exp:ts(Math.max(Date.now(),Date.parse(current.exp)||0)+n*86400000)};}
 else if(action==='wm'){f={wm:fv(value===true)};}
 else if(action==='keys'){const keys=await masterKeys(),old=(await getCode(id)).keys?.mapValue?.fields||{};let next={...old};for(const g of (current.groups||[])){if(Object.hasOwn(stages,g)||g==='wb'){if(!keys[g])throw Error('مفتاح المرحلة غير محفوظ');next[g]=sv(keys[g]);}}f={keys:{mapValue:{fields:next}}};}
 else if(action==='welcome'){f={wel:fv(String(value??'').slice(0,500))};}
 else if(action==='perm'){if(!['s','h','sh'].includes(value))throw Error('صلاحية غير صالحة');f={perm:fv(value)};}
 else if(action==='group'){const [group,add]=value||[];if(!validBoard(group)||(add&&!Object.hasOwn(boards,group)))throw Error('مجموعة غير صالحة');const gs=new Set(current.groups||[]);add?gs.add(group):gs.delete(group);f={groups:fv([...gs])};}
 else if(action==='boards'){if((current.groups||[]).includes('wb'))throw Error('هذا كود مدرس؛ إدارة صلاحياته مستقلة');f={groups:fv(replaceBoardGroups(current.groups||[],value))};}
 else if(action==='stage'){if(!Object.hasOwn(stages,value)&&value!=='wb')throw Error('مرحلة غير صالحة');const keys=await masterKeys();if(!keys[value])throw Error('مفتاح المرحلة غير محفوظ');const d=await getCode(id),old=d.keys?.mapValue?.fields||{};f={groups:fv([...new Set([...(current.groups||[]),value])]),keys:{mapValue:{fields:{...old,[value]:sv(keys[value])}}}};}
 else if(action==='name'){const v=String(value??'').trim();if(!v||v.length>100)throw Error('اسم غير صالح');f={name:sv(v)};}
 else if(action==='delete'){const q=new URLSearchParams({'currentDocument.updateTime':current.updateTime});await rest('/codes/'+encodeURIComponent(id)+'?'+q,'DELETE');return null;}
 else throw Error('عملية غير معروفة');
 const q=new URLSearchParams({'currentDocument.updateTime':current.updateTime});for(const k of [...Object.keys(f),...remove])q.append('updateMask.fieldPaths',k);
 return row(await rest('/codes/'+encodeURIComponent(id)+'?'+q,'PATCH',{fields:f}));
}
async function importMasterKeys(json,overwrite=false){
 await prove();let input;try{input=JSON.parse(json)}catch{throw Error('ملف المفاتيح ليس JSON صالحاً')}
 if(!input||typeof input!=='object'||Array.isArray(input))throw Error('ملف مفاتيح غير صالح');const fields={};for(const k of [...Object.keys(stages),'wb'])if(Object.hasOwn(input,k)){if(typeof input[k]!=='string'||!/^[A-Za-z0-9+/]{43}=$/.test(input[k]))throw Error('مفتاح غير صالح: '+k);fields[k]=sv(input[k]);}
 if(!Object.keys(fields).length)throw Error('لا توجد مفاتيح صالحة');
 let old=null;try{old=await rest('/master/keys')}catch(e){if(e.status!==404)throw e}
 if(!overwrite)for(const k of Object.keys(fields))if(old?.fields?.[k])delete fields[k];if(!Object.keys(fields).length)return [];
 const q=new URLSearchParams(old?{'currentDocument.updateTime':old.updateTime}:{'currentDocument.exists':'false'});for(const k of Object.keys(fields))q.append('updateMask.fieldPaths',k);
 await rest('/master/keys?'+q,'PATCH',{fields});return Object.keys(fields);
}
async function publishAnnouncement(v){await prove();const title=String(v.title||'إعلان').trim().slice(0,100),body=String(v.text||'').trim(),target=String(v.target||'all'),days=bounded(v.days,0,365,'مدة الإعلان');if(!body||body.length>4000||target!=='all'&&!Object.hasOwn(allGroups,target))throw Error('إعلان غير صالح');const now=new Date();return row(await rest('/ann?documentId='+gen(),'POST',{fields:fv({title,text:body,target,created:now.toISOString(),exp:days?new Date(+now+days*864e5).toISOString():'',pin:!!v.pin}).mapValue.fields}));}
async function saveHonor(v){await prove();const name=String(v.name||'').trim(),score=String(v.score||'').trim();if(name.length<2||name.length>79||!score||score.length>19)throw Error('الاسم أو الدرجة غير صالحين');const fields=fv({name,score,code:'admin',ts:new Date().toISOString()}).mapValue.fields;if(v.id){const q=new URLSearchParams({'currentDocument.exists':'true'});for(const k of Object.keys(fields))q.append('updateMask.fieldPaths',k);return row(await rest('/honor/'+safeId(v.id)+'?'+q,'PATCH',{fields}));}return row(await rest('/honor?documentId='+gen(),'POST',{fields}));}
async function removeItem(collection,id){await prove();if(id===CAT||!['ann','honor','trials'].includes(collection))throw Error('غير مسموح');await rest('/'+collection+'/'+safeId(id)+'?currentDocument.exists=true','DELETE');}

const lib={stages,boards,allGroups,setGroupCatalog,syncGroupCatalog,validBoard,boardOptions,replaceBoardGroups,norm,code,describe,planFields,planNew,login,restore,logout,inspect,issue,listCodes,readCodeRow,masterKeyStatus,importMasterKeys,previewCodes,createCodes,editCode,listCollection,publishAnnouncement,saveHonor,removeItem};
if(typeof module!=='undefined'&&module.exports)module.exports=lib;else g.OmarLabAdmin=lib;
})(globalThis);
