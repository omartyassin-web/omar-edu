const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),{webcrypto}=require('node:crypto'),core=require('../docs/core.js');
const src=fs.readFileSync(require.resolve('../docs/lab-admin.js'),'utf8');
test('legacy seed is idempotent, preserves existing group and student, maps unique old group',()=>{
 let state=core.empty();
 state=core.mutate(state,'groups',{name:'طلاب الدورة الشتوية',term:'قديم'},{uuid:()=> 'old-winter'}).state;
 let n=0; const uuid=()=> 'new'+(++n);
 state=core.mutate(state,'groups',{name:'مجموعة تجريبية'},{uuid}).state;
 state=core.mutate(state,'students',{name:'طالب',code:'TEST000001',group_id:'old-winter',total:100},{uuid}).state;
 const r=core.mutate(state,'groups/ensure-legacy',{}, {uuid});
 assert.equal(r.state.groups.length,7);assert.equal(r.state.groups.find(x=>x.id==='old-winter').lab_group,'win');
 assert.deepEqual(r.state.students,state.students);assert.equal(core.legacyNeeded(r.state.groups),false);
 const repeat=core.mutate(r.state,'groups/ensure-legacy',{}, {uuid});assert.deepEqual(repeat.state.groups,r.state.groups);
 const g=r.state.groups.find(x=>x.name==='مجموعة تجريبية');assert.equal(core.labGroupKey(g),'edu_'+g.id);
 const cat=core.groupCatalog(r.state.groups);assert.equal(cat.length,7);assert.equal(cat.find(x=>x.k==='win').n,'طلاب الدورة الشتوية');
 assert.ok(cat.every(x=>Object.keys(x).sort().join(',')==='a,k,n'));
});
test('catalogue patch carries names and stable IDs only; unchanged catalog is not written twice',async()=>{
 const catalogDoc={};const calls=[];const response=(status,body)=>({ok:status===200,status,json:async()=>body});
 const fetch=async(url,o={})=>{const u=new URL(url),method=o.method||'GET';calls.push({url:u,method,body:o.body});
 if(u.hostname==='identitytoolkit.googleapis.com')return response(200,{localId:'mock',idToken:'mock',refreshToken:'mock',expiresIn:'3600'});
 if(u.pathname.endsWith('/codes'))return response(200,{documents:[]});
 if(u.pathname.endsWith('/ann/__edu_group_catalog_v1')){
  if(method==='GET')return catalogDoc.fields?response(200,catalogDoc):response(404,{});
  assert.equal(u.searchParams.get('currentDocument.exists'),'false');catalogDoc.fields=JSON.parse(o.body).fields;catalogDoc.updateTime='time';return response(200,catalogDoc);
 }throw Error('unexpected mock request');
 };
 const ctx=vm.createContext({fetch,URL,URLSearchParams,crypto:webcrypto,OmarManagementCore:core,localStorage:{getItem:()=>null,setItem(){},removeItem(){}}});vm.runInContext(src,ctx);const lab=ctx.OmarLabAdmin;
 await lab.login('mock@example.invalid','mock',false);const groups=[{id:'abc',name:'مجموعة أ',archived:0},{id:'legacy',lab_group:'win',name:'الشتوية',archived:0}];
 await lab.syncGroupCatalog(groups);await lab.syncGroupCatalog(groups);
 assert.equal(calls.filter(x=>x.method==='PATCH').length,1);assert.deepEqual(Object.keys(catalogDoc.fields).sort(),['catalog','type']);
 assert.equal(lab.boards.edu_abc,'مجموعة أ');
 const updated=Array.from(lab.replaceBoardGroups(['six','win','unknown-nonboard'],['edu_abc']));
 assert.deepEqual(updated,['six','unknown-nonboard','edu_abc']);assert.throws(()=>lab.replaceBoardGroups(['six'],['wb']),/مجموعة/);
});
