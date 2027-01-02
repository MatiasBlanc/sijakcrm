const json=(data,status=200,headers={})=>new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store","X-Content-Type-Options":"nosniff",...headers}});
const fail=(status,message)=>{throw Object.assign(new Error(message),{status})};
const uuid=x=>typeof x==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
const text=(x,max=120)=>{if(typeof x!=="string"||!x.trim()||x.length>max)fail(400,"Dato inválido");return x.trim()};
const email=x=>{x=text(x,254).toLowerCase();if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x))fail(400,"Correo inválido");return x};
const birthDate=x=>{if(x===undefined||x===null||x==="")return null;const today=new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Santiago",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());if(typeof x!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(x)||x>today||x.slice(0,4)==="0000")fail(400,"Fecha de nacimiento inválida");const d=new Date(x+"T00:00:00Z");if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==x)fail(400,"Fecha de nacimiento inválida");return x};
const positive=(x,max)=>{if(!Number.isInteger(x)||x<1||x>max)fail(400,"Cantidad inválida");return x};
const reqBody=async r=>{if(!r.headers.get("content-type")?.includes("application/json"))fail(415,"Se requiere JSON");let b=await r.text();if(b.length>(new URL(r.url).pathname==="/api/students/import"?160000:new URL(r.url).pathname==="/api/universal-import"?160000:new URL(r.url).pathname==="/api/portal/manage"?400000:new URL(r.url).pathname==="/api/match-transfers"?48000:["/api/academies","/api/academies/edit"].includes(new URL(r.url).pathname)?32768:16384))fail(413,"Solicitud demasiado grande");try{return JSON.parse(b)}catch{fail(400,"JSON inválido")}};
const enc=new TextEncoder(),dec=new TextDecoder(),b64=b=>btoa(String.fromCharCode(...new Uint8Array(b))),unb64=s=>Uint8Array.from(atob(s),x=>x.charCodeAt(0));
const required=(e,n)=>{if(!e[n])fail(503,"Integración sin configurar: "+n);return e[n]};
async function seal(e,v){const k=await crypto.subtle.importKey("raw",unb64(required(e,"TOKEN_ENCRYPTION_KEY")),"AES-GCM",false,["encrypt"]);const iv=crypto.getRandomValues(new Uint8Array(12));return b64(iv)+"."+b64(await crypto.subtle.encrypt({name:"AES-GCM",iv},k,enc.encode(JSON.stringify(v))))}
async function unseal(e,v){const [iv,c]=v.split(".");const k=await crypto.subtle.importKey("raw",unb64(required(e,"TOKEN_ENCRYPTION_KEY")),"AES-GCM",false,["decrypt"]);return JSON.parse(dec.decode(await crypto.subtle.decrypt({name:"AES-GCM",iv:unb64(iv)},k,unb64(c))))}
async function call(url,opts,authPath=null){
 let r;try{r=await fetch(url,{...opts,signal:AbortSignal.timeout(15000)})}catch{fail(502,"Servicio temporalmente no disponible. Intenta nuevamente.")};
 let v=await r.json().catch(()=>null);
 if(!r.ok){
  if(authPath){
   const code=v?.error_code||v?.code;
   if(code==="invalid_credentials")fail(401,"Correo o contraseña incorrectos. Si aún no tienes cuenta, selecciona Crear cuenta.");
   if(code==="email_not_confirmed")fail(403,"Confirma tu correo antes de iniciar sesión. Revisa también el correo no deseado.");
   if(code==="email_address_not_authorized"||code==="email_address_not_allowed")fail(503,"El envío de correos de registro aún no está habilitado para esta dirección. Contacta a soporte.");
   if(code==="over_email_send_rate_limit"||code==="over_request_rate_limit"||r.status===429)fail(429,"Demasiados intentos. Espera unos minutos antes de volver a intentarlo.");
   if(authPath==="verify")fail(400,"El código no es válido o venció. Revisa los 6 dígitos o solicita uno nuevo.");
   if(code==="weak_password")fail(400,"La contraseña no cumple los requisitos de seguridad. Elige una más larga y única.");
   if(code==="signup_disabled")fail(503,"El registro está temporalmente deshabilitado.");
   if(authPath==="user"&&(r.status===401||r.status===403))fail(401,"Tu sesión expiró. Inicia sesión nuevamente.");
   if(r.status>=500)fail(502,"La autenticación no está disponible temporalmente.");
   if(authPath.startsWith("token?grant_type=password")&&r.status===400)fail(401,"No fue posible iniciar sesión. Revisa tu correo y contraseña.");
   fail(400,"No fue posible completar la autenticación. Revisa los datos e intenta nuevamente.");
  }
  if(url.startsWith("https://api.mercadopago.com/preapproval")&&r.status===400&&v?.code==="rejected")throw Object.assign(new Error("Mercado Pago rechazó la tarjeta. Revisa sus datos o usa otra tarjeta."),{status:400,cardRejected:true});
  fail(r.status===409?409:r.status===401?401:502,"El proveedor rechazó la solicitud");
 }
 return v
}
const sb=(e,path,method="GET",body,extra={})=>{
 const headers={"Content-Type":"application/json",Prefer:"return=representation",...extra},payload=body===undefined?undefined:JSON.stringify(body);
 if(e.SUPABASE_PROXY_URL&&e.SUPABASE_PROXY_SECRET){const url=new URL(e.SUPABASE_PROXY_URL);url.searchParams.set("resource",path);return call(url.href,{method,headers:{...headers,apikey:required(e,"SUPABASE_PUBLISHABLE_KEY"),"x-sijak-proxy-secret":e.SUPABASE_PROXY_SECRET},body:payload})}
 const key=required(e,"SUPABASE_SERVICE_ROLE_KEY");return call(required(e,"SUPABASE_URL")+"/rest/v1/"+path,{method,headers:{...headers,apikey:key,Authorization:"Bearer "+key},body:payload})
};
const filter=(table,params)=>table+"?"+new URLSearchParams(params).toString();
const dbGet=(e,table,params)=>sb(e,filter(table,params));
const one=async(...args)=>(await dbGet(...args))?.[0];
async function validateInstructors(e,academy,ids){
 if(!Array.isArray(ids)||ids.length>20||ids.some(x=>!uuid(x)))fail(400,"Selecciona hasta 20 instructores válidos.");
 const normalized=ids.map(x=>x.toLowerCase());
 if(new Set(normalized).size!==normalized.length)fail(400,"No repitas instructores.");
 if(!normalized.length)return [];
 const roster=await dbGet(e,"academy_members",{academy_id:eq(academy),role:"in.(owner,admin,instructor)",select:"user_id"});
 const allowed=new Set(roster.map(x=>x.user_id));
 if(normalized.some(x=>!allowed.has(x)))fail(400,"Selecciona instructores de tu academia.");
 return normalized;
}

const eq=x=>"eq."+x;
const update=(e,table,params,body)=>sb(e,filter(table,params),"PATCH",body);
const auth=(e,path,method,body,token)=>call(required(e,"SUPABASE_URL")+"/auth/v1/"+path,{method,headers:{apikey:required(e,"SUPABASE_PUBLISHABLE_KEY"),"Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{})},body:body===undefined?undefined:JSON.stringify(body)},path);
const mp=(token,path,method="GET",body,key)=>call("https://api.mercadopago.com"+path,{method,headers:{Authorization:"Bearer "+token,"Content-Type":"application/json",...(key?{"X-Idempotency-Key":key}:{})},body:body===undefined?undefined:JSON.stringify(body)});
const base=e=>required(e,"APP_ORIGIN").replace(/\/$/,"");
const oauth=(e,body)=>call("https://api.mercadopago.com/oauth/token",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({client_id:required(e,"MP_CLIENT_ID"),client_secret:required(e,"MP_CLIENT_SECRET"),...body})});
const accessCookie=(token,max=3600)=>"sijak_session="+encodeURIComponent(token)+"; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age="+max;
const cookie=(r,name)=>{const value=r.headers.get("cookie")?.split(";").map(x=>x.trim()).find(x=>x.startsWith(name+"="))?.slice(name.length+1);try{return value?decodeURIComponent(value):null}catch{return null}};
const refreshCookie=(token,max=2592000)=>"sijak_refresh="+encodeURIComponent(token)+"; Path=/api; HttpOnly; Secure; SameSite=Lax; Max-Age="+max;
const getToken=r=>cookie(r,"sijak_session");
const pkceCookie=(v,max=86400)=>"sijak_pkce="+encodeURIComponent(v)+"; Path=/api/auth/callback; HttpOnly; Secure; SameSite=Lax; Max-Age="+max;
const authFlowCookie=(flow,max=600)=>"sijak_auth_flow="+encodeURIComponent(flow)+"; Path=/api/auth/callback; HttpOnly; Secure; SameSite=Lax; Max-Age="+max;
const base64url=b=>b64(b).replaceAll("+","-").replaceAll("/","_").replaceAll("=","");
async function pkce(){const verifier=base64url(crypto.getRandomValues(new Uint8Array(32)));return {verifier,challenge:base64url(await crypto.subtle.digest("SHA-256",enc.encode(verifier)))}}
const sessionHeader=v=>accessCookie(v.access_token,Math.min(v.expires_in||3600,3600));
function sessionJson(v,data){const response=json(data,200,{"Set-Cookie":sessionHeader(v)});if(v.refresh_token)response.headers.append("Set-Cookie",refreshCookie(v.refresh_token));return response}
const authCallback=e=>base(e)+"/api/auth/callback";
function callbackRedirect(e,ok,session,recovery=false){const headers=new Headers({Location:base(e)+"/?auth="+(ok?(recovery?"recovery":"success"):"error"),"Cache-Control":"no-store","Referrer-Policy":"no-referrer"});headers.append("Set-Cookie",pkceCookie("",0));headers.append("Set-Cookie",authFlowCookie("",0));if(session){headers.append("Set-Cookie",sessionHeader(session));if(session.refresh_token)headers.append("Set-Cookie",refreshCookie(session.refresh_token));}return new Response(null,{status:303,headers})}
async function getUser(e,r){const t=getToken(r);if(!t)fail(401,"Inicia sesión");const u=await auth(e,"user","GET",undefined,t);if(!u?.id||!u.email_confirmed_at)fail(401,"Confirma tu correo");return u}
export const trialUntil=a=>{const t=Date.parse(a?.created_at);return Number.isFinite(t)?new Date(t+30*86400000).toISOString():null};
export const hasAccess=(a,now=Date.now())=>Date.parse(a?.paid_until)>now||Date.parse(trialUntil(a))>now;
export const billingReady=e=>e.MP_LIVE_MODE==="true"&&Boolean(Number(e.SAAS_PRICE_CLP)>0&&e.MP_PLATFORM_ACCESS_TOKEN&&e.MP_PLATFORM_SELLER_ID&&e.MP_WEBHOOK_SECRET);
export const merchantReady=e=>e.MP_LIVE_MODE==="true"&&Boolean(e.MP_CLIENT_ID&&e.MP_CLIENT_SECRET&&e.TOKEN_ENCRYPTION_KEY&&e.MP_PLATFORM_SELLER_ID&&e.MP_WEBHOOK_SECRET);
const requireLive=e=>{if(e.MP_LIVE_MODE!=="true")fail(503,"Cobros reales deshabilitados")};
async function tenant(e,u,id,owner=false,paid=false,withLogo=false){if(!uuid(id))fail(400,"Academia inválida");const m=await one(e,"academy_members",{academy_id:eq(id),user_id:eq(u.id)});if(!m||owner&&m.role!=="owner"&&m.role!=="admin")fail(403,"Sin acceso");const a=await one(e,"academies",{id:eq(id),...(withLogo?{}:{select:"id,name,created_at,created_by,paid_until,country,city,discipline,disciplines,student_range,contact_email"})});if(!a)fail(404,"Academia inexistente");if(paid&&!hasAccess(a))fail(402,"Membresía SIJAK pendiente");return {a,m}}
async function merchantToken(e,academy){let c=await one(e,"crm_mp_connections",{academy_id:eq(academy)});if(!c)fail(409,"Conecta Mercado Pago");let t=await unseal(e,c.encrypted_tokens);if(Date.parse(c.expires_at)<=Date.now()+60000){const n=await oauth(e,{grant_type:"refresh_token",refresh_token:t.refresh_token});if(String(n.user_id)!==c.merchant_id)fail(502,"Cuenta de cobro inesperada");let changes=await update(e,"crm_mp_connections",{academy_id:eq(academy),encrypted_tokens:eq(c.encrypted_tokens)},{encrypted_tokens:await seal(e,{access_token:n.access_token,refresh_token:n.refresh_token}),expires_at:new Date(Date.now()+n.expires_in*1000).toISOString()});if(!changes?.length){c=await one(e,"crm_mp_connections",{academy_id:eq(academy)});t=await unseal(e,c.encrypted_tokens)}else t=n}return {token:t.access_token,merchant:c.merchant_id}}
async function tokenFor(e,s){if(s.kind==="platform")return required(e,"MP_PLATFORM_ACCESS_TOKEN");const c=await merchantToken(e,s.academy_id);if(c.merchant!==s.merchant_id)fail(409,"Cuenta de cobro cambió");return c.token}
function checkoutURL(x){try{let u=new URL(x);if(u.protocol==="https:"&&/(^|\.)(mercadopago\.cl|mercadopago\.com|mercadopago\.com\.ar|mercadopago\.com\.br)$/.test(u.hostname))return u.href}catch{}fail(502,"Link de pago inválido")}
async function subscription(e,u,a,b){requireLive(e);let kind=b.kind;if(!["platform","student"].includes(kind))fail(400,"Tipo inválido");let amount,payer,merchant,student=null,plan=null,reason,token;const criteria={academy_id:eq(a.id),kind:eq(kind),status:"not.in.(cancelled,failed)"};
 if(kind==="platform"){if(!billingReady(e))fail(503,"Facturación aún no disponible");if(Date.parse(trialUntil(a))>Date.now())fail(409,"Tu prueba gratuita sigue vigente");amount=positive(Number(required(e,"SAAS_PRICE_CLP")),10000000);payer=email(u.email);merchant=required(e,"MP_PLATFORM_SELLER_ID");token=required(e,"MP_PLATFORM_ACCESS_TOKEN");reason="SIJAK CRM mensual"}
 else{if(!merchantReady(e))fail(503,"Cobros de alumnos aún no disponibles");if(!hasAccess(a))fail(402,"Activa SIJAK");if(!uuid(b.student_id)||!uuid(b.plan_id))fail(400,"Selecciona alumno y plan");student=await one(e,"crm_students",{academy_id:eq(a.id),id:eq(b.student_id)});plan=await one(e,"crm_plans",{academy_id:eq(a.id),id:eq(b.plan_id),active:eq(true)});if(!student||!plan)fail(404,"Alumno o plan no existe");amount=plan.price;payer=student.email;let c=await merchantToken(e,a.id);merchant=c.merchant;token=c.token;reason=plan.name+" · "+a.name;criteria.student_id=eq(student.id)}
 let s=await one(e,"crm_subscriptions",criteria);if(s){if(s.checkout_url&&s.status==="pending")return {url:checkoutURL(s.checkout_url)};fail(409,"Ya existe una solicitud o suscripción. Consulta su estado antes de reintentar.")}
 const rows=await sb(e,"crm_subscriptions","POST",{academy_id:a.id,kind,student_id:student?.id||null,plan_id:plan?.id||null,payer_email:payer,amount,merchant_id:merchant});s=rows[0];
 // Leave unknown/timeout attempts in creating; never blindly create another mandate.
 const v=await mp(token,"/preapproval","POST",{reason:reason.slice(0,160),external_reference:s.id,payer_email:payer,auto_recurring:{frequency:1,frequency_type:"months",transaction_amount:amount,currency_id:"CLP"},back_url:base(e)+"/?payment=return",status:"pending"},s.id);
 if(!v.id)fail(502,"Suscripción sin identificador");const url=checkoutURL(v.init_point);await update(e,"crm_subscriptions",{id:eq(s.id)},{provider_id:String(v.id),checkout_url:url,status:"pending"});return {url}}
// First-party checkout: sensitive card fields are hosted by Mercado Pago; only a one-use token reaches this API.
const embeddedReady=e=>billingReady(e)&&Boolean(e.MP_PLATFORM_PUBLIC_KEY);
export const membershipPlans=e=>[
 {id:'dojo',name:'Dojo',price:Number(e.SAAS_PRICE_CLP)||29990,students:100},
 {id:'academia',name:'Academia',price:Number(e.SAAS_ACADEMY_PRICE_CLP)||44990,students:200}
];
function membershipPlan(e,id='dojo'){const plan=membershipPlans(e).find(p=>p.id===id);if(!plan)fail(400,'Plan de membresía inválido');positive(plan.price,10000000);return plan}
async function managedPlatform(e,a){if(!embeddedReady(e))fail(503,'Facturación aún no disponible');const s=await one(e,'crm_subscriptions',{academy_id:eq(a.id),kind:eq('platform'),status:'in.(authorized,paused,pending)'});if(!s?.provider_id||s.merchant_id!==e.MP_PLATFORM_SELLER_ID)fail(409,'No hay una suscripción para gestionar');return s}
async function membershipCardSummary(e,a){
 const s=await managedPlatform(e,a),v=await mp(e.MP_PLATFORM_ACCESS_TOKEN,'/preapproval/'+encodeURIComponent(s.provider_id));
 if(String(v.id)!==s.provider_id||String(v.collector_id)!==s.merchant_id||String(v.external_reference)!==s.id)fail(502,'No se pudo verificar el método de pago');
 const names={visa:'Visa',master:'Mastercard',mastercard:'Mastercard',amex:'American Express',debvisa:'Visa débito',debmaster:'Mastercard débito',prepaidvisa:'Visa prepago',prepaidmaster:'Mastercard prepago',diners:'Diners Club',magna:'Magna'};
 const last=String(v.card?.last_four_digits||v.last_four_digits||'');
 return {brand:Object.hasOwn(names,v.payment_method_id)?names[v.payment_method_id]:null,last_four:/^[0-9]{4}$/.test(last)?last:null};
}
async function replaceMembershipCard(e,a,b){const s=await managedPlatform(e,a),card=cardConsent(b);const v=await mp(e.MP_PLATFORM_ACCESS_TOKEN,'/preapproval/'+encodeURIComponent(s.provider_id),'PUT',{card_token_id:card});if(String(v.id)!==s.provider_id||String(v.collector_id)!==s.merchant_id||String(v.external_reference)!==s.id||Number(v.auto_recurring?.transaction_amount)!==s.amount||v.auto_recurring?.currency_id!=='CLP')fail(502,'Mercado Pago no confirmó el cambio de tarjeta');return {status:v.status,updated:true}}

const testCheckoutReady=e=>e.MP_TEST_MODE==='true'&&e.MP_LIVE_MODE!=='true'&&Boolean(e.MP_PLATFORM_PUBLIC_KEY&&e.MP_PLATFORM_ACCESS_TOKEN&&e.MP_PLATFORM_SELLER_ID&&e.MP_TEST_ACCESS_CODE&&Number(e.SAAS_PRICE_CLP)>0);
function cardConsent(b){if(b.consent!==true)fail(400,'Debes autorizar la suscripción mensual.');if(typeof b.card_token_id!=='string'||!(/^[A-Za-z0-9_-]{16,200}$/).test(b.card_token_id))fail(400,'Token de tarjeta inválido.');return b.card_token_id}
// Preserve the remaining SIJAK trial or already-paid access when contracting early.
function membershipSchedule(a,now=Date.now()){
 const until=Math.max(Date.parse(trialUntil(a))||0,Date.parse(a.paid_until)||0);
 if(until<=now)return {days:0,notBefore:null};
 const days=Math.ceil((until-now)/86400000);
 if(days>730)fail(409,'El acceso vigente supera el plazo de programación. Contacta a soporte.');
 return {days,notBefore:new Date(until).toISOString()};
}
async function embeddedSubscription(e,u,a,b){
 if(!embeddedReady(e))fail(503,'Facturación aún no disponible');
 const schedule=membershipSchedule(a);
 const plan=membershipPlan(e,b.membership_plan),card=cardConsent(b),amount=plan.price,payer=email(b.payer_email||u.email),merchant=e.MP_PLATFORM_SELLER_ID;
 if(await one(e,'crm_subscriptions',{academy_id:eq(a.id),kind:eq('platform'),status:'not.in.(cancelled,failed)'}))fail(409,'Ya existe una suscripción o solicitud. Revisa su estado antes de continuar.');
 const rows=await sb(e,'crm_subscriptions','POST',{academy_id:a.id,kind:'platform',student_id:null,plan_id:null,payer_email:payer,amount,merchant_id:merchant}),s=rows[0];
 let v;try{v=await mp(e.MP_PLATFORM_ACCESS_TOKEN,'/preapproval','POST',{reason:'SIJAK CRM '+plan.name,external_reference:s.id,payer_email:payer,card_token_id:card,auto_recurring:{frequency:1,frequency_type:'months',transaction_amount:amount,currency_id:'CLP',...(schedule.days?{free_trial:{frequency:schedule.days,frequency_type:'days'}}:{})},back_url:base(e)+'/?payment=return',status:'authorized'},s.id)}catch(error){if(error.cardRejected)await update(e,'crm_subscriptions',{id:eq(s.id),provider_id:'is.null'},{status:'failed'});throw error}
 if(!v.id||String(v.collector_id)!==merchant||String(v.external_reference)!==s.id||Number(v.auto_recurring?.transaction_amount)!==amount||v.auto_recurring?.currency_id!=='CLP'||!['authorized','pending'].includes(v.status))fail(502,'No se pudo verificar la suscripción. Consulta su estado antes de reintentar.');
 if(schedule.days){
  const next=Date.parse(v.next_payment_date),trial=v.auto_recurring?.free_trial;
  const confirmed=Number.isFinite(next)?next>=Date.parse(schedule.notBefore):Number(trial?.frequency)===schedule.days&&trial?.frequency_type==='days';
  if(!confirmed){
   const cancelled=await mp(e.MP_PLATFORM_ACCESS_TOKEN,'/preapproval/'+encodeURIComponent(v.id),'PUT',{status:'cancelled'});
   if(cancelled.status==='cancelled')await update(e,'crm_subscriptions',{id:eq(s.id)},{provider_id:String(v.id),status:'cancelled'});
   fail(502,'Mercado Pago no confirmó la programación del primer cobro. Revisa el estado de tu suscripción.');
  }
 }
 await update(e,'crm_subscriptions',{id:eq(s.id)},{provider_id:String(v.id),status:v.status});
 return {status:v.status}; // Access is granted ONLY by the existing verified payment webhook.
}
async function verifiedTestSeller(e){
 const seller=await mp(e.MP_PLATFORM_ACCESS_TOKEN,'/users/me');
 if(String(seller.id)!==e.MP_PLATFORM_SELLER_ID||seller.site_id!=='MLC'||!Array.isArray(seller.tags)||!seller.tags.includes('test_user'))fail(409,'Las credenciales no pertenecen a un vendedor de prueba de Chile. No se envió ningún cobro.');
 return seller;
}
async function testBuyerHint(e){
 if(e.MP_TEST_BUYER_EMAIL)return email(e.MP_TEST_BUYER_EMAIL);
 if(!/^\d+$/.test(e.MP_TEST_BUYER_ID||''))return undefined;
 try{const buyer=await mp(e.MP_PLATFORM_ACCESS_TOKEN,'/users/'+e.MP_TEST_BUYER_ID);if(String(buyer.id)===e.MP_TEST_BUYER_ID&&buyer.site_id==='MLC'&&buyer.tags?.includes('test_user')&&typeof buyer.email==='string'&&buyer.email.toLowerCase().endsWith('@testuser.com'))return email(buyer.email)}catch{}
}
async function testEmbeddedSubscription(e,b,authorized=false){
 if(!testCheckoutReady(e))fail(503,'Prueba de facturación no configurada');
 if(!authorized&&(typeof b.access_code!=='string'||b.access_code!==e.MP_TEST_ACCESS_CODE))fail(403,'Código de acceso de prueba inválido');
 const payer=email(b.payer_email);if(e.MP_TEST_BUYER_EMAIL?payer!==email(e.MP_TEST_BUYER_EMAIL):!payer.endsWith('@testuser.com'))fail(403,'Usa el correo de una cuenta compradora de prueba de Mercado Pago.');
 const card=cardConsent(b);if(!uuid(b.request_id))fail(400,'Solicitud inválida');
 await verifiedTestSeller(e);
 const amount=membershipPlan(e,b.membership_plan).price;
 const v=await mp(e.MP_PLATFORM_ACCESS_TOKEN,'/preapproval','POST',{reason:'SIJAK CRM prueba',external_reference:b.request_id,payer_email:payer,card_token_id:card,auto_recurring:{frequency:1,frequency_type:'months',transaction_amount:amount,currency_id:'CLP'},back_url:base(e)+'/?checkout_test=1',status:'authorized'},b.request_id);
 if(!v.id||String(v.collector_id)!==e.MP_PLATFORM_SELLER_ID||String(v.external_reference)!==b.request_id||Number(v.auto_recurring?.transaction_amount)!==amount||v.auto_recurring?.currency_id!=='CLP')fail(502,'No se pudo verificar el resultado de prueba.');
 const cancelled=await mp(e.MP_PLATFORM_ACCESS_TOKEN,'/preapproval/'+encodeURIComponent(v.id),'PUT',{status:'cancelled'});
 return {test:true,status:v.status,cancelled:cancelled.status==='cancelled'};
}
export async function validSignature(r,secret){const url=new URL(r.url),id=url.searchParams.get("data.id"),rid=r.headers.get("x-request-id"),parts=Object.fromEntries((r.headers.get("x-signature")||"").split(",").map(x=>x.trim().split("="))),ts=parts.ts,hash=parts.v1;if(!id||!rid||!ts||!/^\d+$/.test(ts)||!hash||!/^([a-f\d]{64})$/i.test(hash))return false;let timestamp=Number(ts);if(timestamp<1e12)timestamp*=1000;if(!Number.isFinite(timestamp)||Math.abs(Date.now()-timestamp)>600000)return false;const key=await crypto.subtle.importKey("raw",enc.encode(secret),{name:"HMAC",hash:"SHA-256"},false,["verify"]);const bytes=Uint8Array.from(hash.match(/../g),x=>parseInt(x,16));return crypto.subtle.verify("HMAC",key,bytes,enc.encode("id:"+id.toLowerCase()+";request-id:"+rid+";ts:"+ts+";"))}
async function webhook(e,r){if(!await validSignature(r,required(e,"MP_WEBHOOK_SECRET")))fail(401,"Firma inválida");requireLive(e);let b=await reqBody(r);const id=new URL(r.url).searchParams.get("data.id");if(String(b.data?.id)!==id)fail(400,"ID no coincide");if(b.live_mode!== (e.MP_LIVE_MODE==="true"))fail(400,"Modo incorrecto");
 const merchant=String(b.user_id),kind=merchant===e.MP_PLATFORM_SELLER_ID?"platform":"student";let credential;
 if(kind==="platform")credential=required(e,"MP_PLATFORM_ACCESS_TOKEN");else{const c=await one(e,"crm_mp_connections",{merchant_id:eq(merchant)});if(!c)fail(404,"Vendedor desconocido");credential=(await merchantToken(e,c.academy_id)).token}
 if(b.type==="subscription_preapproval"){let p=await mp(credential,"/preapproval/"+encodeURIComponent(id)),s=uuid(p.external_reference)?await one(e,"crm_subscriptions",{id:eq(p.external_reference)}):null;if(!s||s.merchant_id!==merchant||s.kind!==kind||s.provider_id&&s.provider_id!==String(p.id))fail(409,"Referencia inválida");if(!["pending","authorized","paused","cancelled"].includes(p.status))return json({ok:true});await update(e,"crm_subscriptions",{id:eq(s.id)},{provider_id:String(p.id),status:p.status});return json({ok:true})}
 if(!["subscription_authorized_payment","payment"].includes(b.type))return json({ok:true});
 let charge;if(b.type==="subscription_authorized_payment")charge=await mp(credential,"/authorized_payments/"+encodeURIComponent(id));else{const result=await mp(credential,"/authorized_payments/search?payment_id="+encodeURIComponent(id));charge=result.results?.[0];if(!charge)return json({ok:true})}
 if(!charge?.payment?.id||!charge.preapproval_id)return json({ok:true});
 const s=await one(e,"crm_subscriptions",{provider_id:eq(String(charge.preapproval_id)),merchant_id:eq(merchant),kind:eq(kind)});if(!s)fail(409,"Suscripción aún no sincronizada");
 const p=await mp(credential,"/v1/payments/"+encodeURIComponent(charge.payment.id));if(String(p.collector_id)!==merchant||p.currency_id!=="CLP"||Number(p.transaction_amount)!==s.amount||p.live_mode!== (e.MP_LIVE_MODE==="true")||!p.date_last_updated)fail(409,"Pago no coincide");if(p.status==="approved"&&!p.date_approved)fail(409,"Pago sin fecha de aprobación");
 await sb(e,"rpc/crm_record_payment","POST",{p_subscription:s.id,p_provider:String(p.id),p_amount:s.amount,p_status:p.status,p_approved:p.date_approved||null,p_updated:p.date_last_updated,p_live_verified:p.live_mode===true&&e.MP_LIVE_MODE==="true"&&Number(p.transaction_amount_refunded||0)===0});return json({ok:true})}
const referralCode=x=>{const v=String(x||"").trim().toLowerCase();if(!/^[a-f0-9]{32}$/.test(v))fail(400,"Código de referido inválido");return v};
async function referrals(e,action,actor,data){const v=await sb(e,"rpc/crm_referrals","POST",{p_action:action,p_actor:actor,p_data:data});if(v?.error)fail(v.error==="Sin acceso"?403:400,v.error);return v}
function campaignData(b){const type=b.reward_type;if(!["percent","fixed","month","custom"].includes(type)||!["referrer","referred","both"].includes(b.beneficiary)||![1,2].includes(b.required_payments)||typeof b.enabled!=="boolean")fail(400,"Reglas de campaña inválidas");let value=type==="custom"?0:type==="month"?1:positive(b.reward_value,type==="percent"?100:10000000);const name=text(b.name,100);if(name.length<2)fail(400,"Nombre demasiado corto");return {name,enabled:b.enabled,reward_type:type,reward_value:value,reward_label:type==="custom"?text(b.reward_label,120):"",beneficiary:b.beneficiary,required_payments:b.required_payments}}
const occupations=["Dueño/a de academia","Instructor/a","Administrador/a","Otro"];
function profileData(b){const full_name=text(b.full_name,160);if(full_name.length<2)fail(400,"Escribe tu nombre y apellido.");const occupation=text(b.occupation,60);if(!occupations.includes(occupation))fail(400,"Función inválida");return {full_name,phone:typeof b.phone==="string"&&b.phone.trim()?text(b.phone,30):null,occupation}}

// Only optimized raster images are accepted. Never store active SVG/HTML or external URLs.
export function academyLogo(value){
 if(value===null||value==="")return null;
 if(typeof value!=="string"||value.length>24576)fail(400,"Logo inválido o demasiado pesado.");
 const m=/^data:image\/(webp|png);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
 if(!m||m[2].length%4!==0)fail(400,"Formato de logo inválido.");
 let b;try{b=unb64(m[2])}catch{fail(400,"Logo inválido.")}
 const bytes=(i,n)=>String.fromCharCode(...b.slice(i,i+n));
 const u16=i=>b[i]+b[i+1]*256;
 const u24=i=>u16(i)+b[i+2]*65536;
 const d=new DataView(b.buffer,b.byteOffset,b.byteLength);
 let w=0,h=0;
 if(m[1]==="png"&&b.length>=33&&bytes(0,8)==="\x89PNG\r\n\x1a\n"&&bytes(12,4)==="IHDR"){
  w=d.getUint32(16);h=d.getUint32(20);
 }else if(m[1]==="webp"&&b.length>=30&&bytes(0,4)==="RIFF"&&bytes(8,4)==="WEBP"&&d.getUint32(4,true)+8===b.length){
  const chunk=bytes(12,4);
  if(chunk==="VP8X"){w=1+u24(24);h=1+u24(27)}
  if(chunk==="VP8L"&&b[20]===47){w=1+(u16(21)&0x3fff);h=1+((b[22]>>6)|(b[23]<<2)|((b[24]&15)<<10))}
  if(chunk==="VP8 "&&bytes(23,3)==="\x9d\x01\x2a"){w=u16(26)&0x3fff;h=u16(28)&0x3fff}
 }
 if(!w||!h||w>320||h>320)fail(400,"El logo no es una imagen optimizada válida.");
 return value
}

function academyData(b){const student_range=text(b.student_range,30);if(!["1–20","21–50","51–100","101–200","Más de 200","Aún sin alumnos"].includes(student_range))fail(400,"Cantidad inválida");const name=text(b.name);if(name.length<2)fail(400,"Nombre demasiado corto");const raw=Array.isArray(b.disciplines)?b.disciplines:[];if(!raw.length||raw.length>25)fail(400,"Selecciona entre 1 y 25 disciplinas");const disciplines=[...new Set(raw.map(d=>text(d,100)))];return {name,country:text(b.country,80),city:text(b.city,100),discipline:disciplines[0],disciplines,student_range,contact_email:typeof b.contact_email==="string"&&b.contact_email.trim()?email(b.contact_email):null,...(Object.hasOwn(b,"logo_data")?{logo_data:academyLogo(b.logo_data)}:{})}}
const sha256Hex=async value=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",enc.encode(value)))).map(x=>x.toString(16).padStart(2,"0")).join("");
function strongPassword(p){return typeof p==="string"&&Array.from(p).length>=8&&p.length<=128}
async function reauthenticate(e,user,b){if(typeof b.current_password!=="string"||!b.current_password||b.current_password.length>128)fail(400,"Escribe tu contraseña actual.");let v;try{v=await auth(e,"token?grant_type=password","POST",{email:user.email,password:b.current_password})}catch(err){if(err.status===401)fail(400,"La contraseña actual no es correcta.");throw err}if(v.user?.id!==user.id||!v.access_token)fail(403,"No se pudo verificar tu identidad.");return v}
const profileView=u=>({full_name:String(u.user_metadata?.full_name||u.user_metadata?.name||""),phone:String(u.user_metadata?.phone||""),occupation:occupations.includes(u.user_metadata?.occupation)?u.user_metadata.occupation:"",can_change_credentials:!Array.isArray(u.identities)||u.identities.some(x=>x.provider==="email")});
async function patchOne(e,t,params,data){const rows=await update(e,t,params,data);if(!rows?.length)fail(404,"Registro no encontrado");return json({ok:true})}
const adminActions=new Set(["session","accounts","account","pages","save-plan","archive-plan","save-discount","archive-discount","apply-discount","remove-discount","assign-membership","revoke-membership","save-page","grant-staff","revoke-staff"]);
function optionalAdminText(value,max){if(value==null||value==="")return "";if(typeof value!=="string"||value.length>max)fail(400,"Dato inválido");return value.trim()}
function optionalAdminDate(value){if(value==null||value==="")return null;if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(value))fail(400,"Fecha inválida");return value}
function adminPayload(b){
 if(!b||typeof b!=="object"||Array.isArray(b)||!adminActions.has(b.action))fail(400,"Solicitud inválida");
 const data={};
 const id=key=>{if(!uuid(b[key]))fail(400,"Identificador inválido");data[key]=b[key].toLowerCase()};
 if(b.action==="session")return data;
 if(b.action==="accounts"||b.action==="pages"){data.q=optionalAdminText(b.q,80);return data}
 if(b.action==="account"||b.action==="remove-discount"){id("academy_id");return data}
 if(b.action==="archive-plan"){const planId=text(b.plan_id,32).toLowerCase();if(!/^[a-z][a-z0-9-]{1,31}$/.test(planId))fail(400,"Plan inválido");data.plan_id=planId;return data}
 if(b.action==="save-plan"){const planId=text(b.plan_id,32).toLowerCase();if(!/^[a-z][a-z0-9-]{1,31}$/.test(planId))fail(400,"Identificador de plan inválido");data.plan_id=planId;data.name=text(b.name,80);if(data.name.length<2)fail(400,"Nombre demasiado corto");data.price=positive(Number(b.price),10000000);data.students=positive(Number(b.students),100000);if(typeof b.active!=="boolean"||typeof b.recommended!=="boolean")fail(400,"Revisa el estado del plan");data.active=b.active;data.recommended=b.recommended;return data}
 if(b.action==="archive-discount"){id("discount_id");return data}
 if(b.action==="save-discount"){data.code=text(b.code,32).toUpperCase();if(!/^[A-Z0-9][A-Z0-9-]{2,31}$/.test(data.code))fail(400,"Código inválido");data.name=text(b.name,80);if(data.name.length<2)fail(400,"Nombre demasiado corto");if(!["percent","fixed","months"].includes(b.kind))fail(400,"Tipo de descuento inválido");data.kind=b.kind;data.value=positive(Number(b.value),b.kind==="percent"?100:b.kind==="months"?12:10000000);data.starts_on=optionalAdminDate(b.starts_on);data.ends_on=optionalAdminDate(b.ends_on);if(data.starts_on&&data.ends_on&&data.ends_on<data.starts_on)fail(400,"La fecha de término es anterior al inicio");data.max_redemptions=b.max_redemptions==null||b.max_redemptions===""?null:positive(Number(b.max_redemptions),100000);if(typeof b.active!=="boolean")fail(400,"Revisa el estado del descuento");data.active=b.active;data.note=optionalAdminText(b.note,240);if(b.discount_id)id("discount_id");return data}
 if(b.action==="apply-discount"){id("academy_id");id("discount_id");return data}
 if(b.action==="assign-membership"){id("academy_id");const planId=text(b.plan_id,32).toLowerCase();if(!/^[a-z][a-z0-9-]{1,31}$/.test(planId))fail(400,"Plan inválido");data.plan_id=planId;data.months=positive(Number(b.months),24);if(b.discount_id)id("discount_id");data.note=optionalAdminText(b.note,240);return data}
 if(b.action==="revoke-membership"){id("academy_id");if(b.grant_id)id("grant_id");return data}
 if(b.action==="save-page"){id("academy_id");data.slug=text(b.slug,60).toLowerCase();if(!/^[a-z0-9][a-z0-9-]{2,59}$/.test(data.slug))fail(400,"Enlace inválido");data.description=optionalAdminText(b.description,1000);data.promotion=optionalAdminText(b.promotion,140);data.promotion_until=data.promotion?optionalAdminDate(b.promotion_until):null;if(data.promotion&&!data.promotion_until)fail(400,"Incluye una fecha de término para la promoción");if(typeof b.published!=="boolean"||typeof b.show_prices!=="boolean")fail(400,"Revisa la publicación");data.published=b.published;data.show_prices=b.show_prices;return data}
 if(b.action==="grant-staff"||b.action==="revoke-staff"){data.email=email(b.email);if(b.action==="grant-staff"){if(!["owner","operator"].includes(b.role))fail(400,"Rol inválido");data.role=b.role}return data}
 return data;
}
async function route(e,r){const u=new URL(r.url),path=u.pathname,m=r.method;
 if(!path.startsWith("/api/"))return e.ASSETS.fetch(r);
 if(path==="/api/health"){const configured=!!(e.SUPABASE_URL&&e.SUPABASE_PUBLISHABLE_KEY&&(e.SUPABASE_SERVICE_ROLE_KEY||e.SUPABASE_PROXY_URL&&e.SUPABASE_PROXY_SECRET));let database=false;if(configured)try{await sb(e,"academies?select=id&limit=0");database=true}catch{}return json({service:"sijakCRM",configured,database,google:e.GOOGLE_AUTH_ENABLED==="true",billing:billingReady(e),merchantBilling:merchantReady(e)});}
 if(path==='/api/membership/test-checkout'&&m==='GET'){if(!testCheckoutReady(e))fail(503,'Prueba de facturación no configurada');await verifiedTestSeller(e);return json({public_key:e.MP_PLATFORM_PUBLIC_KEY,price:membershipPlan(e,u.searchParams.get('plan')||'dojo').price,payer_email:await testBuyerHint(e),test:true})}
 if(path==='/api/membership/test-checkout'&&m==='POST'){if(r.headers.get('origin')!==base(e))fail(403,'Origen inválido');const b=await reqBody(r);let authorized=false;if(b.academy_id&&getToken(r)){const user=await getUser(e,r);await tenant(e,user,b.academy_id,true);authorized=true}return json(await testEmbeddedSubscription(e,b,authorized))}
 if(path==="/api/directory"&&m==="GET"){
  const p_data=Object.fromEntries(["city","sport","q"].map(k=>[k,(u.searchParams.get(k)||"").slice(0,100)]));
  p_data.page=Math.min(1000,Math.max(0,parseInt(u.searchParams.get("page"),10)||0));
  return json(await call(required(e,"SUPABASE_URL")+"/rest/v1/rpc/crm_directory",{method:"POST",headers:{apikey:required(e,"SUPABASE_PUBLISHABLE_KEY"),"Content-Type":"application/json"},body:JSON.stringify({p_data})}));
 }
 if(path==="/api/discover"&&m==="GET"){return json(await call(required(e,"SUPABASE_URL")+"/rest/v1/rpc/crm_discover_academies",{method:"POST",headers:{apikey:required(e,"SUPABASE_PUBLISHABLE_KEY"),"Content-Type":"application/json"},body:JSON.stringify({p_query:String(u.searchParams.get("q")||"").slice(0,80)})}))}
 if(path==="/api/assistant"&&m==="POST"){
  if(r.headers.get("origin")!==base(e))fail(403,"Origen inválido");
  const b=await reqBody(r),q=text(b.question,180);
  let allowed,subject;
  if(b.academy_id){const user=await getUser(e,r);const {m:member}=await tenant(e,user,b.academy_id,false,true);allowed=["help","schedule","price","absence",...(["owner","admin"].includes(member.role)?["debt","receipt","card"]:[])];subject="user:"+user.id}
  else{const slug=String(b.slug||"");if(!/^[a-z0-9][a-z0-9-]{2,59}$/.test(slug))fail(404,"Página no disponible");
   const v=await call(required(e,"SUPABASE_URL")+"/rest/v1/rpc/"+(m==="GET"?"crm_portal_gallery":"crm_portal_public"),{method:"POST",headers:{apikey:required(e,"SUPABASE_PUBLISHABLE_KEY"),"Content-Type":"application/json"},body:JSON.stringify({p_action:"read",p_data:{slug}})});
   if(!v||v.error)fail(404,"Página no disponible");allowed=["help","schedule","reserve","price","contact"];subject="public:"+(r.headers.get("cf-connecting-ip")||"unknown")
  }
  if(!e.SIJAK_ASSISTANT)return json({engine:"local"});
  // No academy records, names, balances, or credentials are sent to the model.
  const sanitized=q.replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g,"[correo]").replace(/\+?\d[\d .()-]{6,}\d/g,"[número]");
  const key=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",enc.encode(subject+":"+String(e.SUPABASE_PROXY_SECRET||"sijak")))),x=>x.toString(16).padStart(2,"0")).join("");
  try{const result=await e.SIJAK_ASSISTANT.fetch("https://assistant.internal/classify",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({q:sanitized,allowed,previous:b.previous,key})});
   if(!result.ok)return json({engine:"local",limited:result.status===429});
   const v=await result.json();return json({engine:"ai",intent:allowed.includes(v.intent)?v.intent:"help",period:["any","today","tomorrow","week"].includes(v.period)?v.period:"any"});
  }catch{return json({engine:"local"})}
 }
 if(path==="/api/portal/public"&&(m==="GET"||m==="POST")){
  if(m==="POST"&&r.headers.get("origin")!==base(e))fail(403,"Origen inválido");
  const b=m==="GET"?{slug:u.searchParams.get("slug")}:await reqBody(r);
  const slug=String(b.slug||"");if(!/^[a-z0-9][a-z0-9-]{2,59}$/.test(slug))fail(404,"Página no disponible.");
  const data=m==="GET"?{slug}:{slug,class_id:uuid(b.class_id)?b.class_id:fail(400,"Clase inválida"),name:text(b.name),email:email(b.email),phone:b.phone?text(b.phone,30):"",consent:b.consent===true};
  const v=await call(required(e,"SUPABASE_URL")+"/rest/v1/rpc/"+(m==="GET"?"crm_portal_gallery":"crm_portal_public"),{method:"POST",headers:{apikey:required(e,"SUPABASE_PUBLISHABLE_KEY"),"Content-Type":"application/json"},body:JSON.stringify({p_action:m==="GET"?"read":"request",p_data:data})});
  if(v?.error)fail(m==="GET"?404:400,v.error);return json(v,m==="POST"?201:200);
 }
 if(path==="/api/mp/webhook"&&m==="POST")return webhook(e,r);
 if(path==="/api/mp/callback"&&m==="GET"){requireLive(e);const user=await getUser(e,r);const state=text(u.searchParams.get("state"),100),code=text(u.searchParams.get("code"),300);const row=await one(e,"crm_oauth_states",{state:eq(state),user_id:eq(user.id)});if(!row||Date.parse(row.expires_at)<Date.now())fail(400,"Autorización expirada");await tenant(e,user,row.academy_id,true,true);const deleted=await sb(e,filter("crm_oauth_states",{state:eq(state),user_id:eq(user.id)}),"DELETE");if(!deleted?.length)fail(400,"Autorización ya utilizada");const t=await oauth(e,{grant_type:"authorization_code",code,redirect_uri:base(e)+"/api/mp/callback"});if(!t.access_token||!t.refresh_token||!t.user_id)fail(502,"Autorización incompleta");const merchant=String(t.user_id);if(merchant===e.MP_PLATFORM_SELLER_ID)fail(409,"Usa una cuenta de academia distinta");const prior=await one(e,"crm_mp_connections",{academy_id:eq(row.academy_id)});if(prior&&prior.merchant_id!==merchant)fail(409,"No se permite cambiar una cuenta con cobros existentes");await sb(e,"crm_mp_connections?on_conflict=academy_id","POST",{academy_id:row.academy_id,merchant_id:merchant,encrypted_tokens:await seal(e,{access_token:t.access_token,refresh_token:t.refresh_token}),expires_at:new Date(Date.now()+t.expires_in*1000).toISOString()},{Prefer:"resolution=merge-duplicates,return=representation"});return Response.redirect(base(e)+"/?mp=connected",303)}
 if(m==="POST"&&r.headers.get("origin")!==base(e))fail(403,"Origen inválido");
 if(path==="/api/referrals/public"&&m==="GET")return json(await referrals(e,"public",null,{code:referralCode(u.searchParams.get("code"))}));
 if(path==="/api/referrals/lead"&&m==="POST"){let b=await reqBody(r);if(b.consent!==true)fail(400,"Acepta que la academia te contacte");const name=text(b.name);if(name.length<2)fail(400,"Nombre demasiado corto");return json(await referrals(e,"lead",null,{code:referralCode(b.code),name,email:email(b.email),phone:String(b.phone||"").slice(0,30),consent:true}),201)}
 if(path==="/api/auth/callback"&&m==="GET"){const code=u.searchParams.get("code"),verifier=cookie(r,"sijak_pkce"),recovery=cookie(r,"sijak_auth_flow")==="recovery";if(!code||!verifier||!/^[A-Za-z0-9_-]{43}$/.test(verifier))return callbackRedirect(e,false);try{const v=await auth(e,"token?grant_type=pkce","POST",{auth_code:text(code,400),code_verifier:verifier});if(!v.access_token||!v.user?.email_confirmed_at)return callbackRedirect(e,false);return callbackRedirect(e,true,v,recovery)}catch{return callbackRedirect(e,false)}}
 if(path==="/api/auth/google"&&m==="POST"){if(e.GOOGLE_AUTH_ENABLED!=="true")fail(503,"El acceso con Google aún no está habilitado.");const p=await pkce();const url=new URL(required(e,"SUPABASE_URL")+"/auth/v1/authorize");url.search=new URLSearchParams({provider:"google",redirect_to:authCallback(e),code_challenge:p.challenge,code_challenge_method:"s256",prompt:"select_account"}).toString();return json({url:url.href},200,{"Set-Cookie":pkceCookie(p.verifier,600)})}
 if(path==="/api/register"&&m==="POST"){const b=await reqBody(r);if(!strongPassword(b.password))fail(400,"La contraseña debe tener al menos 8 caracteres.");const fullName=text(b.full_name,160);if(fullName.length<2)fail(400,"Escribe tu nombre y apellido.");const v=await auth(e,"signup","POST",{email:email(b.email),password:b.password,data:{full_name:fullName}});if(v.access_token&&v.user?.email_confirmed_at)return sessionJson(v,{authenticated:true});return json({authenticated:false,email:email(b.email),message:"Te enviamos un código de verificación."})}
 if(path==="/api/verify-otp"&&m==="POST"){const b=await reqBody(r),address=email(b.email),token=typeof b.token==="string"?b.token.trim():"";if(!/^\d{6}$/.test(token))fail(400,"Escribe el código de 6 dígitos.");const v=await auth(e,"verify","POST",{email:address,token,type:"signup"});if(!v.access_token||!v.user?.email_confirmed_at)fail(400,"No pudimos verificar el código. Revisa que tenga 6 dígitos o solicita uno nuevo.");return sessionJson(v,{ok:true})}
 if(path==="/api/resend-otp"&&m==="POST"){const b=await reqBody(r);await auth(e,"resend","POST",{type:"signup",email:email(b.email)});return json({ok:true,message:"Enviamos un nuevo código."})}
 if(path==="/api/auth/recover"&&m==="POST"){const b=await reqBody(r),address=email(b.email),p=await pkce();await auth(e,"recover?redirect_to="+encodeURIComponent(authCallback(e)),"POST",{email:address,code_challenge:p.challenge,code_challenge_method:"s256"});const response=json({ok:true});response.headers.append("Set-Cookie",pkceCookie(p.verifier,600));response.headers.append("Set-Cookie",authFlowCookie("recovery",600));return response}
 if(path==="/api/login"&&m==="POST"){let b=await reqBody(r),v=await auth(e,"token?grant_type=password","POST",{email:email(b.email),password:typeof b.password==="string"&&b.password.length<=128?b.password:fail(400,"Contraseña inválida")});if(!v.access_token||!v.user?.email_confirmed_at)fail(401,"Confirma tu correo");return sessionJson(v,{ok:true})}
 if(path==="/api/auth/refresh"&&m==="POST"){const token=cookie(r,"sijak_refresh");if(!token)fail(401,"Inicia sesión");const v=await auth(e,"token?grant_type=refresh_token","POST",{refresh_token:token});if(!v.access_token||!v.user?.email_confirmed_at)fail(401,"Inicia sesión");return sessionJson(v,{ok:true})}
 if(path==="/api/logout"&&m==="POST"){if(getToken(r))try{await auth(e,"logout","POST",undefined,getToken(r))}catch{}const response=json({ok:true},200,{"Set-Cookie":accessCookie("",0)});response.headers.append("Set-Cookie",refreshCookie("",0));return response}

 const featureFlags={testBilling:testCheckoutReady(e),google:e.GOOGLE_AUTH_ENABLED==="true",billing:embeddedReady(e),merchantBilling:merchantReady(e)};
 if(path==="/api/bootstrap"&&m==="GET"){
  if(!getToken(r))return json({...featureFlags,me:null,dashboard:null,refreshable:!!cookie(r,"sijak_refresh")});
  let user;const started=Date.now();
  try{user=await getUser(e,r)}catch(err){if(err.status===401)return json({...featureFlags,me:null,dashboard:null,refreshable:!!cookie(r,"sijak_refresh")});throw err}
  const authMs=Date.now()-started,dbStarted=Date.now(),requested=u.searchParams.get("academy");
  const data=await sb(e,"rpc/crm_dashboard_bootstrap","POST",{p_user:user.id,p_academy:uuid(requested)?requested:null});
  const dashboard=data.dashboard?{...data.dashboard,academy:{...data.dashboard.academy,trial_until:trialUntil(data.dashboard.academy)}}:null;
  return json({...featureFlags,me:{email:user.email,profile:profileView(user),memberships:data.memberships,price:Number(e.SAAS_PRICE_CLP)||null,membershipPlans:membershipPlans(e)},dashboard},200,{"Server-Timing":"auth;dur="+authMs+", db;dur="+(Date.now()-dbStarted)})
 }
 const user=await getUser(e,r);
 if(path==="/api/auth/password"&&m==="POST"){const b=await reqBody(r);if(!strongPassword(b.password))fail(400,"La contraseña debe tener al menos 8 caracteres.");await auth(e,"user","PUT",{password:b.password},getToken(r));return json({ok:true})}
 const userRpc=async(name,action,data={})=>{const result=await call(required(e,"SUPABASE_URL")+"/rest/v1/rpc/"+name,{method:"POST",headers:{apikey:required(e,"SUPABASE_PUBLISHABLE_KEY"),Authorization:"Bearer "+getToken(r),"Content-Type":"application/json"},body:JSON.stringify({p_action:action,p_data:data})});if(result?.error)fail(400,result.error);return result};
 if(path==="/api/admin"&&(m==="GET"||m==="POST")){const allow=String(e.PLATFORM_ADMIN_EMAILS||"").split(",").map(x=>x.trim().toLowerCase()).filter(Boolean);if(allow.length&&!allow.includes(String(user.email||"").toLowerCase()))fail(403,"Sin acceso de plataforma");const b=m==="GET"?{action:"session"}:await reqBody(r);return json(await userRpc("crm_platform_admin",b.action,adminPayload(b)))}
 if(path==="/api/class-session"&&m==="POST"){
  const b=await reqBody(r);if(!uuid(b.academy_id)||!uuid(b.class_id)||!["notes","attendance","attendance-all"].includes(b.action))fail(400,"Solicitud inválida");
  const {a,m:member}=await tenant(e,user,b.academy_id,false,true);
  if(!["owner","admin","instructor"].includes(member.role))fail(403,"Sin permiso para gestionar la clase");
  const data={academy_id:a.id,class_id:b.class_id};
  if(b.action==="notes"){
   const allowed=["Tul","Combate","Físico","Defensa"];
   if(typeof b.notes!=="string"||b.notes.length>5000||!Array.isArray(b.tags)||b.tags.length>4||b.tags.some(t=>!allowed.includes(t))||new Set(b.tags).size!==b.tags.length)fail(400,"Revisa las notas y etiquetas");
   data.notes=b.notes.trim();data.tags=b.tags;
  }else if(b.action==="attendance"){if(!uuid(b.student_id)||!["unmarked","present","absent"].includes(b.status))fail(400,"Asistencia inválida");data.student_id=b.student_id;data.status=b.status}
  return json(await userRpc("crm_class_session",b.action,data));
 }
 if(path==="/api/agenda-events"&&m==="POST"){const b=await reqBody(r);if(!uuid(b.academy_id)||!["list","create","edit"].includes(b.action))fail(400,"Solicitud inválida");const data={academy_id:b.academy_id};if(b.action!=="list"){if(!["championship","exam","seminar"].includes(b.event_type)||typeof b.starts_at!=="string"||!Number.isFinite(Date.parse(b.starts_at))||b.action==="edit"&&!uuid(b.id))fail(400,"Evento inválido");data.name=text(b.name);if(data.name.length<2)fail(400,"Nombre demasiado corto");data.event_type=b.event_type;data.starts_at=new Date(b.starts_at).toISOString();data.location=b.location?text(b.location,200):"";if(b.action==="edit")data.id=b.id}return json(await userRpc("crm_agenda_events",b.action,data),b.action==="create"?201:200)}
 if(path==="/api/operations"&&m==="POST"){const b=await reqBody(r);if(!uuid(b.academy_id)||!["summary","expense"].includes(b.action)||b.action==="expense"&&!uuid(b.nonce))fail(400,"Revisa la operación.");return json(await userRpc("crm_operations",b.action,b))}
 if(path==="/api/student-phone"&&m==="POST"){const b=await reqBody(r);if(!uuid(b.academy_id)||!uuid(b.student_id)||typeof b.phone!=="string"||b.phone.length>30||typeof b.previous!=="string")fail(400,"Teléfono inválido");return json(await userRpc("crm_sheet_phone","edit",b))}
 if(path==="/api/chat"&&m==="POST"){
  const b=await reqBody(r);
  if(!["list","read","send","stage","lookup"].includes(b.action)||b.academy_id!=null&&!uuid(b.academy_id)||b.thread!=null&&!uuid(b.thread)||b.action==="send"&&(!uuid(b.nonce)||typeof b.body!=="string"||!b.body.trim()||b.body.length>1200))fail(400,"Revisa la conversación o el mensaje.");
  return json(await userRpc("crm_chat",b.action,b));
 }
 if(path==="/api/student-portal"&&(m==="GET"||m==="POST")){const b=m==="GET"?{action:"my"}:await reqBody(r);if(!["my","grant","revoke","book","cancel","wait","leave","rate"].includes(b.action)||b.action!=="my"&&(!uuid(b.academy_id)||!uuid(b.student_id))||["book","cancel","wait","leave"].includes(b.action)&&!uuid(b.class_id))fail(400,"Solicitud inválida");return json(await userRpc("crm_student_portal",b.action,b))}
 if(path==="/api/universal-import"&&m==="POST"){
  const b=await reqBody(r);if(!uuid(b.academy_id)||!['commit','history','payers'].includes(b.action))fail(400,'Importación inválida');
  if(b.action==='commit'&&(!uuid(b.batch)||!Array.isArray(b.items)||b.items.length<1||b.items.length>200))fail(400,'Lote inválido');
  if(b.action==='payers'&&(!Array.isArray(b.keys)||b.keys.length>200||b.keys.some(k=>typeof k!=='string'||!/^[0-9a-f]{64}$/.test(k))))fail(400,'Pagadores inválidos');
  return json(await userRpc('crm_universal_import',b.action,b));
 }
 if(path==="/api/import-map"&&m==="POST"){
  const b=await reqBody(r);await tenant(e,user,b.academy_id,true,true);
  if(!['students','transfers','classes','plans','attendance','expenses','grades'].includes(b.mode)||!Array.isArray(b.headers)||b.headers.length<1||b.headers.length>26||b.headers.some(h=>typeof h!=='string'||h.length>64))fail(400,'Encabezados inválidos');
  const headers=b.headers.map(h=>/@|\d{4}|https?:/i.test(h)?'':h.replace(/[^\p{L}\p{N} _()./-]/gu,'').slice(0,48));
  if(!e.SIJAK_ASSISTANT)return json({engine:'local',map:{}});
  const key=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode('user:'+user.id+':'+String(e.SUPABASE_PROXY_SECRET||'sijak')))),x=>x.toString(16).padStart(2,'0')).join('');
  try{const res=await e.SIJAK_ASSISTANT.fetch('https://assistant.internal/map',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({key,mode:b.mode,headers})});if(res.ok)return json(await res.json())}catch{}
  return json({engine:'local',map:{}});
 }
 if(path==="/api/match-transfers"&&m==="POST"){const b=await reqBody(r);if(!uuid(b.academy_id)||!Array.isArray(b.items)||!b.items.length||b.items.length>200||b.items.some(x=>!x||!uuid(x.id)||!uuid(x.student)||!Number.isSafeInteger(x.amount)||x.amount<=0||!/^[0-9a-f]{64}$/.test(x.key)))fail(400,"Movimientos inválidos.");return json(await userRpc("crm_match_transfers","confirm",b))}
 if(path==="/api/launch"&&m==="POST"){const b=await reqBody(r);if(!uuid(b.academy_id))fail(400,"Academia inválida");return json(await userRpc("crm_launch","launch",b),201)}
 if(path==="/api/portal/manage"&&m==="POST"){const b=await reqBody(r);if(!uuid(b.academy_id)||!["list","save","accept","reject"].includes(b.action))fail(400,"Solicitud inválida");return json(await userRpc(["list","save"].includes(b.action)?"crm_portal_gallery":"crm_portal_manage",b.action,b))}
 if(path==="/api/onboarding/status"&&m==="GET")return json(await userRpc("crm_onboarding","status"));
 if(path==="/api/onboarding/academy"&&m==="POST"){const b=await reqBody(r);return json(await userRpc("crm_onboarding","owner",{name:text(b.name),city:text(b.city,100),phone:b.contact_phone||"",referral_code:b.referral_code||""}),201)}
 if(path==="/api/onboarding/join"&&m==="POST"){const b=await reqBody(r);return json(await userRpc("crm_onboarding","join",{code:text(b.code,32)}))}
 if(path==="/api/onboarding/request"&&m==="POST"){const b=await reqBody(r);return json(await userRpc("crm_onboarding","request",{name:text(b.academy_name),phone:b.phone||""}),201)}
 if(path==="/api/onboarding/team"&&m==="POST"){const b=await reqBody(r);if(!uuid(b.academy_id)||!["generate","requests","approve","reject"].includes(b.action))fail(400,"Solicitud inválida");return json(await userRpc("crm_onboarding",b.action,{academy_id:b.academy_id,id:b.id}))}
 if(path==="/api/graduations"&&m==="POST"){const b=await reqBody(r);if(!uuid(b.academy_id)||!['catalog','grade'].includes(b.action))fail(400,"Solicitud inválida");const discipline=text(b.discipline,100);if(b.action==='catalog'){if(!Array.isArray(b.ranks)||b.ranks.length>60||b.ranks.some(x=>typeof x!=='string'||!x.trim()||x.length>80))fail(400,"Catálogo inválido");return json(await userRpc("crm_graduations","catalog",{academy_id:b.academy_id,discipline,ranks:b.ranks.map(x=>x.trim())}))}if(!uuid(b.student_id)||typeof b.rank!=='string'||b.rank.length>80)fail(400,"Graduación inválida");return json(await userRpc("crm_graduations","grade",{academy_id:b.academy_id,student_id:b.student_id,discipline,rank:b.rank.trim()}))} 
 if(path==="/api/dues/bulk-pay"&&m==="POST"){const b=await reqBody(r);if(!uuid(b.academy_id)||!Array.isArray(b.ids)||b.ids.length<1||b.ids.length>200||b.ids.some(id=>!uuid(id))||new Set(b.ids).size!==b.ids.length||!["cash","transfer","other"].includes(b.method))fail(400,"Selecciona cuotas y método válidos.");return json(await userRpc("crm_bulk_operations","pay",{academy_id:b.academy_id,ids:b.ids,method:b.method}))}
 if(path==="/api/students/import"&&m==="POST"){const b=await reqBody(r);if(!uuid(b.academy_id)||!Array.isArray(b.students)||b.students.length<1||b.students.length>200)fail(400,"Importa entre 1 y 200 alumnos.");const students=b.students.map((x,i)=>{try{const name=text(x.name);if(name.length<2)fail(400,"Nombre inválido");return {name,email:email(x.email),phone:x.phone?text(x.phone,30):"",birth_date:birthDate(x.birth_date)}}catch(err){fail(400,"Fila "+(i+2)+": "+(err.message||"Datos inválidos"))}});return json(await userRpc("crm_bulk_operations","import",{academy_id:b.academy_id,students}),201)}
 if(path==="/api/finance-catalog"&&m==="POST"){const b=await reqBody(r);if(!uuid(b.academy_id)||!["create","assign-plan","assign-charge"].includes(b.action))fail(400,"Solicitud inválida");if(b.action==="create"){const name=text(b.name,120),amount=Number(b.amount);if(name.length<2||!Number.isInteger(amount)||amount<1||amount>10000000)fail(400,"Nombre o monto inválido");return json(await userRpc("crm_finance_catalog",b.action,{academy_id:b.academy_id,name,amount}),201)}if(!uuid(b.item_id)||!Array.isArray(b.ids)||b.ids.length<1||b.ids.length>200||b.ids.some(x=>!uuid(x))||new Set(b.ids).size!==b.ids.length||!/^\d{4}-\d{2}-\d{2}$/.test(b.due_on||""))fail(400,"Selecciona alumnos, cobro y fecha válidos.");return json(await userRpc("crm_finance_catalog",b.action,{academy_id:b.academy_id,item_id:b.item_id,ids:b.ids,due_on:b.due_on}))}
 if(path==="/api/monthly-billing"&&(m==="GET"||m==="POST")){const b=m==="GET"?{academy_id:u.searchParams.get("academy"),action:"list"}:await reqBody(r);if(!uuid(b.academy_id)||!["list","assign","stop","change"].includes(b.action)||b.action!=="list"&&!uuid(b.student_id)||["assign","change"].includes(b.action)&&(!uuid(b.plan_id)||!/^\d{4}-\d{2}-\d{2}$/.test(b.first_due||"")))fail(400,"Solicitud inválida");return json(await userRpc("crm_monthly_billing",b.action,b))}
 if(path==="/api/dues"&&(m==="GET"||m==="POST")){const b=m==="GET"?{academy_id:u.searchParams.get("academy"),action:"list"}:await reqBody(r);if(!uuid(b.academy_id)||!["list","create","pay","cancel"].includes(b.action))fail(400,"Solicitud inválida");if(b.action==="pay"&&Object.hasOwn(b,"amount")){if(!uuid(b.id)||!Number.isInteger(b.amount)||!Number.isInteger(b.expected_amount)||b.amount<1||b.expected_amount<b.amount||b.expected_amount>10000000||!["cash","transfer","other"].includes(b.method))fail(400,"Monto o método inválido.");return json(await userRpc("crm_register_due_amount","pay",{academy_id:b.academy_id,id:b.id,amount:b.amount,expected_amount:b.expected_amount,method:b.method}))}return json(await userRpc("crm_dues",b.action,b))}
 if(path==="/api/me"&&m==="GET"){let memberships=await dbGet(e,"academy_members",{user_id:eq(user.id),select:"role,academies(id,name,paid_until)"});return json({email:user.email,profile:profileView(user),memberships,price:Number(e.SAAS_PRICE_CLP)||null})}
 if(path==="/api/account/profile"&&m==="POST"){const b=await reqBody(r);await auth(e,"user","PUT",{data:profileData(b)},getToken(r));return json({ok:true})}
 if(path==="/api/account/email"&&m==="POST"){const b=await reqBody(r),next=email(b.email);if(next===user.email.toLowerCase())fail(400,"Escribe un correo diferente.");const v=await reauthenticate(e,user,b);await auth(e,"user?redirect_to="+encodeURIComponent(base(e)+"/"),"PUT",{email:next},v.access_token);return json({ok:true,confirmation_required:true})}
 if(path==="/api/account/password"&&m==="POST"){const b=await reqBody(r);if(!strongPassword(b.password)||b.password!==b.confirm_password)fail(400,"Verifica los requisitos y la confirmación de contraseña.");const v=await reauthenticate(e,user,b);await auth(e,"user","PUT",{password:b.password,current_password:b.current_password},v.access_token);return json({ok:true},200,{"Set-Cookie":accessCookie("",0)})}
 if(path==="/api/academies"&&m==="POST"){let b=await reqBody(r);const existing=await one(e,"academies",{created_by:eq(user.id)});if(existing)fail(409,"Ya tienes una academia creada.");const range=text(b.student_range,30);if(!["1–20","21–50","51–100","101–200","Más de 200","Aún sin alumnos"].includes(range))fail(400,"Cantidad inválida");const name=text(b.name);if(name.length<2)fail(400,"Nombre demasiado corto");const raw=Array.isArray(b.disciplines)?b.disciplines:typeof b.discipline==="string"?[b.discipline]:[];if(!raw.length||raw.length>25)fail(400,"Selecciona entre 1 y 25 disciplinas");const disciplines=[...new Set(raw.map(d=>text(d,100)))];const data={name,country:text(b.country,80),city:text(b.city,100),disciplines,student_range:range,contact_email:b.contact_email?.trim()?email(b.contact_email):null,...(Object.hasOwn(b,"logo_data")&&b.logo_data!==null&&b.logo_data!==""?{logo_data:academyLogo(b.logo_data)}:{})};if(b.referral_code?.trim())return json(await referrals(e,"academy_create",user.id,{...data,code:referralCode(b.referral_code)}),201);return json({id:await sb(e,"rpc/crm_create_academy","POST",{p_user:user.id,...Object.fromEntries(Object.entries(data).map(([k,v])=>["p_"+k,v]))})},201)}
 if(path==="/api/dashboard"&&m==="GET"){
  const requested=u.searchParams.get("academy");if(!uuid(requested))fail(400,"Academia inválida");
  const data=await sb(e,"rpc/crm_dashboard_bootstrap","POST",{p_user:user.id,p_academy:requested});
  if(!data.dashboard||data.dashboard.academy.id!==requested||!data.memberships?.some(x=>x.academies?.id===requested))fail(403,"Sin acceso");
  return json({...data.dashboard,academy:{...data.dashboard.academy,trial_until:trialUntil(data.dashboard.academy)}});
 }
 const b=m==="POST"?await reqBody(r):{},id=m==="GET"?u.searchParams.get("academy"):b.academy_id;
 const {a}=await tenant(e,user,id,m==="POST",false,path==="/api/dashboard");
 if(path==="/api/academies/edit"&&m==="POST")return patchOne(e,"academies",{id:eq(a.id)},academyData(b));
 if(path==="/api/referrals"&&m==="GET"){await tenant(e,user,a.id,true);const scope=u.searchParams.get("scope");if(!["student","academy"].includes(scope))fail(400,"Programa inválido");return json(await referrals(e,"overview",user.id,{academy_id:a.id,scope}))}
 if(path==="/api/referrals/campaign"&&m==="POST")return json(await referrals(e,"campaign",user.id,{academy_id:a.id,...campaignData(b)}));
 if(path==="/api/referrals/code"&&m==="POST"){if(!uuid(b.student_id))fail(400,"Alumno inválido");return json(await referrals(e,"code",user.id,{academy_id:a.id,student_id:b.student_id}))}
 if(path==="/api/referrals/reject"&&m==="POST"){if(!uuid(b.lead_id))fail(400,"Solicitud inválida");return json(await referrals(e,"reject",user.id,{academy_id:a.id,lead_id:b.lead_id}))}
 if(path==="/api/class-instructors"&&m==="GET"){const result=await call(required(e,"SUPABASE_URL")+"/rest/v1/rpc/crm_instructor_roster",{method:"POST",headers:{apikey:required(e,"SUPABASE_PUBLISHABLE_KEY"),Authorization:"Bearer "+getToken(r),"Content-Type":"application/json"},body:JSON.stringify({p_academy:a.id})});return json(result)}

 if(path==='/api/membership/checkout'&&m==='GET'){await tenant(e,user,a.id,true);if(!embeddedReady(e))fail(503,'Facturación aún no disponible');if(await one(e,'crm_subscriptions',{academy_id:eq(a.id),kind:eq('platform'),status:'not.in.(cancelled,failed)'}))fail(409,'Ya existe una suscripción o solicitud. Revisa su estado.');const plan=membershipPlan(e,u.searchParams.get('plan')||'dojo'),schedule=membershipSchedule(a);return json({public_key:e.MP_PLATFORM_PUBLIC_KEY,price:plan.price,plan_name:plan.name,payer_email:user.email,first_charge_not_before:schedule.notBefore})}
 if(path==='/api/membership/card-summary'&&m==='GET'){await tenant(e,user,a.id,true);return json(await membershipCardSummary(e,a))}
 if(path==='/api/membership/card'&&m==='GET'){await tenant(e,user,a.id,true);const s=await managedPlatform(e,a);return json({public_key:e.MP_PLATFORM_PUBLIC_KEY,price:s.amount,payer_email:s.payer_email})}
 if(path==='/api/membership/card'&&m==='POST')return json(await replaceMembershipCard(e,a,b));
 if(path==='/api/membership/checkout'&&m==='POST')return json(await embeddedSubscription(e,user,a,b));
 if(path==="/api/subscribe"&&m==="POST")return json(await subscription(e,user,a,b));
 if(path==="/api/cancel"&&m==="POST"){requireLive(e);if(!uuid(b.subscription_id))fail(400,"Suscripción inválida");const s=await one(e,"crm_subscriptions",{academy_id:eq(a.id),id:eq(b.subscription_id)});if(!s?.provider_id)fail(409,"No hay suscripción confirmada");const v=await mp(await tokenFor(e,s),"/preapproval/"+encodeURIComponent(s.provider_id),"PUT",{status:"cancelled"});if(v.status!=="cancelled")fail(502,"Cancelación no confirmada");await update(e,"crm_subscriptions",{id:eq(s.id)},{status:"cancelled"});return json({ok:true})}
 await tenant(e,user,a.id,true,true);
 if(path==="/api/students/edit"&&m==="POST"){if(!uuid(b.id))fail(400,"Alumno inválido");const name=text(b.name);if(name.length<2)fail(400,"Nombre demasiado corto");return patchOne(e,"crm_students",{id:eq(b.id),academy_id:eq(a.id)},{name,email:email(b.email),phone:typeof b.phone==="string"&&b.phone.trim()?text(b.phone,30):"",...(Object.hasOwn(b,"birth_date")?{birth_date:birthDate(b.birth_date)}:{})})}
 if(path==="/api/plans/edit"&&m==="POST"){if(!uuid(b.id)||typeof b.active!=="boolean")fail(400,"Plan inválido");const name=text(b.name,100);if(name.length<2)fail(400,"Nombre demasiado corto");return patchOne(e,"crm_plans",{id:eq(b.id),academy_id:eq(a.id)},{name,price:positive(b.price,10000000),active:b.active})}
 if(path==="/api/classes/edit"&&m==="POST"){if(!uuid(b.id)||!Number.isFinite(Date.parse(b.starts_at)))fail(400,"Clase inválida");const v=await sb(e,"rpc/crm_edit_class","POST",{p_academy:a.id,p_class:b.id,p_name:text(b.name),p_starts_at:new Date(b.starts_at).toISOString(),p_capacity:positive(b.capacity,500),...(Object.hasOwn(b,"instructor_ids")?{p_instructor_ids:await validateInstructors(e,a.id,b.instructor_ids)}:{})});if(v?.error)fail(409,v.error);return json({ok:true})}
 if(path==="/api/mp/connect"&&m==="POST"){requireLive(e);if(!merchantReady(e))fail(503,"Conexión de Mercado Pago aún no disponible");const state=crypto.randomUUID()+crypto.randomUUID();await sb(e,"crm_oauth_states","POST",{state,academy_id:a.id,user_id:user.id,expires_at:new Date(Date.now()+600000).toISOString()});let params=new URLSearchParams({client_id:required(e,"MP_CLIENT_ID"),response_type:"code",platform_id:"mp",state,redirect_uri:base(e)+"/api/mp/callback"});return json({url:"https://auth.mercadopago.com/authorization?"+params})}
 if(path==="/api/referrals/accept"&&m==="POST"){if(!uuid(b.lead_id))fail(400,"Solicitud inválida");return json(await referrals(e,"accept",user.id,{academy_id:a.id,lead_id:b.lead_id}),201)}
 if(path==="/api/students"&&m==="POST"){const name=text(b.name);if(name.length<2)fail(400,"Nombre demasiado corto");const data={academy_id:a.id,name,email:email(b.email),phone:String(b.phone||"").slice(0,30),code:b.referral_code?.trim()?referralCode(b.referral_code):"",birth_date:birthDate(b.birth_date)};const v=await sb(e,"rpc/crm_student_create_with_birth_date","POST",{p_actor:user.id,p_data:data});if(v?.error)fail(v.error==="Sin acceso"?403:400,v.error);return json(v,201)}
 if(path==="/api/plans"&&m==="POST")return json(await sb(e,"crm_plans","POST",{academy_id:a.id,name:text(b.name,100),price:positive(b.price,10000000)}),201);
 if(path==="/api/classes"&&m==="POST"){const name=text(b.name),capacity=positive(b.capacity,500);let starts;if(b.occurrences!==undefined){if(!Array.isArray(b.occurrences)||b.occurrences.length<1||b.occurrences.length>100)fail(400,"El horario debe incluir entre 1 y 100 clases.");starts=b.occurrences.map(value=>{if(typeof value!=="string"||!Number.isFinite(Date.parse(value)))fail(400,"Hay una fecha inválida en el horario.");return new Date(value).toISOString()});if(new Set(starts).size!==starts.length)fail(400,"El horario contiene fechas duplicadas.");starts.sort()}else{if(!Number.isFinite(Date.parse(b.starts_at)))fail(400,"Fecha inválida");starts=[new Date(b.starts_at).toISOString()]}const assigned=Object.hasOwn(b,"instructor_ids")?await validateInstructors(e,a.id,b.instructor_ids):undefined;const rows=starts.map(starts_at=>({academy_id:a.id,name,starts_at,capacity,...(assigned!==undefined?{instructor_ids:assigned}:{})}));if(e.SUPABASE_PROXY_URL&&new TextEncoder().encode(JSON.stringify(rows)).length>32000)fail(400,"Reduce el número de clases por programación.");const created=await sb(e,"crm_classes","POST",rows);return json({created:Array.isArray(created)?created.length:rows.length,classes:created},201)}
 if(path==="/api/book"&&m==="POST"){if(!uuid(b.class_id)||!uuid(b.student_id))fail(400,"Reserva inválida");await sb(e,"rpc/crm_book","POST",{p_academy:a.id,p_class:b.class_id,p_student:b.student_id});return json({ok:true})}
 fail(404,"Ruta no disponible")
}
export default {async fetch(request,env){try{return await route(env,request)}catch(e){return json({error:e.status?e.message:"Error interno"},e.status||500)}}};

