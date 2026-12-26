import {cpSync,mkdirSync,writeFileSync,rmSync,readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('build');rmSync(out,{recursive:true,force:true});mkdirSync(out);
cpSync('dist',out+'/demo',{recursive:true});const version=createHash('sha256').update(readFileSync('saas/app.mjs')).digest('hex').slice(0,12);writeFileSync(out+'/index.html',readFileSync('saas/index.html','utf8').replace('src="/app.mjs"','src="/app.mjs?v='+version+'"'));cpSync('saas/app.mjs',out+'/app.mjs');cpSync('saas/worker.mjs',out+'/_worker.js');
writeFileSync(out+'/_routes.json',JSON.stringify({version:1,include:['/api/*'],exclude:[]}));
writeFileSync(out+'/_headers','/*\n  X-Content-Type-Options: nosniff\n  X-Frame-Options: DENY\n  Referrer-Policy: no-referrer\n  Permissions-Policy: camera=(), microphone=(), geolocation=()\n');

