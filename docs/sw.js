const CACHE='omar-edu-shell-20261231-4';
const files=['./','./index.html','./styles.css','./core.js','./api.js','./app.js','./native.js','./weekly.js','./lab-admin.js','./voice.js','./xlsx-browser.js','./qr-local.js','./demo.js','./install.js','./manifest.webmanifest','./icon-192.png','./icon-512.png'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(c=>c.addAll(files)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('omar-edu-shell-')&&k!==CACHE).map(k=>caches.delete(k))))));
self.addEventListener('fetch',event=>{const url=new URL(event.request.url);if(event.request.method!=='GET'||url.origin!==self.location.origin||!url.pathname.startsWith(new URL('./',self.location.href).pathname))return;if(url.pathname.endsWith('/config.js'))return;event.respondWith(fetch(event.request).catch(()=>caches.match(event.request).then(r=>r||Response.error())))});
