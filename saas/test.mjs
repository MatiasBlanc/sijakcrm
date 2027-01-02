import assert from 'node:assert/strict';
import worker,{validSignature,trialUntil,hasAccess,billingReady,merchantReady,academyLogo} from './worker.mjs';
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
const registration={email:'test@example.com',password:'Prueba1!',full_name:'Prueba Demo',phone:'',occupation:'Instructor/a'};
const signup=(body)=>worker.fetch(new Request(env.APP_ORIGIN+'/api/register',{method:'POST',headers:{origin:env.APP_ORIGIN,'content-type':'application/json'},body:JSON.stringify(body)}),{...env,SUPABASE_URL:'https://example.invalid',SUPABASE_PUBLISHABLE_KEY:'test'});
const originalFetch=globalThis.fetch;
try{
 let captured;
 globalThis.fetch=async (url,opts)=>{captured=JSON.parse(opts.body);return Response.json({id:'fake'});};
 assert.equal((await signup({...registration,full_name:''})).status,400);
 assert.equal((await signup({...registration,occupation:'owner'})).status,200);
 assert.equal((await signup(registration)).status,200);
 assert.deepEqual(captured.data,{full_name:'Prueba Demo'});
 assert.equal(captured.data.role,undefined);
}finally{globalThis.fetch=originalFetch}
console.log('OK: validación de registro y perfil sin privilegios.');
const authEnv={...env,SUPABASE_URL:'https://example.invalid',SUPABASE_PUBLISHABLE_KEY:'test',GOOGLE_AUTH_ENABLED:'true'};
const postAuth=(path,body,e=authEnv)=>worker.fetch(new Request(env.APP_ORIGIN+'/api/'+path,{method:'POST',headers:{origin:env.APP_ORIGIN,'content-type':'application/json'},body:JSON.stringify(body)}),e);
const callback=(cookie,code='test-code')=>worker.fetch(new Request(env.APP_ORIGIN+'/api/auth/callback?code='+code,{headers:cookie?{cookie}:{}}),authEnv);
try {
 globalThis.fetch=async (url,opts)=>Response.json({id:'fake'});
 let r=await postAuth('register',registration);
 assert.equal((await r.json()).authenticated,false);
 assert.equal(r.headers.get('set-cookie'),null);
 globalThis.fetch=async (url,opts)=>{assert.match(url,/\/auth\/v1\/verify$/);assert.deepEqual(JSON.parse(opts.body),{email:'test@example.com',token:'123456',type:'signup'});return Response.json({access_token:'otp-session',expires_in:3600,user:{email_confirmed_at:'2026-12-23'}})};
 let verified=await postAuth('verify-otp',{email:'test@example.com',token:'123456'});assert.equal(verified.status,200);assert.match(verified.headers.get('set-cookie'),/sijak_session=otp-session/);
 globalThis.fetch=async (url,opts)=>{assert.match(url,/\/auth\/v1\/resend$/);assert.deepEqual(JSON.parse(opts.body),{type:'signup',email:'test@example.com'});return Response.json({})};
 assert.equal((await postAuth('resend-otp',{email:'test@example.com'})).status,200);
 const googleResponse=await postAuth('auth/google',{});const verifier=googleResponse.headers.get('set-cookie').match(/sijak_pkce=([^;]+)/)[1];
 let r2=await callback(null);assert.equal(r2.status,303);assert.match(r2.headers.get('location'),/auth=error/);
 globalThis.fetch=async (url,opts)=>{assert.match(url,/grant_type=pkce/);assert.deepEqual(JSON.parse(opts.body),{auth_code:'test-code',code_verifier:verifier});return Response.json({access_token:'mock-token',expires_in:3600,user:{email_confirmed_at:'2026-12-23'}})};
 r2=await callback('sijak_pkce='+verifier);assert.equal(r2.status,303);assert.match(r2.headers.get('location'),/auth=success/);assert.match(r2.headers.get('set-cookie'),/sijak_session=mock-token/);
 const google=new URL((await googleResponse.json()).url);assert.equal(google.searchParams.get('provider'),'google');assert.equal(google.searchParams.get('redirect_to'),env.APP_ORIGIN+'/api/auth/callback');assert.equal(google.searchParams.get('code_challenge_method'),'s256');
 assert.equal((await postAuth('auth/google',{},env)).status,503);
 globalThis.fetch=async()=>Response.json({access_token:'confirmed',expires_in:3600,user:{email_confirmed_at:'2026-12-23'}});
 r=await postAuth('register',registration);assert.equal((await r.json()).authenticated,true);assert.match(r.headers.get('set-cookie'),/sijak_session=confirmed/);
}finally{globalThis.fetch=originalFetch}
console.log('OK: registro OTP, verificación, reenvío, Google y bloqueo sin configuración.');
try{
 let challenge;
 globalThis.fetch=async(url,opts)=>{const u=new URL(url);assert.equal(u.pathname,'/auth/v1/recover');assert.equal(u.searchParams.get('redirect_to'),env.APP_ORIGIN+'/api/auth/callback');const body=JSON.parse(opts.body);assert.equal(body.email,'test@example.com');assert.equal(body.code_challenge_method,'s256');challenge=body.code_challenge;return Response.json({})};
 const recover=await postAuth('auth/recover',{email:'test@example.com'});assert.equal(recover.status,200);
 const cookies=recover.headers.getSetCookie?.().join('; ')||recover.headers.get('set-cookie');assert.match(cookies,/sijak_pkce=/);assert.match(cookies,/sijak_auth_flow=recovery/);
 const verifier=cookies.match(/sijak_pkce=([^;]+)/)[1];assert.match(verifier,/^[A-Za-z0-9_-]{43}$/);assert.equal(typeof challenge,'string');
 globalThis.fetch=async(url,opts)=>{assert.match(url,/grant_type=pkce/);assert.deepEqual(JSON.parse(opts.body),{auth_code:'test-code',code_verifier:verifier});return Response.json({access_token:'recovery-session',expires_in:3600,user:{email_confirmed_at:'2026-12-23'}})};
 const result=await callback('sijak_pkce='+verifier+'; sijak_auth_flow=recovery');assert.match(result.headers.get('location'),/auth=recovery/);assert.match(result.headers.get('set-cookie'),/sijak_session=recovery-session/);
}finally{globalThis.fetch=originalFetch}
console.log('OK: recuperación de contraseña con PKCE y retorno a nueva contraseña.');
const proxyEnv={...authEnv,SUPABASE_PROXY_URL:'https://example.invalid/functions/v1/sijak-db',SUPABASE_PROXY_SECRET:'mock-secret'};
try{
 const userId='11111111-1111-4111-8111-111111111111',academyId='22222222-2222-4222-8222-222222222222';
 const withSession=(path,body)=>worker.fetch(new Request(env.APP_ORIGIN+'/api/'+path,{method:'POST',headers:{origin:env.APP_ORIGIN,'content-type':'application/json',cookie:'sijak_session=mock'},body:JSON.stringify(body)}),proxyEnv);
 let created,joined,requested,passwordChange;
 globalThis.fetch=async(url,opts)=>{
  const u=new URL(url),resource=u.searchParams.get('resource');
  if(u.pathname==='/auth/v1/user'){if(opts.method==='PUT')passwordChange=JSON.parse(opts.body);return Response.json({id:userId,email:'test@example.com',email_confirmed_at:'2026-12-23',user_metadata:{full_name:'Prueba Demo'}})}
  if(resource?.startsWith('academies?'))return Response.json([]);
  if(u.pathname==='/rest/v1/rpc/crm_onboarding'){assert.equal(opts.headers.Authorization,'Bearer mock');const b=JSON.parse(opts.body);if(b.p_action==='owner'){created=b;return Response.json({id:academyId})}if(b.p_action==='join'){joined=b;return Response.json({id:academyId})}if(b.p_action==='request'){requested=b;return Response.json({status:'pending'})}if(b.p_action==='generate')return Response.json({code:'a'.repeat(32)})}
  if(u.pathname==='/rest/v1/rpc/crm_dues'){assert.equal(opts.headers.Authorization,'Bearer mock');return Response.json({id:academyId})}
  throw Error('unexpected request '+url)
 };
 const owner=await withSession('onboarding/academy',{name:'Academia Demo',city:'La Serena',contact_phone:'123'});assert.equal(owner.status,201);assert.equal((await owner.json()).id,academyId);assert.deepEqual(created.p_data,{name:'Academia Demo',city:'La Serena',phone:'123',referral_code:''});
 const invite=await withSession('onboarding/team',{academy_id:academyId,action:'generate'});const {code}=await invite.json();assert.match(code,/^[a-f0-9]{32}$/);
 const member=await withSession('onboarding/join',{code});assert.equal(member.status,200);assert.equal((await member.json()).id,academyId);assert.equal(joined.p_data.code,code);
 const access=await withSession('onboarding/request',{academy_name:'Academia Demo',phone:''});assert.equal(access.status,201);assert.deepEqual(await access.json(),{status:'pending'});assert.equal(requested.p_data.name,'Academia Demo');
 const due=await withSession('dues',{academy_id:academyId,action:'create',student_id:userId,amount:30000,due_on:'2027-01-04'});assert.equal(due.status,200);
 const changed=await withSession('auth/password',{password:'Nueva1!abc'});assert.equal(changed.status,200);assert.deepEqual(passwordChange,{password:'Nueva1!abc'});
}finally{globalThis.fetch=originalFetch}
console.log('OK: alta transaccional, códigos hash, unión como instructor, solicitud pendiente y cambio de contraseña.');
try {
 globalThis.fetch=async(url,opts)=>{assert.equal(new URL(url).searchParams.get('resource'),'academies?select=id&limit=0');assert.equal(opts.headers['x-sijak-proxy-secret'],'mock-secret');assert.equal(opts.headers.apikey,'test');assert.equal(opts.headers.Authorization,undefined);return Response.json([])};
 let health=await worker.fetch(new Request(env.APP_ORIGIN+'/api/health'),proxyEnv);
 assert.equal((await health.json()).database,true);
 globalThis.fetch=async()=>Response.json({}, {status:401});
 health=await worker.fetch(new Request(env.APP_ORIGIN+'/api/health'),proxyEnv);assert.equal((await health.json()).database,false);
} finally {globalThis.fetch=originalFetch}
console.log('OK: conexión server-to-server y verificación real de disponibilidad.');
try{
 for(const [error_code,status,expected,pattern] of [
  ['invalid_credentials',400,401,/Correo o contraseña incorrectos/],
  ['email_not_confirmed',400,403,/Confirma tu correo/],
  ['over_request_rate_limit',429,429,/Demasiados intentos/]
 ]) {
  globalThis.fetch=async()=>Response.json({error_code,msg:"PRIVATE_DETAIL"},{status});
  const r=await postAuth('login',{email:'test@example.com',password:'incorrect-test-password'});
  assert.equal(r.status,expected);const result=await r.json();assert.match(result.error,pattern);assert.doesNotMatch(result.error,/PRIVATE_DETAIL/);
 }
 globalThis.fetch=async()=>Response.json({error_code:'email_address_not_authorized'},{status:403});
 const r=await postAuth('register',registration);assert.equal(r.status,503);assert.match((await r.json()).error,/envío de correos/);
}finally{globalThis.fetch=originalFetch}
console.log('OK: errores de autenticación comprensibles y sin detalles sensibles.');

