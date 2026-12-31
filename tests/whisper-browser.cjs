const assert=require('node:assert/strict'),{chromium}=require('playwright'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
(async()=>{
const dir=path.resolve(__dirname,'../docs');const requests=[];let denyAssets=false;
const server=http.createServer((req,res)=>{const n=new URL(req.url,'http://localhost').pathname,f=path.resolve(dir,'.'+(n==='/'?'/index.html':n));requests.push(n);if(denyAssets&&n.includes('/voice-assets/')){res.writeHead(503).end();return;}if(!f.startsWith(dir+'/')||!fs.existsSync(f)||!fs.statSync(f).isFile()){res.writeHead(404).end();return;}const type={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.wasm':'application/wasm','.json':'application/json','.css':'text/css','.png':'image/png','.webmanifest':'application/manifest+json'};res.setHeader('Content-Type',type[path.extname(f)]||'application/octet-stream');res.setHeader('Content-Length',fs.statSync(f).size);fs.createReadStream(f).pipe(res)});await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,headless:true,args:['--no-sandbox']});
try{
 const page=await browser.newPage({viewport:{width:390,height:844}});const errors=[],external=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'||m.type()==='warning')console.log('browser:',m.text().slice(0,250))});page.on('request',r=>{if(!r.url().startsWith('http://127.0.0.1:'))external.push(r.url())});
 await page.goto('http://127.0.0.1:'+server.address().port+'/?demo=1');
 // Production registers on HTTPS only. Loopback is a secure context, manually register SW.
 await page.evaluate(async()=>{await navigator.serviceWorker.register('./sw.js');await navigator.serviceWorker.ready;});
 await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
 await page.getByRole('button',{name:'الأوامر الصوتية'}).click();
 await page.getByRole('button',{name:'تنزيل حزمة Whisper',exact:false}).waitFor();
 await page.getByText('نزّل الحزمة مرة واحدة',{exact:false}).waitFor();
 assert.equal(requests.filter(x=>x.includes('/voice-assets/')).length,0,'model not downloaded on open');
 await page.getByRole('button',{name:'تنزيل حزمة Whisper',exact:false}).click();
 await page.getByText('الحزمة جاهزة على الجهاز',{exact:false}).waitFor({timeout:100000});
 assert.equal(await page.getByRole('button',{name:'تحدث عبر Whisper',exact:false}).isEnabled(),true);
 console.log('PASS: lazy model download, hashes, cache, and enabled record UI');
 denyAssets=true;
 await page.reload();await page.getByRole('button',{name:'الأوامر الصوتية'}).click();await page.getByText('الحزمة محفوظة على الجهاز',{exact:false}).waitFor();
 const output=await page.evaluate(()=>new Promise((resolve,reject)=>{const w=new Worker('./whisper-worker.js?v=1.2',{type:'module'});const t=setTimeout(()=>{w.terminate();reject(Error('timeout'))},120000);w.onerror=e=>{clearTimeout(t);reject(Error(e.message));};w.onmessage=e=>{if(e.data.type==='progress'){console.log(e.data.message);return}clearTimeout(t);w.terminate();resolve(e.data);};const audio=new Float32Array(16000);for(let i=0;i<audio.length;i++)audio[i]=0.005*Math.sin(i*2*Math.PI*220/16000);w.postMessage({type:'transcribe',job:1,audio},[audio.buffer]);}));
 console.log('Worker output:',output);assert.equal(output.type,'result');assert.equal(typeof output.text,'string');assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
 console.log('PASS: actual WASM Whisper inference, cached assets, network asset endpoint unavailable, zero external requests');
}finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
