/* Local-only microphone and pinned model installation. No Firebase or audio upload. */
'use strict';
(() => {
  const base = new URL('./voice-assets/v1/', document.baseURI);
  const manifestURL = new URL('manifest.json',base).href;
  const CACHE = 'omar-edu-whisper-v1';
  const MAX_SECONDS=15, MAX_AUDIO_BYTES=8*1024*1024;
  const fmt=n=>(n/1e6).toFixed(1)+' MB';
  const errorText=e=>e?.name==='NotAllowedError'?'لم يُسمح باستعمال الميكروفون. تحقق من إذن الميكروفون، أو افتح الموقع في Chrome.':e?.name==='QuotaExceededError'?'لا توجد مساحة كافية لحفظ الحزمة. حرّر مساحة ثم أعد المحاولة.':e?.message||'تعذّر تشغيل المحرك المحلي.';
  function validate(m){
    if(m?.version!=='1'||m.model!=='Xenova/whisper-tiny'||m.revision!=='5332fcc35e32a33b86612b9a57a89be7906102b1'||m.runtime!=='3.7.6'||!Array.isArray(m.files)||m.files.length!==13||!Number.isSafeInteger(m.bytes)||m.bytes<50e6||m.bytes>90e6)throw Error('ملف تعريف الحزمة غير صالح.');
    let total=0;const seen=new Set();
    for(const f of m.files){if(!/^(runtime|models)\/[A-Za-z0-9_./-]+$/.test(f.path)||f.path.includes('..')||seen.has(f.path)||!Number.isSafeInteger(f.bytes)||f.bytes<1||f.bytes>40e6||!/^[a-f0-9]{64}$/.test(f.sha256))throw Error('بيانات الحزمة غير صالحة.');total+=f.bytes;seen.add(f.path);}
    if(total!==m.bytes)throw Error('حجم الحزمة غير مطابق.');return m;
  }
  function supported(){return !!(window.isSecureContext&&window.Worker&&window.WebAssembly&&window.caches&&window.crypto?.subtle&&navigator.mediaDevices?.getUserMedia&&window.MediaRecorder&&(window.AudioContext||window.webkitAudioContext));}
  async function packStatus(){
    if(!window.caches)return null;
    try{const c=await caches.open(CACHE),r=await c.match(manifestURL);if(!r)return null;const m=validate(await r.json());for(const f of m.files)if(!await c.match(new URL(f.path,base).href))return null;return m;}catch{return null;}
  }
  async function install(progress,signal){
    if(!supported())throw Error('المتصفح لا يدعم تشغيل الحزمة المحلية. جرّب Chrome حديثاً أو نسخة التطبيق الجديدة.');
    const c=await caches.open(CACHE),stored=await packStatus();if(stored)return stored;
    const r=await fetch(manifestURL,{cache:'no-store',credentials:'omit',signal});if(!r.ok)throw Error('الحزمة لم تصل إلى الموقع بعد. حاول لاحقاً.');
    const m=validate(await r.json());let done=0;
    // Keep already verified files when interrupted; discard an invalid part on retry.
    for(const f of m.files){
      const url=new URL(f.path,base).href,existing=await c.match(url);
      if(existing&&existing.headers.get('x-omar-sha256')===f.sha256){done+=f.bytes;progress(done,m.bytes);continue;}
      if(existing)await c.delete(url);
      const res=await fetch(url,{cache:'no-store',credentials:'omit',signal});if(!res.ok)throw Error('تعذّر تنزيل أحد ملفات الحزمة. أعد المحاولة لاستكمال التنزيل.');
      const chunks=[];let received=0;
      if(res.body?.getReader){const reader=res.body.getReader();try{for(;;){const {done:end,value}=await reader.read();if(end)break;received+=value.length;if(received>f.bytes)throw Error('حجم الملف غير مطابق.');chunks.push(value);progress(done+received,m.bytes);}}finally{reader.releaseLock();}}
      else{const data=new Uint8Array(await res.arrayBuffer());chunks.push(data);received=data.length;}
      if(received!==f.bytes)throw Error('تنزيل غير مكتمل. أعد المحاولة.');
      const data=new Uint8Array(received);let offset=0;for(const chunk of chunks){data.set(chunk,offset);offset+=chunk.length;}
      const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),b=>b.toString(16).padStart(2,'0')).join('');
      if(digest!==f.sha256)throw Error('فشل التحقق من سلامة ملف الحزمة.');
      const type=f.path.endsWith('.mjs')||f.path.endsWith('.js')?'text/javascript':f.path.endsWith('.wasm')?'application/wasm':f.path.endsWith('.json')?'application/json':'application/octet-stream';
      await c.put(url,new Response(data,{headers:{'Content-Type':type,'Content-Length':String(received),'x-omar-sha256':digest}}));done+=received;progress(done,m.bytes);
    }
    await c.put(manifestURL,new Response(JSON.stringify(m),{headers:{'Content-Type':'application/json'}}));
    // Browser may decline persistent storage; cached files can still be used.
    try{await navigator.storage?.persist?.();}catch{}
    return m;
  }
  async function decode(blob){
    const Audio=window.AudioContext||window.webkitAudioContext,Offline=window.OfflineAudioContext||window.webkitOfflineAudioContext;
    const ctx=new Audio();try{
      const audio=await ctx.decodeAudioData(await blob.arrayBuffer()),length=Math.min(audio.length,Math.round(MAX_SECONDS*audio.sampleRate));
      if(!length||!Offline)throw Error('لم يتمكّن الجهاز من قراءة التسجيل.');
      const offline=new Offline(1,Math.ceil(length*16000/audio.sampleRate),16000),mono=offline.createBuffer(1,length,audio.sampleRate),out=mono.getChannelData(0);
      for(let c=0;c<audio.numberOfChannels;c++){const ch=audio.getChannelData(c);for(let i=0;i<length;i++)out[i]+=ch[i]/audio.numberOfChannels;}
      const source=offline.createBufferSource();source.buffer=mono;source.connect(offline.destination);source.start();
      return (await offline.startRendering()).getChannelData(0);
    }finally{await ctx.close().catch(()=>{});}
  }
  function attach({host,status,download,record,remove,progress,onText,onBusy=()=>{},canStart=()=>true}){
    let state='idle',ready=false,disposed=false,worker=null,stream=null,recorder=null,timer=null,abort=null,job=0,stopForResult=false;
    function message(s){if(!disposed)status.textContent=s;}
    function update(){
      if(disposed)return;
      const busy=state!=='idle';download.disabled=busy||ready;record.disabled=(!ready||busy)&&state!=='recording';remove.disabled=busy||!ready;
      record.textContent=state==='recording'?'■ إيقاف وتحويل إلى نص':'🎙 تحدث عبر Whisper';
      progress.hidden=state!=='download';onBusy(busy);
    }
    function tracks(){if(timer){clearTimeout(timer);timer=null;}stream?.getTracks().forEach(t=>t.stop());stream=null;}
    function release(){tracks();if(worker){worker.terminate();worker=null;}abort?.abort();abort=null;stopForResult=false;if(recorder&&recorder.state!=='inactive'){try{recorder.stop();}catch{}}recorder=null;}
    function idle(){state='idle';update();}
    function dispose(){if(disposed)return;disposed=true;release();observer.disconnect();document.removeEventListener('visibilitychange',hidden);window.removeEventListener('pagehide',dispose);onBusy(false);}
    function hidden(){if(document.hidden&&state!=='idle'){job++;release();idle();message('أُوقف التسجيل أو التحويل عند مغادرة الشاشة.');}}
    const observer=new MutationObserver(()=>{if(!host.isConnected)dispose();});observer.observe(document.body,{childList:true,subtree:true});
    document.addEventListener('visibilitychange',hidden);window.addEventListener('pagehide',dispose);
    function useWorker(){
      if(worker)return worker;const w=new Worker(new URL('./whisper-worker.js?v=1.2',document.baseURI),{type:'module'});worker=w;
      w.onmessage=({data})=>{
        if(disposed||!host.isConnected||data.job!==job||state!=='transcribing')return;
        if(data.type==='progress')message(data.message);
        if(data.type==='result'){idle();const t=String(data.text||'').trim();if(t){onText(t.slice(0,300));message('تم التحويل محلياً. راجع النص ثم اضغط تحليل الأمر.');}else message('لم يتعرف المحرك على كلام واضح. أعد التسجيل.');}
        if(data.type==='error'){w.terminate();worker=null;idle();message(data.message||'تعذّر التحويل محلياً.');}
      };
      w.onerror=()=>{if(disposed)return;w.terminate();worker=null;idle();message('تعذّر بدء Whisper على هذا الجهاز. حدّث Chrome أو جرّب محرك النظام.');};
      return w;
    }
    download.addEventListener('click',async()=>{
      if(disposed||state!=='idle'||ready||!canStart())return;state='download';abort=new AbortController();update();
      message('جارٍ تنزيل الحزمة والتحقق منها… قد يستغرق ذلك عدة دقائق.');
      try{const m=await install((n,total)=>{if(disposed)return;progress.max=total;progress.value=n;message('تنزيل الحزمة: '+fmt(n)+' من '+fmt(total)+' ('+Math.floor(100*n/total)+'%)');},abort.signal);if(disposed)return;ready=true;message('الحزمة جاهزة على الجهاز ('+fmt(m.bytes)+'). يمكن التحدث دون خدمة سحابية.');}
      catch(e){if(!disposed)message(errorText(e));}finally{abort=null;if(!disposed)idle();}
    });
    record.addEventListener('click',async()=>{
      if(disposed)return;
      if(state==='recording'){stopForResult=true;try{recorder.stop();}catch{tracks();idle();}return;}
      if(!ready||state!=='idle'||!canStart())return;
      state='opening';update();const current=++job;
      try{
        if(window.OmarEduNative){
          if(typeof window.OmarEduNative.armWhisperMic!=='function')throw Error('هذه النسخة من APK لا تدعم ميكروفون Whisper. حدّث التطبيق أو استخدم موقع Chrome.');
          window.OmarEduNative.armWhisperMic();
        }
        const input=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true},video:false});
        if(disposed||current!==job||document.hidden){input.getTracks().forEach(t=>t.stop());return;}
        stream=input;recorder=new MediaRecorder(stream);const chunks=[];let size=0;stopForResult=true;
        recorder.ondataavailable=e=>{if(e.data.size){size+=e.data.size;if(size<=MAX_AUDIO_BYTES)chunks.push(e.data);}};
        recorder.onerror=()=>{job++;release();idle();message('تعذّر تسجيل الصوت.');};
        recorder.onstop=async()=>{
          const accepted=stopForResult&&!disposed&&current===job;tracks();recorder=null;stopForResult=false;
          if(!accepted)return;
          if(size>MAX_AUDIO_BYTES||!chunks.length){idle();message('التسجيل فارغ أو كبير جداً.');return;}
          state='transcribing';update();message('جارٍ تجهيز الصوت محلياً…');
          try{const audio=await decode(new Blob(chunks,{type:chunks[0].type}));if(disposed||current!==job)return;let sum=0;for(const x of audio)sum+=x*x;if(Math.sqrt(sum/audio.length)<0.001){idle();message('لم يصل صوت واضح من الميكروفون.');return;}message('جارٍ تحويل التسجيل محلياً… قد يستغرق وقتاً في المرة الأولى.');useWorker().postMessage({type:'transcribe',job:current,audio},[audio.buffer]);}
          catch(e){if(current===job&&!disposed){idle();message(errorText(e));}}
        };
        recorder.start(250);state='recording';update();message('جارٍ التسجيل… اضغط إيقاف عند انتهاء الأمر (حتى 15 ثانية).');
        timer=setTimeout(()=>{if(recorder?.state==='recording')recorder.stop();},MAX_SECONDS*1000);
      }catch(e){if(!disposed&&current===job){release();idle();message(errorText(e));}}
    });
    remove.addEventListener('click',async()=>{if(disposed||state!=='idle'||!canStart()||!window.confirm('حذف حزمة Whisper من هذا الجهاز فقط؟'))return;release();await caches.delete(CACHE);ready=false;update();message('تم حذف الحزمة. يمكنك تنزيلها مجدداً.');});
    if(!supported()){download.disabled=record.disabled=remove.disabled=true;message('هذا المتصفح لا يدعم Whisper المحلي. استخدم Chrome حديثاً أو كتابة الأمر.');return dispose;}
    download.disabled=record.disabled=remove.disabled=true;
    packStatus().then(m=>{if(disposed)return;ready=!!m;update();message(m?'الحزمة محفوظة على الجهاز ('+fmt(m.bytes)+').':'نزّل الحزمة مرة واحدة (حوالي 66 MB). لا يرسل Whisper تسجيلك إلى الإنترنت.');});
    return dispose;
  }
  window.OmarWhisper=Object.freeze({attach,supported,packStatus,install});
})();
