const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const v=require('../docs/voice.js');
test('Iraqi and standard commands: exact student, draft types, Arabic numbers, ambiguity and date rollover',()=>{
 const s=[{id:'a',name:'أحمد محمد',code:'TEST0001'},{id:'b',name:'علي أحمد',code:'TEST0002'}],d='2026-12-31';
 assert.deepEqual(v.command('أحمد محمد غايب',s,d),{kind:'absence',studentId:'a',value:null,day:d});
 assert.equal(v.command('سجل دفعة أحمد محمد مية وخمسين ألف',s,d).value,150000);
 assert.equal(v.command('درجة أحمد محمد ١٨',s,d).value,18);
 assert.equal(v.command('درجة أحمد محمد ثمنتعش',s,d).value,18);
 assert.equal(v.command('سجل دفعة أحمد محمد رقم غير واضح',s,d).value,null);
 assert.equal(v.command('سجل غياب أحمد محمد',s.concat({...s[0],id:'c'}),d).studentId,'');
 assert.equal(v.command('افتح الدرجات',s,d).target,'grades');
 assert.equal(v.command('موعد اجتماع باجر الساعة 5 مساء',s,d).start,'2027-01-01T17:00');
 assert.equal(v.command('موعد اجتماع باجر الساعة مجهول',s,d).start,'');
 assert.equal(v.amount('صفر ألف'),0);
});
test('speech will not start a browser recognizer without local-only capability or local language pack',async()=>{
 const src=fs.readFileSync(require('node:path').join(__dirname,'../docs/voice.js'),'utf8');
 let started=0;class Legacy{start(){started++}};const c=vm.createContext({SpeechRecognition:Legacy,setTimeout,clearTimeout});vm.runInContext(src,c);assert.equal((await c.OmarVoice.speakToText('ar-IQ',{})).ok,false);assert.equal(started,0);
 class Offline{static async available(o){assert.equal(o.processLocally,true);return 'downloadable'}constructor(){this.processLocally=false}start(){started++}}
 const ctx=vm.createContext({SpeechRecognition:Offline,setTimeout,clearTimeout});vm.runInContext(src,ctx);assert.equal((await ctx.OmarVoice.speakToText('ar-IQ',{})).downloadable,true);assert.equal(started,0);
 class Ready{static async available(o){assert.equal(o.processLocally,true);return 'available'}constructor(){this.processLocally=false}start(){assert.equal(this.processLocally,true);started++;this.onresult({results:[[{transcript:'افتح الدرجات'}]]})}abort(){}}
 const ctx2=vm.createContext({SpeechRecognition:Ready,setTimeout,clearTimeout});vm.runInContext(src,ctx2);assert.equal((await ctx2.OmarVoice.speakToText('ar-IQ',{})).text,'افتح الدرجات');assert.equal(started,1);
});
test('download button uses actual local install API and checks the installed status',async()=>{
 const src=fs.readFileSync(require('node:path').join(__dirname,'../docs/voice.js'),'utf8');let status='downloadable',installs=0,starts=0;
 class Recognizer{constructor(){this.processLocally=false}static async available(o){assert.equal(o.processLocally,true);return status}static async install(o){assert.equal(o.processLocally,true);assert.equal(o.langs[0],'ar-EG');installs++;status='available';return true}start(){assert(this.processLocally);starts++;this.onresult({results:[[{transcript:'افتح الدرجات'}]]})}abort(){}}
 const ctx=vm.createContext({SpeechRecognition:Recognizer,setTimeout,clearTimeout});vm.runInContext(src,ctx);assert.equal((await ctx.OmarVoice.packStatus('ar-EG')).status,'downloadable');assert.equal((await ctx.OmarVoice.installLocal('ar-EG')).status,'available');assert.equal(installs,1);assert.equal((await ctx.OmarVoice.speakToText('ar-EG',{})).ok,true);assert.equal(starts,1);
 status='unavailable';assert.equal((await ctx.OmarVoice.packStatus('ar-IQ')).status,'unavailable');
});
test('unavailable browser cannot promise download; Android bridge uses only local operations',async()=>{
 const src=fs.readFileSync(require('node:path').join(__dirname,'../docs/voice.js'),'utf8');const legacy=vm.createContext({setTimeout,clearTimeout});vm.runInContext(src,legacy);assert.equal((await legacy.OmarVoice.installLocal('ar-IQ')).status,'unsupported');
 let context,actions=[];const bridge={voiceLocal(id,action,lang){actions.push([action,lang]);queueMicrotask(()=>context.OmarVoice._nativeReply(id,action==='speak'?{status:'available',ok:true,text:'افتح الدرجات'}:{status:action==='install'?'downloading':'downloadable'}))}};
 context=vm.createContext({OmarEduNative:bridge,setTimeout,clearTimeout});vm.runInContext(src,context);assert.equal((await context.OmarVoice.packStatus('ar-SA')).status,'downloadable');assert.equal((await context.OmarVoice.installLocal('ar-SA')).status,'downloading');assert.equal((await context.OmarVoice.speakToText('ar-SA',{})).text,'افتح الدرجات');assert.deepEqual(actions,[['check','ar-SA'],['install','ar-SA'],['speak','ar-SA']]);
 const native=fs.readFileSync(require('node:path').join(__dirname,'../app/src/main/java/iq/omar/edu/EduVoiceController.java'),'utf8');assert.match(native,/createOnDeviceSpeechRecognizer/);assert.doesNotMatch(native,/\.createSpeechRecognizer\(/);assert.match(native,/triggerModelDownload/);
 const ui=fs.readFileSync(require('node:path').join(__dirname,'../docs/app.js'),'utf8');assert.match(ui,/تنزيل حزمة اللغة المحلية/);assert.doesNotMatch(ui,/pack\.hidden/);
});
