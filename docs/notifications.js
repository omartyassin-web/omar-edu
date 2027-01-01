'use strict';
// Only opaque notification hashes are kept locally, never names, messages or grades.
let eduBellSession=null,eduBellTimer=null,eduBellGeneration=0,eduBellMutation=null;
const eduBellHash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,'0')).join('');
function eduNotificationsStop(){eduBellGeneration++;clearTimeout(eduBellTimer);clearTimeout(eduBellMutation);eduBellTimer=null;eduBellSession=null;document.getElementById('edu-notification-bell')?.remove();}
function eduBellBadge(){const state=eduBellSession;if(!state)return;const badge=state.button.querySelector('.edu-bell-count'),n=state.items.filter(x=>!state.read.has(x.key)).length;badge.textContent=n?String(n)+(state.partial?'+':''):state.partial?'!':'';badge.hidden=!n&&!state.partial;state.button.setAttribute('aria-label',n+' إشعار غير مقروء'+(state.partial?'، لم يكتمل التحقق':''));}
function eduBellPersist(){const s=eduBellSession;if(!s?.storage)return;try{localStorage.setItem(s.storage,JSON.stringify([...s.read].slice(-15000)))}catch{}}
async function eduBellRefresh(){
 const state=eduBellSession;if(!state||!me||state.role!==me.role)return;if(state.pending)return state.pending;
 state.pending=(async()=>{
  try{const r=await api('notification-feed'),items=await Promise.all(r.items.map(async x=>({...x,key:await eduBellHash(x.id)})));
   if(state!==eduBellSession)return;
   state.items=items.sort((a,b)=>String(b.date).localeCompare(String(a.date)));
   state.partial=!!r.partial;state.refreshMs=Number(r.refreshMs)||0;state.loaded=true;
  }catch{if(state===eduBellSession)state.partial=true;}
  if(state!==eduBellSession)return;eduBellBadge();
 })();
 try{await state.pending}finally{state.pending=null;}
}
function eduBellSchedule(){clearTimeout(eduBellTimer);if(!eduBellSession)return;const interval=eduBellSession.refreshMs||(me.role==='admin'?300000:60000);eduBellTimer=setTimeout(async()=>{if(!document.hidden)await eduBellRefresh();eduBellSchedule();},interval);}
function eduNotificationsStart(){
 eduNotificationsStop();const generation=eduBellGeneration;
 const badge=el('span',{class:'edu-bell-count',hidden:''}),button=el('button',{type:'button',id:'edu-notification-bell',class:'edu-bell-button','aria-label':'الإشعارات',onclick:()=>guard(()=>eduNotificationsOpen())},eduIcon('bell'),badge);
 head.prepend(button);eduBellSession={items:[],read:new Set(),button,partial:false,loaded:false,pending:null,storage:'',role:me.role};
 const state=eduBellSession;
 (async()=>{try{const key=await eduBellHash(me.role+':'+(me.login||me.students.map(s=>s.id).join(':'))+':'+(window.OMAR_MANAGEMENT_FIREBASE.demo?'demo':'live'));if(generation!==eduBellGeneration)return;state.storage='omar-edu-read-v1:'+key;const stored=JSON.parse(localStorage.getItem(state.storage)||'[]');if(Array.isArray(stored))state.read=new Set(stored.filter(x=>/^[a-f0-9]{64}$/.test(x)));}catch{}if(generation===eduBellGeneration){await eduBellRefresh();eduBellSchedule();}})();
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&eduBellSession){void eduBellRefresh();eduBellSchedule();}});
async function eduNotificationsOpen(sid=''){
 const state=eduBellSession;if(!state)throw Error('سجل الدخول لعرض الإشعارات');
 // Render only within the currently authorized session.
 reset('الإشعارات',false);root.querySelector('.top').append(btn('← الرئيسية',()=>me.role==='admin'?home():portal(sid||undefined)));
 const host=el('div',{class:'notification-list'});root.append(host);let pageIndex=0,onlyUnread=false;
 function draw(){
  if(!host.isConnected||state!==eduBellSession)return;
  const displayed=state.items.filter(x=>(!sid||x.sid===sid)&&(!onlyUnread||!state.read.has(x.key))),total=state.items.filter(x=>!state.read.has(x.key)).length,pages=Math.max(1,Math.ceil(displayed.length/35));pageIndex=Math.min(pageIndex,pages-1);
  host.replaceChildren(el('section',{class:'panel notification-controls'},el('strong',{},total+' غير مقروء'),btn('تحديث',async()=>{await eduBellRefresh();draw()}),btn(onlyUnread?'كل الإشعارات':'غير المقروءة',()=>{onlyUnread=!onlyUnread;pageIndex=0;draw()}),btn('تحديد المعروض كمقروء',()=>{displayed.forEach(x=>state.read.add(x.key));eduBellPersist();eduBellBadge();draw();})));
  if(state.partial)host.append(el('p',{class:'notice error'},'لم يكتمل التحقق من بعض المصادر؛ اضغط تحديث عند تحسن الاتصال.'));
  if(!displayed.length)host.append(panel(text(state.loaded?'لا توجد إشعارات في هذه القائمة.':'جارٍ تحميل الإشعارات…')));
  for(const x of displayed.slice(pageIndex*35,pageIndex*35+35)){
   const unread=!state.read.has(x.key);
   const mark=()=>{state.read.add(x.key);eduBellPersist();eduBellBadge();};
   host.append(el('article',{class:'notification-item'+(unread?' unread':'')},el('div',{class:'notification-icon'},eduIcon(x.kind==='message'?'messages':['submission','homework','exam'].includes(x.kind)?'tasks':'bell')),el('div',{class:'notification-body'},el('strong',{},x.title),el('p',{},x.body),el('small',{},String(x.date||'').replace('T',' ').slice(0,16))),unread?btn('مقروء',()=>{mark();draw()}):null,btn('عرض',async()=>{mark();if(me.role==='admin'){const actions={message:messagesAdmin,submission:assessments,reports,events,registration:registrationAdmin};if(actions[x.kind])await actions[x.kind]();else if(x.sid)await studentAdmin(x.sid);else await home();}else if(x.kind==='message')await chat(x.sid);else{const d=await api('student?id='+encodeURIComponent(x.sid)),t=x.title;const k=/غياب|حضور/.test(t)?'absence':/دفعة|خصم|مالي|قسط/.test(t)?'finance':/تقرير/.test(t)?'reports':/موعد/.test(t)?'events':/واجب/.test(t)?'tasks':/امتحان/.test(t)?'exams':/درجة|نتيجة/.test(t)?'grades':'';const service=parentServices(d,x.sid).find(a=>a[0]===k);if(service)await service[2]();else await portal(x.sid);}},'notification-view')));
  }
  host.append(el('div',{class:'row roster-pages'},btn('السابق',()=>{if(pageIndex>0){pageIndex--;draw()}}),el('small',{},(pageIndex+1)+' / '+pages),btn('التالي',()=>{if(pageIndex+1<pages){pageIndex++;draw()}})));
 }
 draw();await eduBellRefresh();draw();
}

function eduNotificationsChanged(){if(!eduBellSession)return;clearTimeout(eduBellMutation);eduBellMutation=setTimeout(()=>{if(!document.hidden)void eduBellRefresh();},1500);}
