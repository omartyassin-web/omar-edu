const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync(require('node:path').join(__dirname,'../docs/api.js'),'utf8');
const prefix='projects/demo-omar-edu/databases/(default)/documents/';
const val=v=>typeof v==='boolean'?{booleanValue:v}:Array.isArray(v)?{arrayValue:{values:v.map(val)}}:typeof v==='number'?{integerValue:String(v)}:{stringValue:String(v)};
const doc=(path,data)=>({name:prefix+path,fields:Object.fromEntries(Object.entries(data).map(([k,v])=>[k,val(v)])),updateTime:'2027-01-01T01:00:00Z'});
const stamp='2027-01-01T01:00:00Z',now=Date.now(),msg=(sid,sender,id)=>doc('eduChatV1/u/students/'+sid+'/messages/'+id,{sender,body:'رسالة '+id,created:stamp});
const state={students:[{id:'s1',name:'طالب أول'},{id:'s2',name:'طالب ثان'}],notifications:[{student_id:'s1',title:'غياب',body:'2027-01-01',created:stamp},{student_id:'s2',title:'دفعة',body:'100',created:stamp}],reports:[{status:'draft',week_end:'2027-01-01'}],events:[]};
async function harness(parent=false,broken=false){
 const calls=[],response=(status,body)=>({ok:status<400,status,json:async()=>body});const fetch=async(url,init={})=>{
  calls.push(url);
  if(url.includes('accounts:signInWithPassword'))return response(200,{localId:'u',idToken:'test-token',refreshToken:'fake',expiresIn:'3600'});
  if(url.endsWith('/eduPrivateV1/revision'))return parent?response(403,{error:{status:'PERMISSION_DENIED'}}):response(404,{error:{status:'NOT_FOUND'}});
  if(url.includes('/eduPrivateV1?'))return response(200,{documents:[]});
  if(url.endsWith('/eduAccessV1/u'))return response(200,doc('eduAccessV1/u',{role:'parent',login:'PARENT1',studentIds:['s1'],active:true}));
  if(url.includes('/eduAccessV1?'))return response(200,{documents:[doc('eduAccessV1/u',{role:'parent',login:'PARENT1',studentIds:['s1'],active:true})]});
  if(url.endsWith('/eduStudentV1/s1'))return response(200,doc('eduStudentV1/s1',{payload:JSON.stringify({student:{id:'s1',name:'طالب أول'},notifications:[{title:'غياب',body:'2027-01-01',created:stamp}]})}));
  if(url.includes('/eduTaskGrantsV1/s1/tasks?'))return response(200,{documents:[doc('eduTaskGrantsV1/s1/tasks/missed',{payload:JSON.stringify({kind:'homework',title:'واجب فائت',opens:now-7200000,closes:now-3600000})})]});
  if(url.includes('/eduTaskSubmissionsV1/s1/tasks/missed?')){assert.ok(url.includes('mask.fieldPaths=created'));return response(404,{error:{status:'NOT_FOUND'}});}
  if(url.includes('/eduRegistrationV1?'))return response(200,{documents:[doc('eduRegistrationV1/a1',{status:'pending',name:'طلب جديد',created:stamp})]});
  if(url.includes('/eduTasksV1?'))return response(200,{documents:[doc('eduTasksV1/t1',{payload:JSON.stringify({title:'واجب تجريبي',kind:'homework',student_ids:['s1']})})]});
  if(url.endsWith('/eduChatV1/u/students/s1:runQuery')){const q=JSON.parse(init.body).structuredQuery;assert.equal(q.from[0].collectionId,'messages');if(broken)return response(403,{error:{status:'PERMISSION_DENIED'}});return response(200,[{document:msg('s1','admin','m1')},{document:msg('s1','parent','m2')}]);}
  if(url.endsWith('/eduTaskSubmissionsV1/s1:runQuery')){const q=JSON.parse(init.body).structuredQuery;assert.equal(q.select.fields[0].fieldPath,'created');return response(200,[{document:doc('eduTaskSubmissionsV1/s1/tasks/t1',{created:stamp})}]);}
  throw Error('Unexpected: '+url);
 };
 const ctx={OMAR_MANAGEMENT_FIREBASE:{enabled:true,projectId:'demo-omar-edu',apiKey:'demo'},OmarManagementCore:{unshard:()=>state},OmarTasks:require('../docs/tasks.js'),fetch,URL,Date,Intl,TextEncoder,localStorage:{removeItem(){},getItem(){return null}}};vm.createContext(ctx);vm.runInContext(source,ctx);
 await ctx.omarCloudApi('login',{login:parent?'PARENT1':'owner@example.invalid',password:'tested',remember:false});return {api:ctx.omarCloudApi,calls};
}
test('real notification API restricts parent to linked children; parent receives published data and teacher messages',async()=>{const h=await harness(true);const r=await h.api('notification-feed');assert.equal(r.partial,false);assert.equal(r.items.length,3);assert.ok(r.items.every(x=>x.sid==='s1'));assert.ok(r.items.some(x=>x.kind==='message'&&x.body.includes('m1')));assert.ok(r.items.some(x=>x.kind==='homework'&&x.title==='واجب غير مسلّم'));assert.ok(!h.calls.some(x=>x.includes('/s2')));});
test('real notification API aggregates admin records, drafts, applications, submissions and messages without photos',async()=>{const h=await harness();const r=await h.api('notification-feed');assert.equal(r.partial,false);for(const kind of ['record','reports','registration','submission','message'])assert.ok(r.items.some(x=>x.kind===kind),kind);assert.ok(r.items.some(x=>x.kind==='message'&&x.body.includes('m2')));});
test('a failed message query signals partial data without hiding existing child records',async()=>{const h=await harness(true,true);const r=await h.api('notification-feed');assert.equal(r.partial,true);assert.equal(r.items.length,2);assert.ok(r.items.some(x=>x.kind==='record'));assert.ok(r.items.some(x=>x.kind==='homework'));});
