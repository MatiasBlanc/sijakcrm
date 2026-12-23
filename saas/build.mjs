import {cpSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {resolve} from 'node:path';
const out=resolve('build');rmSync(out,{recursive:true,force:true});mkdirSync(out);
cpSync('dist',out+'/demo',{recursive:true});cpSync('saas/index.html',out+'/index.html');cpSync('saas/app.mjs',out+'/app.mjs');cpSync('saas/worker.mjs',out+'/_worker.js');
writeFileSync(out+'/_routes.json',JSON.stringify({version:1,include:['/api/*'],exclude:[]}));
writeFileSync(out+'/_headers','/*\n  X-Content-Type-Options: nosniff\n  X-Frame-Options: DENY\n  Referrer-Policy: no-referrer\n  Permissions-Policy: camera=(), microphone=(), geolocation=()\n');
