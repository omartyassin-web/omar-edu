/* Read-only student view for the trusted Omar Lab iframe. No old Firebase tokens are received. */
(function(){
'use strict';
const cfg=globalThis.OMAR_MANAGEMENT_FIREBASE,root=document.getElementById('edu-student'),api=globalThis.omarCloudApi;
let busy=false,profile=null,view='notifications';
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=String(text);if(cls)n.className=cls;return n};
const val=(v)=>Number.isFinite(Number(v))?Number(v).toLocaleString('ar-IQ')+' د.ع':'—';
const arr=v=>Array.isArray(v)?v:[];
function button(t,fn,cls='button'){const b=el('button',t,cls);b.type='button';b.addEventListener('click',async()=>{if(busy)return;busy=true;b.disabled=true;try{await fn()}catch(e){status(e.message||'تعذّر الاتصال',true)}finally{busy=false;b.disabled=false}});return b}
function status(t,err=false){const n=document.getElementById('edu-status');if(n){n.textContent=t;n.className=err?'notice error':'notice';n.hidden=!t}}
function pane(title){const p=el('section',null,'panel');p.append(el('h2',title));return p}
function list(parent,items,render){if(!items.length)parent.append(el('p','لا توجد سجلات حالياً','muted'));else items.forEach(x=>parent.append(render(x)));}
function record(title,txt,detail){const x=el('article',null,'edu-record');x.append(el('strong',title),el('p',txt),el('small',detail||'','muted'));return x}
function latest(p){return arr(p?.notifications).reduce((v,x)=>typeof x.created==='string'&&x.created>v?x.created:v,'')}
function notifyParent(p){try{window.parent.postMessage({type:'omar-edu-student-read',nonce:cfg.bridgeNonce,latest:latest(p)},'*')}catch(_){}}
function activation(message){
 profile=null;root.replaceChildren();
 const p=pane('تفعيل ملفي الدراسي');p.append(el('p','فعّل هذه البطاقة مرة واحدة باستخدام الرمز الخاص الذي تسلّمته من الأستاذ. لا تستخدم كود المختبر بدلاً من رمز EDU1.','muted'));
 const inp=el('input');inp.type='text';inp.dir='ltr';inp.placeholder='EDU1-…';inp.autocomplete='off';inp.spellcheck=false;inp.maxLength=69;
 const label=el('label','رمز التفعيل');label.append(inp);p.append(label);
 const file=el('input');file.type='file';file.accept='image/*';file.setAttribute('capture','environment');const qrLabel=el('label','قراءة صورة QR (عند دعم الجهاز)');qrLabel.append(file);p.append(qrLabel);
 file.addEventListener('change',async()=>{try{
  if(!file.files[0])return;if(!window.BarcodeDetector)throw Error('قراءة QR غير مدعومة على جهازك؛ استخدم كتابة الرمز أو لصقه.');
  if(file.files[0].size>10000000)throw Error('الصورة كبيرة جداً');
  const image=await createImageBitmap(file.files[0]);try{const found=(await new BarcodeDetector({formats:['qr_code']}).detect(image)).find(x=>/^EDU1-[a-f0-9]{64}$/i.test(x.rawValue));if(!found)throw Error('لم يُعثر على بطاقة تفعيل صحيحة');inp.value=found.rawValue;status('تمت قراءة الرمز. اضغط تفعيل الملف.')}finally{image.close()}
 }catch(e){status(e.message,true)}});
 const go=button('تفعيل الملف',async()=>{const result=await api('activate-student',{token:inp.value});await refresh();if(!result.remembered)status('تم التفعيل لكن تعذّر حفظ الجلسة؛ راجع الأستاذ قبل إغلاق الملف.',true)},'button primary');
 p.append(go,button('إعادة فحص الاتصال',async()=>{try{await api('retry-student',{})}catch(e){status(e.message,true);return;}await refresh()}));root.append(p);if(message)status(message,true);
}
function render(p){
 profile=p;root.replaceChildren();const student=p.student||{},b=p.balance||{};
 const hero=pane(student.name||'ملفي الدراسي');hero.append(el('p',student.group||'—','muted'),button('تحديث البيانات',()=>refresh(),'button'));root.append(hero);
 if(cfg.nativeAlerts==='yes'){const ap=pane('تنبيهات الهاتف');ap.append(el('p','تنبيهات دورية مجانية عند إغلاق التطبيق؛ قد تتأخر بسبب إعدادات البطارية.','muted'),button('تفعيل التنبيهات',()=>{if(confirm('تفعيل التنبيهات على هذا الجهاز الموثوق؟'))window.parent.postMessage({type:'omar-edu-student-alerts',nonce:cfg.bridgeNonce,action:'enable'},'*')}),button('إيقاف التنبيهات',()=>window.parent.postMessage({type:'omar-edu-student-alerts',nonce:cfg.bridgeNonce,action:'disable'},'*')));root.append(ap)}

 const tabs=[['notifications','إشعاراتي'],['grades','درجاتي'],['tasks','واجباتي والامتحانات'],['absences','الغيابات'],['balance','الأقساط'],['events','المواعيد'],['reports','التقارير'],['messages','المراسلات']];
 const nav=el('nav',null,'edu-tabs');tabs.forEach(([k,t])=>nav.append(button(t,()=>{view=k;if(k==='notifications')return refresh();render(profile);},'button'+(view===k?' primary':''))));root.append(nav);
 const section=pane(tabs.find(t=>t[0]===view)?.[1]||'إشعاراتي');
 if(view==='notifications'){if(p.notificationPartial)section.append(el('p','تعذّر التحقق من بعض الواجبات والامتحانات؛ حدّث البيانات لاحقاً.','notice error'));list(section,arr(p.notifications),x=>record(x.title||'إشعار',x.body||'',x.created||''));if(!p.notificationPartial)notifyParent(p);}
 else if(view==='grades')list(section,arr(p.grades),x=>record(x.title||'امتحان',String(x.score??'—')+' / '+String(x.max??'—'),[x.kind,x.day].filter(Boolean).join(' • ')));
 else if(view==='tasks')globalThis.OmarTaskUI.mount(section,api,student.id,'student');
 else if(view==='absences')list(section,arr(p.absences),x=>record(x.day||'غياب',x.note||'غياب مسجل'));
 else if(view==='balance'){const grid=el('div',null,'edu-tabs');for(const [label,n]of [['المبلغ الكلي',b.total],['المدفوع',b.paid],['الخصم',b.discount],['المتبقي',b.remaining]])grid.append(record(label,val(n)));section.append(grid);list(section,arr(p.payments),x=>record((x.kind==='discount'?'خصم':'دفعة')+(x.reversed?' (ملغاة)':''),val(x.amount),x.day||''));}
 else if(view==='events')list(section,arr(p.events),x=>record(x.title||'موعد',x.detail||x.kind||'',x.start||''));
 else if(view==='reports')list(section,arr(p.reports),x=>{const rec=record('التقرير الأسبوعي',x.comment||'',[x.week_start,x.week_end].filter(Boolean).join(' — '));try{const snap=JSON.parse(x.snapshot);rec.append(el('p','الدرجات: '+arr(snap.grades).length+' | الغيابات: '+arr(snap.absences).length));arr(snap.grades).forEach(g=>rec.append(record(g.title,String(g.score)+' / '+String(g.max),g.day)));arr(snap.tasks).forEach(g=>rec.append(record(g.title,String(g.score)+' / '+String(g.max),g.day)));}catch(_){}return rec});
 else if(view==='messages'){
  const output=el('div'),inp=el('textarea');inp.maxLength=2000;inp.rows=3;inp.placeholder='اكتب رسالة خاصة للأستاذ';section.append(output,inp);
  async function loadChat(){try{const items=await api('messages?id='+encodeURIComponent(student.id));output.replaceChildren();list(output,items,x=>record(x.sender==='admin'?'الأستاذ':'أنت',x.body,x.created||''));}catch(e){output.replaceChildren(el('p',e.message,'muted'));}}
  section.append(button('إرسال',async()=>{const body=inp.value.trim();if(!body)throw Error('اكتب الرسالة أولاً');await api('messages',{student_id:student.id,body});inp.value='';await loadChat()},'button primary'),button('تحديث المحادثة',loadChat));loadChat();
 }
 root.append(section);
 root.append(button('إلغاء الجلسة على هذا الجهاز',async()=>{if(!confirm('سيحتاج الطالب إلى بطاقة تفعيل جديدة من الأستاذ عند تسجيل الدخول مرة أخرى. هل تريد المتابعة؟'))return;await api('logout',{});activation();},'button subtle'));
}
async function refresh(){
 status('');
 try{const who=await api('me');if(who.role!=='student'||who.students?.length!==1)throw Error('الحساب غير مرتبط بطالب واحد');const p=await api('student?id='+encodeURIComponent(who.students[0].id));render(p);}
 catch(e){if(profile&&/NETWORK_ERROR|RATE_LIMIT|HTTP_5|تعذر الاتصال/.test(e.message)){status(e.message,true);return;}activation(/سجل الدخول|الحساب غير مرتبط/.test(e.message)?'':e.message);}
}
refresh();setInterval(()=>{if(!busy&&!document.hidden&&profile&&view!=='tasks')refresh()},300000);
})();
