// Bundle only application resources, never the repository or a development server.
const fs = require('node:fs');
const path = require('node:path');
process.chdir(path.resolve(__dirname, '..'));
const out = 'www';
fs.mkdirSync(out, {recursive:true});
const sources = ['style.css','language.js','sg-postal.json','art','icons','icon.svg','manifest.webmanifest',
  'radar.js','sg-coast.js','community.js','discover.js','nearby.js','account.js','app.js','cloud-config.js','data.js','gps-ui.js','gps.js','journal-ui.js',
  'journal.js','onboarding.js','routes.js','trackstore.js','ios-bridge.js'];
for (const f of sources) fs.cpSync(f,path.join(out,f),{recursive:true});
fs.copyFileSync('node_modules/@supabase/supabase-js/dist/umd/supabase.js','www/supabase.js');
const html = fs.readFileSync('index.html','utf8')
  .replace(/<script src="https:.*supabase\.js"><\/script>/,'<script src="supabase.js"></script>')
  .replace(/<script src="https:.*accounts.google.com.*<\/script>/,'')
  .replace(/<link [^>]+href="https:[^>]+>/g,'')
  .replace('<head>',`<head>
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data: https:; connect-src 'self' https://*.supabase.co wss://*.supabase.co https://api.data.gov.sg https://api-open.data.gov.sg https://nominatim.openstreetmap.org https://api.open-meteo.com https://overpass-api.de">`)
  .replace('<script src="gps.js','<script src="ios-bridge.js?v=verse1"></script>\n<script src="gps.js');
fs.writeFileSync('www/index.html',html);
