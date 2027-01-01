/* Shared task display for a student's Lab and the parent's EDU view. Text-only DOM rendering. */
(function(g){'use strict';
const el=(tag,text,attrs={})=>{const n=document.createElement(tag);if(text!=null)n.textContent=String(text);for(const [k,v] of Object.entries(attrs)){if(v!=null)n.setAttribute(k,v)}return n};
const add=(n,...children)=>{n.append(...children);return n},date=n=>new Date(n).toLocaleString('ar-IQ',{timeZone:'Asia/Baghdad'});
function button(t,fn){const b=el('button',t,{type:'button',class:'button'});b.onclick=async()=>{b.disabled=true;try{await fn()}catch(e){b.after(el('p',e.message,{class:'notice error',role:'alert'}))}finally{b.disabled=false}};return b}
function draftKey(sid,tid){return 'omar-edu-draft-v18:'+sid+':'+tid}
function loadDraft(key){try{return JSON.parse(localStorage.getItem(key)||'null')}catch(_){return null}}
function storeDraft(key,value){try{if(value===null)localStorage.removeItem(key);else localStorage.setItem(key,JSON.stringify(value));return true}catch(_){return false}}
function item(t,body){return add(el('article',null,{class:'edu-record item'}),el('strong',t),el('p',body))}
function resultView(r){const section=el('section',null,{class:'panel'});section.append(el('h3','النتيجة: '+r.score+' / '+r.max));for(const q of r.items||[]){section.append(item(q.prompt,'إجابتك: '+q.answer+' | الدرجة: '+q.score+' / '+q.max),q.correct!==undefined?el('p','الصحيح: '+q.correct):el('p','سؤال شرحي — تصحيح الأستاذ'),q.rubric?el('p','سلم التصحيح: '+q.rubric):el('span'))}if(r.comment)section.append(item('ملاحظات الأستاذ',r.comment));return section}
async function mount(container,api,sid,role,kind){
 const query='?sid='+encodeURIComponent(sid),list=async()=>{
  container.replaceChildren(el('p','جارٍ تحميل المهام…'));
  try{const data=(await api('tasks'+query)).filter(t=>!kind||t.kind===kind);container.replaceChildren(el('h3',kind==='homework'?'الواجبات':kind==='exam'?'الامتحانات الإلكترونية':'الواجبات والامتحانات الإلكترونية'));
  if(!data.length)container.append(el('p','لا توجد مهام مسندة حتى الآن.'));
  for(const t of data){const row=item((t.kind==='homework'?'واجب: ':'امتحان: ')+t.title,'التسليم حتى '+date(t.closes)+' | '+t.max+' درجة');row.append(button('عرض المهمة والنتيجة',()=>detail(t.id)));container.append(row)}
  }catch(e){container.replaceChildren(el('p',e.message))}
 };
 async function detail(id){
  const q=query+'&tid='+encodeURIComponent(id),d=await api('tasks/detail'+q),t=d.task,key=draftKey(sid,id);
  container.replaceChildren(button('← قائمة المهام',list),el('h3',t.title),el('p',t.instructions),el('p','من '+date(t.opens)+' إلى '+date(t.closes)));
  if(role==='student'&&(d.result||d.submitted))storeDraft(key,null);
  if(d.result){container.append(resultView(d.result));return}
  if(d.submitted){container.append(el('p','تم التسليم. بانتظار اعتماد نتيجة الأستاذ.'));return}
  if(role!=='student'){container.append(el('p','لم يسلم الطالب المهمة بعد.'));return}
  if(Date.now()<t.opens||Date.now()>t.closes){container.append(el('p',Date.now()<t.opens?'لم تبدأ فترة التسليم.':'انتهت فترة التسليم.'));return}
  try{await api('tasks/start',{sid,tid:id})}catch(_){}
  const fields={},f=el('form'),saved=loadDraft(key),photos=Array.isArray(saved?.photos)?saved.photos.slice(0,2):[],previews=el('div');for(const s of photos)if(/^data:image\/jpeg;base64,/.test(s))previews.append(el('img',null,{src:s,alt:'مسودة صورة الحل',width:'240'}));for(const q of t.questions){
   const box=el('section',null,{class:'panel'});box.append(el('h3',q.id+'. '+q.prompt+' ('+q.max+')'));
   if(q.kind==='mcq'){const sel=el('select',null,{name:'q'+q.id});sel.append(el('option','لم يحدد',{value:''}));q.options.forEach((x,i)=>sel.append(el('option',x,{value:String(i)})));if(Number.isInteger(saved?.answers?.[q.id]))sel.value=String(saved.answers[q.id]);box.append(sel);fields[q.id]=()=>sel.value===''?null:Number(sel.value)}
   else{const input=el('textarea',null,{maxlength:4000,rows:4,placeholder:'إجابة مكتوبة (أو أرفق صورة الحل)'});input.value=typeof saved?.answers?.[q.id]==='string'?saved.answers[q.id]:'';box.append(input);fields[q.id]=()=>input.value}
   f.append(box);
  }
  const photo=el('input',null,{type:'file',accept:'image/jpeg,image/png,image/webp',multiple:''}),help=el('p','يمكن إرفاق صورتين واضحتين كحد أقصى؛ الواجب المصور يتطلب صورة.');
  const persist=()=>storeDraft(key,{answers:Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,v()])),photos});
  let processing=false;photo.onchange=async()=>{processing=true;photos.length=0;previews.replaceChildren();try{if(photo.files.length>2)throw Error('صورتان فقط');for(const file of photo.files){const s=await g.OmarTasks.photo(file);photos.push(s);const img=el('img',null,{src:s,alt:'معاينة صورة الحل',width:'240'});previews.append(img)}help.textContent='تأكد من وضوح الأسئلة والحل قبل الإرسال.'}catch(e){photo.value='';photos.length=0;previews.replaceChildren();help.textContent=e.message}finally{processing=false;persist()}};
  const submit=el('button','تسليم نهائي',{type:'submit',class:'primary'});f.append(help,photo,previews,submit);
  let confirmed=false;const warning=el('p','',{role:'status'});f.append(el('p',saved?'استعدت مسودة هذا الجهاز؛ راجع الحل والصور قبل التسليم.':'تحفظ الإجابات محلياً على هذا الجهاز فقط قبل التسليم.'),warning);f.addEventListener('input',()=>{confirmed=false;submit.textContent='تسليم نهائي';warning.textContent=persist()?'':'تعذر حفظ المسودة على الجهاز؛ لا تغلق التطبيق.'});f.onsubmit=async e=>{e.preventDefault();if(processing){warning.textContent='انتظر ضغط الصور';return}if(!confirmed){confirmed=true;submit.textContent='تأكيد التسليم النهائي';warning.textContent='لن تتمكن من تعديل الإجابة بعد التسليم. اضغط تأكيد إذا راجعت الحل.';return}submit.disabled=true;try{await api('tasks/submit',{sid,tid:id,answers:Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,v()])),photos});storeDraft(key,null);await detail(id)}catch(e){warning.textContent=e.message;confirmed=false;submit.textContent='تسليم نهائي'}finally{submit.disabled=false}};
  container.append(f);
 }
 await list();
}
g.OmarTaskUI={mount,resultView};
})(globalThis);
