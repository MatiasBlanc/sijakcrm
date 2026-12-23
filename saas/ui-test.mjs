import vm from 'node:vm';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const app={innerHTML:"",addEventListener(){},querySelectorAll(){return[]},querySelector(){return null}};
const account={innerHTML:""},status={textContent:""},academy={value:""};
const classes=new Set();
const document={querySelector(s){return {'#app':app,'#status':status,'#account':account,'#academy':academy}[s]},addEventListener(){},body:{classList:{add(s){classes.add(s)},remove(s){classes.delete(s)}}}};
const context=vm.createContext({document,Intl,Date,URL,console});
const source=fs.readFileSync(new URL('./app.mjs',import.meta.url),'utf8').replace(/start\(\);\s*$/,'');
vm.runInContext(source,context);
vm.runInContext(`
me={email:'test@example.invalid',price:15000,memberships:[{academies:{id:'a',name:'Academia demo'}},{academies:{id:'b',name:'Academia B'}}]};
dash={academy:{id:'a',name:'Academia demo',paid_until:'2099-01-01',disciplines:['Taekwon-Do ITF','Boxeo']},crm_students:[],crm_plans:[],crm_classes:[],crm_bookings:[],crm_subscriptions:[],crm_payments:[],connected:false};
render()
`,context);
assert.equal((app.innerHTML.match(/data-action="tab"/g)||[]).length,5);
assert.match(app.innerHTML,/Navegación principal/);assert.match(app.innerHTML,/data-tab="Inicio" class="active" aria-current="page"/);
assert.match(account.innerHTML,/Cambiar academia/);assert.equal(academy.value,'a');assert.ok(classes.has('signed-in'));
vm.runInContext('tab="Deportistas";render()',context);assert.match(app.innerHTML,/Añadir deportista/);assert.match(app.innerHTML,/data-form="students"/);
vm.runInContext('tab="Agenda";render()',context);assert.match(app.innerHTML,/data-form="classes"/);assert.match(app.innerHTML,/data-form="book"/);
vm.runInContext('tab="Finanzas";financeTab="Planes";render()',context);assert.match(app.innerHTML,/data-form="plans"/);assert.doesNotMatch(app.innerHTML,/data-tab="Planes"/);
vm.runInContext('financeTab="Membresías";render()',context);assert.match(app.innerHTML,/data-form="subscribe-student"/);
vm.runInContext('financeTab="Pagos";render()',context);assert.match(app.innerHTML,/Historial de pagos/);
vm.runInContext('tab="Más";render()',context);assert.match(app.innerHTML,/Mi academia/);assert.match(app.innerHTML,/Taekwon-Do ITF, Boxeo/);assert.match(app.innerHTML,/Cerrar sesión/);
vm.runInContext('authUI()',context);assert.ok(!classes.has('signed-in'));assert.doesNotMatch(app.innerHTML,/workspace-nav/);
const html=fs.readFileSync(new URL('./index.html',import.meta.url),'utf8');
assert.match(html,/\.workspace-nav\{position:fixed;left:0;right:0;bottom:0/);assert.match(html,/safe-area-inset-bottom/);
console.log('OK: cinco páginas, formularios agrupados, selector de academia, navegación y sesión aisladas.');
