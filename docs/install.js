// The app shell alone is cached. No Firebase requests or private data are cached.
if('serviceWorker' in navigator && location.protocol==='https:')navigator.serviceWorker.register('./sw.js').catch(()=>{});
