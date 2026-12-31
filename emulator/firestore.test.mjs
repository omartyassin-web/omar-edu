import {test,before,after} from 'node:test';
import {readFileSync} from 'node:fs';
import {initializeTestEnvironment,assertSucceeds,assertFails} from '@firebase/rules-unit-testing';
import {doc,getDoc,setDoc,writeBatch,collection,getDocs,deleteDoc,updateDoc} from 'firebase/firestore';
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
  await seed('eduInvitesV1/'+token,{studentId:sid,expires:Date.now()+3600000,usedBy:''});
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
 await assertSucceeds(getDoc(doc(student,'eduStudentV1/'+sid)));
 await assertFails(getDoc(doc(student,'eduStudentV1/student-b')));
 await assertFails(getDoc(doc(other,'eduInvitesV1/'+token)));
 await assertFails(setDoc(doc(other,'eduAccessV1/other'),a));
 await assertFails(updateDoc(doc(student,'eduStudentV1/'+sid),{payload:'modified'}));
 await assertSucceeds(deleteDoc(doc(owner,'eduBindingsV1/'+sid)));
 await assertFails(getDoc(doc(student,'eduStudentV1/'+sid)));
});
