import {test,before,after} from 'node:test';
import {readFileSync} from 'node:fs';
import {initializeTestEnvironment,assertSucceeds,assertFails} from '@firebase/rules-unit-testing';
import {doc,getDoc,setDoc,writeBatch,collection,getDocs,deleteDoc,updateDoc,serverTimestamp} from 'firebase/firestore';
let env;
const token='a'.repeat(64),sid='student-a';
before(async()=>{
 env=await initializeTestEnvironment({projectId:'demo-omar-edu',firestore:{rules:readFileSync(new URL('../firestore.rules',import.meta.url),'utf8')}});
 await env.withSecurityRulesDisabled(async ctx=>{
  const db=ctx.firestore(),seed=(p,v)=>setDoc(doc(db,p),v);
  await seed('eduControlV1/owner',{uid:'owner'});
  await seed('eduPrivateV1/revision',{nonce:'dummy'});
  await seed('eduStudentV1/student-a',{payload:'A'});
  await seed('eduStudentV1/student-b',{payload:'B'});
  await seed('eduInvitesV1/'+token,{studentId:sid,expires:Date.now()+3600000,usedBy:'',labCodeTag:'c'.repeat(64)});
  await seed('eduBindingsV1/'+sid,{inviteId:token,uid:''});
  await seed('eduAccessV1/parent',{role:'parent',studentIds:[sid],active:true,login:'PARENT01'});
 });
});
after(async()=>{await env?.cleanup()});
const auth=(uid,provider='anonymous')=>env.authenticatedContext(uid,{firebase:{sign_in_provider:provider}}).firestore();
test('owner only, parents isolated, anonymous cannot list or read unbound student',async()=>{
 const owner=auth('owner','password'),parent=auth('parent','password'),student=auth('student');
 await assertSucceeds(getDoc(doc(owner,'eduPrivateV1/revision')));
 await assertFails(getDoc(doc(parent,'eduPrivateV1/revision')));
 await assertSucceeds(getDoc(doc(parent,'eduStudentV1/student-a')));
 await assertFails(getDoc(doc(parent,'eduStudentV1/student-b')));
 await assertFails(getDocs(collection(parent,'eduStudentV1')));
 await assertFails(getDoc(doc(student,'eduStudentV1/student-a')));
 await assertFails(setDoc(doc(student,'eduControlV1/owner'),{uid:'student'}));
});
test('activation is atomic, cannot reuse or forge, revocation blocks student',async()=>{
 const student=auth('student'),other=auth('other'),owner=auth('owner','password');
 const a={role:'student',studentIds:[sid],active:true,login:'',inviteId:token};
 await assertSucceeds(getDoc(doc(student,'eduInvitesV1/'+token)));
 await assertFails(setDoc(doc(student,'eduAccessV1/student'),a));
 const batch=writeBatch(student);
 batch.update(doc(student,'eduInvitesV1/'+token),{usedBy:'student'});
 batch.set(doc(student,'eduAccessV1/student'),a);
 batch.update(doc(student,'eduBindingsV1/'+sid),{uid:'student'});
 await assertSucceeds(batch.commit());
 await assertSucceeds(getDoc(doc(owner,'eduInvitesV1/'+token))).then(d=>{if(d.data().labCodeTag!=='c'.repeat(64))throw Error('Tag modified')});
 await assertSucceeds(getDoc(doc(student,'eduStudentV1/'+sid)));
 await assertFails(getDoc(doc(student,'eduStudentV1/student-b')));
 await assertFails(getDoc(doc(other,'eduInvitesV1/'+token)));
 await assertFails(setDoc(doc(other,'eduAccessV1/other'),a));
 await assertFails(updateDoc(doc(student,'eduStudentV1/'+sid),{payload:'modified'}));
 await assertSucceeds(deleteDoc(doc(owner,'eduBindingsV1/'+sid)));
 await assertFails(getDoc(doc(student,'eduStudentV1/'+sid)));
});