try {
 let called=0;
 globalThis.fetch=async()=>{called++;return Response.json({id:'fake'})};
 for(const password of ['Ab1!','1234567','', 'x'.repeat(129)]){
  assert.equal((await signup({...registration,password})).status,400);
 }
 assert.equal(called,0);
 assert.equal((await signup({...registration,password:'Prueba1!'})).status,200);
 assert.equal(called,1);
}finally{globalThis.fetch=originalFetch}
console.log('OK: mínimo de ocho caracteres y límite máximo.');
try {
 const userId='11111111-1111-4111-8111-111111111111',academyId='22222222-2222-4222-8222-222222222222';
 let captured;
 globalThis.fetch=async(url,opts)=>{
  if(url.includes('/auth/v1/user'))return Response.json({id:userId,email:'test@example.com',email_confirmed_at:'2026-12-23'});
  const resource=new URL(url).searchParams.get('resource');
  if(resource.startsWith('academies?'))return Response.json([]);
  assert.equal(resource,'rpc/crm_create_academy');
  captured=JSON.parse(opts.body); return Response.json(academyId);
 };
 const body={name:'Academia Demo',country:'Chile',city:'La Serena',student_range:'1–20',disciplines:['Taekwon-Do ITF','Boxeo','Boxeo']};
 const createAcademy=b=>worker.fetch(new Request(env.APP_ORIGIN+'/api/academies',{method:'POST',headers:{origin:env.APP_ORIGIN,'content-type':'application/json',cookie:'sijak_session=mock'},body:JSON.stringify(b)}),proxyEnv);
 assert.equal((await createAcademy({...body,disciplines:[]})).status,400);
 assert.equal((await createAcademy({...body,disciplines:[' ']})).status,400);
 const result=await createAcademy(body);assert.equal(result.status,201);assert.deepEqual(captured.p_disciplines,['Taekwon-Do ITF','Boxeo']);assert.equal((await result.json()).id,academyId);
}finally{globalThis.fetch=originalFetch}
console.log('OK: creación de academia con varias disciplinas y deduplicación.');
const referralEnv={...env,SUPABASE_URL:'https://fake.invalid',SUPABASE_PUBLISHABLE_KEY:'mock',SUPABASE_PROXY_URL:'https://proxy.invalid',SUPABASE_PROXY_SECRET:'mock'};
const refReq=(path,body,origin=env.APP_ORIGIN)=>worker.fetch(new Request(env.APP_ORIGIN+'/api/'+path,{method:body?'POST':'GET',headers:{origin,'content-type':'application/json'},body:body?JSON.stringify(body):undefined}),referralEnv);
assert.equal((await refReq('referrals?academy=123&scope=student')).status,401);
assert.equal((await refReq('referrals/public?code=bad')).status,400);
assert.equal((await refReq('referrals/lead',{code:'a'.repeat(32),name:'Test',email:'test@example.invalid',consent:false})).status,400);
assert.equal((await refReq('referrals/lead',{code:'a'.repeat(32),name:'Test',email:'test@example.invalid',consent:true},'https://evil.invalid')).status,403);
try{
 globalThis.fetch=async(url,opts)=>{
  assert.equal(new URL(url).searchParams.get('resource'),'rpc/crm_referrals');
  const b=JSON.parse(opts.body);assert.equal(b.p_actor,null);assert.equal(b.p_data.code,'a'.repeat(32));
  if(b.p_action==='public')return Response.json({academy:'Test Academy'});
  assert.equal(b.p_action,'lead');assert.equal(b.p_data.consent,true);assert.equal(b.p_data.email,'test@example.invalid');assert.equal(b.p_data.status,undefined);assert.equal(b.p_data.reward_value,undefined);return Response.json({ok:true});
 };
 assert.equal((await (await refReq('referrals/public?code='+'a'.repeat(32))).json()).academy,'Test Academy');
 assert.equal((await refReq('referrals/lead',{code:'a'.repeat(32),name:'Test',email:'TEST@example.invalid',consent:true,status:'approved',reward_value:100})).status,201);
}finally{globalThis.fetch=originalFetch}
console.log('OK: endpoints públicos, consentimiento, CSRF, autenticación y descarte de datos de pago/recompensa manipulados.');
const uid='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',aid='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',rid2='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const accountUser={id:uid,email:'person@example.invalid',email_confirmed_at:'2026-01-01',user_metadata:{full_name:'Existing'},identities:[{provider:'email'}]};
const editEnv={...proxyEnv};
let membershipRole='owner',membershipPaid=false,patches=[],classRows=[];
const editRequest=(route,body)=>worker.fetch(new Request(editEnv.APP_ORIGIN+'/api/'+route,{method:'POST',headers:{origin:editEnv.APP_ORIGIN,'content-type':'application/json',cookie:'sijak_session=test-token'},body:JSON.stringify(body)}),editEnv);
try{
 globalThis.fetch=async(url,opts)=>{
  const u=new URL(url),res=u.searchParams.get('resource');
  if(u.pathname==='/auth/v1/user'&&opts.method==='GET')return Response.json(accountUser);
  if(u.pathname==='/auth/v1/token')return Response.json({access_token:'verified',user:accountUser});
  if(u.pathname==='/auth/v1/user'&&opts.method==='PUT'){patches.push({url,body:JSON.parse(opts.body),auth:opts.headers.Authorization});return Response.json(accountUser)}
  if(res?.startsWith('academy_members?'))return Response.json([{role:membershipRole}]);
  if(res?.startsWith('academies?')&&opts.method==='GET')return Response.json([{id:aid,paid_until:membershipPaid?'2099-01-01':'2000-01-01'}]);
  if(res==='crm_classes'&&opts.method==='POST'){classRows=JSON.parse(opts.body);return Response.json(classRows.map((row,i)=>({...row,id:String(i)})))}
  if(res==='rpc/crm_student_create_with_birth_date'){patches.push({resource:res,body:JSON.parse(opts.body)});return Response.json({id:rid2})}
  if(opts.method==='PATCH'||res==='rpc/crm_edit_class'){patches.push({resource:res,body:JSON.parse(opts.body)});return Response.json(opts.method==='PATCH'?[{id:rid2}]:{ok:true})}
  throw Error('Unexpected request '+url);
 };
 const data={academy_id:aid,name:'Academia nueva',country:'Chile',city:'Coquimbo',disciplines:['Boxeo','Karate'],student_range:'1–20',contact_email:'contacto@example.invalid',paid_until:'2099-01-01',role:'owner'};
 assert.equal((await editRequest('academies/edit',data)).status,200);
 assert.deepEqual(patches.at(-1).body,{name:'Academia nueva',country:'Chile',city:'Coquimbo',discipline:'Boxeo',disciplines:['Boxeo','Karate'],student_range:'1–20',contact_email:'contacto@example.invalid'});
 assert.equal((await editRequest('academies/edit',{...data,logo_data:null})).status,200);assert.equal(patches.at(-1).body.logo_data,null);membershipRole='member';assert.equal((await editRequest('academies/edit',data)).status,403);membershipRole='owner';
 assert.equal((await editRequest('account/profile',{full_name:'New Name',phone:'123',occupation:'Instructor/a',role:'owner'})).status,200);assert.deepEqual(patches.at(-1).body,{data:{full_name:'New Name',phone:'123',occupation:'Instructor/a'}});
 assert.equal((await editRequest('account/email',{email:'new@example.invalid',current_password:'test-password'})).status,200);assert.equal(patches.at(-1).auth,'Bearer verified');
 assert.equal((await editRequest('account/password',{current_password:'test-password',password:'NewPass1!',confirm_password:'different'})).status,400);
 let changed=await editRequest('account/password',{current_password:'test-password',password:'NewPass1!',confirm_password:'NewPass1!'});assert.equal(changed.status,200);assert.match(changed.headers.get('set-cookie'),/Max-Age=0/);
 assert.equal((await editRequest('students/edit',{academy_id:aid,id:rid2,name:'Alumno nuevo',email:'test@example.invalid'})).status,402);
 membershipPaid=true;
 assert.equal((await editRequest('students/edit',{academy_id:aid,id:rid2,name:'Alumno nuevo',email:'test@example.invalid'})).status,200);assert.match(patches.at(-1).resource,/academy_id=eq\.aaaaaaaa/);
 assert.equal((await editRequest('students/edit',{academy_id:aid,id:rid2,name:'Alumno nuevo',email:'test@example.invalid',birth_date:'2010-06-20'})).status,200);assert.equal(patches.at(-1).body.birth_date,'2010-06-20');
 assert.equal((await editRequest('students/edit',{academy_id:aid,id:rid2,name:'Alumno nuevo',email:'test@example.invalid',birth_date:'2010-02-30'})).status,400);
 assert.equal((await editRequest('students',{academy_id:aid,name:'Alumno nuevo',email:'test@example.invalid',birth_date:'2010-06-20'})).status,201);assert.equal(patches.at(-1).body.p_data.birth_date,'2010-06-20');
 assert.equal((await editRequest('students',{academy_id:aid,name:'Alumno nuevo',email:'test@example.invalid',birth_date:'2099-01-01'})).status,400);
 assert.equal((await editRequest('plans/edit',{academy_id:aid,id:rid2,name:'Plan nuevo',price:12000,active:false})).status,200);
 assert.equal((await editRequest('classes/edit',{academy_id:aid,id:rid2,name:'Clase nueva',starts_at:'2098-01-01T18:00:00Z',capacity:10})).status,200);assert.equal(patches.at(-1).resource,'rpc/crm_edit_class');
 const occurrences=['2098-01-05T18:00:00.000Z','2098-01-07T18:00:00.000Z','2098-01-12T18:00:00.000Z'];
 let single=await editRequest('classes',{academy_id:aid,name:'Boxeo',starts_at:occurrences[0],capacity:12});assert.equal(single.status,201);assert.equal((await single.json()).created,1);assert.equal(classRows.length,1);
 let schedule=await editRequest('classes',{academy_id:aid,name:'Boxeo',starts_at:occurrences[0],capacity:12,occurrences});assert.equal(schedule.status,201);assert.equal((await schedule.json()).created,3);assert.equal(classRows.length,3);assert.ok(classRows.every(row=>row.academy_id===aid&&row.name==='Boxeo'&&row.capacity===12));assert.deepEqual(classRows.map(row=>row.starts_at),occurrences);
 assert.equal((await editRequest('classes',{academy_id:aid,name:'Boxeo',capacity:12,occurrences:[occurrences[0],occurrences[0]]})).status,400);
 assert.equal((await editRequest('classes',{academy_id:aid,name:'Boxeo',capacity:12,occurrences:Array(101).fill(occurrences[0])})).status,400);
}finally{globalThis.fetch=originalFetch}
console.log('OK: perfil, academia por rol, reautenticación, edición operacional y creación de series de clases validada.');
// Billing mode is fail-closed; no provider calls or real funds in these tests.
const fixed=Date.parse('2027-02-01T00:00:00Z');
assert.equal(trialUntil({created_at:'2027-01-02T00:00:00Z'}),'2027-02-01T00:00:00.000Z');
assert.equal(hasAccess({created_at:'2027-01-02T00:00:00Z'},fixed-1),true);
assert.equal(hasAccess({created_at:'2027-01-02T00:00:00Z'},fixed),false);
assert.equal(hasAccess({created_at:'bad'},fixed),false);
assert.equal(hasAccess({created_at:'2026-12-01',paid_until:'2027-03-01'},fixed),true);
const mockBilling={...proxyEnv,SAAS_PRICE_CLP:'29990',MP_PLATFORM_ACCESS_TOKEN:'mock-token',MP_PLATFORM_SELLER_ID:'test-seller',MP_WEBHOOK_SECRET:secret,MP_LIVE_MODE:'false'};
assert.equal(billingReady(mockBilling),false);
assert.equal(billingReady({...mockBilling,MP_LIVE_MODE:'true',MP_PLATFORM_SELLER_ID:undefined}),false);
assert.equal(billingReady({...mockBilling,MP_LIVE_MODE:'true'}),true);
try {
 let providerCalls=0,dbWrites=0,createdAt=new Date().toISOString();
 globalThis.fetch=async(url,opts)=>{const u=new URL(url);if(u.hostname==='api.mercadopago.com'){providerCalls++;throw Error('Unexpected provider call')}if(u.pathname==='/auth/v1/user')return Response.json(accountUser);const resource=u.searchParams.get('resource');if(opts.method!=='GET'){dbWrites++;throw Error('Unexpected write')}if(resource?.startsWith('academy_members?'))return Response.json([{role:'owner'}]);if(resource?.startsWith('academies?'))return Response.json([{id:aid,created_at:createdAt}]);return Response.json([])};
 const pay=(e)=>worker.fetch(new Request(env.APP_ORIGIN+'/api/subscribe',{method:'POST',headers:{origin:env.APP_ORIGIN,'content-type':'application/json',cookie:'sijak_session=mock'},body:JSON.stringify({academy_id:aid,kind:'platform'})}),e);
 assert.equal((await pay(mockBilling)).status,503);
 assert.equal((await pay({...mockBilling,MP_LIVE_MODE:'true'})).status,409);
 assert.equal((await worker.fetch(request(id,sig),mockBilling)).status,503);
 assert.equal(providerCalls,0);assert.equal(dbWrites,0);
}finally{globalThis.fetch=originalFetch}
console.log('OK: 30 días exactos, expiración, cobro bloqueado durante prueba y webhook de pruebas sin mutación de producción.');
// Simulate provider responses locally, including a verified approved and rejected charge.
const liveMock={...mockBilling,MP_LIVE_MODE:'true'};
const paymentId='123456', subId=rid2, providerId='subscription-test';
const signedBody=(type,status)=>new Request(env.APP_ORIGIN+'/api/mp/webhook?data.id='+id,{method:'POST',headers:{'x-request-id':rid,'x-signature':'ts='+ts+',v1='+sig,'content-type':'application/json'},body:JSON.stringify({type,user_id:'test-seller',data:{id},live_mode:true})});
try{
 let capturedCheckout,recorded=[],created=false,providerStatus='approved';
 globalThis.fetch=async(url,opts)=>{const u=new URL(url),resource=u.searchParams.get('resource');
  if(u.hostname==='api.mercadopago.com'){
   if(u.pathname==='/preapproval'&&opts.method==='POST'){capturedCheckout=JSON.parse(opts.body);return Response.json({id:providerId,init_point:'https://www.mercadopago.cl/subscriptions/checkout?preapproval_id='+providerId})}
   if(u.pathname==='/authorized_payments/'+id)return Response.json({payment:{id:paymentId},preapproval_id:providerId});
   if(u.pathname==='/v1/payments/'+paymentId)return Response.json({id:paymentId,collector_id:'test-seller',currency_id:'CLP',transaction_amount:29990,live_mode:true,status:providerStatus,date_last_updated:new Date().toISOString(),date_approved:providerStatus==='approved'?new Date().toISOString():null,transaction_amount_refunded:0});
   throw Error('Unexpected mock provider path '+u.pathname);
  }
  if(u.pathname==='/auth/v1/user')return Response.json(accountUser);
  if(resource?.startsWith('academy_members?'))return Response.json([{role:'owner'}]);
  if(resource?.startsWith('academies?'))return Response.json([{id:aid,created_at:'2000-01-01'}]);
  if(resource==='crm_subscriptions'&&opts.method==='POST'){created=true;return Response.json([{id:subId}])}
  if(resource?.startsWith('crm_subscriptions?')&&opts.method==='PATCH')return Response.json([{id:subId}]);
  if(resource?.startsWith('crm_subscriptions?')&&opts.method==='GET')return Response.json(created?[{id:subId,amount:29990,merchant_id:'test-seller',kind:'platform',provider_id:providerId}]:[]);
  if(resource==='rpc/crm_record_payment'){recorded.push(JSON.parse(opts.body));return Response.json(null)}
  throw Error('Unexpected mock resource '+resource);
 };
 const checkout=await worker.fetch(new Request(env.APP_ORIGIN+'/api/subscribe',{method:'POST',headers:{origin:env.APP_ORIGIN,'content-type':'application/json',cookie:'sijak_session=mock'},body:JSON.stringify({academy_id:aid,kind:'platform'})}),liveMock);
 assert.equal(checkout.status,200);assert.equal(capturedCheckout.auto_recurring.transaction_amount,29990);assert.equal(capturedCheckout.auto_recurring.currency_id,'CLP');assert.equal(capturedCheckout.auto_recurring.frequency,1);assert.equal(capturedCheckout.external_reference,subId);
 assert.equal((await worker.fetch(signedBody('subscription_authorized_payment'),liveMock)).status,200);assert.equal(recorded.at(-1).p_status,'approved');assert.equal(recorded.at(-1).p_live_verified,true);
 providerStatus='rejected';assert.equal((await worker.fetch(signedBody('subscription_authorized_payment'),liveMock)).status,200);assert.equal(recorded.at(-1).p_status,'rejected');
}finally{globalThis.fetch=originalFetch}
console.log('OK: checkout mensual CLP, webhook firmado y pago aprobado/rechazado con proveedor simulado.');
const merchantMock={MP_LIVE_MODE:"true",MP_CLIENT_ID:"test-client",MP_CLIENT_SECRET:"test-secret",TOKEN_ENCRYPTION_KEY:"test-key",MP_PLATFORM_SELLER_ID:"test-seller",MP_WEBHOOK_SECRET:"test-webhook"};
assert.equal(merchantReady(merchantMock),true);
assert.equal(billingReady(merchantMock),false);
assert.equal(merchantReady({...merchantMock,MP_LIVE_MODE:"false"}),false);
for(const key of ["MP_CLIENT_ID","MP_CLIENT_SECRET","TOKEN_ENCRYPTION_KEY","MP_PLATFORM_SELLER_ID","MP_WEBHOOK_SECRET"])assert.equal(merchantReady({...merchantMock,[key]:undefined}),false);
const merchantHealth=await worker.fetch(new Request(env.APP_ORIGIN+"/api/health"),{...env,...merchantMock});
const merchantFlags=await merchantHealth.json();assert.equal(merchantFlags.merchantBilling,true);assert.equal(merchantFlags.billing,false);
console.log("OK: estados independientes de facturación SIJAK y cobros de academias.");

