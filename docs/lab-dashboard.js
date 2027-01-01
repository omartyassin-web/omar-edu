/* Unified administration: original Lab codes and EDU roster, never copies grades or keys between projects. */
'use strict';
const LAB_LINK='https://omartyassin-web.github.io/omar-lab/';
const labCodeStatus=o=>!o?'pending':o.locked?'locked':o.exp&&Date.parse(o.exp)<=Date.now()?'expired':o.devices?.length?'bound':'unused';
const labStatusName={pending:'لم يصدر للمختبر',locked:'محظور',expired:'منتهي',bound:'مرتبط',unused:'غير مستخدم'};
const labNameKey=s=>String(s||'').normalize('NFKC').trim().replace(/\s+/g,' ');
function labJoin(codes,students){
 const map=new Map(codes.map(o=>[o.id,{code:o.id,lab:o,student:null}]));
 for(const s of students){const c=OmarLabAdmin.norm(s.code);if(!c)continue;const row=map.get(c)||{code:c,lab:null,student:null};row.student=s;map.set(c,row);}
 return [...map.values()].sort((a,b)=>String(a.student?.name||a.lab?.name||'').localeCompare(String(b.student?.name||b.lab?.name||''),'ar'));
}
function labRole(){if(me?.role!=='admin')throw Error('لوحة المختبر للإدارة فقط');}
function labOptsFields(opts={},allowTeacher=false){
 const lab=OmarLabAdmin,levels=opts.levels||['six'],boards=opts.boards||[],check=(k,n,checked)=>el('label',{class:'check lab-check'},el('input',{type:'checkbox',name:k,checked}),n);
 return [el('fieldset',{class:'lab-fieldset'},el('legend',{},'المراحل الدراسية'),...Object.entries(lab.stages).map(([g,n])=>check('stage_'+g,n,levels.includes(g))),allowTeacher?check('stage_wb','السبورة (للمدرسين فقط)',false):null),
 el('fieldset',{class:'lab-fieldset'},el('legend',{},'مجموعات مشاركة الدروس'),...Object.entries(lab.boards).map(([g,n])=>check('board_'+g,n,boards.includes(g)))),
 field('الصف / الشعبة','lab_label','text',opts.label||'',{maxlength:100}),field('عدد الأجهزة المسموحة','lab_max','number',String(opts.max||1),{min:1,max:10,required:''}),field('أيام العمل بدون إنترنت','lab_grace','number','7',{min:1,max:60,required:''}),select('الصلاحية','lab_perm',[['sh','المحاكيات والملزمة'],['s','المحاكيات فقط'],['h','الملزمة فقط']],'sh'),field('مدة التجربة (0 = غير تجريبي)','lab_trial','number','0',{min:0,max:365,required:''}),field('تاريخ الانتهاء (اختياري)','lab_exp','date',''),check('lab_wm','إظهار العلامة المائية',true),field('رسالة الترحيب (اختيارية)','lab_wel','text','',{maxlength:500})];
}
function labReadOpts(d){const lab=OmarLabAdmin;return {levels:[...Object.keys(lab.stages),'wb'].filter(g=>d['stage_'+g]),boards:Object.keys(lab.boards).filter(g=>d['board_'+g]),max:Number(d.lab_max),grace:Number(d.lab_grace),trial:Number(d.lab_trial),perm:d.lab_perm,exp:d.lab_exp,wm:!!d.lab_wm,label:d.lab_label,wel:d.lab_wel,teacherApproved:!!d.stage_wb};}
function labGenCode(){return Array.from(crypto.getRandomValues(new Uint8Array(10)),n=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[n%32]).join('');}
async function labEnsure(){labRole();if(window.OMAR_MANAGEMENT_FIREBASE.demo)throw Error('لوحة المختبر الحقيقية غير متاحة في العرض التجريبي.');if(!await OmarLabAdmin.restore())throw Error('اربط حساب الأدمن الأصلي من لوحة إدارة المختبر مرة واحدة، ثم عد لهذه العملية.');}
async function labSharedCommit(entries,opts,writeEdu,after){
 labRole();
 if(window.OMAR_MANAGEMENT_FIREBASE.demo){await writeEdu();await after();return;}
 await labEnsure();
 const codes=await OmarLabAdmin.listCodes(),map=new Map(codes.map(x=>[x.id,x])),seen=new Set(),fresh=[];
 for(const e of entries){e.code=OmarLabAdmin.code(e.code);if(seen.has(e.code))throw Error('كود مكرر: '+e.code);seen.add(e.code);const o=map.get(e.code);if(o){if(o.groups?.includes('wb'))throw Error('هذا كود بصلاحيات المدرّس؛ لا يمكن ربطه بسجل طالب.');if(labNameKey(o.name)!==labNameKey(e.name))throw Error('الكود '+e.code+' مملوك في المختبر لاسم آخر. اختر كوداً مختلفاً أو عدّل بياناته يدوياً بعد المراجعة.');}else fresh.push(e);}
 if(fresh.length)await OmarLabAdmin.previewCodes(fresh,opts);
 const msg='تأكيد إضافة '+entries.length+' سجل في EDU؟\n'+fresh.length+' كود جديد للمختبر بنفس المعرف، '+(entries.length-fresh.length)+' كود موجود لن تتغيّر صلاحياته.\n'+(fresh.length?'عدد الأجهزة للجديدة: '+opts.max+' | '+opts.levels.map(g=>OmarLabAdmin.allGroups[g]).join('، '):'');
 if(!confirm(msg))return;
 await writeEdu();
 let issueError=null;try{if(fresh.length)await OmarLabAdmin.createCodes(fresh,opts);}catch(e){issueError=e;}
 await after();
 if(issueError){notice('حُفظ سجل EDU، لكن لم يكتمل إصدار كود المختبر. افتح لوحة إدارة الأكواد وحدد «لم يصدر للمختبر» لإعادة المحاولة؛ لا تعد إضافة الطالب. '+issueError.message,true);return;}
 notice('تم حفظ سجل الطالب وكود المختبر المشترك.');
}
function labConnectBox(after){return panel(title('ربط حساب أدمن المختبر الأصلي'),text('أدخل بريد وكلمة مرور الأدمن مرة واحدة. يحفظ تسجيل الدخول على الجهاز الموثوق حتى تسجل خروجك أو تفصل الربط. لا يتم نقل الدرجات أو الأقساط بين المشروعين.'),form([field('البريد الإداري','email','email','',{required:'',autocomplete:'username'}),field('كلمة المرور','password','password','',{required:'',autocomplete:'current-password'}),el('label',{class:'check'},el('input',{type:'checkbox',name:'remember',checked:true}),'تذكر الدخول على الجهاز الموثوق')],async d=>{await OmarLabAdmin.login(d.email,d.password,!!d.remember);await after()},'ربط حساب الأدمن'))}
function labCSV(rows,name){
 const csv='\ufeff'+rows.map(r=>r.map(v=>{let s=String(v??'');if(/^\s*[=+@-]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';}).join(',')).join('\r\n');
 return OmarEduDevice.save(new Blob([csv],{type:'text/csv'}),name);
}
function labPrint(rows,back){
 reset('بطاقات أكواد المختبر');root.append(btn('رجوع إلى الأكواد',back),el('div',{class:'lab-print-grid'},rows.map(o=>{
 const canvas=OmarQR.canvas(LAB_LINK+'#c='+o.id);canvas.className='lab-print-qr';
 return el('article',{class:'lab-print-card'},el('div',{},el('small',{},'مختبر الأستاذ عمر طاهر القاضي'),el('strong',{},o.name||'—'),text(o.label||''),el('code',{dir:'ltr'},o.id),text('الأجهزة المسموحة: '+(o.max||1))),canvas);
 })),btn('طباعة البطاقات / PDF',()=>OmarEduDevice.print(),'primary'));
}
async function labDashboard(focus=''){
 labRole();reset('إدارة المختبر والأكواد');
 if(window.OMAR_MANAGEMENT_FIREBASE.demo){root.append(panel(text('تُعرض إدارة الأكواد الفعلية بعد تسجيل الدخول بحساب الإدارة الحقيقي.')));return;}
 const body=div(),nav=el('div',{class:'lab-tabs',role:'navigation','aria-label':'أقسام لوحة المختبر'});root.append(nav,body);
 const lab=OmarLabAdmin;
 const tabs=[['codes','الأكواد','key'],['create','إصدار أكواد','plus'],['ann','الإعلانات','bell'],['honor','لوحة الشرف','award'],['trials','الدخول التجريبي','users'],['stats','الإحصائيات','chart'],['keys','مفاتيح التشفير','shield']];
 let tab='codes',seq=0;
 async function connect(){
  if(!body.isConnected)return;
  body.replaceChildren(text('جارٍ التحقق من حساب المختبر…'));
  try{if(!await lab.restore()){nav.replaceChildren();body.replaceChildren(labConnectBox(connect));return;}}
  catch(e){body.replaceChildren(panel(text(e.message),btn('إعادة المحاولة',connect)));return;}
  nav.replaceChildren(...tabs.map(([k,label,ico])=>btn(label,()=>show(k),k===tab?'primary lab-tab':'lab-tab')),btn('فصل حساب المختبر',()=>{if(confirm('فصل حساب الأدمن على هذا الجهاز؟')){lab.logout();return connect();}}));
  await show(tab);
 }
 async function show(key){tab=key;const current=++seq;nav.querySelectorAll('.lab-tab').forEach((b,i)=>b.classList.toggle('primary',tabs[i]?.[0]===tab));body.replaceChildren(text('جارٍ التحميل…'));
  const valid=()=>body.isConnected&&current===seq&&me?.role==='admin';
  try{
   if(key==='codes'){const [c,s]=await Promise.all([lab.listCodes(),api('students')]);if(valid())codesTab(c,s);}
   if(key==='create'&&valid())createTab();
   if(key==='ann'){const rows=await lab.listCollection('ann');if(valid())annTab(rows);}
   if(key==='honor'){const rows=await lab.listCollection('honor');if(valid())honorTab(rows);}
   if(key==='trials'){const rows=await lab.listCollection('trials');if(valid())trialsTab(rows);}
   if(key==='stats'){const rows=await lab.listCodes();if(valid())statsTab(rows);}
   if(key==='keys'){const ks=await lab.masterKeyStatus();if(valid())keysTab(ks);}
  }catch(e){if(valid())body.replaceChildren(panel(text(e.message),btn('إعادة المحاولة',()=>show(key))));}
 }
 const refresh=()=>show(tab);
 function codesTab(codes,students){
  const rows=labJoin(codes,students),selected=new Set(),search=el('input',{placeholder:'بحث بالاسم أو الكود أو الشعبة',value:focus||''}),status=el('select',{'aria-label':'حالة الكود'},...Object.entries({'':'كل الحالات',...labStatusName}).map(([v,l])=>el('option',{value:v},l))),filter=el('select',{'aria-label':'المراحل والمجموعات'},el('option',{value:''},'كل المجموعات'),...Object.entries(lab.allGroups).map(([v,l])=>el('option',{value:v},l))),linkFilter=el('select',{'aria-label':'مكان السجل'},...[['','كل السجلات'],['both','مشترك بين النظامين'],['lab','المختبر فقط'],['edu','EDU فقط']].map(([v,l])=>el('option',{value:v},l))),out=div(),edit=div(),bulk=div();let index=0;focus='';
  const filtered=()=>rows.filter(r=>{const o=r.lab,s=r.student,q=search.value.trim().toLowerCase().replace(/-/g,'');return (!q||[r.code,o?.name,s?.name,o?.label,s?.group_name].join(' ').toLowerCase().replace(/-/g,'').includes(q))&&(!status.value||labCodeStatus(o)===status.value)&&(!filter.value||o?.groups?.includes(filter.value))&&(!linkFilter.value||(linkFilter.value==='both'?!!o&&!!s:linkFilter.value==='lab'?!!o&&!s:!!s&&!o));});
  const choice=()=>{const l=filtered();return (selected.size?l.filter(r=>selected.has(r.code)):l).filter(r=>r.lab).map(r=>r.lab);};
  async function run(o,action,value,description){if(!confirm(description+' — '+o.name+'؟'))return;await lab.editCode(o.id,action,value,o.updateTime);focus=o.id;await refresh();notice('تم تنفيذ العملية في قاعدة المختبر الأصلية.');}
  function detail(r){
   const o=r.lab,s=r.student;edit.replaceChildren();
   if(!o){
    edit.append(panel(title('إصدار كود الطالب المشترك'),text(s.name+' — '+r.code),form(labOptsFields({boards:s.lab_access?.board_group?[s.lab_access.board_group]:[]}),async d=>{labRole();if(s.archived||!s.group_id)throw Error('حدد مجموعة نشطة للطالب أولاً');const opts=labReadOpts(d);await lab.previewCodes([{name:s.name,code:r.code}],opts);if(!confirm('إصدار كود المختبر '+r.code+' لنفس الطالب؟'))return;await lab.createCodes([{name:s.name,code:r.code}],opts);focus=r.code;await refresh();notice('تم إصدار الكود المشترك.');},'إصدار في المختبر')));return;
   }
   const actions=el('div',{class:'row'},btn(o.locked?'رفع الحظر':'حظر الكود',()=>run(o,o.locked?'unlock':'lock',null,o.locked?'رفع الحظر مع إبقاء الأجهزة الحالية':'إيقاف الكود في كل الأجهزة'),'primary'),btn('فك ربط الأجهزة',()=>run(o,'unlink',null,'حذف روابط الأجهزة وإعادة تفعيل الكود')),btn('نسخ الكود',async()=>{await navigator.clipboard.writeText(o.id);notice('تم نسخ الكود')}),btn('طباعة QR',()=>labPrint([o],()=>labDashboard(o.id))),btn('حذف الكود من المختبر',()=>run(o,'delete',null,'حذف كود المختبر نهائياً (لا يحذف سجل الطالب في EDU)'),'danger'));
   const controls=panel(title(o.name+' — '+o.id),text('الحالة: '+labStatusName[labCodeStatus(o)]+' | الأجهزة: '+(o.devices||[]).length+' / '+o.max),text('رموز الأجهزة لا تُعرض؛ آخر جهاز: '+(o.dinfo||'—')),text('آخر دخول: '+(o.last||'—')+' | الانتهاء: '+(o.exp||'غير محدد')),actions,
    form([field('عدد الأجهزة','max','number',o.max||1,{min:1,max:10,required:''})],d=>run(o,'max',Number(d.max),'تغيير الحد إلى '+d.max+' جهاز'),'حفظ العدد'),
    form([field('عدد الأيام للإضافة (0 = بدون انتهاء)','days','number','30',{min:0,max:3650,required:''})],d=>run(o,'extend',Number(d.days),'تعديل مدة الصلاحية'),'تعديل المدة'),
    form([select('صلاحية المحتوى','perm',[['sh','محاكيات + ملزمة'],['s','محاكيات فقط'],['h','ملزمة فقط']],o.perm||'sh')],d=>run(o,'perm',d.perm,'تغيير صلاحية المحتوى'),'حفظ الصلاحية'),
    form([field('رسالة الترحيب','wel','text',o.wel||'',{maxlength:500})],d=>run(o,'welcome',d.wel,'تغيير رسالة الترحيب'),'حفظ الرسالة'),
    btn(o.wm===false?'إظهار العلامة المائية':'إخفاء العلامة المائية',()=>run(o,'wm',o.wm===false,'تغيير العلامة المائية')),
    form([select('مجموعة الدروس','group',Object.entries(lab.boards)),select('العملية','op',[['add','إضافة'],['remove','إزالة']])],d=>run(o,'group',[d.group,d.op==='add'],'تغيير مجموعة الدروس'),'تطبيق المجموعة'),
    form([select('منح مرحلة إضافية','stage',[...Object.entries(lab.stages),['wb','السبورة — مدرسون فقط']])],d=>run(o,'stage',d.stage,'منح '+lab.allGroups[d.stage]+(d.stage==='wb'?' بصلاحيات المدرّس':'')+''),'منح المرحلة'));
   if(!s&&!o.groups?.includes('wb'))controls.append(btn('إضافة سجل EDU بنفس الكود',async()=>{const g=active(await api('groups'));edit.append(panel(title('إضافة سجل الطالب'),form([select('المجموعة','group_id',options(g)),field('المبلغ الكلي','total','number','0',{min:0,step:1,required:''})],async d=>{if(!confirm('إضافة سجل EDU باسم '+o.name+'، دون تغيير كود المختبر الحالي؟'))return;await api('students',{name:o.name,code:o.id,group_id:d.group_id,total:Number(d.total)});await refresh();notice('تم ربط سجل EDU بالكود الموجود.');},'إضافة السجل')));}));
   edit.append(controls);
  }
  function render(){
   const l=filtered(),size=35,max=Math.max(0,Math.ceil(l.length/size)-1);index=Math.min(index,max);out.replaceChildren(text('المعروض: '+l.length+' | المحدد: '+selected.size),table(['','الطالب / الكود','المصدر','الحالة','الأجهزة','الإجراء'],l.slice(index*size,index*size+size).map(r=>{
   const o=r.lab,s=r.student,ck=el('input',{type:'checkbox',checked:selected.has(r.code),disabled:!o,'aria-label':'تحديد '+r.code,onchange:e=>{e.target.checked?selected.add(r.code):selected.delete(r.code);render();}}),mismatch=o&&s&&labNameKey(o.name)!==labNameKey(s.name);
   return [ck,el('div',{},el('strong',{},s?.name||o?.name||'—'),el('code',{class:'lab-code',dir:'ltr'},r.code),el('small',{},o?.label||s?.group_name||''),mismatch?el('small',{class:'error'},'⚠ اختلاف الاسم بين النظامين'):null),s&&o?'مشترك':o?'مختبر فقط':'EDU فقط',el('span',{class:'lab-pill '+labCodeStatus(o)},labStatusName[labCodeStatus(o)]),o?(o.devices||[]).length+' / '+o.max:'—',el('div',{class:'row'},btn(o?'إدارة':'إصدار',()=>detail(r),'primary'),o?.locked?btn('رفع الحظر',()=>run(o,'unlock',null,'رفع الحظر')):null,o?btn('فك الربط',()=>run(o,'unlink',null,'فك ربط الأجهزة وإعادة التفعيل')):null)];
   })),el('div',{class:'row'},btn('السابق',()=>{if(index>0){index--;render()}}),text((index+1)+' / '+(max+1)),btn('التالي',()=>{if(index<max){index++;render()}})));
  }
  for(const x of [search,status,filter,linkFilter])x.addEventListener(x===search?'input':'change',()=>{index=0;selected.clear();edit.replaceChildren();render()});
  const reportRows=()=>choice().map(o=>[o.name,o.label,o.id,(o.groups||[]).map(g=>lab.allGroups[g]||g).join(' + '),(o.devices||[]).length+'/'+o.max,o.dinfo,o.used,o.last,o.exp,o.perm,labStatusName[labCodeStatus(o)]]);
  body.replaceChildren(metrics([['أكواد المختبر',codes.length],['مشتركة',rows.filter(r=>r.lab&&r.student).length],['محظورة',codes.filter(x=>x.locked).length],['لم تصدر',rows.filter(r=>!r.lab).length]]),
  panel(text('الكود المشترك يُعرض من قاعدة المختبر الأصلية وسجل EDU حسب رقم الكود. إذا تجاوز الطالب الحد، يُحظر على كل الأجهزة؛ يمكنك رفع الحظر أو فك الربط.'),el('div',{class:'formgrid'},search,status,filter,linkFilter),el('div',{class:'row'},btn('تحديث القائمة',refresh),btn('تحديد كل النتائج',()=>{filtered().filter(r=>r.lab).forEach(r=>selected.add(r.code));render()}),btn('إلغاء التحديد',()=>{selected.clear();render()}),btn('طباعة البطاقات QR',()=>{const l=choice();if(!l.length)throw Error('لا توجد أكواد للطباعة');labPrint(l,()=>labDashboard())}),btn('تصدير CSV / Excel',()=>labCSV([['الاسم','الشعبة','الكود','المجموعات','الأجهزة','نوع الجهاز','أول دخول','آخر دخول','الانتهاء','الصلاحية','الحالة'],...reportRows()],'lab-codes.csv'))),out,edit,
  panel(title('إجراءات جماعية'),text('نفّذ على الأكواد المحددة فقط.'),form([select('العملية','action',[['lock','حظر'],['unlock','رفع الحظر'],['unlink','فك الربط'],['extend','تمديد / إلغاء المدة'],['welcome','رسالة ترحيب'],['perm','صلاحية المحتوى'],['group','إضافة / إزالة مجموعة'],['stage','منح مرحلة'],['keys','إعادة مزامنة مفاتيح الأكواد']]),field('الأيام / رسالة الترحيب','arg','text',''),select('الصلاحية','perm',[['sh','الكل'],['s','محاكيات فقط'],['h','ملزمة فقط']]),select('المجموعة','group',Object.entries(lab.boards)),select('المجموعة','op',[['add','إضافة'],['remove','إزالة']]),select('المرحلة','stage',[...Object.entries(lab.stages),['wb','السبورة — للمدرّسين فقط']])],async d=>{const l=filtered().filter(r=>r.lab&&selected.has(r.code)).map(r=>r.lab);if(!l.length)throw Error('حدد الأكواد أولاً');if(!confirm('تنفيذ الإجراء على '+l.length+' كود؟'+(d.action==='stage'&&d.stage==='wb'?' ستمنح صلاحية المدرّس!':'')))return;const arg=d.action==='extend'?Number(d.arg):d.action==='welcome'?d.arg:d.action==='perm'?d.perm:d.action==='group'?[d.group,d.op==='add']:d.action==='stage'?d.stage:null;let ok=0,failed=[];for(const o of l)try{await lab.editCode(o.id,d.action,arg,o.updateTime);ok++;}catch(e){failed.push(o.id+': '+e.message)}await refresh();notice('نجح '+ok+' من '+l.length+(failed.length?'، تعذّر: '+failed.slice(0,5).join('؛ '):''),!!failed.length);},'تأكيد التنفيذ الجماعي'),bulk)));
  render();if(search.value&&filtered().length===1)detail(filtered()[0]);
 }
 function createTab(){body.replaceChildren(panel(title('إصدار أكواد المختبر'),text('هذه الأكواد تظهر فوراً في لوحة الأدمن الأصلية. إذا أردتها مشتركة مع سجل الطالب المالي، أضف الطالب من قسم الطلاب أو اختر ربط سجل EDU من القائمة.'),form([field('الأسماء (اسم بكل سطر)','names','textarea','',{required:''}),...labOptsFields({},true)],async d=>{const entries=d.names.split('\n').map(name=>({name:name.trim()})).filter(x=>x.name);const opts=labReadOpts(d);if(!entries.length||entries.length>200)throw Error('أدخل من 1 إلى 200 اسم');await lab.previewCodes(entries,opts);if(!confirm('إصدار '+entries.length+' كود'+(opts.teacherApproved?'، مع صلاحية السبورة للمدرّسين':'')+'؟'))return;await lab.createCodes(entries,opts);await show('codes');notice('تم إصدار '+entries.length+' كود في المختبر.');},'معاينة ثم إصدار')));}
 function annTab(rows){body.replaceChildren(panel(title('الإعلانات'),form([field('العنوان','title'),field('النص','text','textarea','',{required:'',maxlength:4000}),select('الفئة','target',[['all','كل الطلاب'],...Object.entries(lab.allGroups)]),field('مدة الظهور بالأيام (0 = دائم)','days','number','7',{min:0,max:365,required:''}),el('label',{class:'check'},el('input',{type:'checkbox',name:'pin'}),'تثبيت في الأعلى')],async d=>{if(confirm('نشر الإعلان للفئة المحددة؟')){await lab.publishAnnouncement(d);await refresh();notice('تم نشر الإعلان في المختبر.');}},'نشر الإعلان')),panel(table(['العنوان','الفئة','تاريخ النشر','الإجراء'],rows.sort((a,b)=>String(b.created).localeCompare(String(a.created))).map(o=>[el('div',{},o.title,el('small',{},o.text)),lab.allGroups[o.target]||'الكل',o.created?.slice(0,10)||'—',btn('حذف',async()=>{if(confirm('حذف هذا الإعلان؟')){await lab.removeItem('ann',o.id);await refresh();}},'danger')]))));}
 function honorTab(rows){const edit=div(),make=(o={})=>{edit.replaceChildren(form([field('الاسم','name','text',o.name||'',{required:'',maxlength:79}),field('الدرجة','score','text',o.score||'',{required:'',maxlength:19})],async d=>{if(confirm('حفظ الاسم في لوحة الشرف العامة؟')){await lab.saveHonor({...d,id:o.id});await refresh();}},o.id?'حفظ التعديل':'إضافة'))};make();body.replaceChildren(panel(title('لوحة الشرف'),edit),panel(table(['الاسم','الدرجة','الإجراء'],rows.sort((a,b)=>Number(b.score)-Number(a.score)).map(o=>[o.name,o.score,el('div',{class:'row'},btn('تعديل',()=>make(o)),btn('حذف',async()=>{if(confirm('حذف هذا الاسم؟')){await lab.removeItem('honor',o.id);await refresh();}},'danger'))]))));}
 function trialsTab(rows){const q=el('input',{placeholder:'بحث بالاسم أو رقم الهاتف'}),out=div(),list=()=>rows.filter(r=>[r.name,r.phone].join(' ').includes(q.value.trim()));const render=()=>out.replaceChildren(table(['الاسم','الموبايل','الجهاز','IP تقريبي','أول / آخر دخول','الإجراء'],list().map(o=>{let phone=String(o.phone||'').replace(/\D/g,'');if(phone.startsWith('00'))phone=phone.slice(2);else if(phone.startsWith('0'))phone='964'+phone.slice(1);return [o.name,o.phone,o.dev,o.ip||'—',(o.first||'—')+' / '+(o.last||'—'),el('div',{class:'row'},phone.length>=9?el('a',{href:'https://wa.me/'+phone,target:'_blank',rel:'noopener',class:'whatsapp'},'واتساب'):null,btn('حذف',async()=>{if(confirm('حذف سجل الدخول التجريبي؟')){await lab.removeItem('trials',o.id);await refresh();}},'danger'))]})));q.addEventListener('input',render);render();body.replaceChildren(panel(title('الدخول التجريبي'),text('إجمالي السجلات: '+rows.length),q,btn('تصدير CSV',()=>labCSV([['الاسم','الموبايل','الجهاز','IP','أول دخول','آخر دخول'],...list().map(o=>[o.name,o.phone,o.dev,o.ip,o.first,o.last])],'lab-trials.csv')),out));}
 function statsTab(rows){const count=new Map(),devices=new Map();for(const o of rows){try{const raw=JSON.parse(o.st||'{}');for(const [k,v] of Object.entries(raw))if(Number.isFinite(Number(v)))count.set(k,(count.get(k)||0)+Number(v));}catch{}const p=String(o.dinfo||'').split('|')[0];if(p)devices.set(p,(devices.get(p)||0)+1)}const ordered=m=>[...m.entries()].sort((a,b)=>b[1]-a[1]).slice(0,20);body.replaceChildren(metrics([['كل الأكواد',rows.length],['المربوطة',rows.filter(o=>o.devices?.length).length],['محظورة',rows.filter(o=>o.locked).length],['منتهية',rows.filter(o=>labCodeStatus(o)==='expired').length]]),panel(title('المحاكيات والفصول الأكثر فتحاً'),table(['العنصر','مرات الفتح المسجلة'],ordered(count))),panel(title('أنواع الأجهزة'),table(['نوع الجهاز','العدد'],ordered(devices))));}
 function keysTab(keys){body.replaceChildren(panel(title('حالة مفاتيح التشفير'),text(keys.map(k=>lab.allGroups[k]||k).join('، ')||'لم نجد مفاتيح محفوظة.'),text('المفاتيح تبقى في مشروع المختبر ولا تظهر في الواجهة أو قاعدة EDU. استيراد ملف مفاتيح خاص فقط عند الحاجة؛ لا ترفعه إلى GitHub.'),form([field('محتوى ملف المفاتيح الخاص JSON','json','textarea','',{required:'',autocomplete:'off',spellcheck:'false'}),el('label',{class:'check'},el('input',{type:'checkbox',name:'overwrite'}),'السماح باستبدال المفتاح الموجود (قد يؤثر على فتح المحتوى)')],async d=>{if(!confirm(d.overwrite?'تأكيد استبدال مفاتيح قائمة؟ قد تفقد الأكواد القدرة على فتح المحتوى إن كانت المفاتيح غير صحيحة.':'إضافة المفاتيح الناقصة فقط؟'))return;const k=await lab.importMasterKeys(d.json,!!d.overwrite);await refresh();notice('تم حفظ '+k.length+' مفتاح في مشروع المختبر.');},'حفظ المفاتيح')));}
 await connect();
}
if(typeof module!=='undefined'&&module.exports)module.exports={labCodeStatus,labNameKey,labJoin};
