const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),crypto=require('node:crypto');
const src=fs.readFileSync(require.resolve('../docs/lab-admin.js'),'utf8');
const key=Buffer.alloc(32,7).toString('base64'),sv=stringValue=>({stringValue}),iv=x=>({integerValue:String(x)}),bv=booleanValue=>({booleanValue}),av=a=>({arrayValue:{values:a.map(sv)}}),ts='2027-01-01T08:00:00.000000Z';
const makeRow=(id='STUDENT123')=>({name:'projects/omar-lab-1/databases/(default)/documents/codes/'+id,updateTime:ts,fields:{name:sv('طالب تجريبي'),groups:av(['six']),keys:{mapValue:{fields:{six:sv(key)}}},devices:av(['a']),locked:bv(true),max:iv(1),used:sv('2026-12-31')}});
function env(storage=new Map()){
 const calls=[],docs=new Map([['STUDENT123',makeRow()]]),make=(status,body)=>({ok:status>=200&&status<300,status,json:async()=>body});
 const fetch=async(raw,opts={})=>{const url=new URL(raw),method=opts.method||'GET',body=opts.body&&url.hostname==='firestore.googleapis.com'?JSON.parse(opts.body):null;calls.push({url,method,body,auth:opts.headers?.Authorization});
 if(url.hostname==='identitytoolkit.googleapis.com')return make(200,{localId:'owner',idToken:'id',refreshToken:'refresh',expiresIn:'3600'});
 if(url.hostname==='securetoken.googleapis.com')return make(200,{user_id:'owner',id_token:'fresh',refresh_token:'refresh',expires_in:'3600'});
 if(!url.pathname.includes('/projects/omar-lab-1/'))throw Error('wrong project');
 if(url.pathname.endsWith('/master/keys'))return make(200,{updateTime:ts,fields:{six:sv(key),wb:sv(key)}});
 if(url.pathname.endsWith('/documents:commit')){for(const w of body.writes){assert.equal(w.currentDocument.exists,false);const id=w.update.name.split('/').pop();if(docs.has(id))return make(409,{error:{message:'ALREADY_EXISTS'}});docs.set(id,{...w.update,updateTime:ts})}return make(200,{writeResults:[]});}
 if(url.pathname.endsWith('/codes'))return make(200,{documents:[...docs.values()]});
 const id=url.pathname.split('/').pop(),old=docs.get(id);if(!old)return make(404,{error:{message:'not found'}});
 if(method==='GET')return make(200,old);
 if(method==='PATCH'){assert.equal(url.searchParams.get('currentDocument.updateTime'),ts);const next={...old,fields:{...old.fields,...body.fields}};docs.set(id,next);return make(200,next);}
 throw Error('unexpected request '+raw+' '+method);
 };
 const context=vm.createContext({fetch,URL,URLSearchParams,crypto:crypto.webcrypto,localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},console});vm.runInContext(src,context);return {lab:context.OmarLabAdmin,calls,storage,docs};
}
test('shared legacy session restores without re-entering credentials, uses legacy project and list gate',async()=>{
 const a=env();await a.lab.login('test@example.invalid','mock-password',true);assert.equal(a.storage.size,1);const b=env(a.storage);assert.equal(await b.lab.restore(),true);assert.equal(b.calls.filter(x=>x.url.hostname==='identitytoolkit.googleapis.com').length,0);assert.equal(b.calls.filter(x=>x.url.hostname==='securetoken.googleapis.com').length,1);const rows=await b.lab.listCodes();assert.equal(rows[0].id,'STUDENT123');assert.equal('keys'in rows[0],false);assert.ok(b.calls.at(-1).url.searchParams.getAll('mask.fieldPaths').includes('max'));assert.ok(!b.calls.at(-1).url.searchParams.getAll('mask.fieldPaths').includes('keys'));b.lab.logout();assert.equal(a.storage.size,0);
});
test('unlock preserves existing devices; change limit; unlink resets and unlocks; concurrency guard',async()=>{
 const e=env();await e.lab.login('test@example.invalid','mock',true);await e.lab.editCode('STUDENT123','unlock',null,ts);assert.deepEqual(e.docs.get('STUDENT123').fields.devices,av(['a']));assert.equal(e.docs.get('STUDENT123').fields.locked.booleanValue,false);
 await e.lab.editCode('STUDENT123','max',2,ts);assert.equal(e.docs.get('STUDENT123').fields.max.integerValue,'2');await e.lab.editCode('STUDENT123','unlink',null,ts);assert.equal(e.docs.get('STUDENT123').fields.devices.arrayValue.values.length,0);assert.equal(e.docs.get('STUDENT123').fields.locked.booleanValue,false);
 await assert.rejects(e.lab.editCode('STUDENT123','lock',null,'old-time'),/تغيّر/);assert.equal(e.docs.get('STUDENT123').fields.locked.booleanValue,false);
});
test('shared issuance uses same student ID, master key selected stage only, atomic create-only writes',async()=>{
 const a=env();await a.lab.login('test@example.invalid','mock',true);const opts={levels:['six'],boards:['win'],max:2,grace:7,trial:0,perm:'sh',wm:true};
 await a.lab.previewCodes([{name:'طالب جديد',code:'NEW1234567'}],opts);assert.equal(a.docs.size,1);const r=await a.lab.createCodes([{name:'طالب جديد',code:'NEW1234567'}],opts);assert.equal(r[0],'NEW1234567');const f=a.docs.get('NEW1234567').fields;assert.deepEqual(Object.keys(f.keys.mapValue.fields),['six']);assert.equal(f.max.integerValue,'2');assert.equal(f.locked.booleanValue,false);assert.equal('total'in f,false);assert.equal('grades'in f,false);await assert.rejects(a.lab.createCodes([{name:'Duplicate',code:'NEW1234567'}],opts));assert.equal(a.docs.get('NEW1234567').fields.name.stringValue,'طالب جديد');
 await assert.rejects(a.lab.previewCodes([{name:'X'}],{...opts,levels:['wb']}),/صلاحية السبورة/);
});
