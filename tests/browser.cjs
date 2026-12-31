const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
(async()=>{
const dir=path.resolve(__dirname,'../docs');
const server=http.createServer((req,res)=>{const n=new URL(req.url,'http://localhost').pathname;const f=path.resolve(dir,'.'+(n==='/'?'/index.html':n));if(!f.startsWith(dir+'/')||!fs.existsSync(f)){res.writeHead(404).end();return}const type={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.webmanifest':'application/manifest+json'};res.setHeader('Content-Type',type[path.extname(f)]||'text/plain');res.end(fs.readFileSync(f))});await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
try{
 const page=await browser.newPage({viewport:{width:390,height:844}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const url='http://127.0.0.1:'+server.address().port+'/';
 await page.goto(url);await page.getByText('لم تُربط بعد بقاعدة البيانات الجديدة.',{exact:false}).waitFor();
 await page.getByRole('link',{name:'تجربة الواجهة ببيانات وهمية'}).click();
 await page.getByRole('heading',{name:'لوحة الإدارة'}).waitFor();
 await page.getByRole('button',{name:'الطلاب والبطاقات'}).click();
 await page.getByRole('button',{name:'الملف',exact:true}).click();
 await page.getByRole('button',{name:'صلاحيات المختبر ومشاركة الدروس'}).click();
 await page.getByText('المحاكيات',{exact:true}).click();
 await page.getByRole('button',{name:'حفظ الاختيارات'}).click();
 await page.getByRole('button',{name:'تصدير بطاقة التفعيل QR'}).waitFor();
 page.once('dialog',d=>d.accept());
 await page.getByRole('button',{name:'تصدير بطاقة التفعيل QR'}).click();
 await page.locator('canvas.student-qr').waitFor();
 assert.match(await page.locator('.activation-token').innerText(),/^EDU1-[0-9a-f]{64}$/);
 const size=await page.locator('canvas').evaluate(c=>{const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;return [c.width,new Set(Array.from(d).filter((_,i)=>i%4===0)).size]});assert.ok(size[0]>100);assert.equal(size[1],2);
 await page.getByRole('button',{name:'تسجيل الخروج'}).click();
 await page.getByRole('button',{name:'عرض ولي الأمر'}).click();
 await page.getByRole('heading',{name:'بوابة ولي الأمر'}).waitFor();
 assert.equal(await page.getByRole('button',{name:'الإعدادات'}).count(),0);
 assert.equal(await page.getByText('طالب تجريبي',{exact:true}).count()>0,true);
 assert.deepEqual(errors,[]);
 console.log('PASS: configuration gate, responsive admin/parent views, permissions draft, QR pixels, role separation, no page errors');
}finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
