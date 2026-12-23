import assert from 'node:assert/strict';
import worker,{validSignature} from './worker.mjs';
const secret='test-secret',id='123456',rid='request-1',ts=String(Date.now());
const enc=new TextEncoder(),key=await crypto.subtle.importKey('raw',enc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
const sig=Buffer.from(await crypto.subtle.sign('HMAC',key,enc.encode('id:'+id+';request-id:'+rid+';ts:'+ts+';'))).toString('hex');
const request=(id,signature)=>new Request('https://sijakcrm.pages.dev/api/mp/webhook?data.id='+id,{method:'POST',headers:{'x-request-id':rid,'x-signature':'ts='+ts+',v1='+signature}});
assert.equal(await validSignature(request(id,sig),secret),true);
assert.equal(await validSignature(request('123457',sig),secret),false);
assert.equal(await validSignature(request(id,'0'.repeat(64)),secret),false);
const env={APP_ORIGIN:'https://sijakcrm.pages.dev'};
let r=await worker.fetch(new Request(env.APP_ORIGIN+'/api/health'),env);assert.equal(r.status,200);assert.equal((await r.json()).configured,false);
r=await worker.fetch(new Request(env.APP_ORIGIN+'/api/me'),env);assert.equal(r.status,401);
r=await worker.fetch(new Request(env.APP_ORIGIN+'/api/subscribe',{method:'POST',headers:{origin:'https://evil.example','content-type':'application/json'},body:'{}'}),env);assert.equal(r.status,403);
r=await worker.fetch(request(id,'0'.repeat(64)),{...env,MP_WEBHOOK_SECRET:secret});assert.equal(r.status,401);
console.log('OK: validación HMAC, rechazo de firma alterada, estado sin configuración, autenticación requerida, CSRF.');
const registration={email:'test@example.com',password:'a-long-password',first_name:'Prueba',last_name:'Demo',phone:'',occupation:'Instructor/a'};
const signup=(body)=>worker.fetch(new Request(env.APP_ORIGIN+'/api/register',{method:'POST',headers:{origin:env.APP_ORIGIN,'content-type':'application/json'},body:JSON.stringify(body)}),{...env,SUPABASE_URL:'https://example.invalid',SUPABASE_PUBLISHABLE_KEY:'test'});
const originalFetch=globalThis.fetch;
try{
 let captured;
 globalThis.fetch=async (url,opts)=>{captured=JSON.parse(opts.body);return Response.json({id:'fake'});};
 assert.equal((await signup({...registration,first_name:''})).status,400);
 assert.equal((await signup({...registration,occupation:'owner'})).status,400);
 assert.equal((await signup(registration)).status,200);
 assert.deepEqual(captured.data,{first_name:'Prueba',last_name:'Demo',phone:null,occupation:'Instructor/a'});
 assert.equal(captured.data.role,undefined);
}finally{globalThis.fetch=originalFetch}
console.log('OK: validación de registro y perfil sin privilegios.');
