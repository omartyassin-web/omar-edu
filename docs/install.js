// Static shell only; private records are never written to the service worker cache.
if('serviceWorker' in navigator && (location.protocol==='https:'||location.hostname==='127.0.0.1'))navigator.serviceWorker.register('./sw.js').catch(()=>{});
(function(){
 const current=document.querySelector('meta[name=omar-edu-build]')?.content;if(!current)return;
 const footer=document.getElementById('edu-update');let last=0,next=null,checking=false,loading=false;
 function reload(){if(loading||!next)return;loading=true;const url=new URL(location.href);url.searchParams.set('v',next);location.replace(url.href);}
 function present(){
  if(!footer)return;footer.replaceChildren();const b=document.createElement('button');b.type='button';b.className='update-inline';b.textContent=next?'↻ تحديث جاهز داخل التطبيق':'↻ التحقق من التحديث';b.addEventListener('click',async()=>{if(next){if(confirm('تحديث الواجهة الآن؟ احفظ أي تعديلات غير محفوظة أولاً.'))reload();}else await check(true);});footer.append(b);
 }
 async function check(manual=false){
  if(checking||!manual&&Date.now()-last<30000)return;last=Date.now();checking=true;
  try{const r=await fetch('./version.json?t='+Date.now(),{cache:'no-store',credentials:'omit'});if(!r.ok)throw Error('version');const d=await r.json();if(!/^\d{12}$/.test(d.build))throw Error('version');if(d.build>current){next=d.build;present();const safe=document.querySelector('.edu-home')&&!document.querySelector('main form')&&!document.hidden&&!location.hash;if(safe){let prior='';try{prior=sessionStorage.getItem('omar-edu-update-attempt')||''}catch{}if(prior!==next){try{sessionStorage.setItem('omar-edu-update-attempt',next)}catch{}reload();}}}else if(manual){present();const b=footer?.querySelector('button');if(b)b.textContent='✓ التطبيق محدّث';}}
  catch{if(manual){present();const b=footer?.querySelector('button');if(b)b.textContent='تعذّر التحقق، أعد المحاولة';}}finally{checking=false;}
 }
 present();check();window.addEventListener('pageshow',()=>check());document.addEventListener('visibilitychange',()=>{if(!document.hidden)check()});setInterval(()=>{if(!document.hidden)check()},300000);
})();