test('private per-account message threads: no impersonation, no cross-child read, disabled access denied',async()=>{
 const owner=auth('owner','password'),parent=auth('parent','password'),other=auth('other','password');
 const path='eduChatV1/parent/students/student-a/messages/',body={sender:'parent',body:'Test message',created:serverTimestamp()};
 await assertSucceeds(setDoc(doc(parent,path+'m1'),body));
 await assertSucceeds(setDoc(doc(owner,path+'m2'),{...body,sender:'admin'}));
 await assertSucceeds(getDocs(collection(parent,path.slice(0,-1))));
 await assertFails(getDoc(doc(other,path+'m1')));
 await assertFails(setDoc(doc(parent,path+'fake'),{...body,sender:'admin'}));
 await assertFails(setDoc(doc(parent,'eduChatV1/parent/students/student-b/messages/no'),body));
 await assertFails(setDoc(doc(parent,'eduChatV1/other/students/student-a/messages/no'),body));
 await assertFails(setDoc(doc(parent,path+'badtime'),{...body,created:new Date(0)}));
 await assertFails(updateDoc(doc(parent,path+'m1'),{body:'changed'}));
 await assertFails(getDoc(doc(auth('student'),path+'m1')));
 await assertSucceeds(updateDoc(doc(owner,'eduAccessV1/parent'),{active:false}));
 await assertFails(getDoc(doc(parent,path+'m1')));
 await assertFails(setDoc(doc(parent,path+'m3'),body));
 await assertFails(setDoc(doc(owner,path+'m3'),{...body,sender:'admin'}));
});

test('assessments isolate answer keys and assignments; only linked student submits once during window',async()=>{
 const tid='exam-test',s='exam-student',uid='exam-device',owner=auth('owner','password'),a=auth(uid),p=auth('exam-parent','password'),other=auth('unrelated');
 const grant='eduTaskGrantsV1/'+s+'/tasks/'+tid,sub='eduTaskSubmissionsV1/'+s+'/tasks/'+tid,result='eduTaskResultsV1/'+s+'/tasks/'+tid;
 await env.withSecurityRulesDisabled(async ctx=>{const db=ctx.firestore(),put=(path,v)=>setDoc(doc(db,path),v);
  await put('eduAccessV1/'+uid,{role:'student',active:true,studentIds:[s],inviteId:'q'});await put('eduBindingsV1/'+s,{uid,inviteId:'q'});
  await put('eduAccessV1/exam-parent',{role:'parent',active:true,studentIds:[s]});
  await put('eduTasksV1/'+tid,{kind:'exam',active:true,opens:Date.now()-10000,closes:Date.now()+600000,payload:'SECRET'});
  await put(grant,{payload:'PUBLIC'});await put(result,{published:false,payload:'DRAFT'});
 });
 await assertFails(getDoc(doc(a,'eduTasksV1/'+tid)));await assertSucceeds(getDoc(doc(owner,'eduTasksV1/'+tid)));
 await assertSucceeds(getDoc(doc(a,grant)));await assertSucceeds(getDoc(doc(p,grant)));await assertFails(getDoc(doc(other,grant)));
 await assertFails(getDoc(doc(a,result)));await assertFails(getDoc(doc(p,result)));
 const body={answers:'{"1":0}',photos:[],created:serverTimestamp()};
 await assertFails(setDoc(doc(p,sub),body));await assertFails(setDoc(doc(other,sub),body));await assertFails(setDoc(doc(a,sub),{...body,photos:['bad']}));
 await assertFails(setDoc(doc(a,sub),{...body,score:100}));
 await assertSucceeds(setDoc(doc(a,sub),body));await assertFails(setDoc(doc(a,sub),body));await assertFails(updateDoc(doc(a,sub),{answers:'changed'}));
 await assertFails(updateDoc(doc(a,result),{published:true}));await assertSucceeds(updateDoc(doc(owner,result),{published:true}));await assertSucceeds(getDoc(doc(a,result)));await assertSucceeds(getDoc(doc(p,result)));await assertFails(getDoc(doc(other,result)));
 await assertSucceeds(setDoc(doc(owner,'eduTasksV1/closed'),{kind:'exam',active:true,opens:0,closes:1}));await assertSucceeds(setDoc(doc(owner,'eduTaskGrantsV1/'+s+'/tasks/closed'),{payload:'PUBLIC'}));await assertFails(setDoc(doc(a,'eduTaskSubmissionsV1/'+s+'/tasks/closed'),body));
});
test('one registration invite can be consumed atomically, with approval owner-only',async()=>{
 const owner=auth('owner','password'),candidate=auth('candidate'),other=auth('other-candidate'),t='f'.repeat(64),path='eduRegInvitesV1/'+t,app='eduRegistrationV1/'+t;
 await assertSucceeds(setDoc(doc(owner,path),{group_id:'g1',group:'A',expires:Date.now()+600000,usedBy:''}));
 await assertSucceeds(getDoc(doc(candidate,path)));await assertFails(getDocs(collection(candidate,'eduRegInvitesV1')));
 const data={uid:'candidate',name:'Test Applicant',contact:'',group_id:'g1',status:'pending',created:serverTimestamp()};
 await assertFails(setDoc(doc(candidate,app),data));
 const b=writeBatch(candidate);b.update(doc(candidate,path),{usedBy:'candidate'});b.set(doc(candidate,app),data);await assertSucceeds(b.commit());
 await assertFails(getDoc(doc(other,path)));await assertFails(getDoc(doc(candidate,app)));await assertFails(updateDoc(doc(candidate,app),{status:'approved'}));await assertSucceeds(getDoc(doc(owner,app)));await assertSucceeds(updateDoc(doc(owner,app),{status:'approved'}));
});

