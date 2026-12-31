/* Fill with the NEW, independent project's public Firebase web config.
   Never put account passwords, service-account keys or student records here. */
globalThis.OMAR_MANAGEMENT_FIREBASE = {
  enabled: true,
  projectId: 'omar-edu',
  apiKey: 'AIzaSyDqu4oUpKBge6zonolM-vgeZHw29nZ4rNk',
  pilot: true,
  whatsapp: '9647725766652',
  labUrl: 'https://omartyassin-web.github.io/omar-lab/'
};
const eduParams=new URLSearchParams(location.search);
const eduEntry=eduParams.get('entry');
if(['student','admin','parent'].includes(eduEntry))globalThis.OMAR_MANAGEMENT_FIREBASE.entry=eduEntry;
if(eduEntry==='admin'&&eduParams.get('voice')==='1')globalThis.OMAR_MANAGEMENT_FIREBASE.voiceOpen='yes';
