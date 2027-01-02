import vm from 'node:vm';
import {assembleFrontend,frontendParts} from './frontend-source.mjs';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const app={innerHTML:"",addEventListener(){},querySelectorAll(){return[]},querySelector(){return null}};
const account={innerHTML:""},status={textContent:""},academy={value:""};
const classes=new Set(),navClasses=new Set();
const listeners=[];
const navigation={
 get firstElementChild(){return this.buttons?.[0]},
 set innerHTML(value){
  this.markup=value;
  this.buttons=[...value.matchAll(/data-tab="([^"]+)"/g)].map(([,tab])=>{
   const button={dataset:{tab},setAttribute(name,val){this[name]=val},removeAttribute(name){delete this[name]}};
   button.classList={toggle:(_,active)=>{button.active=active}};
   return button;
  });
  this.sidebarButtons=[...value.matchAll(/data-sidebar-item="([^"]+)"/g)].map(([,sidebarItem])=>{
   const button={dataset:{sidebarItem},setAttribute(name,val){this[name]=val},removeAttribute(name){delete this[name]}};
   button.classList={toggle:(_,active)=>{button.active=active}};
   return button;
  });
  this.toggle={setAttribute(name,val){this[name]=val}};
 },
 querySelector(sel){return sel==='[data-action="sidebar-toggle"]'?this.toggle:null},
 querySelectorAll(sel){return sel==='[data-sidebar-item]'?this.sidebarButtons:this.buttons},
 classList:{toggle(name,isOn){isOn?navClasses.add(name):navClasses.delete(name)},remove(name){navClasses.delete(name)}}
};
const desktopMedia={matches:false,addEventListener(type,callback){this.onChange=callback}};
const document={createElement(){return{}},head:{append(){}},querySelector(s){return {'#app':app,'#status':status,'#account':account,'#academy':academy,'#workspace-navigation':navigation}[s]},addEventListener(type,fn,capture){listeners.push({type,fn,capture})},body:{classList:{add(s){classes.add(s)},remove(s){classes.delete(s)}}}};
const context=vm.createContext({document,Intl,Date,URL,console,clearInterval,setInterval,window:{innerWidth:390,scrollTo(){},matchMedia(){return desktopMedia}}});
const source=assembleFrontend().replace(/setInterval\(refreshAttendancePrompt,15000\);\s*start\(\);\s*$/,'');
vm.runInContext(source,context);
assert.ok(vm.runInContext('Object.values(productFlags).every(x=>!x)',context));
vm.runInContext('Object.keys(productFlags).forEach(k=>productFlags[k]=true)',context);
vm.runInContext(`
me={email:'test@example.invalid',price:15000,memberships:[{role:'owner',academies:{id:'a',name:'Academia demo'}},{role:'owner',academies:{id:'b',name:'Academia B'}}]};
dash={academy:{id:'a',name:'Academia demo',paid_until:'2099-01-01',disciplines:['Taekwon-Do ITF','Boxeo']},crm_students:[],crm_plans:[],crm_classes:[],crm_bookings:[],crm_subscriptions:[],crm_payments:[],connected:false};
render()
`,context);
assert.equal(navigation.buttons.length,5);
assert.match(navigation.markup,/Navegación principal/);
const homeNavButton=navigation.buttons[0];
assert.equal(homeNavButton['aria-current'],'page');assert.ok(homeNavButton.active);
assert.match(account.innerHTML,/Cambiar academia/);assert.equal(academy.value,'a');assert.ok(classes.has('signed-in'));
vm.runInContext('tab="Alumnos";render()',context);assert.match(app.innerHTML,/Añadir alumno/);assert.doesNotMatch(app.innerHTML,/<form/);vm.runInContext('uiDetail={key:"new-student"};render()',context);assert.match(app.innerHTML,/data-form="students"/);assert.ok(navClasses.has('in-detail'));
assert.equal(navigation.buttons[0],homeNavButton);assert.equal(homeNavButton['aria-current'],undefined);
assert.deepEqual(navigation.buttons.filter(b=>b['aria-current']==='page').map(b=>b.dataset.tab),['Alumnos']);
vm.runInContext('uiDetail=null',context);
vm.runInContext('tab="Agenda";render()',context);assert.match(app.innerHTML,/Añadir a la agenda/);assert.match(app.innerHTML,/data-ui="new-event"/);assert.doesNotMatch(app.innerHTML,/<form/);for(const [key,form] of [["new-class","classes"],["book","book"]]){vm.runInContext(`uiDetail={key:"${key}"};render()`,context);assert.ok(app.innerHTML.includes('data-form="'+form+'"'));assert.ok(navClasses.has('in-detail'))}vm.runInContext('uiDetail=null',context);
vm.runInContext('uiDetail={key:"new-class"};render()',context);assert.match(app.innerHTML,/Programar clases/);assert.match(app.innerHTML,/id="repeat-weekly"/);assert.match(app.innerHTML,/name="repeat_days"/);assert.match(app.innerHTML,/name="repeat_until"/);
const weekly=JSON.parse(vm.runInContext('JSON.stringify(weeklyOccurrences("2027-01-04T18:00","2027-01-15",[1,3,5]))',context));assert.equal(weekly.length,6);assert.ok(weekly.every(value=>{const date=new Date(value);return [1,3,5].includes(date.getDay())&&date.getHours()===18}));const maxWeekly=vm.runInContext('(()=>{try{weeklyOccurrences("2027-01-04T18:00","2027-06-01",[0,1,2,3,4,5,6]);return ""}catch(error){return error.message}})()',context);assert.match(maxWeekly,/máximo de 100 clases/);
const invalidWeekly=vm.runInContext('(()=>{try{weeklyOccurrences("2027-01-04T18:00","2028-01-10",[1]);return ""}catch(error){return error.message}})()',context);assert.match(invalidWeekly,/un año/);vm.runInContext('uiDetail=null;render()',context);
vm.runInContext('tab="Finanzas";render()',context);assert.match(app.innerHTML,/data-ui="finance-assign"/);assert.match(app.innerHTML,/Historial de movimientos/);assert.match(app.innerHTML,/Planes y cobros/);assert.doesNotMatch(app.innerHTML,/finance-tab|<form/);
vm.runInContext('uiDetail={key:"new-finance"};render()',context);assert.match(app.innerHTML,/Crear plan/);
vm.runInContext('uiDetail={key:"new-plan"};render()',context);assert.match(app.innerHTML,/data-form="plans"/);
vm.runInContext('uiDetail={key:"new-charge"};render()',context);assert.match(app.innerHTML,/data-form="subscribe-student"/);vm.runInContext('uiDetail=null',context);
vm.runInContext('tab="Más";render()',context);assert.match(app.innerHTML,/Mi academia/);assert.match(app.innerHTML,/Referidos/);assert.match(app.innerHTML,/>Membresía</);assert.equal((app.innerHTML.match(/<img src="data:image\/svg\+xml;base64,/g)||[]).length,3);assert.doesNotMatch(app.innerHTML,/class="more-list"|class="?card/);assert.match(app.innerHTML,/Mercado Pago/);assert.match(app.innerHTML,/Mi cuenta/);assert.doesNotMatch(app.innerHTML,/<(?:input|select|form|table|details)\b/);assert.equal((app.innerHTML.match(/data-action="more-open"/g)||[]).length,7);
vm.runInContext('morePage="academy";render()',context);assert.match(app.innerHTML,/Taekwon-Do ITF, Boxeo/);assert.match(app.innerHTML,/aria-label="Volver"/);assert.doesNotMatch(app.innerHTML,/data-action="logout"/);
vm.runInContext('morePage="account";render()',context);assert.match(app.innerHTML,/Cerrar sesión/);assert.match(app.innerHTML,/test@example.invalid/);
vm.runInContext('morePage="membership";render()',context);assert.match(app.innerHTML,/Historial de pagos/);assert.doesNotMatch(app.innerHTML,/Mi cuenta/);
vm.runInContext('merchantBillingEnabled=true;morePage="mp";render()',context);assert.match(app.innerHTML,/data-action="connect"/);
vm.runInContext('morePage="whatsapp";render()',context);assert.match(app.innerHTML,/WhatsApp de tu academia/);assert.doesNotMatch(app.innerHTML,/data-action="connect"/);
vm.runInContext('morePage=null;render()',context);assert.match(app.innerHTML,/aria-label="Opciones de Más"/);
vm.runInContext('authUI()',context);assert.ok(!classes.has('signed-in'));assert.doesNotMatch(app.innerHTML,/workspace-nav/);
const html=fs.readFileSync(new URL('./index.html',import.meta.url),'utf8');
assert.match(html,/\.workspace-nav\{position:fixed;left:0;right:0;bottom:0/);assert.match(html,/safe-area-inset-bottom/);
console.log('OK: cinco páginas, formularios independientes, selector de academia, navegación y sesión aisladas.');
// The exact QR matrix was independently checked against ReportLab QR v4-L mask 0.
context.TextEncoder=TextEncoder;
vm.runInContext('me={email:"test@example.invalid",price:15000,memberships:[{role:"owner",academies:{id:"a",name:"Academia demo"}}]}',context);
vm.runInContext('tab="Más";morePage="invites";refMode="student";refData={campaign:{enabled:true,name:"Invita",reward_type:"percent",reward_value:10,beneficiary:"both"},codes:[{code:"a".repeat(32),student_id:"s"}],leads:[],history:[]}; selectedCode="a".repeat(32);render()',context);
assert.match(app.innerHTML,/Configurar campaña/);assert.doesNotMatch(app.innerHTML,/<form/);assert.match(app.innerHTML,/Código QR de invitación/);
assert.match(app.innerHTML,/student_ref=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/);
assert.match(app.innerHTML,/Los importes, descuentos y cobros reales no se modifican/);
assert.equal(navigation.buttons.length,5);
vm.runInContext('tab="Más";morePage="invites";refMode="academy";refData={codes:[{code:"b".repeat(32)}],history:[]};selectedCode="b".repeat(32);render()',context);
assert.match(app.innerHTML,/50% de su primera cuota/);assert.match(app.innerHTML,/<h1>Referidos<\/h1>/);assert.match(app.innerHTML,/aria-label="Tipo de referidos"/);assert.doesNotMatch(app.innerHTML,/class="?card/);assert.doesNotMatch(app.innerHTML,/<(?:form|input|select)\b/);assert.match(app.innerHTML,/aria-label="Volver"/);assert.match(app.innerHTML,/\?ref=bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb/);
assert.equal(navigation.buttons.length,5);
console.log('OK: referidos centralizados en Más, QR/enlaces y aviso de descuentos desactivados.');
vm.runInContext('refMode=null;morePage=null;tab="Inicio";dash.academy.paid_until="2000-01-01";render()',context);
assert.match(app.innerHTML,/Membresía pendiente/);
vm.runInContext('tab="Alumnos";render()',context);assert.doesNotMatch(app.innerHTML,/Membresía pendiente/);
vm.runInContext('uiDetail={key:"new-student"};render()',context);assert.match(app.innerHTML,/<h1>Membresía<\/h1>/);assert.doesNotMatch(app.innerHTML,/<form/);
console.log('OK: aviso único de membresía y operaciones bloqueadas sin suscripción.');

vm.runInContext('uiDetail=null;morePage=null;tab="Inicio";render()',context);
assert.doesNotMatch(app.innerHTML,/Primeros pasos|Acciones pendientes|Próximas clases|ui-onboarding/);
for(const [tabName,empty] of [['Alumnos','Sin alumnos'],['Finanzas','Cuotas no disponibles']]){
 vm.runInContext('tab='+JSON.stringify(tabName)+';render()',context);
 assert.ok(app.innerHTML.includes(empty));
 assert.doesNotMatch(app.innerHTML,/class="ui-add"|data-ui="new-(student|class|plan|charge)"|ui-student-search|ui-onboarding/);
}
vm.runInContext('dash.academy.paid_until="2099-01-01";agendaDay="2027-01-07";agendaMode="Día";tab="Agenda";dash.crm_classes=[];render()',context);
assert.match(app.innerHTML,/ui-agenda-empty/);assert.match(app.innerHTML,/No hay actividades programadas para este jueves/);assert.doesNotMatch(app.innerHTML,/\+ Agendar clase/);assert.match(app.innerHTML,/class="ui-add-menu"/);
vm.runInContext('agendaDay="2027-01-05";agendaMode="Semana";dash.crm_classes=[{id:"class-a",name:"Karate",starts_at:"2027-01-05T18:00:00-03:00",capacity:12}];render()',context);
assert.match(app.innerHTML,/>Mar</);assert.match(app.innerHTML,/>Mié</);assert.match(app.innerHTML,/ui-week-dot has-classes/);assert.match(app.innerHTML,/data-ui="today"/);
// Weekly view must include every date in the selected week, even when the selected day is empty.
vm.runInContext(`agendaDay="2026-12-29";agendaMode="Semana";dash.crm_classes=[
 {id:"prior",name:"Fuera de semana anterior",starts_at:"2026-12-28T01:00:00Z",capacity:12},
 {id:"monday-late",name:"Juvenil y adulto",starts_at:"2026-12-29T01:00:00Z",capacity:20},
 {id:"monday-early",name:"Infantil",starts_at:"2026-12-28T18:00:00-03:00",capacity:12},
 {id:"sunday",name:"Clase de enero",starts_at:"2027-01-03T18:00:00-03:00",capacity:12},
 {id:"next",name:"Fuera de semana siguiente",starts_at:"2027-01-04T18:00:00-03:00",capacity:12}
];render()`,context);
assert.match(app.innerHTML,/lunes, 28 de diciembre/);assert.match(app.innerHTML,/Juvenil y adulto/);assert.match(app.innerHTML,/domingo, 3 de enero/);assert.match(app.innerHTML,/Clase de enero/);
assert.match(app.innerHTML,/martes, 29 de diciembre/);assert.match(app.innerHTML,/Sin actividades este día/);assert.doesNotMatch(app.innerHTML,/No hay actividades programadas esta semana|Fuera de semana/);
assert.ok(app.innerHTML.indexOf('Infantil')<app.innerHTML.indexOf('Juvenil y adulto'));
vm.runInContext('agendaDay="2027-01-03";render()',context);assert.match(app.innerHTML,/Juvenil y adulto/);assert.match(app.innerHTML,/Clase de enero/);assert.doesNotMatch(app.innerHTML,/Sin actividades este día/);
vm.runInContext('agendaMode="Mes";render()',context);assert.match(app.innerHTML,/Clase de enero/);assert.match(app.innerHTML,/Fuera de semana siguiente/);assert.doesNotMatch(app.innerHTML,/Juvenil y adulto/);
vm.runInContext('agendaMode="Semana";agendaDay="2027-01-07";dash.crm_classes=[];render()',context);assert.match(app.innerHTML,/No hay actividades programadas esta semana/);
vm.runInContext('tab="Más";morePage=null;render()',context);
assert.doesNotMatch(app.innerHTML,/ui-academy-profile|<form|<input/);
vm.runInContext('morePage="invites";render()',context);
assert.match(app.innerHTML,/data-id="student"/);assert.match(app.innerHTML,/data-id="academy"/);
vm.runInContext('dash.academy.paid_until="2000-01-01";morePage="membership";render()',context);
assert.doesNotMatch(app.innerHTML,/data-action="subscribe-platform"|<table|Activa tu membresía/);
vm.runInContext('billingEnabled=true;morePage="plans";render()',context);
assert.equal((app.innerHTML.match(/data-action="subscribe-platform"/g)||[]).length,2);assert.match(app.innerHTML,/Dojo/);assert.match(app.innerHTML,/Academia/);assert.doesNotMatch(app.innerHTML,/data-page="benefits"/);
console.log('OK: interfaz mínima, controles según datos y permisos, contratación solo disponible si configurada.');
vm.runInContext('morePage="membership";billingEnabled=false;dash.academy.trial_until=new Date(Date.now()+29*86400000).toISOString();dash.academy.paid_until="2000-01-01";render()',context);
assert.match(app.innerHTML,/Día [0-9]+ de 30/);assert.match(app.innerHTML,/Finaliza el/);assert.match(app.innerHTML,/Ver planes/);assert.match(app.innerHTML,/Sin tarjetas registradas/);assert.doesNotMatch(app.innerHTML,/data-page="cards"/);assert.match(app.innerHTML,/data-page="billingHistory">Historial de pagos/);assert.doesNotMatch(app.innerHTML,/Después de la prueba gratuita|No necesitas tarjeta durante la prueba|Sin tarjeta<|días restantes|Facturación en configuración|Aún no hay pagos|data-page="benefits"|>En prueba</);
vm.runInContext('morePage="cards";render()',context);assert.match(app.innerHTML,/Sin tarjetas registradas/);
vm.runInContext('morePage="billingHistory";render()',context);assert.match(app.innerHTML,/Aún no hay pagos/);
vm.runInContext('morePage=null;tab="Más";me.profile={full_name:"Matías Demo",occupation:"Instructor/a",phone:"123"};render()',context);
assert.match(app.innerHTML,/class="academy-card"/);assert.match(app.innerHTML,/Editar mi academia/);
assert.doesNotMatch(app.innerHTML,/<form/);
vm.runInContext('morePage="academy";render()',context);
assert.match(app.innerHTML,/data-form="academies\/edit"/);
assert.match(app.innerHTML,/value="Academia demo"/);
assert.match(app.innerHTML,/value="Boxeo" checked/);
assert.match(app.innerHTML,/Guardar cambios/);
vm.runInContext('morePage="account";render()',context);assert.match(app.innerHTML,/Matías Demo/);
for(const [key,route] of [['edit-profile','profile'],['edit-email','email'],['edit-password','password']]){
 vm.runInContext('uiDetail={key:'+JSON.stringify(key)+'};render()',context);
 assert.ok(app.innerHTML.includes('data-form="account/'+route+'"'));
}
vm.runInContext('uiDetail=null;morePage="academy";me.memberships[0].role="member";render()',context);assert.doesNotMatch(app.innerHTML,/<form/);
vm.runInContext('me.memberships[0].role="owner";dash.academy.paid_until="2099-01-01";dash.crm_students=[{id:"s",name:"Alumno demo",email:"alumno@example.invalid"}];dash.crm_plans=[{id:"p",name:"Plan demo",price:10000,active:true}];dash.crm_classes=[{id:"c",name:"Clase demo",starts_at:"2098-01-01T18:30:00Z",capacity:10}];',context);
for(const [key,id,route] of [['edit-student','s','students/edit'],['edit-plan','p','plans/edit'],['edit-class','c','classes/edit']]){
 vm.runInContext('uiDetail={key:'+JSON.stringify(key)+',id:'+JSON.stringify(id)+'};render()',context);
 assert.ok(app.innerHTML.includes('data-form="'+route+'"'));
}
console.log('OK: academia y perfil editables sin membresía, campos precargados, permisos y edición de alumnos, planes y clases.');

// Logo uploader is reusable in onboarding & editing, and menu hides discipline lists.
vm.runInContext('academyUI()',context);
assert.match(app.innerHTML,/data-logo-field/);assert.match(app.innerHTML,/data-logo-action="choose"/);assert.match(app.innerHTML,/data-logo-action="paste"/);
assert.match(app.innerHTML,/name="logo_data"/);
vm.runInContext('tab="Más";morePage=null;refMode=null;uiDetail=null;dash.academy.logo_data="data:image/png;base64,iVBORw0KGgo=";render()',context);
assert.match(app.innerHTML,/class="academy-card-icon"><img src="data:image\/png;base64,/);
assert.doesNotMatch(app.innerHTML,/Taekwon-Do ITF, Boxeo/);
vm.runInContext('morePage="academy";render()',context);
assert.match(app.innerHTML,/data-logo-action="remove"/);assert.match(app.innerHTML,/name="logo_data" value="data:image\/png;base64,/);
console.log("OK: logo opcional en alta y edición, reemplazo/quitar, tarjeta compacta.");
// One preview per class name; all recurring occurrences remain in Agenda.
vm.runInContext(`tab="Inicio";uiDetail=null;morePage=null;dash.crm_classes=[
 {id:"later",name:"Juvenil y adulto",starts_at:"2098-01-08T23:00:00Z",capacity:20},
 {id:"next",name:"Juvenil y adulto",starts_at:"2098-01-01T23:00:00Z",capacity:20},
 {id:"other",name:"Infantil",starts_at:"2098-01-02T23:00:00Z",capacity:15}];render()`,context);
assert.equal((app.innerHTML.match(/Juvenil y adulto/g)||[]).length,1);assert.match(app.innerHTML,/data-id="next"/);assert.doesNotMatch(app.innerHTML,/data-id="later"/);assert.match(app.innerHTML,/1 ene/);
vm.runInContext(`tab="Alumnos";dash.crm_students=[{id:"s1",name:"Zoe",email:"z@example.invalid"},{id:"s2",name:"Álvaro",email:"a@example.invalid"}];dash.dues=[{id:"due",student_id:"s1",status:"pending",amount:30000,due_on:uiDay(Date.now())},{id:"paid",student_id:"s2",status:"paid",amount:20000,due_on:uiDay(Date.now()),paid_at:new Date().toISOString(),method:"cash"}];render()`,context);
assert.doesNotMatch(app.innerHTML,/student-filter|Por cobrar|Al día|Sin cuota \(/);assert.ok(app.innerHTML.indexOf("Álvaro")<app.innerHTML.indexOf("Zoe"));assert.match(app.innerHTML,/class="ui-add"[^>]*aria-label="Añadir alumno"[^>]*><svg/);assert.doesNotMatch(app.innerHTML,/<span>Añadir alumno<\/span>/);
vm.runInContext('studentSearch="alvaro";render()',context);assert.match(app.innerHTML,/Álvaro/);assert.doesNotMatch(app.innerHTML,/Zoe/);
vm.runInContext('studentSearch="";tab="Finanzas";dash.assignments=[];render()',context);assert.match(app.innerHTML,/por vencer/);assert.match(app.innerHTML,/Historial de movimientos/);assert.match(app.innerHTML,/Planes y cobros/);assert.doesNotMatch(app.innerHTML,/data-id="paid"|finance-tab/);vm.runInContext('uiDetail={key:"finance-history"};render()',context);assert.equal((app.innerHTML.match(/data-id="paid"/g)||[]).length,1);
vm.runInContext('dash.crm_subscriptions=[{id:"sub",kind:"student",student_id:"s2",status:"authorized",amount:25000}];dash.crm_payments=[{provider_id:"mp123",subscription_id:"sub",amount:25000,status:"approved",approved_at:new Date().toISOString()}];render()',context);assert.match(app.innerHTML,/data-ui="payment-detail" data-id="mp123"/);vm.runInContext('uiDetail={key:"payment-detail",id:"mp123"};render()',context);assert.match(app.innerHTML,/mp123/);
vm.runInContext('uiDetail={key:"new-finance"};render()',context);assert.match(app.innerHTML,/data-ui="new-due"/);assert.match(app.innerHTML,/data-ui="new-plan"/);vm.runInContext('uiDetail=null',context);
console.log("OK: próximas clases sin duplicados, alumnos en lista alfabética, cobros unificados y botón + accesible.");
vm.runInContext('authMode="login";authView="login";authUI()',context);
assert.match(app.innerHTML,/<h1>Inicia sesión<\/h1>/);assert.doesNotMatch(app.innerHTML,/Entra con tu correo y contraseña/);assert.match(app.innerHTML,/autocomplete="current-password"/);assert.match(app.innerHTML,/¿Olvidaste tu contraseña\?/);assert.doesNotMatch(app.innerHTML,/CRM|Ver el prototipo original/);const resetLinkCss=vm.runInContext('authStyle.textContent',context);assert.match(resetLinkCss,/auth-reset-link[^}]*background:#fff!important/);assert.match(resetLinkCss,/auth-reset-link[^}]*text-decoration:none/);
vm.runInContext('authMode="register";authView="register";registerName="Ana Demo";registerEmail="ana@example.cl";authUI()',context);
assert.match(app.innerHTML,/<h1>Crea tu cuenta<\/h1>/);assert.equal((app.innerHTML.match(/<input\b/g)||[]).length,3);assert.match(app.innerHTML,/autocomplete="name"/);assert.match(app.innerHTML,/autocomplete="new-password"/);assert.doesNotMatch(app.innerHTML,/confirm_password|occupation|Teléfono/);
vm.runInContext('confirmationUI("ana@example.cl")',context);
assert.match(app.innerHTML,/a\*\*\*@example\.cl/);assert.equal((app.innerHTML.match(/name="token"/g)||[]).length,1);assert.equal((app.innerHTML.match(/class="auth-code-cells"/g)||[]).length,1);assert.match(app.innerHTML,/one-time-code/);
vm.runInContext('roleUI()',context);assert.match(app.innerHTML,/Dueño\/a o administrador\/a/);assert.match(app.innerHTML,/Instructor\/a/);
vm.runInContext('ownerOnboardingUI()',context);assert.equal((app.innerHTML.match(/<input\b/g)||[]).length,3);assert.match(app.innerHTML,/Crear mi academia/);
vm.runInContext('instructorOnboardingUI()',context);assert.match(app.innerHTML,/Unirme a la academia/);assert.match(app.innerHTML,/¿Todavía no tienes código\?/);assert.match(app.innerHTML,/Solicitar acceso con nombre de academia/);assert.match(app.innerHTML,/Doy clases por mi cuenta/);
vm.runInContext('requestAccessUI()',context);assert.equal((app.innerHTML.match(/<input\b/g)||[]).length,2);assert.match(app.innerHTML,/Solicitar acceso/);
vm.runInContext('forgotPasswordUI()',context);assert.match(app.innerHTML,/Enviar enlace/);
vm.runInContext('newPasswordUI()',context);assert.match(app.innerHTML,/Guardar contraseña/);
const authCss=vm.runInContext('authStyle.textContent',context);assert.match(authCss,/min-height:100svh/);assert.match(authCss,/font-size:16px/);assert.match(authCss,/rgba\(17,24,39/);
console.log("OK: auth mobile-first, tres pasos de registro, OTP de seis casillas y recuperación.");


// Password managers sometimes fill .value without firing an input event.
assert.match(vm.runInContext('renderLogin()',context),/autocomplete="username"/);
assert.match(vm.runInContext('renderLogin()',context),/novalidate/);
assert.match(vm.runInContext('renderLogin()',context),/<button class="submit" type="submit">Ingresar<\/button>/);
context.autofilled={elements:{email:{value:'  prueba@example.cl  '},password:{value:'clave-ficticia'}}};
assert.equal(vm.runInContext('loginCredentials(autofilled).email',context),'prueba@example.cl');
assert.equal(vm.runInContext('loginCredentials(autofilled).password',context),'clave-ficticia');
context.autofilled.elements.password.value='';
assert.throws(()=>vm.runInContext('loginCredentials(autofilled)',context),/contraseña/);
context.AbortController=AbortController;
context.setTimeout=fn=>{queueMicrotask(fn);return 1};
context.clearTimeout=()=>{};
context.fetch=(_url,opts)=>new Promise((resolve,reject)=>opts.signal.addEventListener('abort',()=>reject(new Error('aborted')),{once:true}));
await assert.rejects(vm.runInContext('authFetch("login",{})',context),/tardó demasiado/);
context.setTimeout=()=>1;
context.fetch=()=>Promise.reject(new Error('offline'));
await assert.rejects(vm.runInContext('authFetch("login",{})',context),/Revisa tu internet/);
context.setTimeout=()=>1;
context.fetch=async()=>({ok:true,status:200,text:async()=>'{"ok":true}'});
assert.equal((await (await vm.runInContext('authFetch("login",{})',context)).json()).ok,true);
console.log('OK: autocompletado sin eventos de teclado, timeout y reconexión de login.');

vm.runInContext('me={email:"test@example.invalid",price:15000,memberships:[{role:"owner",academies:{id:dash.academy.id}}]};tab="Más";morePage="membership";billingEnabled=true;dash.academy.paid_until="2099-01-01";dash.crm_subscriptions=[{id:"sub",kind:"platform",provider_id:"mp",status:"authorized",amount:15000}];render()',context);
assert.match(app.innerHTML,/Mejorar o cambiar plan/);assert.match(app.innerHTML,/data-action="manage-card"/);assert.match(app.innerHTML,/data-action="remove-card"/);assert.doesNotMatch(app.innerHTML,/data-page="cards"/);assert.match(app.innerHTML,/Cancelar suscripción/);
vm.runInContext('morePage="cards";render()',context);assert.match(app.innerHTML,/data-action="manage-card"/);
vm.runInContext('dash.crm_payments=[{subscription_id:"sub",amount:15000,status:"approved",approved_at:"2026-12-25"}];morePage="billingHistory";render()',context);assert.match(app.innerHTML,/Pagado/);assert.doesNotMatch(app.innerHTML,/Aún no hay pagos/);
vm.runInContext('morePage="plans";render()',context);assert.match(app.innerHTML,/data-action="switch-membership"/);assert.match(app.innerHTML,/Plan actual/);assert.match(app.innerHTML,/class="billing-cancel" data-action="cancel" data-id="sub">Cancelar suscripción/);
vm.runInContext('me.memberships[0].role="member";render()',context);assert.doesNotMatch(app.innerHTML,/data-action="switch-membership"/);assert.doesNotMatch(app.innerHTML,/data-action="cancel"/);

// Graduation management: separate ranks, academy catalog, instructor rights.
vm.runInContext(`me.memberships[0].role='owner';dash.academy.disciplines=['Taekwon-Do ITF','Jiu-jitsu brasileño (BJJ)'];dash.academy.belt_catalogs={'Taekwon-Do ITF':['Blanco','Azul','Negro']};dash.crm_students=[{id:'student-belt',name:'Alumno',email:'test@example.invalid',belt_grades:{'Taekwon-Do ITF':'Azul','Jiu-jitsu brasileño (BJJ)':'Blanco'}}];tab='Alumnos';uiDetail={key:'student-detail',id:'student-belt'};render()`,context);
assert.match(app.innerHTML,/Cinturones y grados/);assert.match(app.innerHTML,/Taekwon-Do ITF/);assert.match(app.innerHTML,/Azul/);assert.match(app.innerHTML,/Jiu-jitsu brasileño/);assert.match(app.innerHTML,/Blanco/);
vm.runInContext(`uiDetail={key:'grade-edit',id:'student-belt',discipline:'Taekwon-Do ITF'};render()`,context);assert.match(app.innerHTML,/data-form="graduations"/);assert.match(app.innerHTML,/value="Azul" selected/);
vm.runInContext(`me.memberships[0].role='instructor';uiDetail={key:'grade-edit',id:'student-belt',discipline:'Taekwon-Do ITF'};render()`,context);assert.match(app.innerHTML,/Guardar graduación/);
vm.runInContext(`me.memberships[0].role='owner';tab='Más';morePage='academy';uiDetail={key:'belt-catalog-edit',discipline:'Taekwon-Do ITF'};render()`,context);assert.match(app.innerHTML,/name="ranks"/);assert.match(app.innerHTML,/Blanco\s+Azul\s+Negro/);
console.log('OK: catálogos independientes, grado por disciplina y edición por instructor.');

assert.equal(vm.runInContext("studentAge('2010-12-27','2026-12-26')",context),15);
assert.equal(vm.runInContext("studentAge('2010-12-26','2026-12-26')",context),16);
assert.equal(vm.runInContext("studentAge(null,'2026-12-26')",context),null);
assert.match(vm.runInContext("beltMark('Blanco punta amarilla · 9º Gup')",context),/linear-gradient.*#fff.*#e9bd29/);
vm.runInContext(`tab='Alumnos';uiDetail=null;dash.crm_students[0].birth_date='2010-01-01';render()`,context);
assert.match(app.innerHTML,/student-card-main.*Alumno.*años/);assert.match(app.innerHTML,/student-belt-stripe.*#295bbd.*#fff/);assert.match(app.innerHTML,/aria-label="Alumno.*Azul.*Taekwon-Do ITF.*Blanco/);
vm.runInContext(`uiDetail={key:'edit-student',id:'student-belt'};render()`,context);assert.match(app.innerHTML,/name="birth_date"[^>]*value="2010-01-01"/);
console.log('OK: edad automática, tarjeta con graduaciones y cinturones bicolor.');

vm.runInContext(`tab="Finanzas";uiDetail=null;financeMonth=monthShift(uiDay(Date.now()).slice(0,7),-1);dash.dues.push({id:"old",student_id:"s1",status:"pending",amount:12345,due_on:financeMonth+"-01"});render()`,context);
assert.match(app.innerHTML,/finance-bar/);vm.runInContext('uiDetail={key:"finance-dues"};render()',context);assert.match(app.innerHTML,/data-id="old"/);assert.doesNotMatch(app.innerHTML,/data-id="paid"/);
vm.runInContext('financeMonth="";uiDetail={key:"assign-plan"};render()',context);assert.match(app.innerHTML,/data-form="monthly-billing"/);assert.match(app.innerHTML,/Primer vencimiento/);

// Bulk actions: payment selection, preview and import parsing.
vm.runInContext('tab="Finanzas";financeMonth="";uiDetail={key:"bulk-pay"};render()',context);
assert.match(app.innerHTML,/data-form="bulk-pay"/);
assert.match(app.innerHTML,/data-bulk-all/);
assert.match(app.innerHTML,/name="due_ids"/);
assert.match(app.innerHTML,/button class="submit" disabled/);
vm.runInContext('tab="Alumnos";uiDetail=null;render()',context);
assert.match(app.innerHTML,/data-ui="new-student"/);assert.match(app.innerHTML,/data-ui="import-students"/);
vm.runInContext('uiDetail={key:"import-students"};render()',context);
assert.match(app.innerHTML,/student-import-file/);assert.match(app.innerHTML,/Descargar plantilla CSV/);
const parsed=JSON.parse(vm.runInContext('JSON.stringify(parseStudentImport("Nombre y apellido;Correo;Teléfono;Fecha de nacimiento\\r\\n\\"Pérez, Ana\\";ANA@example.invalid;+56912345678;08/11/2007","2026-12-26"))',context));
assert.equal(parsed.students[0].name,'Pérez, Ana');assert.equal(parsed.students[0].email,'ana@example.invalid');assert.equal(parsed.students[0].birth_date,'2007-11-08');assert.equal(parsed.errors.length,0);
const tsv=JSON.parse(vm.runInContext('JSON.stringify(parseStudentImport("Nombre\\tApellido\\tCorreo\\nAna\\tPérez\\tana@example.invalid","2026-12-26"))',context));
assert.equal(tsv.students[0].name,'Ana Pérez');
const broken=JSON.parse(vm.runInContext('JSON.stringify(parseStudentImport("Nombre;Correo;Nacimiento\\nAna;mal;31/02/2020","2026-12-26"))',context));
assert.equal(broken.errors.length,1);assert.equal(broken.students.length,0);
console.log('OK: bulk payment screen, student menu, CSV/TSV and invalid records.');

// Splash is supplied by the initial HTML, not delayed by JavaScript or the network.
assert.match(html,/class="sijak-splash" role="status"/);
assert.match(html,/class="sijak-splash-logo" src="data:image\/svg\+xml;base64,/);
assert.match(html,/prefers-reduced-motion:reduce/);
assert.match(html,/class="sijak-splash-wordmark" aria-hidden="true">SIJAK/);
assert.match(source,/showStartupSplash\(\);await load\(\)/);
const splashLogo=html.match(/class="sijak-splash-logo" src="([^"]+)"/)[1];
assert.equal(splashLogo,vm.runInContext('moreLogos.membership',context));
console.log('OK: immediate SIJAK splash, existing logo asset and reduced motion.');
// Public academy profile is opt-in, renders only supplied data, and has a pending request form.
const publicHTML=vm.runInContext(`portalPage({name:'Academia <script>',city:'Coquimbo',country:'Chile',disciplines:['Taekwon-Do ITF'],classes:[{id:'class-1',name:'Clase infantil',starts_at:'2027-01-05T20:00:00Z',available:2},{id:'class-2',name:'Clase llena',starts_at:'2027-01-05T21:00:00Z',available:0}],plans:[]},'academia-demo')`,context);
assert.match(publicHTML,/Academia &lt;script&gt;/);assert.match(publicHTML,/Clase infantil/);assert.match(publicHTML,/Sin cupos/);assert.match(publicHTML,/data-form="portal\/public"/);assert.match(publicHTML,/name="consent" required/);assert.doesNotMatch(publicHTML,/<option value="class-2"|<script>|Reseñas|\$29.990/);
vm.runInContext('uiDetail=null;tab="Más";morePage="portal";portalState={academy:dash.academy.id,profile:null,requests:[]};render()',context);assert.match(app.innerHTML,/Publicar mi página y horarios/);assert.doesNotMatch(app.innerHTML,/Abrir mi página pública/);
console.log('OK: public academy page, open slots, consent, no fabricated reviews, private by default.');

// A single disclosure above +, no navigation on tap, labeled student actions.
vm.runInContext('tab="Alumnos";uiDetail=null;render()',context);
assert.match(app.innerHTML,/<details class="ui-add-menu"><summary/);
assert.match(app.innerHTML,/data-ui="new-student" aria-label="Crear"[^>]*><svg/);
assert.match(app.innerHTML,/data-ui="import-students" aria-label="Importar"[^>]*><svg/);
assert.match(app.innerHTML,/<span>Importar<\/span>/);assert.match(app.innerHTML,/<span>Crear<\/span>/);assert.ok(app.innerHTML.indexOf('data-ui="import-students"')<app.innerHTML.indexOf('data-ui="new-student"'));
assert.ok(!navClasses.has('in-detail'));
vm.runInContext(`tab="Agenda";agendaMode="Semana";agendaDay="2027-01-16";dash.events=[{id:"ev1",name:"Copa de verano",event_type:"championship",starts_at:"2027-01-16T15:00:00Z",location:"Gimnasio"},{id:"ev2",name:"Examen de grado",event_type:"exam",starts_at:"2027-01-17T15:00:00Z"},{id:"ev3",name:"Seminario técnico",event_type:"seminar",starts_at:"2027-01-19T15:00:00Z"}];dash.crm_classes=[{id:"class1",name:"Infantil",starts_at:"2027-01-16T14:00:00Z",capacity:10}];render()`,context);
assert.match(app.innerHTML,/Copa de verano/);assert.match(app.innerHTML,/Campeonato/);assert.match(app.innerHTML,/Examen de grado/);assert.doesNotMatch(app.innerHTML,/Seminario técnico/);
assert.ok(app.innerHTML.indexOf("Infantil")<app.innerHTML.indexOf("Copa de verano"));
vm.runInContext('uiDetail={key:"new-event"};render()',context);
assert.match(app.innerHTML,/data-form="agenda-events"/);for(const type of ["Campeonato","Examen","Seminario"])assert.ok(app.innerHTML.includes(type));
assert.match(app.innerHTML,/2027-01-16T18:00/);
vm.runInContext('uiDetail={key:"event-detail",id:"ev1"};render()',context);assert.match(app.innerHTML,/Copa de verano/);assert.match(app.innerHTML,/Editar evento/);
vm.runInContext('uiDetail={key:"edit-event",id:"ev1"};render()',context);assert.match(app.innerHTML,/value="2027-01-16T12:00"/);
console.log("OK: labeled student disclosure, class/event menu, unified agenda and editable events.");

// Finance creation and multi-student assignment.
vm.runInContext(`tab="Finanzas";uiDetail=null;dash.charge_templates=[{id:"specific-1",name:"Examen <grado>",amount:25000}];dash.crm_students=[{id:"s1",name:"Ana"},{id:"s2",name:"Benjamín"}];dash.crm_plans=[{id:"p1",name:"Mensual",price:30000,active:true}];dash.assignments=[];dash.crm_subscriptions=[];render()`,context);
assert.match(app.innerHTML,/data-ui="finance-assign" aria-label="Asignar"/);
assert.match(app.innerHTML,/data-ui="finance-create" aria-label="Crear"/);
assert.doesNotMatch(app.innerHTML,/data-ui="new-due"|data-ui="new-plan"/);
vm.runInContext('uiDetail={key:"finance-create"};render()',context);assert.match(app.innerHTML,/Plan mensual/);assert.match(app.innerHTML,/Pago específico/);
vm.runInContext('uiDetail={key:"create-specific"};render()',context);assert.match(app.innerHTML,/data-form="finance-catalog"/);
vm.runInContext('uiDetail={key:"assign-many-charge"};render()',context);assert.match(app.innerHTML,/Examen &lt;grado&gt;/);assert.equal((app.innerHTML.match(/name="student_ids"/g)||[]).length,2);assert.match(app.innerHTML,/data-assign-all/);
vm.runInContext('uiDetail={key:"assign-many-plan"};render()',context);assert.match(app.innerHTML,/Primer vencimiento/);assert.match(app.innerHTML,/Mensual/);
vm.runInContext('uiDetail={key:"finance-plans"};render()',context);assert.match(app.innerHTML,/Pagos específicos/);assert.match(app.innerHTML,/Examen &lt;grado&gt;/);
console.log("OK: finance menu, catalog and multi-student assignment.");
vm.runInContext('uiDetail={key:"finance-create"};render()',context);
assert.match(app.innerHTML,/data-form="finance-create"/);
assert.match(app.innerHTML,/name="kind"/);
assert.match(app.innerHTML,/name="name"/);
assert.match(app.innerHTML,/name="amount"/);
assert.doesNotMatch(app.innerHTML,/data-ui="new-plan"|data-ui="create-specific"/);
vm.runInContext('dash.assignments=[{student_id:"s1",plan_id:"p1"}];uiDetail={key:"finance-assign"};render()',context);
assert.match(app.innerHTML,/data-form="finance-assign"/);
assert.match(app.innerHTML,/<optgroup label="Planes mensuales">/);
assert.match(app.innerHTML,/<optgroup label="Pagos específicos">/);
assert.match(app.innerHTML,/value="s1" data-monthly-eligible="no" disabled/);
assert.match(app.innerHTML,/value="s2" data-monthly-eligible="yes"/);
const testAssign=vm.runInContext('updateFinanceAssignment',context);
const rows=[{style:{}},{style:{}}],boxes=[{checked:true,dataset:{monthlyEligible:'no'},closest:()=>rows[0]},{checked:true,dataset:{monthlyEligible:'yes'},closest:()=>rows[1]}],all={checked:false}, due={dataset:{monthlyMin:'2027-01-01',monthlyMax:'2027-02-28'}},item={value:'plan:p1'}, selectors=Object.fromEntries(['[data-assignment-date-label]','[data-assign-all-row]','[data-assign-all-label]','[data-assignment-empty]','[data-assign-summary]','button.submit'].map(k=>[k,{style:{}}]));selectors['[data-assign-all]']=all;
const f={elements:{item_choice:item,due_on:due},querySelectorAll:()=>boxes,querySelector:k=>selectors[k]};
testAssign(f,item);assert.equal(boxes[0].disabled,true);assert.equal(boxes[0].checked,false);assert.equal(due.min,'2027-01-01');assert.equal(selectors['[data-assign-summary]'].textContent,'1 seleccionados');
item.value='charge:specific-1';testAssign(f,item);assert.equal(boxes[0].disabled,false);assert.equal(due.min,'');all.checked=true;testAssign(f,all);assert.ok(boxes.every(x=>x.checked));assert.equal(selectors['[data-assign-summary]'].textContent,'2 seleccionados');
console.log('OK: direct creation and assignment forms, type switching, eligibility and select all.');

// Recommended paid plan appears first, and a trial does not block contracting.
vm.runInContext('tab="Más";uiDetail=null;morePage="plans";billingEnabled=true;dash.academy.trial_until=new Date(Date.now()+20*86400000).toISOString();dash.academy.paid_until="2000-01-01";dash.crm_subscriptions=[];render()',context);
assert.match(app.innerHTML,/class="billing-option recommended"/);
assert.match(app.innerHTML,/Recomendada/);
assert.ok(app.innerHTML.indexOf('<h2>Academia</h2>')<app.innerHTML.indexOf('<h2>Dojo</h2>'));
assert.equal((app.innerHTML.match(/data-action="subscribe-platform"/g)||[]).length,2);
assert.match(app.innerHTML,/Conservas el acceso vigente/);
assert.doesNotMatch(app.innerHTML,/Puedes contratar al terminar/);
console.log("OK: recommended Academia first and early purchase during trial.");

// Cancellation is offered only for a linked subscription, and is hidden after cancellation.
assert.doesNotMatch(app.innerHTML,/Cancelar suscripción/);
vm.runInContext('dash.crm_subscriptions=[{id:"sub",kind:"platform",provider_id:"mp",status:"cancelled",amount:44990}];morePage="membership";render()',context);
assert.doesNotMatch(app.innerHTML,/data-action="cancel"/);
assert.match(app.innerHTML,/Ver planes/);
console.log("OK: discreet cancel action in plans and membership, restricted by role and subscription status.");

vm.runInContext('dash.crm_subscriptions=[];morePage="membership";billingEnabled=true;render()',context);
assert.match(app.innerHTML,/Añadir tarjeta/);assert.match(app.innerHTML,/data-action="add-membership-card" data-plan="academia"/);assert.match(app.innerHTML,/data-action="add-membership-card" data-plan="dojo"/);assert.match(app.innerHTML,/id="membership-card-editor"/);assert.match(app.innerHTML,/data-page="billingHistory">Historial de pagos/);assert.doesNotMatch(app.innerHTML,/data-action="remove-card"|data-page="cards"/);
vm.runInContext('dash.crm_subscriptions=[{id:"sub",kind:"platform",provider_id:"mp",status:"authorized",amount:44990}];render()',context);
assert.match(app.innerHTML,/Tarjeta de suscripción/);assert.match(app.innerHTML,/Editar tarjeta/);assert.match(app.innerHTML,/Eliminar tarjeta/);assert.doesNotMatch(app.innerHTML,/data-action="add-membership-card"/);
vm.runInContext('me.memberships[0].role="member";render()',context);
assert.doesNotMatch(app.innerHTML,/data-action="manage-card"|data-action="remove-card"|data-action="add-membership-card"/);
console.log("OK: inline card management, explicit plan selection, role restrictions and preserved payment history.");

assert.equal(vm.runInContext('swipeDirection(70,4)',context),'pay');
assert.equal(vm.runInContext('swipeDirection(-70,4)',context),'belt');
assert.equal(vm.runInContext('swipeDirection(50,100)',context),null);
vm.runInContext(`tab="Alumnos";uiDetail=null;me.memberships[0].role="owner";dash.academy.paid_until="2099-01-01";dash.crm_students=[{id:"swipe-s",name:"Ana Pérez",birth_date:"2010-01-01",belt_grades:{"Taekwon-Do ITF":"Azul"}}];dash.crm_classes=[{id:"swipe-c",name:"Juvenil",starts_at:"2027-01-16T14:00:00Z",capacity:10,session_notes:"Repasar formas",session_tags:["Tul"]}];dash.crm_bookings=[{class_id:"swipe-c",student_id:"swipe-s",attendance_status:"present"}];dash.dues=[{id:"new",student_id:"swipe-s",status:"pending",due_on:"2027-01-05",amount:30000},{id:"old",student_id:"swipe-s",status:"pending",due_on:"2026-12-05",amount:30000}];render()`,context);
assert.match(app.innerHTML,/data-student-card/);assert.match(app.innerHTML,/data-student-pay="old"/);assert.doesNotMatch(app.innerHTML,/data-student-pay="new"/);assert.match(app.innerHTML,/años · Juvenil/);
vm.runInContext('tab="Agenda";uiDetail={key:"class-detail",id:"swipe-c"};sessionView="Lista";render()',context);
assert.match(app.innerHTML,/1 \/ 1 presentes/);assert.match(app.innerHTML,/data-ui="attendance"/);
vm.runInContext('sessionView="Notas";render()',context);
assert.match(app.innerHTML,/Repasar formas/);assert.match(app.innerHTML,/data-form="class-session-notes"/);assert.match(app.innerHTML,/value="Tul" checked/);
vm.runInContext('uiDetail=null;agendaMode="Semana";agendaDay="2027-01-16";render()',context);
assert.match(app.innerHTML,/Juvenil/);assert.match(app.innerHTML,/Copa de verano/);
assert.doesNotMatch(app.innerHTML,/agenda-filter|Filtrar agenda|>Abrir<|>Ver<|section-nav/);
assert.match(app.innerHTML,/id="agenda-view-mode"/);assert.match(app.innerHTML,/data-agenda-section="classes"/);assert.match(app.innerHTML,/data-agenda-section="events"/);
assert.ok(app.innerHTML.indexOf('data-agenda-section="classes"')<app.innerHTML.indexOf('data-agenda-section="events"'));
assert.match(app.innerHTML,/data-ui="class-detail" data-id="swipe-c"[^>]*><span class="agenda-time">11:00/);
assert.match(app.innerHTML,/data-ui="event-detail" data-id="ev1"/);
vm.runInContext('dash.events=[];render()',context);assert.match(app.innerHTML,/data-agenda-section="classes"/);assert.doesNotMatch(app.innerHTML,/data-agenda-section="events"/);
vm.runInContext('dash.events=[{id:"only-event",name:"Seminario",event_type:"seminar",starts_at:"2027-01-16T08:00:00Z"}];dash.crm_classes=[];render()',context);
assert.doesNotMatch(app.innerHTML,/data-agenda-section="classes"/);assert.match(app.innerHTML,/data-agenda-section="events"/);
vm.runInContext('dash.events=[];render()',context);assert.doesNotMatch(app.innerHTML,/data-agenda-section=/);assert.match(app.innerHTML,/No hay actividades programadas esta semana/);
vm.runInContext('dash.crm_classes=[{id:"swipe-c",name:"Juvenil",starts_at:"2027-01-16T14:00:00Z",capacity:10}];render()',context);
console.log("OK: compact agenda with conditional sections, class first, chronological rows, 24-hour times and period selector.");

// Verify pointer gesture state and routing, not just HTML strings.
vm.runInContext('tab="Alumnos";uiDetail=null;morePage=null;render()',context);
assert.doesNotMatch(app.innerHTML,/student-card-more|data-student-menu|student-options/);
assert.match(app.innerHTML,/student-swipe-front student-card-main.*data-ui="student-detail"/);
assert.equal(vm.runInContext('swipeTab("Alumnos",-100)',context),'Finanzas');
assert.equal(vm.runInContext('swipeTab("Alumnos",100)',context),'Agenda');
assert.equal(vm.runInContext('swipeTab("Inicio",100)',context),null);
const panels=['pay','belt'].map(p=>({dataset:{studentPanel:p},hidden:true}));
const style={value:null,setProperty(k,v){this.value=v},removeProperty(){this.value=null}};
const card={dataset:{side:'none',studentPay:'old'},clientWidth:390,style,classList:{add(){},remove(){}},querySelectorAll(){return panels}};
const front={closest(s){return s==='[data-student-card]'?card:null},setPointerCapture(){}};
const target={closest(s){if(s==='.student-swipe-front')return front;if(s==='[data-student-card]')return card;if(s==='[data-ui]')return {dataset:{ui:'student-detail',id:'swipe-s'}};return null}};
document.querySelectorAll=()=>[card];
context.opened=[];vm.runInContext('openStudentPayment=id=>opened.push(id)',context);
function pointer(type,x,y,targetNode=target){const e={target:targetNode,button:0,isPrimary:true,pointerId:1,pointerType:'touch',clientX:x,clientY:y};for(const l of listeners.filter(x=>x.type===type))l.fn(e)}
function tapEvent(){let blocked=false;const e={target,detail:1,preventDefault(){},stopImmediatePropagation(){blocked=true}};for(const l of listeners.filter(x=>x.type==='click').sort((a,b)=>Number(Boolean(b.capture))-Number(Boolean(a.capture)))){if(blocked)break;l.fn(e)}return blocked}
pointer('pointerdown',80,200);pointer('pointermove',140,202);assert.equal(style.value,'60px');pointer('pointerup',190,202);assert.equal(card.dataset.side,'none');assert.deepEqual(context.opened,['old']);assert.equal(tapEvent(),true);
pointer('pointerdown',80,200);pointer('pointerup',80,200);assert.equal(tapEvent(),false);assert.equal(vm.runInContext('uiDetail.key',context),'student-detail');
vm.runInContext('uiDetail=null;render()',context);
pointer('pointerdown',260,200);pointer('pointermove',140,202);pointer('pointerup',140,202);assert.equal(card.dataset.side,'belt');assert.equal(panels[1].hidden,false);assert.equal(tapEvent(),true);
pointer('pointerdown',80,200);pointer('pointerup',80,200);assert.equal(tapEvent(),false);assert.equal(vm.runInContext('uiDetail.key',context),'student-detail');
vm.runInContext('uiDetail=null;render()',context);
const blank={closest(s){return s==='main'?{}:null}};
pointer('pointerdown',280,160,blank);pointer('pointerup',140,162,blank);assert.equal(vm.runInContext('tab',context),'Finanzas');
pointer('pointerdown',80,160,blank);pointer('pointerup',220,160,blank);assert.equal(vm.runInContext('tab',context),'Alumnos');
pointer('pointerdown',80,160,blank);pointer('pointerup',150,310,blank);assert.equal(vm.runInContext('tab',context),'Alumnos');
console.log('OK: swipe follows finger, opens payment once, next tap opens detail, belt reveal and adjacent navigation without vertical-scroll conflict.');

const modeChange=listeners.filter(x=>x.type==='change');
for(const fn of modeChange)fn.fn({target:{id:'agenda-view-mode',value:'Mes',matches(){return false},closest(){return null}}});
assert.equal(vm.runInContext('agendaMode',context),'Mes');
console.log('OK: agenda mode control changes the selected view.');

// Multi-instructor presentation and selection, retaining flat agenda rows.
vm.runInContext(`tab="Agenda";agendaMode="Semana";agendaDay="2027-01-16";uiDetail=null;dash.instructors=[{id:"i1",name:"Juan Mora",role:"owner"},{id:"i2",name:"Sofía Rojas",role:"instructor"},{id:"i3",name:"Ana García",role:"instructor"}];dash.crm_classes[0].instructor_ids=["i1","i2","i3"];render()`,context);
assert.match(app.innerHTML,/id="ui-agenda-date"/);
assert.match(app.innerHTML,/agenda-week-nav.*agenda-prev.*ui-week.*agenda-next/);
assert.match(app.innerHTML,/Juan M\., Sofía R\. \+1/);
assert.match(app.innerHTML,/instructor-avatars/);
vm.runInContext('uiDetail={key:"class-detail",id:"swipe-c"};render()',context);
assert.match(app.innerHTML,/Juan Mora, Sofía Rojas, Ana García/);
vm.runInContext('uiDetail={key:"edit-class",id:"swipe-c"};render()',context);
assert.match(app.innerHTML,/name="instructor_ids" value="i1" checked/);
assert.match(app.innerHTML,/name="instructor_ids" value="i3" checked/);
vm.runInContext('uiDetail={key:"new-class"};render()',context);
assert.match(app.innerHTML,/name="instructor_ids" value="i2"/);
assert.doesNotMatch(app.innerHTML,/name="instructor_ids" value="i2" checked/);
console.log("OK: several instructors per class, names in detail and compact initial avatars.");

// Student detail emphasizes debt and actual bookings, not demographic metadata or capacity.
vm.runInContext('tab="Alumnos";uiDetail={key:"student-detail",id:"swipe-s"};dash.crm_students[0].phone="944444444";dash.crm_students[0].email="ana@example.invalid";dash.dues.push({id:"paid-fragment",student_id:"swipe-s",status:"paid",due_on:"2026-12-05",amount:10000,paid_at:"2026-12-05T18:00:00Z",method:"cash",parent_due_id:"old"});render()',context);
assert.match(app.innerHTML,/data-ui="quick-student-pay" data-id="old"/);
assert.match(app.innerHTML,/data-ui="student-payment-history"/);
assert.match(app.innerHTML,/section class="student-personal-info" aria-label="Datos personales"/);
assert.doesNotMatch(app.innerHTML,/details class="detail-personal"/);
assert.match(app.innerHTML,/ana@example.invalid/);
assert.match(app.innerHTML,/944444444/);
assert.ok(app.innerHTML.indexOf('student-personal-info')<app.innerHTML.indexOf('Cinturones y grados'));
assert.ok(app.innerHTML.indexOf('student-personal-info')<app.innerHTML.indexOf('Saldo pendiente'));
assert.match(app.innerHTML,/Enviar recordatorio/);
assert.doesNotMatch(app.innerHTML,/1 inscrito/);
vm.runInContext('uiDetail={key:"student-payment-history",id:"swipe-s"};render()',context);
assert.match(app.innerHTML,/Abono/);assert.match(app.innerHTML,/Efectivo/);
vm.runInContext('tab="Agenda";uiDetail={key:"class-detail",id:"swipe-c"};sessionView="Lista";dash.crm_bookings[0].attendance_status="unmarked";render()',context);
assert.match(app.innerHTML,/Asistencia/);assert.match(app.innerHTML,/data-ui="attendance-all"/);
assert.match(app.innerHTML,/session-ranks/);
assert.match(app.innerHTML,/11:00/);assert.doesNotMatch(app.innerHTML,/Juvenil, /);
console.log("OK: compact class and student details, oldest debt, partial history and attendance elements.");

// Render at most one page; all loaded names remain searchable.
vm.runInContext(`tab="Alumnos";uiDetail=null;studentSearch="";studentPage=0;dash.crm_students=Array.from({length:1000},(_,i)=>({id:"load-"+i,name:"Alumno "+String(i).padStart(4,"0")}));dash.crm_classes=[];dash.crm_bookings=[];dash.dues=[];render()`,context);
const rowCount=()=> (app.innerHTML.match(/data-student-card/g)||[]).length;
assert.equal(rowCount(),30);assert.match(app.innerHTML,/1–30 de 1000/);assert.doesNotMatch(app.innerHTML,/Alumno 0999/);
vm.runInContext('studentPage=33;render()',context);assert.equal(rowCount(),10);assert.match(app.innerHTML,/991–1000 de 1000/);assert.match(app.innerHTML,/Alumno 0999/);
vm.runInContext('studentSearch="0999";render()',context);assert.equal(rowCount(),1);assert.match(app.innerHTML,/Alumno 0999/);assert.equal(vm.runInContext('studentPage',context),0);
vm.runInContext('studentSearch="inexistente";render()',context);assert.equal(rowCount(),0);assert.match(app.innerHTML,/Sin coincidencias/);
console.log("OK: bounded student rendering, final page, global loaded-list search and page clamping.");
const originalApi=vm.runInContext('api',context);
let resolveOld;
context.oldResponse=new Promise(r=>resolveOld=r);
vm.runInContext('academy="a";dash={academy:{id:"a"}};api=()=>oldResponse',context);
const pending=vm.runInContext('loadDues()',context);
vm.runInContext('academy="b";dash={academy:{id:"b"},dues:[{id:"b-due"}]}',context);
resolveOld({dues:[{id:"a-due"}],assignments:[],charge_templates:[]});
await pending;
assert.equal(vm.runInContext('dash.dues[0].id',context),'b-due');
context.originalApi=originalApi;vm.runInContext('api=originalApi',context);
console.log("OK: delayed fees response cannot overwrite another academy.");

// Agenda secondary requests only run when needed, and are shared across renders.
let resolveEvents,resolveInstructors;
context.eventResponse=new Promise(r=>resolveEvents=r);
context.instructorResponse=new Promise(r=>resolveInstructors=r);
context.agendaCalls=[];
vm.runInContext(`me={email:'test@example.invalid',memberships:[{role:'owner',academies:{id:'b',name:'B'}}]};academy='b';dash={academy:{id:'b',name:'B',paid_until:'2099-01-01'},crm_students:[],crm_plans:[],crm_classes:[],crm_bookings:[],crm_subscriptions:[],crm_payments:[],dues:[],assignments:[]};agendaLoads.set(dash,{});uiDetail=null;tab='Inicio';api=(path)=>{agendaCalls.push(path);return path==='agenda-events'?eventResponse:instructorResponse};render()`,context);
assert.equal(context.agendaCalls.length,0);
vm.runInContext('tab="Agenda";render();render()',context);
assert.equal(context.agendaCalls.length,2);assert.match(app.innerHTML,/Cargando agenda/);
vm.runInContext('tab="Alumnos";render()',context);
resolveEvents([]);resolveInstructors([]);
await vm.runInContext('agendaLoads.get(dash).promise',context);
assert.match(app.innerHTML,/Buscar alumno|Sin alumnos/);assert.doesNotMatch(app.innerHTML,/Cargando agenda/);
vm.runInContext('tab="Agenda";render()',context);
assert.equal(context.agendaCalls.length,2);assert.doesNotMatch(app.innerHTML,/Cargando agenda/);
vm.runInContext('api=originalApi',context);
console.log("OK: agenda extras load on demand once and never replace another view.");
const askTest=(q,internal=false,manager=false)=>vm.runInContext('assistantReply('+JSON.stringify(q)+',{classes:[{id:"one",name:"Adultos",available:1,starts_at:"2030-01-01T20:00:00Z"},{name:"Lleno",available:0,starts_at:"2030-01-02T20:00:00Z"}],plans:[{name:"Base",price:30000}],crm_students:[{id:"a",name:"Privado"}],dues:[{id:"d",student_id:"a",amount:12000,status:"pending",due_on:"2025-01-01"}]},'+internal+','+manager+',Date.parse("2026-12-28T12:00:00Z"))',context);
assert.equal(askTest('¿Puedo reservar?').actions.length,1);
assert.match(askTest('¿Cuánto cuesta?').text,/Base/);
assert.equal(askTest('Cuotas vencidas').actions.length,0);
assert.equal(askTest('Cuotas vencidas',true,false).actions.length,0);
assert.equal(askTest('Registrar transferencia',true,true).actions[0][2],'d');
console.log('OK: public assistant capacity, plans, permission boundaries and payment review.');

assert.equal(vm.runInContext("waLink('javascript:bad','Escuela')",context),'');
assert.match(vm.runInContext("waLink('56912345678','Escuela')",context),/wa\.me\/56912345678/);
assert.match(vm.runInContext("academyResult({slug:'test',name:'<probe>',city:'Coquimbo',sports:[],price:null})",context),/\&lt;probe\&gt;/);
assert.match(vm.runInContext("csvContent([['=2+3']])",context),/'=2/);
assert.match(vm.runInContext("studentOverview({active:true,classes:[{available:0,booked:false}],dues:[]})",context),/data-student-book="wait"/);
console.log('OK: public contact, escaping, CSV formulas and class queue.');
assert.match(vm.runInContext("addressLink({address:'instagram.com/sijak.tech'})",context),/href="https:\/\/instagram.com\/sijak.tech"/);
assert.match(vm.runInContext("addressLink({address:'Calle de prueba 1',city:'Demo'})",context),/google.com\/maps/);
assert.doesNotMatch(vm.runInContext("addressLink({address:'javascript:alert(1)'})",context),/href=/);
console.log('OK: address and social links stay separate.');
const publicBranch=vm.runInContext("branchSummary({locations:[{name:'Centro',city:'Ovalle',address:'Calle 123',schedule:'Lunes'}],promotion:'<script>',cover:'javascript:alert(1)'})",context);
assert.match(publicBranch,/Ovalle/);
assert.match(publicBranch,/Lunes/);
assert.doesNotMatch(publicBranch,/<script>|javascript:/);
assert.match(vm.runInContext("branchFields({locations:[{city:'Ovalle'}]})",context),/value="Ovalle"/);
console.log('OK: public branches and promotion escaping.');
const reviewDemo=rows=>vm.runInContext('transferReview('+JSON.stringify(rows)+',{crm_students:[{id:"a",name:"Ana Pérez"}],dues:[{student_id:"a",status:"pending",amount:30000,id:"x"}]})',context);
assert.equal(reviewDemo('ANA PEREZ;30.000;ref')[0].id,'x');
assert.ok(reviewDemo('Ana Perez;30000;X\nAna Perez;30000;x').every(x=>!x.id));
assert.ok(reviewDemo('Ana Perez;30001;abc')[0].error);
assert.equal(vm.runInContext("localCommand('Crea un examen de grado el sábado')",context),'exam');
assert.equal(vm.runInContext("localCommand('Cambiar horario')",context),'reschedule');
assert.equal(vm.runInContext("localCommand('Caja de hoy')",context),'cash');
assert.equal(vm.runInContext("assistantReply('Edades',{description:'Desde 8 años'},false).text",context),'Desde 8 años');
console.log('OK: guided actions and transfer matching');
const slots=vm.runInContext("assistantReply('Horarios',{classes:[4,11].map(id=>({id,name:'Adulto',available:4,starts_at:new Date(Date.UTC(2027,0,id,23)).toISOString()}))},false,false,Date.UTC(2027,0,1),{intent:'schedule'}).actions",context);
assert.equal(slots.length,2);
assert.notEqual(slots[0][1],slots[1][1]);
const parseUniversal=(s)=>JSON.parse(vm.runInContext('JSON.stringify(parseImportTable('+JSON.stringify(s)+'))',context));
assert.deepEqual(parseUniversal('Cartola diciembre\nTitular;Abono;Folio\n"Ana, Pérez";30.000;00123').at(-1),['Ana, Pérez','30.000','00123']);
assert.equal(vm.runInContext("importHeaderRow('transfers',parseImportTable('Cartola diciembre\\nTitular;Abono;Folio\\nAna;30000;123'))",context),1);
assert.equal(vm.runInContext("clpImport('30.000,00')",context),30000);
assert.equal(vm.runInContext("clpImport('-30.000')",context),null);
assert.equal(vm.runInContext("clpImport('30,50')",context),null);
assert.equal(vm.runInContext("importDate('31/02/2027')",context),'');
assert.equal(vm.runInContext("importDate('28/02/2027')",context),'2027-02-28');
assert.equal(vm.runInContext("importClock('0.5')",context),'12:00');
assert.match(vm.runInContext("importRecord('transfers',{payer:'Ana',amount:'30000',ref:'A',direction:'cargo'},{}).error",context),/abono/);
assert.equal(vm.runInContext("importRecord('students',{name:'Ana',email:'error'},{}).error",context),'Revisa nombre, correo, teléfono o nacimiento');
assert.ok(vm.runInContext("importRecord('classes',{name:'Adulto',day:'01/01/2000',time:'18:00',capacity:'4'},{}).error",context));
assert.equal(vm.runInContext("importRecord('plans',{name:'Plan A',amount:'30.000'},{}).item.amount",context),30000);
console.log('OK: universal tables, header selection, amounts, locale dates, outgoing movements and invalid rows.');

// Contextual actions stay in their operational module, leaving Inicio and Más uncluttered.
vm.runInContext(`me={email:'test@example.invalid',memberships:[{role:'owner',academies:{id:'c',name:'Demo'}}]};academy='c';dash={academy:{id:'c',name:'Demo',paid_until:'2099-01-01'},crm_students:[{id:'s',name:'Ana',email:'a@example.invalid'}],crm_plans:[],crm_classes:[],crm_bookings:[],crm_subscriptions:[],crm_payments:[],dues:[],assignments:[]};uiDetail=null;morePage=null;tab='Inicio';render()`,context);
assert.doesNotMatch(app.innerHTML,/data-community=|ask-entry/);assert.match(app.innerHTML,/home-assistant" data-ask/);
assert.match(app.innerHTML,/Cobrado este mes/);
vm.runInContext('tab="Más";render()',context);
for(const entry of ['data-ui="activity-report"','data-community="inbox"','data-page="portal"','data-page="membership"'])assert.ok(app.innerHTML.includes(entry),entry);
assert.doesNotMatch(app.innerHTML,/data-community="(?:import|launch|sheet|reports)"/);
assert.equal(navigation.buttons.length,5);
vm.runInContext('tab="Alumnos";studentSearch="";studentView=null;render()',context);
assert.match(app.innerHTML,/data-student-card/);
desktopMedia.matches=true;desktopMedia.onChange();
assert.match(app.innerHTML,/<table class="student-table"/);
assert.match(app.innerHTML,/Vista actual: Tabla/);
desktopMedia.matches=false;desktopMedia.onChange();
assert.match(app.innerHTML,/data-student-card/);
vm.runInContext("toggleStudentView()",context);
desktopMedia.matches=true;desktopMedia.onChange();
desktopMedia.matches=false;desktopMedia.onChange();vm.runInContext('render()',context);
assert.match(app.innerHTML,/<table class="student-table"/);
vm.runInContext('studentView=null;render()',context);assert.match(app.innerHTML,/student-view-toggle/);assert.match(app.innerHTML,/Vista actual: Lista/);assert.doesNotMatch(app.innerHTML,/<small>Vista<\/small>/);assert.match(app.innerHTML,/<strong>Lista<\/strong>/);vm.runInContext("toggleStudentView()",context);assert.match(app.innerHTML,/<table class="student-table"/);assert.match(app.innerHTML,/data-ui="student-detail" data-id="s"/);assert.match(app.innerHTML,/Exportar Excel/);assert.equal(vm.runInContext("studentViewGesture(8,-40)&&studentViewGesture(0,40)&&!studentViewGesture(60,20)",context),true);vm.runInContext("toggleStudentView()",context);assert.match(app.innerHTML,/data-student-card/);
assert.match(app.innerHTML,/data-ui="import-students"/);
vm.runInContext('tab="Agenda";render()',context);assert.match(app.innerHTML,/data-ui="import-classes"/);
assert.doesNotMatch(app.innerHTML,/Importar clases o asistencia/);
vm.runInContext('tab="Finanzas";render()',context);assert.match(app.innerHTML,/data-ui="import-transfers"/);
assert.match(app.innerHTML,/class="ui-row finance-report-row" data-community="reports"/);
assert.doesNotMatch(app.innerHTML,/Caja, gastos y actividad|Importar cartola o transferencias/);
assert.match(vm.runInContext('menuStyles.textContent',context),/bottom:calc\(96px/);
vm.runInContext('var previousUniversalImport=universalImport; var testedModes=[]; universalImport=(mode)=>testedModes.push(mode);uiOpen("import-students");uiOpen("import-classes");uiOpen("import-transfers")',context);
assert.equal(vm.runInContext('testedModes.join(",")',context),'students,classes,transfers');
vm.runInContext('dash.academy.paid_until="2000-01-01";render();uiOpen("import-transfers")',context);assert.doesNotMatch(app.innerHTML,/data-ui="import-transfers"/);
assert.equal(vm.runInContext('testedModes.length',context),3);
vm.runInContext('dash.crm_students=[];dash.academy.paid_until="2099-01-01";tab="Más";morePage="academy";render()',context);assert.match(app.innerHTML,/data-community="launch"/);
vm.runInContext('me.memberships[0].role="instructor";morePage=null;render();uiOpen("import-students");universalImport=previousUniversalImport',context);
assert.doesNotMatch(app.innerHTML,/data-ask|data-ui="activity-report"|data-community="(?:import|launch|inbox|sheet|reports)"/);
assert.equal(vm.runInContext('testedModes.length',context),3);
console.log("OK: contextual tools, three import routes, clean navigation, accessible FAB and permissions.");

vm.runInContext('me.memberships[0].role="owner";tab="Finanzas";uiOpen("cash-report")',context);
assert.match(app.innerHTML,/Caja diaria/);assert.doesNotMatch(app.innerHTML,/<details|<dialog/);
vm.runInContext('uiOpen("cash-expense")',context);assert.match(app.innerHTML,/Guardar gasto/);assert.equal(vm.runInContext('uiDetail.parent.key',context),'cash-report');
const cash=vm.runInContext('cashReportMarkup({manual:{cash:3000},card:1000,cost:500,expenses:[{concept:"Arriendo",amount:500,recorded_at:"2026-12-29T12:00:00Z"}]})',context);
assert.match(cash,/Arriendo/);assert.match(cash,/3\.500/);assert.doesNotMatch(cash,/<details|<dialog|Seguimiento de chats/);
vm.runInContext('tab="Más";uiOpen("activity-report")',context);assert.match(app.innerHTML,/Actividad/);assert.doesNotMatch(app.innerHTML,/<details|<dialog/);
vm.runInContext('uiOpen("chat-inbox")',context);assert.match(app.innerHTML,/staff-chat/);assert.doesNotMatch(app.innerHTML,/<dialog/);
vm.runInContext('uiDetail=null;morePage="account";render()',context);assert.match(app.innerHTML,/account-view/);assert.match(app.innerHTML,/Editar datos personales/);
console.log("OK: native operations pages, table/list controls, independent chat and readable account.");

assert.doesNotMatch(source,/text-decoration:\s*underline/);
assert.match(source,/\.ui-text-link\{[^}]*border:1px solid/);
assert.match(source,/a\[href\]:not\(\[class\]\)/);
console.log("OK: secondary actions use outlined buttons, no underlined text controls.");

assert.ok(frontendParts.every(f=>fs.statSync(new URL(f,import.meta.url)).size<=19000));
vm.runInContext('Object.keys(productFlags).forEach(k=>productFlags[k]=false)',context);
assert.equal(vm.runInContext('navPages.map(x=>tabLabel(x[0])).join(",")',context),'Hoy,Clases,Alumnos,Cobros,Más');
assert.equal(vm.runInContext('askEntry()',context),'');
assert.equal(vm.runInContext('ratingInfo({votes:3,rating:5})',context),'');
assert.equal(vm.runInContext('classAttendanceDue({starts_at:"2026-12-29T20:00:00Z"},Date.parse("2026-12-29T20:00:00Z"))',context),true);
assert.equal(vm.runInContext('classAttendanceDue({starts_at:"2026-12-29T20:00:00Z"},Date.parse("2026-12-29T19:59:59Z"))',context),false);
assert.equal(vm.runInContext('classAttendanceDue({starts_at:"2026-12-29T20:00:00Z"},Date.parse("2026-12-29T22:00:01Z"))',context),false);
assert.doesNotMatch(vm.runInContext('moreMenu(dash,true)',context),/SIJAK Chat|Referidos|Actividad/);
console.log('OK: production flags, focus navigation, attendance window and bounded source modules.');

vm.runInContext(`uiDetail=null;morePage=null;tab='Inicio';render()`,context);
desktopMedia.matches=true;desktopMedia.onChange();
assert.match(navigation.markup,/class="sidebar-more" aria-label="Más"/);
for(const id of ['academy','portal','membership','mp','whatsapp','account'])assert.ok(navigation.sidebarButtons.some(b=>b.dataset.sidebarItem===id),id);
assert.doesNotMatch(navigation.markup,/data-sidebar-item="(?:invites|chat-inbox|activity-report)"/);
const stableSidebar=navigation.buttons[0];
vm.runInContext('toggleWorkspaceSidebar()',context);
assert.ok(navClasses.has('sidebar-collapsed'));
assert.equal(navigation.toggle['aria-expanded'],'false');
vm.runInContext('toggleWorkspaceSidebar()',context);
assert.ok(!navClasses.has('sidebar-collapsed'));
assert.equal(navigation.buttons[0],stableSidebar);
const moreClick={dataset:{action:'more-open',page:'account',sidebar:'true'}};
for(const l of listeners.filter(x=>x.type==='click'))l.fn({target:{closest(sel){return sel==='[data-action]'?moreClick:null}}});
assert.equal(vm.runInContext('tab',context),'Más');
assert.equal(vm.runInContext('morePage',context),'account');
assert.match(app.innerHTML,/Mi cuenta/);
assert.equal(navigation.sidebarButtons.find(b=>b.dataset.sidebarItem==='account')['aria-current'],'page');
desktopMedia.matches=false;desktopMedia.onChange();
assert.equal(navigation.buttons.length,5);
console.log('OK: sidebar completo, links directos, selección, colapso accesible y navegación móvil conservada.');

const galleryView=vm.runInContext(`portalPage({name:'Club de prueba',disciplines:['Taekwon-Do'],photos:['data:image/webp;base64,AAAA','data:image/png;base64,AAAA','data:image/webp;base64,BBBB','data:image/webp;base64,CCCC'],classes:[]},'club-demo')`,context);
assert.equal((galleryView.match(/data-view-club-photo/g)||[]).length,3);
assert.match(galleryView,/club-gallery-3/);
assert.doesNotMatch(vm.runInContext(`portalGallery({name:'Demo',photos:[],cover:'data:image/png;base64,AAAA'})`,context),/club-photo/);
assert.match(vm.runInContext(`portalGallery({name:'Demo',cover:'data:image/png;base64,AAAA'})`,context),/club-gallery-1/);
assert.equal((vm.runInContext(`galleryFields({photos:[]})`,context).match(/data-photo-choose/g)||[]).length,3);
assert.equal(vm.runInContext(`portalPhotoSrc('javascript:alert(1)')`,context),'');
console.log('OK: three-photo gallery, legacy cover fallback, explicit removal, and safe photo sources.');
