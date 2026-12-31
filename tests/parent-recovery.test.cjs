const {test}=require('node:test'); const assert=require('node:assert/strict'); const vm=require('node:vm'); const fs=require('node:fs');
const source=fs.readFileSync(new URL('../docs/api.js','file://'+__filename),'utf8');
const studentA='student-a',studentB='student-b',parentUid='parent-test',code='TESTPARENT1',password='Demo-pass-2026!';
function doc(id,data){const vals=v=>typeof v==='boolean'?{booleanValue:v}:Array.isArray(v)?{arrayValue:{values:v.map(vals)}}:{stringValue:String(v)};return {name:'projects/demo-omar-edu/databases/(default)/documents/eduAccessV1/'+id,fields:Object.fromEntries(Object.entries(data).map(([k,v])=>[k,vals(v)])),updateTime:'2026-12-31T00:00:00Z'};}
function harness(opts={}){
 let access=opts.access||null,signups=0,commits=0,adminCalls=0;
 const response=(status,body)=>({ok:status<400,status,json:async()=>body});
 const authResult=(uid)=>response(200,{localId:uid,idToken:uid+'-token',refreshToken:'fake-rt-'+uid,expiresIn:'3600'});
 const fetch=async(url,init={})=>{
  if(url.includes('accounts:signInWithPassword')){
   const p=JSON.parse(init.body);if(p.email==='owner@example.invalid')return authResult('owner');
   assert.equal(p.email,'parent.testparent1@omar-edu.invalid');assert.equal(p.password,password);
   return opts.badPassword?response(400,{error:{message:'INVALID_LOGIN_CREDENTIALS'}}):authResult(parentUid);
  }
  if(url.includes('accounts:signUp')){signups++;return opts.authError?response(400,{error:{message:opts.authError}}):opts.fresh?authResult(parentUid):response(400,{error:{message:'EMAIL_EXISTS'}});}
  assert.equal(init.headers.Authorization,'Bearer owner-token');adminCalls++;
  if(url.endsWith('/eduPrivateV1/revision'))return response(404,{error:{status:'NOT_FOUND'}});
  if(url.includes('/eduPrivateV1?'))return response(200,{documents:[]});
  if(url.endsWith('/eduAccessV1/'+parentUid))return access?response(200,doc(parentUid,access)):response(404,{error:{status:'NOT_FOUND'}});
  if(url.endsWith(':commit')){commits++;const w=JSON.parse(init.body).writes[0];assert.equal(w.currentDocument.exists,false);assert.equal(w.update.name.split('/').pop(),parentUid);assert.equal(w.update.fields.role.stringValue,'parent');if(opts.failCommit)return response(400,{error:{status:'INVALID_ARGUMENT'}});access={role:'parent',login:code,studentIds:[w.update.fields.studentIds.arrayValue.values[0].stringValue],active:true};return response(200,{});}
  throw Error('Unexpected test request: '+url);
 };
 const ctx={OMAR_MANAGEMENT_FIREBASE:{enabled:true,projectId:'demo-omar-edu',apiKey:'demo'},OmarManagementCore:{unshard:()=>({students:[{id:studentA},{id:studentB}]})},fetch,URL,TextEncoder,Date,localStorage:{removeItem(){},getItem(){return null}}};
 vm.createContext(ctx);vm.runInContext(source,ctx);
 return {api:ctx.omarCloudApi,info:()=>({access,signups,commits,adminCalls})};
}
async function login(h){await h.api('login',{login:'owner@example.invalid',password:'dummy',remember:false});}
const request=(student_id=studentA)=>({role:'parent',student_id,login:code,password});
test('recovers an orphaned parent Auth account after verifying password, and keeps admin session',async()=>{const h=harness();await login(h);assert.equal((await h.api('accounts',request())).ok,true);assert.equal(h.info().commits,1);assert.equal(h.info().access.studentIds[0],studentA);assert.equal((await h.api('accounts',request())).existing,true);assert.equal(h.info().commits,1);await assert.rejects(h.api('accounts',request(studentB)),/ربط ولي الأمر بابن آخر/);assert.equal(h.info().commits,1);});
test('duplicate code with incorrect password cannot be linked',async()=>{const h=harness({badPassword:true});await login(h);await assert.rejects(h.api('accounts',request()),/كلمة المرور لا تطابق/);assert.equal(h.info().commits,0);});
test('new parent signup succeeds and access is created once',async()=>{const h=harness({fresh:true});await login(h);assert.equal((await h.api('accounts',request())).ok,true);assert.equal(h.info().commits,1);});
test('password policy and incomplete Firestore writes are diagnosed without revealing credentials',async()=>{const weak=harness({authError:'PASSWORD_DOES_NOT_MEET_REQUIREMENTS'});await login(weak);await assert.rejects(weak.api('accounts',request()),/WEAK_PASSWORD/);assert.equal(weak.info().commits,0);const failed=harness({fresh:true,failCommit:true});await login(failed);await assert.rejects(failed.api('accounts',request()),/لم يكتمل ربطه بالطالب.*INVALID_ARGUMENT/);});
