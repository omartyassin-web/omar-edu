(function(){
if(new URLSearchParams(location.search).get('demo')!=='1')return;
const cfg=window.OMAR_MANAGEMENT_FIREBASE;cfg.demo=true;
const core=window.OmarManagementCore;
let state=core.empty(),role='admin',accounts=[],invites=new Map();
function run(p,b){const r=core.mutate(state,p,b);state=r.state;return {ok:true,id:r.id}}
const group=run('groups',{name:'مجموعة تجريبية',term:'نسخة عرض'}).id;
const sid=run('students',{name:'طالب تجريبي',code:'DEMO0001',group_id:group,total:400000}).id;
const e=run('exams',{group_id:group,title:'امتحان تجريبي',kind:'daily',day:'2026-12-31',max:20}).id;
run('grades',{exam_id:e,rows:[{student_id:sid,score:18}]});run('exams/publish',{id:e});
run('ledger',{student_id:sid,kind:'payment',amount:100000,day:'2026-12-31'});
const info=()=>({role,students:role==='parent'?[{id:sid,name:'طالب تجريبي'}]:[]});
window.omarCloudApi=async(path,b)=>{
 const u=new URL(path,'https://demo.invalid/'),p=u.pathname.slice(1),q=Object.fromEntries(u.searchParams);
 if(p==='me'){if(!role)throw Error('اختر حساب العرض');return info()}
 if(p==='login'){role=b.login==='parent'?'parent':'admin';return info()}
 if(p==='logout'){role='';return {cleared:true}}
 if(p==='activate-student')throw Error('تفعيل الطالب يتطلب قاعدة البيانات المستقلة');
 if(p==='notification-feed'){const selected=state.notifications.filter(n=>role==='admin'||n.student_id===sid);return {items:selected.map(n=>({id:n.id,title:n.title,body:n.body,date:n.created,sid:n.student_id,kind:'record'})),partial:false}}
 if(role!=='admin'&&p!=='student')throw Error('غير مصرح');
 if(p==='student'&&role==='parent'){if(q.id!==sid)throw Error('غير مصرح');return core.profile(state,sid)}
 if(p==='accounts'&&b===undefined)return accounts;
 if(p.startsWith('accounts'))throw Error('لا تنشئ حسابات فعلية في وضع العرض');
 if(p==='invites/issue'){const d=core.profile(state,b.student_id,true);return {token:'EDU1-'+Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join(''),expires:Date.now()+7*864e5,student:d.student.name,code:d.student.code,group:d.student.group}}
 if(p==='invites/revoke')return {ok:true};
 if(b===undefined)return core.read(state,p,q);
 return run(p,b);
};
const banner=document.createElement('div');banner.className='demo-banner';banner.textContent='عرض تجريبي فقط — السجلات وهمية، لا تُحفظ بعد إغلاق الصفحة. رموز QR هنا غير صالحة للتفعيل الحقيقي.';document.body.prepend(banner);
})();