// Raster logo validation and the new single-call dashboard bootstrap.
const demoLogo="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2XcAAAAASUVORK5CYII=";
assert.equal(academyLogo(demoLogo),demoLogo);assert.equal(academyLogo(null),null);
for(const logo of ['https://evil.example/logo.png','data:image/svg+xml;base64,PHN2Zz4=','data:image/png;base64,AAAA','data:image/png;base64,'+'A'.repeat(24576),false])assert.throws(()=>academyLogo(logo));
try{
 let calls=[],captured;
 globalThis.fetch=async(url,opts)=>{
  const u=new URL(url),resource=u.searchParams.get('resource');calls.push(resource||u.pathname);
  if(u.pathname==='/auth/v1/user')return Response.json(accountUser);
  if(resource==='rpc/crm_dashboard_bootstrap'){captured=JSON.parse(opts.body);return Response.json({memberships:[{role:'owner',academies:{id:aid,name:'Test'}}],dashboard:{academy:{id:aid,created_at:'2026-12-01'},crm_students:[],crm_plans:[],crm_classes:[],crm_bookings:[],crm_subscriptions:[],crm_payments:[],connected:false}})}
  if(resource?.startsWith('academy_members?'))return Response.json([{role:'owner'}]);
  if(resource?.startsWith('academies?')&&opts.method==='GET')return Response.json([]);
  if(resource==='rpc/crm_create_academy'){captured=JSON.parse(opts.body);return Response.json(aid)}
  if(resource==='rpc/crm_referrals'){captured=JSON.parse(opts.body);return Response.json({id:aid})}
  throw Error('unexpected '+url)
 };
 const without=await worker.fetch(new Request(env.APP_ORIGIN+'/api/bootstrap'),proxyEnv);assert.equal((await without.json()).me,null);assert.equal(calls.length,0);
 const boot=await worker.fetch(new Request(env.APP_ORIGIN+'/api/bootstrap?academy='+aid,{headers:{cookie:'sijak_session=mock'}}),proxyEnv);assert.equal(boot.status,200);assert.equal((await boot.json()).dashboard.academy.id,aid);assert.deepEqual(calls,['/auth/v1/user','rpc/crm_dashboard_bootstrap']);assert.deepEqual(captured,{p_user:uid,p_academy:aid});assert.match(boot.headers.get('server-timing'),/auth;dur=.*db;dur=/);
 calls=[];const refresh=await worker.fetch(new Request(env.APP_ORIGIN+'/api/dashboard?academy='+aid,{headers:{cookie:'sijak_session=mock'}}),proxyEnv);assert.equal(refresh.status,200);assert.equal((await refresh.json()).academy.id,aid);assert.deepEqual(calls,['/auth/v1/user','rpc/crm_dashboard_bootstrap']);
 const denied=await worker.fetch(new Request(env.APP_ORIGIN+'/api/dashboard?academy=00000000-0000-4000-8000-000000000099',{headers:{cookie:'sijak_session=mock'}}),proxyEnv);assert.equal(denied.status,403);
 const formData={name:'Academia demo',country:'Chile',city:'Coquimbo',student_range:'1–20',disciplines:['Boxeo'],logo_data:demoLogo};
 assert.equal((await editRequest('academies',formData)).status,201);assert.equal(captured.p_logo_data,demoLogo);
 assert.equal((await editRequest('academies',{...formData,referral_code:'a'.repeat(32)})).status,201);assert.equal(captured.p_data.logo_data,demoLogo);
 assert.equal((await editRequest('academies',{...formData,logo_data:'data:image/svg+xml;base64,AAAA'})).status,400);
}finally{globalThis.fetch=originalFetch}
console.log('OK: logo validado, alta directa y referida; bootstrap sin llamadas innecesarias y sesión verificada.');

