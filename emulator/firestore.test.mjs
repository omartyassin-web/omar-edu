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
