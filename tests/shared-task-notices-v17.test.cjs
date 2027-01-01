const {test}=require('node:test'),assert=require('node:assert/strict'),T=require('../docs/tasks.js');
test('student and parent notice events deterministic: due, missed, submitted, and no false missing on denied read',()=>{
 const now=Date.parse('2027-01-01T10:00:00Z'),t=(id,kind,closes,opens=now-10000000)=>({id,kind,opens,closes,title:id});
 const grants=[t('missed','homework',now-1000),t('exam','exam',now-2000),t('due','homework',now+1000),t('sent','exam',now-3000),t('unverified','homework',now-4000),t('future','exam',now+100000000,now+1000),t('later','exam',now+100000000)];
 const submissions={missed:null,exam:null,due:null,sent:{created:new Date(now-9000).toISOString()},later:null};
 const a=T.taskNotices(grants,submissions,now),b=T.taskNotices(grants,submissions,now);
 assert.deepEqual(a,b);assert.equal(a.length,4);
 assert.equal(a.find(x=>x.id==='task:missed:missed').title,'واجب غير مسلّم');
 assert.equal(a.find(x=>x.id==='task:exam:missed').title,'امتحان غير مؤدّى');
 assert.ok(a.find(x=>x.id==='task:due:due'));
 assert.ok(a.find(x=>x.id==='task:sent:submitted'));
 assert.ok(!a.some(x=>x.id.includes('unverified')||x.id.includes('future')||x.id.includes('later')));
 assert.ok(!T.taskNotices(grants,{...submissions,due:{created:new Date(now).toISOString()}},now).some(x=>x.id==='task:due:due'));
});