test('scheduled question content, start marker, individual extension and archived retry',async()=>{
 const s='secure-test-student',uid='secure-test-device',tid='secure-test-task',owner=auth('owner','password'),student=auth(uid),parent=auth('secure-test-parent','password'),other=auth('other');
 const task='eduTasksV1/'+tid, grant='eduTaskGrantsV1/'+s+'/tasks/'+tid, content='eduTaskContentV1/'+s+'/tasks/'+tid, start='eduTaskStartedV1/'+s+'/tasks/'+tid, sub='eduTaskSubmissionsV1/'+s+'/tasks/'+tid;
 await env.withSecurityRulesDisabled(async ctx=>{const db=ctx.firestore(),put=(path,v)=>setDoc(doc(db,path),v);
  await put('eduAccessV1/'+uid,{role:'student',active:true,studentIds:[s],inviteId:'secure'});await put('eduBindingsV1/'+s,{uid,inviteId:'secure'});
  await put('eduAccessV1/secure-test-parent',{role:'parent',active:true,studentIds:[s]});
  await put(task,{kind:'exam',active:true,opens:Date.now()+600000,closes:Date.now()+1200000});
  await put(grant,{payload:'METADATA'});await put(content,{payload:'QUESTIONS'});
 });
 await assertSucceeds(getDoc(doc(owner,'eduTaskContentV1/rules-probe-v18')));
 await assertSucceeds(getDoc(doc(student,grant)));await assertFails(getDoc(doc(student,content)));await assertFails(getDoc(doc(parent,content)));await assertFails(getDoc(doc(other,content)));await assertSucceeds(getDoc(doc(owner,content)));
 await assertFails(setDoc(doc(student,start),{created:serverTimestamp()}));
 await assertSucceeds(updateDoc(doc(owner,task),{opens:Date.now()-1000,closes:Date.now()-10}));
 await assertSucceeds(getDoc(doc(student,content)));await assertFails(getDoc(doc(parent,content)));
 await assertFails(setDoc(doc(student,start),{created:serverTimestamp()}));await assertSucceeds(updateDoc(doc(owner,grant),{closes:Date.now()+60000}));
 await assertSucceeds(setDoc(doc(student,start),{created:serverTimestamp()}));
 const body={answers:'{"1":0}',photos:[],created:serverTimestamp()};await assertSucceeds(setDoc(doc(student,sub),body));await assertFails(deleteDoc(doc(student,sub)));
 const batch=writeBatch(owner);batch.set(doc(owner,'eduTaskAttemptsV1/'+s+'/tasks/'+tid+'/history/attempt-1'),{answers:'{"1":0}',reason:'retry'});batch.delete(doc(owner,sub));batch.delete(doc(owner,start));await assertSucceeds(batch.commit());await assertSucceeds(setDoc(doc(student,sub),body));await assertFails(getDoc(doc(student,'eduTaskAttemptsV1/'+s+'/tasks/'+tid+'/history/attempt-1')));
});
