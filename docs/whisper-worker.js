/* Dedicated worker: public, same-origin assets only; no account or cloud API. */
'use strict';
const assetBase=new URL('./voice-assets/v1/',import.meta.url);
const CACHE='omar-edu-whisper-v1';
let pipe=null,loading=null,busy=false;
async function initialize(job){
  const cache=await caches.open(CACHE),manifest=await cache.match(new URL('manifest.json',assetBase).href);
  if(!manifest)throw Error('نزّل حزمة Whisper أولاً.');
  const m=await manifest.json();
  for(const f of m.files)if(!await cache.match(new URL(f.path,assetBase).href))throw Error('الحزمة ناقصة. أعد تنزيلها.');
  self.postMessage({type:'progress',job,message:'تهيئة نموذج Whisper المحلي…'});
  const {pipeline,env}=await import('./voice-assets/v1/runtime/transformers.min.js');
  env.allowRemoteModels=false;env.allowLocalModels=true;env.localModelPath=new URL('models/',assetBase).href;
  env.useBrowserCache=false;env.useFSCache=false;env.useCustomCache=true;
  env.customCache={match:async key=>{try{const u=new URL(key,assetBase);if(u.origin!==assetBase.origin||!u.href.startsWith(assetBase.href))return;return await cache.match(u.href);}catch{return undefined;}},put:async()=>{}};
  env.backends.onnx.wasm.wasmPaths=new URL('runtime/',assetBase).href;
  env.backends.onnx.wasm.numThreads=1;env.backends.onnx.wasm.proxy=false;
  const wasm=await cache.match(new URL('runtime/ort-wasm-simd-threaded.jsep.wasm',assetBase).href);
  env.backends.onnx.wasm.wasmBinary=new Uint8Array(await wasm.arrayBuffer());
  return pipeline('automatic-speech-recognition','Xenova/whisper-tiny',{device:'wasm',dtype:'q8',local_files_only:true});
}
self.onmessage=async({data})=>{
  if(data?.type!=='transcribe'||busy||!(data.audio instanceof Float32Array)||!data.audio.length||data.audio.length>240001)return;
  busy=true;const job=data.job;
  try{
    if(!pipe){loading??=initialize(job);pipe=await loading;}
    self.postMessage({type:'progress',job,message:'Whisper يعالج الصوت على جهازك…'});
    const r=await pipe(data.audio,{language:'ar',task:'transcribe',return_timestamps:false,max_new_tokens:128});
    self.postMessage({type:'result',job,text:typeof r?.text==='string'?r.text.trim():''});
  }catch(e){console.error('Whisper local:',e?.message);pipe=null;loading=null;self.postMessage({type:'error',job,message:'تعذّر تشغيل نموذج Whisper المحلي. تحقق من الحزمة والذاكرة وحداثة المتصفح.'});}
  finally{data.audio.fill(0);busy=false;}
};
