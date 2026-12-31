/* Fill with the NEW, independent project's public Firebase web config.
   Never put account passwords, service-account keys or student records here. */
globalThis.OMAR_MANAGEMENT_FIREBASE = {
  enabled: true,
  projectId: 'omar-edu',
  apiKey: 'AIzaSyDqu4oUpKBge6zono1M-vgeZHw29nZ4rNk',
  pilot: true,
  whatsapp: '',
  labUrl: 'https://omartyassin-web.github.io/omar-lab/'
};
if(new URLSearchParams(location.search).get('entry')==='student') globalThis.OMAR_MANAGEMENT_FIREBASE.entry='student';
