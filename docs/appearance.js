'use strict';
(function(){
 const KEY='omar-edu-theme',root=document.documentElement;
 let stored='dark';try{stored=localStorage.getItem(KEY)||'dark'}catch{}
 function apply(theme){theme=theme==='light'?'light':'dark';root.dataset.theme=theme;try{localStorage.setItem(KEY,theme)}catch{}const b=document.getElementById('edu-theme');if(b){b.textContent=theme==='light'?'☾ داكن':'☀ فاتح';b.setAttribute('aria-label',theme==='light'?'تفعيل المظهر الداكن':'تفعيل المظهر الفاتح');}const m=document.querySelector('meta[name=theme-color]');if(m)m.content=theme==='light'?'#f0f6fc':'#0b1730';}
 window.eduSetTheme=apply;apply(stored);
 document.getElementById('edu-theme')?.addEventListener('click',()=>apply(root.dataset.theme==='light'?'dark':'light'));
 const paths={
  morning:['M12 3v3m0 12v3M3 12h3m12 0h3M5.6 5.6l2.1 2.1m8.6 8.6 2.1 2.1m0-12.8-2.1 2.1m-8.6 8.6-2.1 2.1','M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z'],
  exams:['M5 3h14v18H5zM8 7h8m-8 4h5m-5 4h2m3 1 2 2 4-5'],
  bell:['M18 8a6 6 0 0 0-12 0c0 5-3 6-3 8h18c0-2-3-3-3-8ZM10 20a2 2 0 0 0 4 0'],
  whatsapp:['M3 21l1.3-4A9 9 0 1 1 8 20ZM8 9c1 4 4 7 8 7l2-2-4-2-1 2-3-3 1-1-2-3Z'],
  tasks:['M7 4h10v3H7z','M7 6H5v15h14V6h-2','M8 12h8M8 16h5'],
  registration:['M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM2 21v-3a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v3','M19 7v6m-3-3h6'],
  voice:['M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0Z','M5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-4 0h8'],
  groups:['M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z'],
  students:['M3 4h18v16H3z','M12 9a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0ZM5.5 16v-1a4 4 0 0 1 8 0v1M15 9h4m-4 4h4m-4 4h3'],
  'lab-admin':['M10.5 14.5a5.5 5.5 0 1 1 3-5L22 9v4h-3v3h-3v-3h-3.5','M7 9h.01'],
  grades:['M5 3h14v18H5zM8 7h8M8 11h8M8 15l2 2 5-5'],
  finance:['M3 7h18v13H3zM3 7l14-4v4M15 12h6v4h-6zM16 14h.01'],
  absence:['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z','M12 7v5l3 2M8 16l8-8'],
  events:['M3 6h18v15H3zM7 3v6m10-6v6M3 11h18M7 15h3m4 0h3m-10 3h3'],
  notes:['M5 3h11l3 3v15H5zM15 3v4h4M8 11h8m-8 4h8m-8 3h5'],
  accounts:['M12 3 21 7v6c0 5-4 7-9 9-5-2-9-4-9-9V7Z','M9 12l2 2 4-4'],
  reports:['M4 3h16v18H4zM8 17v-4m4 4V9m4 8V6'],
  messages:['M3 4h18v13H9l-6 4Z','M7 8h10M7 12h7'],
  audit:['M5 4h14v16H5zM8 8h8m-8 4h8m-8 4h8']
 };
 window.eduIcon=id=>{const ns='http://www.w3.org/2000/svg',holder=document.createElement('span');holder.className='edu-icon icon-'+id;const svg=document.createElementNS(ns,'svg');for(const [k,v] of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.65','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'}))svg.setAttribute(k,v);for(const d of paths[id]||paths.audit){const p=document.createElementNS(ns,'path');p.setAttribute('d',d);svg.append(p)}holder.append(svg);return holder;};
})();