// Embedded card checkout: data stays tokenized, no redirect, access remains webhook-driven.
try{
 let providerCalls=0,writes=0,created=false,bodySent,role='owner',createdAt='2000-01-01',sellerTags=['test_user'],cancelled=false,paidUntil=null,earlyPayment=false,cardRejected=false,lastPatch=null;
 const embedEnv={...liveMock,MP_PLATFORM_PUBLIC_KEY:'app-public'};
 const testEnv={...embedEnv,MP_LIVE_MODE:'false',MP_TEST_MODE:'true',MP_TEST_BUYER_EMAIL:'buyer@testuser.com',MP_TEST_ACCESS_CODE:'demo-access'};
 globalThis.fetch=async(url,opts)=>{const u=new URL(url),resource=u.searchParams.get('resource');
  if(u.hostname==='api.mercadopago.com'){providerCalls++;if(u.pathname==='/users/me')return Response.json({id:'test-seller',site_id:'MLC',tags:sellerTags});if(u.pathname==='/preapproval'&&opts.method==='POST'){bodySent=JSON.parse(opts.body);if(cardRejected)return Response.json({code:'rejected'},{status:400});return Response.json({id:providerId,collector_id:'test-seller',external_reference:bodySent.external_reference,auto_recurring:bodySent.auto_recurring,status:'authorized',...(earlyPayment?{next_payment_date:new Date().toISOString()}:{})})}if(u.pathname==='/preapproval/'+providerId&&opts.method==='GET')return Response.json({id:providerId,collector_id:'test-seller',external_reference:subId,payment_method_id:'visa',card:{last_four_digits:'1234',card_number:'never expose'},payer_id:'private',card_id:'private'});if(u.pathname==='/preapproval/'+providerId&&opts.method==='PUT'){const body=JSON.parse(opts.body);if(body.card_token_id)return Response.json({id:providerId,collector_id:'test-seller',external_reference:subId,auto_recurring:{transaction_amount:29990,currency_id:'CLP'},status:'authorized'});cancelled=true;return Response.json({status:'cancelled'})}throw Error('unexpected provider URL')}
  if(u.pathname==='/auth/v1/user')return Response.json(accountUser);
  if(resource?.startsWith('academy_members?'))return Response.json([{role}]);
  if(resource?.startsWith('academies?'))return Response.json([{id:aid,created_at:createdAt,paid_until:paidUntil}]);
  if(resource==='crm_subscriptions'&&opts.method==='POST'){writes++;created=true;return Response.json([{id:subId}])}
  if(resource?.startsWith('crm_subscriptions?')&&opts.method==='PATCH'){writes++;lastPatch=JSON.parse(opts.body);if(lastPatch.status==='failed')created=false;return Response.json([{id:subId}])}
  if(resource?.startsWith('crm_subscriptions?'))return Response.json(created?[{id:subId,provider_id:providerId,kind:'platform',merchant_id:'test-seller',amount:29990,status:'authorized',payer_email:'buyer@testuser.com'}]:[]);
  throw Error('unexpected database resource')
 };
 const body={academy_id:aid,card_token_id:'a'.repeat(32),payer_email:'buyer@testuser.com',consent:true};
 const post=(path,e,b)=>worker.fetch(new Request(env.APP_ORIGIN+'/api/'+path,{method:'POST',headers:{origin:env.APP_ORIGIN,'content-type':'application/json',cookie:'sijak_session=mock'},body:JSON.stringify(b)}),e);
 assert.equal((await post('membership/checkout',mockBilling,body)).status,503);
 role='member';assert.equal((await post('membership/checkout',embedEnv,body)).status,403);role='owner';
 assert.equal((await post('membership/checkout',embedEnv,{...body,consent:false})).status,400);
 createdAt=new Date().toISOString();
 const trialCheckout=await worker.fetch(new Request(env.APP_ORIGIN+'/api/membership/checkout?academy='+aid+'&plan=academia',{headers:{cookie:'sijak_session=mock'}}),embedEnv);
 assert.equal(trialCheckout.status,200);const trialSettings=await trialCheckout.json();assert.equal(trialSettings.price,44990);assert.equal(trialSettings.plan_name,'Academia');assert.ok(Date.parse(trialSettings.first_charge_not_before)>Date.now());
 createdAt='2000-01-01';
 assert.equal(providerCalls,0);assert.equal(writes,0);
 const config=await worker.fetch(new Request(env.APP_ORIGIN+'/api/membership/checkout?academy='+aid,{headers:{cookie:'sijak_session=mock'}}),embedEnv);assert.equal(config.status,200);const settings=await config.json();assert.equal(settings.public_key,'app-public');assert.equal(settings.price,29990);assert.equal(settings.access_token,undefined);
 const result=await post('membership/checkout',embedEnv,{...body,amount:1});assert.equal(result.status,200);assert.deepEqual(await result.json(),{status:'authorized'});assert.equal(bodySent.status,'authorized');assert.equal(bodySent.card_token_id,body.card_token_id);assert.equal(bodySent.auto_recurring.transaction_amount,29990);assert.equal(writes,2);
 assert.equal((await post('membership/checkout',embedEnv,body)).status,409);assert.equal(providerCalls,1);
 const testBody={...body,access_code:'demo-access',request_id:subId};
 assert.equal((await post('membership/test-checkout',embedEnv,testBody)).status,503);
 assert.equal((await post('membership/test-checkout',testEnv,{...testBody,academy_id:undefined,access_code:'wrong'})).status,403);
 sellerTags=[];assert.equal((await post('membership/test-checkout',testEnv,testBody)).status,409);assert.equal(providerCalls,2);sellerTags=['test_user'];
 const sample=await post('membership/test-checkout',testEnv,testBody);assert.equal(sample.status,200);assert.deepEqual(await sample.json(),{test:true,status:'authorized',cancelled:true});assert.equal(cancelled,true);assert.equal(writes,2);
 const flexible={...testEnv,MP_TEST_BUYER_EMAIL:undefined};
 const before=providerCalls;assert.equal((await post('membership/test-checkout',flexible,{...testBody,payer_email:'real@example.com'})).status,403);assert.equal(providerCalls,before);
 const preflight=await worker.fetch(new Request(env.APP_ORIGIN+'/api/membership/test-checkout'),flexible);assert.equal(preflight.status,200);const publicSettings=await preflight.json();assert.equal(publicSettings.test,true);assert.equal(publicSettings.price,29990);assert.equal(publicSettings.access_token,undefined);
 sellerTags=[];assert.equal((await worker.fetch(new Request(env.APP_ORIGIN+'/api/membership/test-checkout'),flexible)).status,409);sellerTags=['test_user'];
 assert.equal((await post('membership/test-checkout',flexible,testBody)).status,200);assert.equal(writes,2);
 const academyConfig=await worker.fetch(new Request(env.APP_ORIGIN+'/api/membership/test-checkout?plan=academia'),testEnv);assert.equal((await academyConfig.json()).price,44990);
 assert.equal((await post('membership/test-checkout',testEnv,{...testBody,membership_plan:'academia',amount:1})).status,200);assert.equal(bodySent.auto_recurring.transaction_amount,44990);
 assert.equal((await post('membership/test-checkout',testEnv,{...testBody,membership_plan:'unknown'})).status,400);
 role='member';assert.equal((await post('membership/card',embedEnv,body)).status,403);role='owner';
 assert.equal((await post('membership/card',mockBilling,body)).status,503);
 assert.equal((await post('membership/card',embedEnv,{...body,consent:false})).status,400);
 const summaryRequest=()=>worker.fetch(new Request(env.APP_ORIGIN+'/api/membership/card-summary?academy='+aid,{headers:{cookie:'sijak_session=mock'}}),embedEnv);
 role='member';assert.equal((await summaryRequest()).status,403);role='owner';
 const safeSummary=await summaryRequest();assert.equal(safeSummary.status,200);assert.deepEqual(await safeSummary.json(),{brand:'Visa',last_four:'1234'});
 const cardChange=await post('membership/card',embedEnv,body);assert.equal(cardChange.status,200);assert.deepEqual(await cardChange.json(),{status:'authorized',updated:true});assert.equal(writes,2);
 // New subscriptions can be authorized while trial or paid access is still valid.
 created=false;createdAt=new Date(Date.now()-5*86400000).toISOString();let beforeWrites=writes;
 const scheduledTrial=await post('membership/checkout',embedEnv,{...body,membership_plan:'academia',amount:1});
 assert.equal(scheduledTrial.status,200);assert.equal(bodySent.auto_recurring.transaction_amount,44990);assert.equal(bodySent.auto_recurring.free_trial.frequency_type,'days');assert.ok(bodySent.auto_recurring.free_trial.frequency>=24&&bodySent.auto_recurring.free_trial.frequency<=26);assert.equal(writes,beforeWrites+2);
 assert.equal((await post('membership/checkout',embedEnv,body)).status,409);
 created=false;createdAt='2000-01-01';paidUntil=new Date(Date.now()+7*86400000).toISOString();
 const paidConfig=await worker.fetch(new Request(env.APP_ORIGIN+'/api/membership/checkout?academy='+aid,{headers:{cookie:'sijak_session=mock'}}),embedEnv);assert.equal(paidConfig.status,200);assert.equal((await paidConfig.json()).first_charge_not_before,paidUntil);
 assert.equal((await post('membership/checkout',embedEnv,{...body,membership_plan:'academia'})).status,200);assert.ok(bodySent.auto_recurring.free_trial.frequency>=6&&bodySent.auto_recurring.free_trial.frequency<=8);
 // If the provider reports an earlier charge date, cancel rather than silently authorize it.
 created=false;earlyPayment=true;cancelled=false;assert.equal((await post('membership/checkout',embedEnv,{...body,membership_plan:'academia'})).status,502);assert.equal(cancelled,true);
 // A definitively rejected card must not leave behind a blocked pending subscription.
 created=false;earlyPayment=false;cardRejected=true;
 assert.equal((await post('membership/checkout',embedEnv,body)).status,400);assert.equal(lastPatch.status,'failed');assert.equal(created,false);
 cardRejected=false;assert.equal((await post('membership/checkout',embedEnv,body)).status,200);
 cancelled=false;role='member';assert.equal((await post('cancel',embedEnv,{academy_id:aid,subscription_id:subId})).status,403);role='owner';
 assert.equal((await post('cancel',embedEnv,{academy_id:aid,subscription_id:subId})).status,200);assert.equal(cancelled,true);assert.deepEqual(lastPatch,{status:'cancelled'});

}finally{globalThis.fetch=originalFetch}
console.log('OK: checkout embebido, consentimiento, precio de servidor, acceso por rol, duplicados, aislamiento de prueba y cancelación simulada.');


