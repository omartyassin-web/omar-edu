const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),crypto=require('node:crypto').webcrypto;
const core=require('../docs/core.js');
test('group assignment, module grant draft, archive and profile isolation',()=>{
 let d=core.empty();const doIt=(p,b)=>{const r=core.mutate(d,p,b);d=r.state;return r.id};
 const group=doIt('groups',{name:'مجموعة تجريبية'});
 const sid=doIt('students',{name:'طالب وهمي',group_id:group,code:'DEMO0001',total:100});
 doIt('students/lab-access',{id:sid,modules:['simulations','lessons'],board_group:'demo-a'});
 assert.equal(d.students[0].lab_access.status,'pending');
 assert.equal(d.students[0].lab_access.board_group,'demo-a');
 assert.equal(core.profile(d,sid).student.lab_access,undefined);
 assert.equal(core.profile(d,sid).student.code,undefined);
 assert.throws(()=>doIt('students/lab-access',{id:sid,modules:['admin'],board_group:'demo-a'}));
 assert.deepEqual(core.read(d,'backup').students,d.students);
});
test('local QR emits a valid-size monochrome matrix with quiet zone and finder patterns',()=>{
 const rects=[],canvas={width:0,height:0,setAttribute(){},getContext(){return {fillStyle:'',fillRect(...a){rects.push([this.fillStyle,...a])}}}};
 const ctx=vm.createContext({document:{createElement:()=>canvas}});
 vm.runInContext(fs.readFileSync(require.resolve('../docs/qr-local.js'),'utf8'),ctx);
 const c=ctx.OmarQR.canvas('EDU1-'+'a'.repeat(64));
 assert.equal(c.width,c.height);assert.ok(c.width>=250);assert.equal(rects[0][0],'#fff');
 const black=new Set(rects.slice(1).map(a=>a[1]+','+a[2]));
 assert.ok(black.has('28,28'));assert.ok(!black.has('35,35'));assert.ok(black.has('42,42'));
 assert.throws(()=>ctx.OmarQR.canvas('غير مسموح'));
});
test('Firestore rule contract: independent namespaces, no lab code trust, immutable owner and atomic binding',()=>{
 const s=fs.readFileSync(require.resolve('../firestore.rules'),'utf8');
 assert.ok(s.includes('eduControlV1/owner'));
 assert.ok(s.includes('getAfter(invitePath('));
 assert.ok(s.includes('getAfter(bindingPath('));
 assert.ok(s.includes('getAfter(accessPath('));
 assert.ok(s.includes('allow write, list: if false'));
 assert.ok(s.includes('request.time.toMillis()'));
 assert.ok(!s.includes('/codes/'));assert.ok(!s.includes('managementPrivateV1'));
});
