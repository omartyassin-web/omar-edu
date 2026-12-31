const test=require('node:test'),assert=require('node:assert/strict'),T=require('../docs/tasks.js'),core=require('../docs/core.js');
const task=()=>T.task({kind:'exam',title:'المتسعات',instructions:'أجب بدقة',opens:Date.now()-1000,closes:Date.now()+3600000,questions:[{kind:'mcq',prompt:'وحدة السعة',options:['فاراد','أوم'],correct:0,max:2,rubric:'السعة بالفاراد'},{kind:'written',prompt:'اشرح',max:8,rubric:'تعريف + وحدة'}]});
test('answer key and rubric never in assigned task payload; deterministic MCQ and bounded manual score',()=>{
 const t=task(),pub=T.publicTask(t);assert(!JSON.stringify(pub).includes('correct'));assert(!JSON.stringify(pub).includes('rubric'));const submitted=T.answers(pub,{answers:{1:1,2:'جواب'},photos:[]});const r=T.assess(t,submitted,{'2':6},'راجع القانون');assert.equal(r.score,6);assert.equal(r.max,10);assert.equal(r.items[0].correct,'فاراد');assert.throws(()=>T.assess(t,submitted,{'2':9}));assert.throws(()=>T.answers(pub,{answers:{1:4}}));
});
test('homework requires a bounded JPEG attachment; no external service',()=>{
 const t=T.publicTask(T.task({kind:'homework',title:'واجب',instructions:'دفتر الفصل الأول',opens:Date.now()-100,closes:Date.now()+10000,max:10}));
 assert.throws(()=>T.answers(t,{answers:{}}));assert.throws(()=>T.answers(t,{photos:['data:image/png;base64,ABC']}));assert.throws(()=>T.answers(t,{photos:['data:image/jpeg;base64,'+'A'.repeat(250000)]}));assert.equal(T.answers(t,{photos:['data:image/jpeg;base64,AAAA']}).photos.length,1);
});
test('assigned notification and released result flow to weekly report; unrelated child absent',()=>{
 let d=core.empty(),idx=0;const f=(p,b)=>{const r=core.mutate(d,p,b,{uuid:()=>String(++idx),now:()=>new Date('2026-12-31T20:00:00+03:00').toISOString()});d=r.state;return r.id};
 const g=f('groups',{name:'A'}),sid=f('students',{name:'Test',code:'TESTCODE1',group_id:g,total:0}),other=f('students',{name:'Other',code:'TESTCODE2',group_id:g,total:0});f('tasks/assigned',{group_id:g,student_ids:[sid],title:'Exam',kind:'exam'});assert.equal(core.profile(d,sid).notifications.length,1);assert.equal(core.profile(d,other).notifications.length,0);f('tasks/result',{student_id:sid,task_id:'e1',title:'Exam',kind:'exam',day:'2026-12-31',score:7,max:10});f('reports/generate',{week_start:'2026-12-25',week_end:'2026-12-31'});assert.equal(JSON.parse(d.reports.find(x=>x.student_id===sid).snapshot).tasks[0].score,7);assert.equal(JSON.parse(d.reports.find(x=>x.student_id===other).snapshot).tasks.length,0);assert.equal(core.unshard(core.shards(d)).task_results.length,1)
});