{
 const orig=globalThis.fetch;let requestBody;const testEnv={...env,SUPABASE_URL:'https://example.invalid',SUPABASE_PUBLISHABLE_KEY:'test'};
 try{
  globalThis.fetch=async(url,opt)=>{assert.match(String(url),/\/rest\/v1\/rpc\/crm_portal_gallery$/);requestBody=JSON.parse(opt.body);assert.equal(opt.headers.Authorization,undefined);return Response.json({name:'Academia Demo',classes:[]})};
  let result=await worker.fetch(new Request(env.APP_ORIGIN+'/api/portal/public?slug=academia-demo'),testEnv);assert.equal(result.status,200);assert.deepEqual(requestBody,{p_action:'read',p_data:{slug:'academia-demo'}});
  result=await worker.fetch(new Request(env.APP_ORIGIN+'/api/portal/public?slug=INVALID'),testEnv);assert.equal(result.status,404);
  result=await worker.fetch(new Request(env.APP_ORIGIN+'/api/portal/public',{method:'POST',headers:{origin:'https://other.invalid','content-type':'application/json'},body:'{}'}),testEnv);assert.equal(result.status,403);
  result=await worker.fetch(new Request(env.APP_ORIGIN+'/api/portal/manage',{method:'POST',headers:{origin:env.APP_ORIGIN,'content-type':'application/json'},body:'{}'}),testEnv);assert.equal(result.status,401);
 }finally{globalThis.fetch=orig}
}
console.log('OK: portal public data RPC, input validation, origin checks and authenticated management.');

