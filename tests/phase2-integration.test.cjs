const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),crypto=require('node:crypto').webcrypto;
const host=fs.readFileSync(require.resolve('../integration/host-v2.js'),'utf8').replace('__OMAR_STUDENT_PORTAL__',JSON.stringify('<main>__EDU_NONCE__ __EDU_CODE_TAG__</main>')).replace('__OMAR_EDU_CONFIG__',JSON.stringify({projectId:'omar-edu',apiKey:'demo'}));
const tag=async code=>Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('omar-edu-lab-code-v1:'+code))).toString('hex');
function local(){const m=new Map();return {getItem:k=>m.get(k)||null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k),m};}
test('Lab host opens student only after authenticated code; scoped session and source checked',async()=>{
 const nodes=new Map(),listeners={},open=[],storage=local();
 function node(t){const kids=[],n={type:t,id:'',kids,contentWindow:{},innerHTML:'',classList:{contains:()=>false},addEventListener(k,f){this[k]=f},querySelector(k){return this[k]??=(node(k))},setAttribute(){},focus(){},append(...ns){for(const c of ns){kids.push(c);if(c.id)nodes.set(c.id,c);}},appendChild(c){this.append(c)},remove(){if(this.id)nodes.delete(this.id);}};return n;}
 const cls=node('div');cls.id='cls';nodes.set('cls',cls);const parent=node('button');parent.id='omarManagementParent';nodes.set(parent.id,parent);
 const document={body:node('body'),getElementById:id=>nodes.get(id),createElement:node,addEventListener(){},hidden:false};
 const w={addEventListener:(k,f)=>listeners[k]=f,open:(...a)=>open.push(a)};
 const ctx=vm.createContext({window:w,document,localStorage:storage,crypto,TextEncoder,Uint8Array,Uint32Array,Date,setInterval:()=>1,clearInterval(){},fetch:()=>{throw Error('no real network')}});
 vm.runInContext(host,ctx);
 w.__omarManagementInstall({code:'DEMO12345',groups:['six']});
 await new Promise(r=>setTimeout(r,20));
 const c=nodes.get('omarManagementCard');assert.equal(c.disabled,false);assert.equal(nodes.get('omarManagementOverlay'),undefined);
 c.click();const f=nodes.get('omarManagementOverlay').kids[1];const [nonce,hash]=f.srcdoc.replace(/<[^>]*>/g,'').split(' ');assert.equal(hash,await tag('DEMO12345'));
 const write=(source,n)=>{let response;listeners.message({source,data:{type:'omar-edu-student-session',nonce:n,action:'write',value:{uid:'student',email:'',rt:'fake'}},ports:[{postMessage:r=>response=r,close(){}}]});return response;};
 assert.equal(write({},nonce),undefined);assert.equal(write(f.contentWindow,'wrong'),undefined);assert.equal(write(f.contentWindow,nonce).ok,true);
 assert.equal(storage.getItem('omar_edu_lab_student_v2:'+hash).includes('fake'),true);
 w.__omarManagementInstall({code:'OTHER1234',groups:['six']});await new Promise(r=>setTimeout(r,20));nodes.get('omarManagementCard').click();const f2=nodes.get('omarManagementOverlay').kids[1],n2=f2.srcdoc.replace(/<[^>]*>/g,'').split(' ')[0];let result;listeners.message({source:f2.contentWindow,data:{type:'omar-edu-student-session',nonce:n2,action:'read'},ports:[{postMessage:r=>result=r,close(){}}]});assert.equal(result.value,null);
 w.__omarManagementInstall({code:'TEACH1234',groups:['wb']});nodes.get('omarManagementCard').click();nodes.get('omarManagementVoice').click();parent.click();assert.deepEqual(open.map(a=>a[0]),['https://omartyassin-web.github.io/omar-edu/?entry=admin','https://omartyassin-web.github.io/omar-edu/?entry=admin&voice=1','https://omartyassin-web.github.io/omar-edu/?entry=parent']);
 w.__omarManagementInstall({trial:true,groups:['six']});assert.equal(nodes.get('omarManagementCard'),undefined);
});
test('Wrong Lab code cannot consume a matching QR; correct code sends atomic unchanged tag',async()=>{
 const api=fs.readFileSync(require.resolve('../docs/api.js'),'utf8'),expected=await tag('DEMO12345'),id='student-a',token='b'.repeat(64),root='projects/omar-edu/databases/(default)/documents';
 function harness(wanted){const commits=[],storage=local(),doc=(name,fields)=>({name:root+'/'+name,updateTime:'2026-12-31T00:00:00Z',fields}),v=str=>({stringValue:str}),ok=x=>({ok:true,json:async()=>x});
 const ctx=vm.createContext({OMAR_MANAGEMENT_FIREBASE:{enabled:true,projectId:'omar-edu',apiKey:'demo',entry:'student',expectedLabCodeTag:wanted},localStorage:storage,crypto,TextEncoder,Uint8Array,URL,Date,
 fetch:async(url,opt)=>{if(url.includes('accounts:signUp'))return ok({localId:'uid',idToken:'t',refreshToken:'r',expiresIn:'3600'});if(url.includes('eduInvitesV1/'))return ok(doc('eduInvitesV1/'+token,{studentId:v(id),expires:{integerValue:String(Date.now()+3600000)},usedBy:v(''),labCodeTag:v(expected)}));if(url.endsWith(':commit')){commits.push(JSON.parse(opt.body));return ok({})}if(url.includes('eduAccessV1/'))return ok(doc('eduAccessV1/uid',{role:v('student'),active:{booleanValue:true},studentIds:{arrayValue:{values:[v(id)]}}}));if(url.includes('eduStudentV1/'))return ok(doc('eduStudentV1/'+id,{payload:v(JSON.stringify({student:{id,name:'تجريبي'}}))}));throw Error('unexpected URL '+url)}});
 vm.runInContext(api,ctx);return {commits,api:ctx.omarCloudApi,storage};}
 const bad=harness(await tag('OTHER1234'));await assert.rejects(bad.api('activate-student',{token:'EDU1-'+token}),/ليست للكود الحالي/);assert.equal(bad.commits.length,0);
 const good=harness(expected);const who=await good.api('activate-student',{token:'EDU1-'+token});assert.equal(who.role,'student');assert.equal(who.remembered,true);assert.equal(good.commits.length,1);assert.equal(good.commits[0].writes.length,3);assert.equal(good.commits[0].writes[0].update.fields.labCodeTag.stringValue,expected);
 await assert.rejects(good.api('student?id=student-b'),/غير مصرح/);
});
