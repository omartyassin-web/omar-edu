const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const lab=require('../docs/lab-admin.js'),weekly=require('../docs/weekly.js');
const key=Buffer.alloc(32,7).toString('base64'),template={groups:{arrayValue:{values:[{stringValue:'six'},{stringValue:'wb'}]}},keys:{mapValue:{fields:{six:{stringValue:key},wb:{stringValue:key}}}},locked:{booleanValue:false}};
test('Lab issuance only uses validated stage key and exact allowed lesson group; teacher key never included',()=>{
 const f=lab.planFields(template,{name:'Test Student',code:'DEMO123456',group_id:'g'},{stage:'six',board:'sci_m',max:1,perm:'s'});
 assert.deepEqual(f.groups.arrayValue.values.map(x=>x.stringValue),['six','sci_m']);assert.deepEqual(Object.keys(f.keys.mapValue.fields),['six']);assert.equal(f.keys.mapValue.fields.six.stringValue,key);assert.deepEqual(f.devices.arrayValue.values,[]);assert.equal(f.locked.booleanValue,false);
 assert.throws(()=>lab.planFields(template,{name:'X'},{stage:'wb',max:1}));assert.throws(()=>lab.planFields(template,{name:'X'},{stage:'six',board:'wb',max:1}));assert.throws(()=>lab.planFields(template,{name:'X'},{stage:'r4',max:1}));
});
test('Thursday 20:00 Baghdad is report cutoff; drafts only, idempotent',async()=>{
 assert.deepEqual(weekly.week(new Date('2026-12-31T16:59:00Z')),{week_start:'2026-12-18',week_end:'2026-12-24'});
 assert.deepEqual(weekly.week(new Date('2026-12-31T17:00:00Z')),{week_start:'2026-12-25',week_end:'2026-12-31'});
 let list=[],calls=[];const api=async(p,d)=>{calls.push(p);if(p==='students')return [{id:'A',archived:0}];if(p==='reports')return list;if(p==='reports/generate'){list=[{student_id:'A',...d,status:'draft'}];return {ok:true}}throw Error('unexpected')};
 assert.equal((await weekly.prepare(api,new Date('2026-12-31T17:01:00Z'))).count,1);
 await weekly.prepare(api,new Date('2026-12-31T17:02:00Z'));assert.equal(calls.filter(x=>x==='reports/generate').length,1);assert.ok(!calls.includes('reports/send'));
});
test('Android package isolated, no cleartext, no backup, no admin token in reminder',()=>{
 const manifest=fs.readFileSync(require.resolve('../app/src/main/AndroidManifest.xml'),'utf8'),java=fs.readFileSync(require.resolve('../app/src/main/java/iq/omar/edu/EduNotificationJob.java'),'utf8');
 assert.ok(manifest.includes('android:allowBackup="false"'));assert.ok(manifest.includes('android:usesCleartextTraffic="false"'));assert.ok(java.includes('"parent".equals(role)?seal(refresh):""'));assert.ok(java.includes('AndroidKeyStore'));assert.ok(java.includes('setPeriodic(60*60*1000L)'));
});