// Event routes authenticate, validate event data and pass only whitelisted fields to RLS RPC.
try {
 const aid='22222222-2222-4222-8222-222222222222', eid='33333333-3333-4333-8333-333333333333';let captured;
 globalThis.fetch=async(url,opts)=>{
  const u=new URL(url);
  if(u.pathname==='/auth/v1/user')return Response.json({id:'11111111-1111-4111-8111-111111111111',email:'qa@example.invalid',email_confirmed_at:'2026-12-27'});
  assert.equal(u.pathname,'/rest/v1/rpc/crm_agenda_events');assert.equal(opts.headers.Authorization,'Bearer mock');
  captured=JSON.parse(opts.body);return Response.json(captured.p_action==='list'?[]:{id:eid});
 };
 const events=(b,session=true)=>worker.fetch(new Request(env.APP_ORIGIN+'/api/agenda-events',{method:'POST',headers:{origin:env.APP_ORIGIN,'content-type':'application/json',...(session?{cookie:'sijak_session=mock'}:{})},body:JSON.stringify({academy_id:aid,...b})}),authEnv);
 assert.equal((await events({action:'list'},false)).status,401);
 assert.equal((await events({action:'list'})).status,200);
 assert.equal((await events({action:'create',name:'Campeonato',event_type:'bad',starts_at:'2027-01-16T15:00:00Z'})).status,400);
 assert.equal((await events({action:'create',name:'Campeonato',event_type:'championship',starts_at:'bad'})).status,400);
 assert.equal((await events({action:'create',name:'Campeonato',event_type:'championship',starts_at:'2027-01-16T15:00:00Z',role:'owner'})).status,201);
 assert.deepEqual(captured,{p_action:'create',p_data:{academy_id:aid,name:'Campeonato',event_type:'championship',starts_at:'2027-01-16T15:00:00.000Z',location:''}});
 assert.equal((await events({action:'edit',id:eid,name:'Examen',event_type:'exam',starts_at:'2027-01-17T15:00:00Z'})).status,200);
 assert.equal(captured.p_data.id,eid);
} finally {globalThis.fetch=originalFetch}
console.log('OK: authenticated event routes, validation and RLS RPC.');

