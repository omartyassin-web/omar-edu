/* Native Android integration: no analytics, no automatic access prompts. */
(function(){
'use strict';
const native=globalThis.OmarEduNative;
globalThis.OmarEduDevice={
 supported:!!native,
 print(){if(native?.printPage)native.printPage();else window.print()},
 async save(blob,name){
  if(!native?.saveFile){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);return;}
  if(blob.size>20*1024*1024)throw Error('الملف أكبر من حد الحفظ المحلي (20 MB)');
  const mime=blob.type.split(';')[0],bytes=new Uint8Array(await blob.arrayBuffer());let binary='';
  for(let i=0;i<bytes.length;i+=16384)binary+=String.fromCharCode(...bytes.subarray(i,i+16384));
  native.saveFile(name,mime,btoa(binary));
 },
 async enableAlerts(){if(!native?.enableAlerts)throw Error('هذه الميزة في تطبيق Android المستقل فقط');await globalThis.omarCloudApi('device/alerts-enable',{});},
 disableAlerts(){native?.disableAlerts?.();}
};
})();
