import {writeFileSync} from 'node:fs';
const url=process.env.SUPABASE_URL||'', key=process.env.SUPABASE_PUBLISHABLE_KEY||'';
if ((url||key)&&(!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url)||!/^sb_publishable_/.test(key)))throw Error('Provide only a Supabase project URL and publishable key');
writeFileSync(new URL('../dist/config.js',import.meta.url),'window.SIJAK_CONFIG = '+JSON.stringify({supabaseUrl:url,supabasePublishableKey:key})+';\n');