// Class sessions must scope every write to the authenticated academy.
try {
 const aid='22222222-2222-4222-8222-222222222222', cid='33333333-3333-4333-8333-333333333333', sid='44444444-4444-4444-8444-444444444444';
 let role='instructor', captured, missing=false;
 const testEnv={...env,SUPABASE_URL:'https://example.invalid',SUPABASE_PUBLISHABLE_KEY:'test',SUPABASE_SERVICE_ROLE_KEY:'test'};
 globalThis.fetch=async(url,opt)=>{
  const u=new URL(url);
  if(u.pathname==='/auth/v1/user')return Response.json({id:'11111111-1111-4111-8111-111111111111',email_confirmed_at:'2026-12-27'});
  if(u.pathname==='/rest/v1/academy_members')return Response.json([{role}]);
  if(u.pathname==='/rest/v1/academies')return Response.json([{id:aid,paid_until:'2099-01-01'}]);
  assert.equal(opt.method,'POST');assert.equal(u.pathname,'/rest/v1/rpc/crm_class_session');assert.equal(opt.headers.Authorization,'Bearer mock');
  captured=JSON.parse(opt.body);
  return Response.json(missing?{error:'Alumno no inscrito.'}:{ok:true,updated:1});
 };
 const session=(body,auth=true)=>worker.fetch(new Request(env.APP_ORIGIN+'/api/class-session',{method:'POST',headers:{origin:env.APP_ORIGIN,'content-type':'application/json',...(auth?{cookie:'sijak_session=mock'}:{})},body:JSON.stringify({academy_id:aid,class_id:cid,...body})}),testEnv);
 assert.equal((await session({action:'notes',notes:'Nota',tags:[]},false)).status,401);
 role='member';assert.equal((await session({action:'notes',notes:'Nota',tags:[]})).status,403);
 role='instructor';assert.equal((await session({action:'notes',notes:'Nota',tags:['invalid']})).status,400);
 assert.equal((await session({action:'notes',notes:' Nota ',tags:['Tul']})).status,200);
 assert.deepEqual(captured,{p_action:'notes',p_data:{academy_id:aid,class_id:cid,notes:'Nota',tags:['Tul']}});
 assert.equal((await session({action:'attendance',student_id:sid,status:'invalid'})).status,400);
 assert.equal((await session({action:'attendance',student_id:sid,status:'present'})).status,200);
 assert.deepEqual(captured,{p_action:'attendance',p_data:{academy_id:aid,class_id:cid,student_id:sid,status:'present'}});
 assert.equal((await session({action:'attendance-all'})).status,200);assert.deepEqual(captured,{p_action:'attendance-all',p_data:{academy_id:aid,class_id:cid}});
 missing=true;assert.equal((await session({action:'attendance',student_id:sid,status:'absent'})).status,400);
}finally{globalThis.fetch=originalFetch}
console.log('OK: scoped class session writes, instructor permissions, attendance and notes validation.');

try {
 const aid='22222222-2222-4222-8222-222222222222', uid='11111111-1111-4111-8111-111111111111', iid='33333333-3333-4333-8333-333333333333', other='44444444-4444-4444-8444-444444444444';
 let captured, role='owner';
 const testEnv={...env,SUPABASE_URL:'https://example.invalid',SUPABASE_PUBLISHABLE_KEY:'test',SUPABASE_SERVICE_ROLE_KEY:'test'};
 globalThis.fetch=async(url,opt)=>{
  const u=new URL(url);
  if(u.pathname==='/auth/v1/user')return Response.json({id:uid,email_confirmed_at:'2026-12-27'});
  if(u.pathname==='/rest/v1/academy_members')return Response.json(u.searchParams.has('role')?[{user_id:uid},{user_id:iid}]:[{role}]);
  if(u.pathname==='/rest/v1/academies')return Response.json([{id:aid,paid_until:'2099-01-01'}]);
  if(u.pathname==='/rest/v1/rpc/crm_instructor_roster'){assert.equal(opt.headers.Authorization,'Bearer mock');return Response.json([{id:uid,name:'Juan',role}])}
  captured=JSON.parse(opt.body);
  return Response.json(u.pathname.endsWith('crm_edit_class')?{ok:true}:captured);
 };
 const send=(path,body)=>worker.fetch(new Request(env.APP_ORIGIN+'/api/'+path,{method:body?'POST':'GET',headers:{origin:env.APP_ORIGIN,'content-type':'application/json',cookie:'sijak_session=mock'},...(body?{body:JSON.stringify({academy_id:aid,name:'Juvenil',capacity:20,starts_at:'2027-01-16T20:00:00Z',...body})}:{})}),testEnv);
 assert.equal((await send('class-instructors?academy='+aid)).status,200);
 assert.equal((await send('classes',{instructor_ids:[uid,iid]})).status,201);
 assert.deepEqual(captured[0].instructor_ids,[uid,iid]);
 assert.equal((await send('classes',{instructor_ids:[other]})).status,400);
 assert.equal((await send('classes',{instructor_ids:[uid,uid]})).status,400);
 assert.equal((await send('classes/edit',{id:other,instructor_ids:[]})).status,200);
 assert.deepEqual(captured.p_instructor_ids,[]);
 role='instructor';assert.equal((await send('classes',{instructor_ids:[iid]})).status,403);
}finally{globalThis.fetch=originalFetch}
console.log("OK: instructor roster authorization, multiple assignments, foreign and duplicate rejection, clearing and role restrictions.");

try {
 const aid='22222222-2222-4222-8222-222222222222', did='33333333-3333-4333-8333-333333333333';
 let captured;
 globalThis.fetch=async(url,opt)=>{
 const u=new URL(url);if(u.pathname==='/auth/v1/user')return Response.json({id:'11111111-1111-4111-8111-111111111111',email_confirmed_at:'2026-12-27'});
 assert.equal(u.pathname,'/rest/v1/rpc/crm_register_due_amount');assert.equal(opt.headers.Authorization,'Bearer mock');captured=JSON.parse(opt.body);return Response.json({remaining:20000});
 };
 const pay=(amount,expected_amount)=>worker.fetch(new Request(env.APP_ORIGIN+'/api/dues',{method:'POST',headers:{origin:env.APP_ORIGIN,'content-type':'application/json',cookie:'sijak_session=mock'},body:JSON.stringify({academy_id:aid,action:'pay',id:did,amount,expected_amount,method:'cash'})}),authEnv);
 assert.equal((await pay(10000,30000)).status,200);assert.equal(captured.p_data.amount,10000);
 assert.equal((await pay(31000,30000)).status,400);assert.equal((await pay(0,30000)).status,400);
}finally{globalThis.fetch=originalFetch}
console.log('OK: partial payment API validates amount and stale-balance expectation.');

import assistantService,{parseAssistantResult} from './assistant-worker.mjs';
assert.deepEqual(parseAssistantResult({intent:'debt',period:'tomorrow'},['help','schedule']),{intent:'help',period:'tomorrow'});
const aiMock={LIMITS:{prepare:()=>({bind:()=>({first:async()=>({count:1})})})},AI:{run:async()=>({response:{intent:'schedule',period:'tomorrow'}})}};
const askRequest=()=>new Request('https://assistant.internal/classify',{method:'POST',body:JSON.stringify({q:'¿Qué clases tenemos mañana?',key:'a'.repeat(64),allowed:['help','schedule']})});
assert.equal((await (await assistantService.fetch(askRequest(),aiMock)).json()).period,'tomorrow');
assert.equal((await assistantService.fetch(askRequest(),{...aiMock,LIMITS:{prepare:()=>({bind:()=>({first:async()=>null})})}})).status,429);
try{
 const uid='11111111-1111-4111-8111-111111111111',aid='22222222-2222-4222-8222-222222222222';let role='owner',seen;
 globalThis.fetch=async(url,opt)=>{const u=new URL(url);if(u.pathname==='/auth/v1/user')return Response.json({id:uid,email_confirmed_at:'2026-12-27'});if(u.pathname==='/rest/v1/academy_members')return Response.json([{role}]);if(u.pathname==='/rest/v1/academies')return Response.json([{id:aid,paid_until:'2099-01-01'}]);if(u.pathname.endsWith('crm_student_portal'))return Response.json([]);if(u.pathname.endsWith('crm_discover_academies'))return Response.json([]);throw new Error('Unexpected '+u.pathname)};
 const e={...authEnv,SUPABASE_SERVICE_ROLE_KEY:"test",SIJAK_ASSISTANT:{fetch:async(url,opt)=>{seen=JSON.parse(opt.body);return Response.json({intent:'debt',period:'today'})}}};
 const ask=()=>worker.fetch(new Request(env.APP_ORIGIN+'/api/assistant',{method:'POST',headers:{origin:env.APP_ORIGIN,'content-type':'application/json',cookie:'sijak_session=mock'},body:JSON.stringify({academy_id:aid,question:'Deuda de contacto@example.com'})}),e);
 assert.equal((await (await ask()).json()).intent,'debt');assert.ok(!seen.q.includes('example.com'));assert.ok(seen.allowed.includes('debt'));
 role='instructor';assert.equal((await (await ask()).json()).intent,'help');assert.ok(!seen.allowed.includes('debt'));
 assert.equal((await worker.fetch(new Request(env.APP_ORIGIN+'/api/student-portal'),e)).status,401);
 assert.equal((await worker.fetch(new Request(env.APP_ORIGIN+'/api/student-portal',{headers:{cookie:'sijak_session=mock'}}),e)).status,200);
 assert.equal((await worker.fetch(new Request(env.APP_ORIGIN+'/api/discover?q=taekwondo'),e)).status,200);
}finally{globalThis.fetch=originalFetch}
console.log('OK: IA, cuotas de uso, anonimización, permisos financieros y rutas del portal.');

try {
 const aid='22222222-2222-4222-8222-222222222222',nonce='33333333-3333-4333-8333-333333333333';
 let seen;
 globalThis.fetch=async(url,opt)=>{
  const u=new URL(url);
  if(u.pathname==='/auth/v1/user')return Response.json({id:nonce,email_confirmed_at:'2026-12-27'});
  if(!u.pathname.endsWith('crm_directory'))assert.equal(opt.headers.Authorization,'Bearer mock');
  seen={route:u.pathname,body:JSON.parse(opt.body)};return Response.json({ok:true});
 };
 const send=(path,body,cookie='sijak_session=mock',origin=env.APP_ORIGIN)=>worker.fetch(new Request(env.APP_ORIGIN+'/api/'+path,{method:body?'POST':'GET',headers:{origin,'content-type':'application/json',cookie},body:body?JSON.stringify(body):undefined}),authEnv);
 assert.equal((await send('directory?city=Coquimbo&page=-2',null,'')).status,200);
 assert.equal(seen.body.p_data.page,0);assert.equal(seen.body.p_data.city,'Coquimbo');
 assert.equal((await send('chat',{action:'list'},'')).status,401);
 assert.equal((await send('chat',{action:'send',body:'hola',nonce},undefined,'https://other.invalid')).status,403);
 assert.equal((await send('chat',{action:'send',body:'hola'})).status,400);
 assert.equal((await send('chat',{action:'send',body:'hola',slug:'demo',nonce})).status,200);assert.ok(seen.route.endsWith('crm_chat'));
 assert.equal((await send('student-portal',{action:'wait',student_id:nonce,academy_id:aid,class_id:aid})).status,200);
 assert.equal((await send('operations',{action:'expense',academy_id:aid})).status,400);
 assert.equal((await send('operations',{action:'summary',academy_id:aid})).status,200);assert.ok(seen.route.endsWith('crm_operations'));
}finally{globalThis.fetch=originalFetch}
console.log('OK: community API authentication, origin, paging, chat, queue and cash controls.');
{
 const adminEnv={...env,SUPABASE_URL:'https://example.invalid',SUPABASE_PUBLISHABLE_KEY:'test'};
 let adminBody=null,rpcCalls=0;
 const original=globalThis.fetch;
 const post=(body,e=adminEnv,cookie='sijak_session=mock')=>worker.fetch(new Request(env.APP_ORIGIN+'/api/admin',{method:'POST',headers:{origin:env.APP_ORIGIN,'content-type':'application/json',...(cookie?{cookie}:{})},body:JSON.stringify(body)}),e);
 try{
  globalThis.fetch=async(url,opts)=>{const u=new URL(url);if(u.pathname==='/auth/v1/user')return Response.json({id:'11111111-1111-4111-8111-111111111111',email:'ops@example.invalid',email_confirmed_at:'2026-12-27'});if(u.pathname.endsWith('/rpc/crm_platform_admin')){rpcCalls++;adminBody=JSON.parse(opts.body);assert.equal(opts.headers.Authorization,'Bearer mock');return Response.json({role:'owner'})}throw Error('unexpected '+u.pathname)};
  assert.equal((await post({action:'session'},adminEnv,'')).status,401);
  assert.equal((await post({action:'drop'})).status,400);
  assert.equal(rpcCalls,0);
  const saved=await post({action:'save-plan',plan_id:'Dojo',name:'Dojo',price:29990,students:100,active:true,recommended:false});
  assert.equal(saved.status,200);assert.equal(adminBody.p_action,'save-plan');assert.equal(adminBody.p_data.plan_id,'dojo');assert.equal(adminBody.p_data.price,29990);
  assert.equal((await post({action:'assign-membership',academy_id:'not-a-uuid',plan_id:'dojo',months:1})).status,400);
  assert.equal((await post({action:'session'},{...adminEnv,PLATFORM_ADMIN_EMAILS:'other@example.invalid'})).status,403);
  assert.equal(rpcCalls,1);
 }finally{globalThis.fetch=original}
}
console.log('OK: administración de plataforma exige sesión, valida la acción y respeta la lista de correos.');
