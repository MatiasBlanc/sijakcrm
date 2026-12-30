const $=s=>document.querySelector(s),app=$("#app"),status=$("#status");
document.title="SIJAK · Tu academia";
// Reuse the first-paint splash after authentication and on bootstrap retry.
const startupSplashMarkup=app.innerHTML;
function showStartupSplash(){if(startupSplashMarkup.includes('class="sijak-splash"'))app.innerHTML=startupSplashMarkup}

const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const clpFormat=new Intl.NumberFormat("es-CL",{style:"currency",currency:"CLP"});
const clp=n=>clpFormat.format(n||0);
const date=x=>x?new Date(x).toLocaleString("es-CL",{dateStyle:"medium",timeStyle:"short",timeZone:"America/Santiago"}):"—";
let studentMode=false,studentSigned=false;
let me=null,academy=null,dash=null,tab="Inicio",authMode="login",authView="login",busy=false,googleEnabled=false;
let registerName="",registerEmail="",verifiedEmail="",selectedRole="",requestOpen=false,resendSeconds=0,resendInterval=null,activeAuthForm=null,newInviteCode="";
const authStyle=document.createElement("style");
authStyle.textContent=`
body.auth-page{min-height:100svh;display:flex;flex-direction:column;background:#f7f7f2;color:#0e0f10}
body.auth-page header{background:#fff;color:#0e0f10;border-bottom:1px solid #d5d6ce;padding:5px 20px;min-height:56px}
body.auth-page header .brand{font-size:25px}
body.auth-page main{width:100%;max-width:none;min-height:calc(100svh - 56px);margin:0;padding:16px 20px;display:flex;flex:1;flex-direction:column;justify-content:space-between}
body.auth-page #app{width:100%;max-width:460px;flex:1;display:flex;flex-direction:column;margin:0 auto}
body.auth-page #status{width:100%;max-width:460px;margin:0 auto 8px}
body.auth-page .foot,body.auth-page .auth-aside{display:none}
body.auth-page .auth-layout{width:100%;max-width:none;min-height:100%;margin:0;display:flex;flex:1;flex-direction:column;justify-content:space-between;border:0;border-radius:0;background:transparent;overflow:visible}
body.auth-page .auth-layout .auth{width:100%;max-width:none;margin:0;padding:0;background:transparent;display:flex;flex:1;flex-direction:column;justify-content:center}
body.auth-page .auth h1{font-size:clamp(27px,7vw,32px);letter-spacing:-.045em;margin:0 0 6px}
body.auth-page .auth p{font-size:14px;line-height:1.4;margin:0 0 14px}
body.auth-page .auth form{display:grid;gap:12px;margin-top:8px}
body.auth-page .auth label{display:block;font-size:14px;font-weight:650;margin:0}
body.auth-page .auth input{display:block;width:100%;min-height:52px;margin-top:5px;padding:12px;font:inherit;font-size:16px;background:#fff;border:1px solid #a7aaa1;border-radius:10px}
body.auth-page .auth input:focus-visible{outline:none;border-color:#111827;box-shadow:0 0 0 3px rgba(17,24,39,.16)}
body.auth-page .auth input[aria-invalid=true]{border-color:#a92727}
body.auth-page .auth button,body.auth-page .auth a.btn{min-height:52px;padding:12px 16px;border-radius:10px;font-size:16px}
body.auth-page .auth .submit{width:100%;min-height:52px;margin-top:2px}
body.auth-page .auth button:disabled{background:#e5e7eb!important;color:#4b5563!important;opacity:1;cursor:not-allowed}
body.auth-page .auth .password-row{position:relative}
body.auth-page .auth .password-row input{padding-right:100px}
body.auth-page .auth .password-row button{position:absolute;right:4px;bottom:4px;min-width:84px;min-height:48px;padding:8px;background:transparent;color:#0e0f10;font-size:14px}
body.auth-page .auth .switch{margin:14px 0 0;padding:12px 0 0;border-top:1px solid #d5d6ce;justify-content:center;flex-wrap:wrap;font-size:14px}
body.auth-page .auth .switch button{min-height:48px;padding:8px 12px;border:1px solid #d5d7ce;background:#fff;font-size:15px;font-weight:750;color:#0e0f10}
.auth-progress{display:flex;align-items:center;gap:10px;margin-bottom:18px;font-size:13px;font-weight:650;color:#595e62}
.auth-progress-track{height:5px;flex:1;border-radius:8px;background:#e5e7eb;overflow:hidden}
.auth-progress-track span{display:block;height:100%;border-radius:inherit;background:#c6ff00}
.auth-back{align-self:flex-start;min-height:48px!important;padding:8px 12px!important;border:1px solid #d5d7ce!important;background:#fff!important;font-size:14px!important}
.auth-choice{width:100%;min-height:82px!important;padding:14px!important;display:grid!important;gap:4px;text-align:left;background:#fff!important;border:1px solid #d5d6ce!important;color:#0e0f10!important}
.auth-choice strong{font-size:16px}.auth-choice small{font-size:13px;color:#595e62;font-weight:450}
.auth-choice[aria-pressed=true]{border-color:#111827!important;box-shadow:0 0 0 2px rgba(17,24,39,.14)}
.auth-options{display:grid;gap:10px;margin-top:12px}
.auth-inline-link{display:block;text-align:right;margin-top:-4px;font-size:14px;font-weight:650}
.auth-helper{font-size:12px!important;margin:10px 0!important}
.auth-password-hint{font-size:12px!important;margin:4px 0!important}
.auth-divider{margin:12px 0!important}
.auth-password-icon{width:18px;height:18px;vertical-align:-4px;margin-right:5px}
.auth-code-wrap{position:relative}
.auth-code{position:relative;z-index:1;background:transparent!important;letter-spacing:.52em!important;text-align:center;padding-left:1.05em!important;font-size:22px!important;font-variant-numeric:tabular-nums}
.auth-code-cells{position:absolute;inset:6px 0;display:grid;grid-template-columns:repeat(6,1fr);gap:7px;padding:0 10px;pointer-events:none}
.auth-code-cells span{border:1px solid #d5d6ce;border-radius:8px;background:#fff}
.auth-field-error{display:block;margin:5px 0 0;color:#a92727;font-size:13px;line-height:1.35}
.auth-reset-link{display:block;align-self:flex-end;min-height:44px!important;padding:10px 14px!important;margin-top:0;border:1px solid #d5d7ce!important;border-radius:10px;background:#fff!important;color:#0e0f10!important;text-align:center;font-size:14px;font-weight:650;text-decoration:none}
.auth-switches{display:grid;gap:7px;margin-top:8px}
.auth-switches button{min-height:48px!important;background:#fff!important;color:#0e0f10!important;border:1px solid #d5d7ce!important;border-radius:10px;font-size:14px!important}
@media(max-height:700px){.auth-progress{margin-bottom:10px}.auth-options{gap:8px}.auth-choice{min-height:72px!important;padding:10px!important}body.auth-page .auth form{gap:9px}body.auth-page .auth .switch{margin-top:9px;padding-top:8px}}
@media(max-height:600px){.auth-password-hint{display:none}.auth-progress{margin-bottom:4px}body.auth-page .auth h1{margin-bottom:2px}body.auth-page .auth form{gap:5px}body.auth-page .auth .switch{margin-top:4px;padding-top:4px}}
.class-repeat-toggle{grid-column:1/-1;display:flex!important;align-items:center;gap:10px;padding:12px;border:1px solid var(--border);border-radius:10px;background:#fff}
.class-repeat-toggle input{width:20px!important;height:20px;min-height:20px!important;margin:0!important;accent-color:#c6ff00;flex:none}
.class-repeat-options{grid-column:1/-1;width:100%;padding:12px;border:1px solid var(--border);border-radius:10px}
.class-repeat-options legend{padding:0 5px;font-size:14px;font-weight:700}
.class-repeat-options p{font-size:12px;margin:0 0 10px}
.class-weekdays{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}
.class-weekdays label{display:flex!important;align-items:center;justify-content:center;gap:5px;padding:9px 5px;border:1px solid var(--border);border-radius:8px;background:#fff;font-size:13px!important}
.class-weekdays input{width:16px!important;height:16px;min-height:16px!important;margin:0!important;accent-color:#c6ff00}
@media(min-width:721px){body.auth-page main{max-width:none}body.auth-page .auth-layout{max-width:460px}}
`;
document.head.append(authStyle);
let testBillingEnabled=false;let refreshing;// Login/bootstrap must not leave the interface locked indefinitely on a weak connection.
async function authFetch(path,options){
 if(path!=="login"&&!path.startsWith("bootstrap"))return fetch("/api/"+path,options);
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),path==="login"?20000:30000);
 try{
  const response=await fetch("/api/"+path,{...options,signal:controller.signal});
  // Read the complete body before clearing the deadline (slow links can stall after headers).
  const body=await response.text();
  return {ok:response.ok,status:response.status,json:async()=>JSON.parse(body)};
 }catch(error){throw Object.assign(new Error(controller.signal.aborted?"La conexión tardó demasiado. Intenta nuevamente.":"No pudimos conectar con SIJAK. Revisa tu internet e inténtalo nuevamente."),{network:true})}
 finally{clearTimeout(timer)}
}
async function api(path,body,retry=true){const r=await authFetch(path,{method:body?"POST":"GET",headers:body?{"Content-Type":"application/json"}:{},body:body?JSON.stringify(body):undefined});if(r.status===401&&retry&&!/^(login|register|auth\/refresh|membership\/test)/.test(path)){try{refreshing ||= api("auth/refresh",{},false).finally(()=>{refreshing=null});await refreshing;return api(path,body,false)}catch{}}const x=await r.json().catch(()=>({error:"Servidor no disponible"}));if(!r.ok)throw Object.assign(new Error(x.error||"Solicitud fallida"),{code:r.status});return x}
function msg(s,ok=false){status.className=ok?"notice good":"error";status.textContent=s}
const opts=(rows,label)=>rows.map(x=>'<option value="'+esc(x.id)+'">'+esc(label(x))+'</option>').join("");
const input=(label,name,type="text",other="")=>'<label>'+label+'<input name="'+name+'" type="'+type+'" required '+other+'></label>';
const select=(label,name,options)=>'<label>'+label+'<select name="'+name+'" required><option value="">Selecciona</option>'+options+'</select></label>';
const form=(name,content,button)=>'<form data-form="'+name+'"><div class="fields">'+content+'<button class="submit">'+button+'</button></div></form>';
const weekdayOptions=[["Lun",1],["Mar",2],["Mié",3],["Jue",4],["Vie",5],["Sáb",6],["Dom",0]];
function weeklyOccurrences(startValue,endValue,weekdays){
 const start=new Date(startValue),end=new Date(endValue+"T23:59:59");
 if(!Number.isFinite(start.getTime())||!Number.isFinite(end.getTime())||end<start)throw Error("La fecha final debe ser igual o posterior a la primera clase.");
 if(end-start>366*86400000)throw Error("El horario semanal puede repetirse hasta por un año.");
 const selected=new Set(weekdays.map(Number));
 if(!selected.size||[...selected].some(day=>!Number.isInteger(day)||day<0||day>6))throw Error("Selecciona al menos un día de la semana.");
 const cursor=new Date(start);cursor.setHours(0,0,0,0);const last=new Date(end);last.setHours(0,0,0,0);const occurrences=[];
 while(cursor<=last){if(selected.has(cursor.getDay())){const occurrence=new Date(cursor);occurrence.setHours(start.getHours(),start.getMinutes(),0,0);if(occurrence>=start)occurrences.push(occurrence.toISOString());if(occurrences.length>100)throw Error("El horario supera el máximo de 100 clases. Reduce los días o el rango de fechas.")}cursor.setDate(cursor.getDate()+1)}
 if(!occurrences.length)throw Error("No hay clases en esas fechas. Revisa los días seleccionados.");
 return occurrences
}
const table=(labels,rows)=>!rows.length?'<p class="muted">Sin registros</p>':'<div class="table-wrap"><table><thead><tr>'+labels.map(l=>'<th>'+l+'</th>').join("")+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(c=>'<td>'+c+'</td>').join("")+'</tr>').join("")+'</tbody></table></div>'+(rows.length?"":"<p class=muted>Sin registros todavía.</p>");
const card=(title,content)=>'<section class=card><h2>'+title+'</h2>'+content+'</section>';
const choices=(labels)=>labels.map(x=>'<option value="'+esc(x)+'">'+esc(x)+'</option>').join("");
const authInput=(label,name,type="text",attrs="")=>'<label>'+label+'<input name="'+name+'" type="'+type+'" '+attrs+'></label>';
function authShell(content){document.body.classList.add("auth-page");document.body.classList.remove("signed-in");return '<div class="auth-layout"><section class="auth">'+content+'</section></div>'}
const passwordRequirements=[["length","Al menos 8 caracteres",p=>Array.from(p).length>=8&&p.length<=128]];
const passwordChecklist=()=>'<ul class="password-rules" id="password-rules" aria-label="Requisitos de contraseña">'+passwordRequirements.map(([id,label])=>'<li data-rule="'+id+'"><span class="rule-icon" aria-hidden="true">○</span><span>'+label+'</span><span class="sr-only rule-state"> (pendiente)</span></li>').join("")+'</ul>';
function validateRegistration(f){
 const password=f.elements.password,confirmation=f.elements.confirm_password,value=password.value,repeat=confirmation?.value||"";
 let valid=true;for(const [id,,check] of passwordRequirements){const ok=check(value),item=f.querySelector('[data-rule="'+id+'"]');valid=valid&&ok;if(item){item.classList.toggle("met",ok);item.querySelector(".rule-icon").textContent=ok?"✓":"○";item.querySelector(".rule-state").textContent=ok?" (cumplido)":" (pendiente)"}}
 const match=!confirmation||Boolean(repeat)&&value===repeat,feedback=f.querySelector("#password-match");
 if(feedback){feedback.textContent=repeat?(match?"Las contraseñas coinciden.":"Las contraseñas no coinciden."):"Repite la misma contraseña.";feedback.className="password-match"+(repeat?(match?" met":" mismatch"):"")}
 if(confirmation)confirmation.setAttribute("aria-invalid",String(Boolean(repeat)&&!match));
 const submit=f.querySelector("button.submit");if(submit)submit.disabled=busy||!valid||!match;
 return valid&&match
}
const authField=(label,name,type="text",attrs="")=>'<label>'+label+'<input name="'+name+'" type="'+type+'" '+attrs+'><small class="auth-field-error" data-field-error="'+name+'" hidden></small></label>';
const eyeIcon='<svg class="auth-password-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>';
const passwordField=(autocomplete,id="auth-password")=>'<label>Contraseña<div class="password-row"><input name="password" id="'+id+'" type="password" required '+(autocomplete==="new-password"?'minlength="8" ':'')+'maxlength="128" autocomplete="'+autocomplete+'" aria-describedby="error-password"><button type="button" data-action="show-password" aria-controls="'+id+'" aria-label="Mostrar contraseña" aria-pressed="false">'+eyeIcon+'Mostrar</button></div><small class="auth-field-error" data-field-error="password" id="error-password" hidden></small></label>';
const progressHeader=(step,backAction,backLabel="Volver")=>'<div><button type="button" class="auth-back" data-action="'+backAction+'">← '+backLabel+'</button><div class="auth-progress"><span>Paso '+step+' de 2</span><span class="auth-progress-track" role="progressbar" aria-label="Progreso del registro" aria-valuemin="1" aria-valuemax="2" aria-valuenow="'+step+'"><span style="width:'+(step===1?50:100)+'%"></span></span></div></div>';
const renderLogin=()=>authShell('<h1>'+(studentMode?(pendingChat?'Entra para conversar':'Portal del alumno'):'Inicia sesión')+'</h1><form data-form="login" id="login-form" autocomplete="on" novalidate>'+authField("Correo electrónico","email","email",'required maxlength="254" autocomplete="username" inputmode="email" autocapitalize="none" spellcheck="false" placeholder="nombre@correo.cl"')+passwordField("current-password")+'<button type="button" class="auth-reset-link" data-action="forgot-password">¿Olvidaste tu contraseña?</button><button class="submit" type="submit">Ingresar</button></form>'+(googleEnabled?'<div class="auth-divider">o</div><button type="button" class="google-btn secondary" data-action="google">Continuar con Google</button>':'')+'<div class="switch"><span>¿No tienes cuenta?</span><button type="button" data-action="toggle-auth">Crear cuenta</button></div><nav class="community-auth"><a href="/descubrir">Buscar academias</a><a href="'+(studentMode?'/':'/alumno')+'">'+(studentMode?'Soy instructor':'Soy alumno')+'</a></nav>');
const renderRegister=()=>authShell(progressHeader(1,"return-login")+ '<h1>Crea tu cuenta</h1><form data-form="register">'+authField("Nombre y apellido","full_name","text",'required minlength="2" maxlength="160" autocomplete="name" value="'+esc(registerName)+'"')+authField("Correo electrónico","email","email",'required maxlength="254" autocomplete="email" placeholder="nombre@correo.cl" value="'+esc(registerEmail)+'"')+passwordField("new-password")+'<p class="auth-password-hint">Mínimo 8 caracteres. Usa una contraseña única.</p><button class="submit" disabled>Continuar</button></form><div class="switch"><span>¿Ya tienes cuenta?</span><button type="button" data-action="toggle-auth">Iniciar sesión</button></div>');
function maskEmail(value){const [name,domain]=String(value||"").split("@");return name&&domain?(name[0]+"***@"+domain):value}
function confirmationUI(value=registerEmail){verifiedEmail=value;authMode="login";authView="verify";clearInterval(resendInterval);resendSeconds=0;app.innerHTML=authShell('<h1>Revisa tu correo.</h1><p>Enviamos un código de 6 dígitos a <strong>'+esc(maskEmail(value))+'</strong>.</p><form data-form="verify-otp"><label>Código de verificación<div class="auth-code-wrap"><input class="auth-code" name="token" type="text" required inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" aria-label="Código de 6 dígitos" aria-describedby="error-token"><span class="auth-code-cells" aria-hidden="true"><span></span><span></span><span></span><span></span><span></span><span></span></span></div><small class="auth-field-error" data-field-error="token" id="error-token" hidden></small></label><button class="submit">Verificar y continuar</button></form><div class="auth-switches"><button type="button" data-action="resend-code" id="resend-code">Reenviar código</button><button type="button" data-action="change-email">Cambiar correo</button></div><p class="auth-helper">Si no lo ves en 1 minuto, revisa Spam o Promociones.</p>')}
function roleUI(){authView="role";app.innerHTML=authShell(progressHeader(2,"return-login")+ '<h1>¿Qué harás en SIJAK?</h1><div class="auth-options"><button type="button" class="auth-choice" data-action="select-role" data-role="owner"><strong>Dueño/a o administrador/a</strong><small>Creo o gestiono la academia, alumnos y cuotas.</small></button><button type="button" class="auth-choice" data-action="select-role" data-role="instructor"><strong>Instructor/a</strong><small>Doy clases, tomo asistencia y envío avisos.</small></button></div>')}
function ownerOnboardingUI(){authView="owner";app.innerHTML=authShell(progressHeader(2,"change-role","Cambiar función")+ '<h1>Cuéntanos de tu academia</h1><form data-form="onboarding/academy">'+authField("Nombre de la academia","name","text",'required minlength="2" maxlength="120" autocomplete="organization"')+authField("Ciudad o comuna","city","text",'required maxlength="100" autocomplete="address-level2"')+authField("Teléfono de contacto (opcional)","contact_phone","tel",'maxlength="30" autocomplete="tel"')+'<button class="submit">Crear mi academia</button></form>')}
function instructorOnboardingUI(){authView="instructor";app.innerHTML=authShell(progressHeader(2,"change-role","Cambiar función")+ '<h1>Únete a tu academia</h1><form data-form="onboarding/join">'+authField("Código de invitación de tu academia","code","text",'required maxlength="32" autocomplete="off" autocapitalize="characters"')+'<button class="submit">Unirme a la academia</button></form><div class="auth-divider">¿Todavía no tienes código?</div><button type="button" class="auth-back" data-action="request-access">Solicitar acceso con nombre de academia</button><button type="button" class="auth-back" data-action="work-solo">Doy clases por mi cuenta</button>')}
function requestAccessUI(){authView="request";app.innerHTML=authShell(progressHeader(2,"change-role","Cambiar función")+ '<h1>Solicita acceso</h1><form data-form="onboarding/request">'+authField("Nombre de tu academia","academy_name","text",'required minlength="2" maxlength="120" autocomplete="organization"')+authField("Teléfono (opcional)","phone","tel",'maxlength="30" autocomplete="tel"')+'<button class="submit">Solicitar acceso</button></form><button type="button" class="auth-back" data-action="back-instructor">← Volver a instructor</button><button type="button" class="auth-back" data-action="work-solo">Doy clases por mi cuenta</button>')}
function forgotPasswordUI(){authView="forgot";app.innerHTML=authShell('<h1>Recupera tu contraseña</h1><p>Te enviaremos un enlace para crear una nueva.</p><form data-form="auth/recover">'+authField("Correo electrónico","email","email",'required maxlength="254" autocomplete="email" value="'+esc(registerEmail)+'"')+'<button class="submit">Enviar enlace</button></form><button type="button" class="auth-back" data-action="return-login">← Volver al inicio de sesión</button>')}
function recoverySentUI(){authView="recovery-sent";app.innerHTML=authShell('<h1>Revisa tu correo.</h1><p>Si existe una cuenta con ese correo, recibirás un enlace para cambiar tu contraseña.</p><button type="button" class="submit" data-action="return-login">Volver al inicio de sesión</button>')}
function newPasswordUI(){authView="new-password";app.innerHTML=authShell('<h1>Crea una contraseña nueva</h1><p>Elige una contraseña segura para tu cuenta.</p><form data-form="auth/password">'+passwordField("new-password")+'<button class="submit">Guardar contraseña</button></form>')}
function authUI(){uiDetail=null;document.body.classList.add("auth-page");document.body.classList.remove("signed-in");me=null;morePage=null;refMode=null;refData=null;selectedCode="";tab="Inicio";studentSearch="";studentPage=0;studentView="list";$("#account").innerHTML="";if(authView==="register")app.innerHTML=renderRegister();else app.innerHTML=renderLogin()}
document.addEventListener("click",e=>{const button=e.target.closest('[data-action="logout"]');if(!button)return;e.preventDefault();e.stopImmediatePropagation();action(async()=>{await api("logout",{});importDraft="";importPreview=null;academy=null;authMode="login";authView="login";authUI()})});
document.addEventListener("click",e=>{const button=e.target.closest('[data-action="request-access"],[data-action="back-instructor"]');if(!button)return;e.preventDefault();e.stopImmediatePropagation();if(button.dataset.action==="request-access")requestAccessUI();else instructorOnboardingUI()});
const disciplines=["Taekwon-Do ITF","Taekwondo WT","Karate","Judo","Jiu-jitsu brasileño (BJJ)","Jiu-jitsu tradicional","Boxeo","Kickboxing","Muay Thai","MMA","Lucha olímpica","Kung Fu / Wushu","Hapkido","Aikido","Krav Maga","Capoeira","Defensa personal","Entrenamiento funcional","Gimnasia","Yoga"];
function disciplinePicker(current=[]){return '<div class="discipline-field"><span class="discipline-label" id="discipline-label">Disciplinas</span><details class="discipline-picker" aria-labelledby="discipline-label"><summary><span id="discipline-summary">'+esc(current.length?current.join(', '):'Selecciona una o varias')+'</span><span aria-hidden="true" class="chevron">⌄</span></summary><div class="discipline-options">'+[...new Set([...disciplines,...current])].map(d=>'<label><input type="checkbox" name="disciplines" value="'+esc(d)+'" '+(current.includes(d)?'checked':'')+'><span>'+esc(d)+'</span></label>').join("")+'<label><input type="checkbox" name="disciplines" value="__other"><span>Otra disciplina</span></label><label id="other-discipline" hidden>¿Cuál?<input name="custom_discipline" type="text" maxlength="100" placeholder="Nombre de la disciplina" disabled></label></div></details><p class="hint" id="discipline-feedback" aria-live="polite">Puedes seleccionar varias disciplinas.</p></div>'}
function updateDisciplines(f){const checked=[...f.querySelectorAll('input[name="disciplines"]:checked')],other=f.querySelector("#other-discipline"),custom=f.elements.custom_discipline,hasOther=checked.some(x=>x.value==="__other");other.hidden=!hasOther;custom.disabled=!hasOther;custom.required=hasOther;f.querySelector("#discipline-summary").textContent=checked.length?checked.map(x=>x.value==="__other"?(custom.value.trim()||"Otra disciplina"):x.value).join(", "):"Selecciona una o varias";f.querySelector("#discipline-feedback").textContent=checked.length?checked.length+" seleccionadas":"Puedes seleccionar varias disciplinas."}

const logoMaxLength=24576;
const logoSrc=x=>typeof x==="string"&&x.length<=logoMaxLength&&/^data:image\/(webp|png);base64,[A-Za-z0-9+/]+={0,2}$/.test(x)?x:"";
const logoPlaceholder=()=>navIcon("M3 21h18 M5 21V7l7-4 7 4v14 M9 21v-5h6v5");
const academyLogoImage=value=>logoSrc(value)?'<img src="'+esc(value)+'" alt="">':logoPlaceholder();
function logoField(value=""){
 const current=logoSrc(value);
 return '<div class="logo-field" data-logo-field><span class="logo-label">Logo de la academia <small>(opcional)</small></span><input type="hidden" name="logo_data" value="'+esc(current)+'"><input type="file" class="logo-file" accept="image/png,image/jpeg,image/webp" aria-label="Elegir imagen del logo" hidden><div class="logo-drop" tabindex="0" role="group" aria-label="Zona para arrastrar o pegar el logo"><span class="logo-preview" aria-hidden="true">'+academyLogoImage(current)+'</span><div class="logo-controls"><div class="logo-actions"><button type="button" class="secondary" data-logo-action="choose">'+(current?'Cambiar logo':'Elegir logo')+'</button><button type="button" class="secondary" data-logo-action="paste">Pegar</button><button type="button" class="logo-remove" data-logo-action="remove" '+(current?'':'hidden')+'>Quitar</button></div><small>Arrastra o pega una imagen · PNG, JPG, WebP · máx. 8 MB</small></div></div><p class="logo-feedback" role="status" aria-live="polite"></p></div>';
}
async function normalizeLogo(file){
 if(!file||!/^image\/(png|jpeg|webp)$/.test(file.type))throw Error("Elige una imagen PNG, JPG o WebP.");
 if(!file.size||file.size>8*1024*1024)throw Error("La imagen debe pesar como máximo 8 MB.");
 const url=URL.createObjectURL(file);
 try{
  const img=new Image();
  await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(Error("No pudimos abrir la imagen."));img.src=url});
  if(!img.naturalWidth||!img.naturalHeight||img.naturalWidth*img.naturalHeight>40000000)throw Error("La imagen es demasiado grande.");
  const canvas=document.createElement("canvas");
  for(const max of [320,256,192,128,96]){
   const ratio=Math.min(1,max/Math.max(img.naturalWidth,img.naturalHeight));
   canvas.width=Math.max(1,Math.round(img.naturalWidth*ratio));canvas.height=Math.max(1,Math.round(img.naturalHeight*ratio));
   canvas.getContext("2d").drawImage(img,0,0,canvas.width,canvas.height);
   for(const quality of [.86,.72,.55]){
    const result=canvas.toDataURL("image/webp",quality);
    if(logoSrc(result))return result;
   }
  }
  throw Error("No pudimos optimizar la imagen. Prueba con un logo más simple.");
 }finally{URL.revokeObjectURL(url)}
}
function showLogo(field,value,message=""){
 field.querySelector('[name="logo_data"]').value=value;
 field.querySelector(".logo-preview").innerHTML=academyLogoImage(value);
 field.querySelector('[data-logo-action="choose"]').textContent=value?"Cambiar logo":"Elegir logo";
 field.querySelector('[data-logo-action="remove"]').hidden=!value;
 field.querySelector(".logo-feedback").textContent=message;
}
async function acceptLogo(field,file){
 if(!field||busy||field.dataset.processing==="true")return;
 const feedback=field.querySelector(".logo-feedback"),submit=field.closest("form").querySelector(".submit");
 field.dataset.processing="true";submit.disabled=true;feedback.textContent="Preparando imagen…";
 try{const value=await normalizeLogo(file);showLogo(field,value,"Logo listo para guardar.");feedback.classList.remove("logo-error")}
 catch(e){feedback.textContent=e.message;feedback.classList.add("logo-error")}
 finally{delete field.dataset.processing;if(!busy)submit.disabled=false}
}
document.addEventListener("click",async e=>{
 const b=e.target.closest("[data-logo-action]");if(!b)return;
 const field=b.closest("[data-logo-field]");if(busy||field.dataset.processing==="true")return;
 if(b.dataset.logoAction==="choose"){field.querySelector(".logo-file").click();return}
 if(b.dataset.logoAction==="remove"){showLogo(field,"","Logo eliminado al guardar.");field.querySelector(".logo-feedback").classList.remove("logo-error");return}
 try{
  if(!navigator.clipboard?.read)throw Error("Usa Ctrl+V o Cmd+V en la zona del logo.");
  const items=await navigator.clipboard.read();
  for(const item of items){const type=item.types.find(x=>/^image\/(png|jpeg|webp)$/.test(x));if(type){await acceptLogo(field,await item.getType(type));return}}
  throw Error("No hay una imagen compatible en el portapapeles.")
 }catch(e){field.querySelector(".logo-feedback").textContent=e.name==="NotAllowedError"?"Selecciona la zona y pega con Ctrl+V o Cmd+V.":e.message}
});
document.addEventListener("change",e=>{if(e.target.matches(".logo-file")){const file=e.target.files[0];e.target.value="";if(file)acceptLogo(e.target.closest("[data-logo-field]"),file)}});
for(const name of ["dragover","dragleave","drop"])document.addEventListener(name,e=>{
 const drop=e.target.closest(".logo-drop");if(!drop)return;
 e.preventDefault();
 if(name==="dragover"){drop.classList.add("dragging");return}
 drop.classList.remove("dragging");
 if(name==="drop"&&e.dataTransfer?.files.length)acceptLogo(drop.closest("[data-logo-field]"),e.dataTransfer.files[0])
});
document.addEventListener("paste",e=>{
 const field=e.target.closest("[data-logo-field]")||(!e.target.closest("input,textarea,[contenteditable]")&&app.querySelector("[data-logo-field]"));
 if(!field)return;
 const image=[...(e.clipboardData?.items||[])].find(x=>x.kind==="file"&&x.type.startsWith("image/"));
 if(image){e.preventDefault();acceptLogo(field,image.getAsFile())}
});

function academyUI(){document.body.classList.remove("signed-in");app.innerHTML=authShell('<h1>Configura tu academia</h1><p>Completa los datos básicos de tu espacio de trabajo.</p><form data-form="academies">'+logoField()+authInput("Nombre de la academia","name","text",'required minlength="2" maxlength="120" autocomplete="organization"')+'<div class="fields">'+authInput("País","country","text",'required maxlength="80" value="Chile" autocomplete="country-name"')+authInput("Ciudad / comuna","city","text",'required maxlength="100" autocomplete="address-level2"')+'</div>'+disciplinePicker()+select("Cantidad aproximada de alumnos","student_range",choices(["1–20","21–50","51–100","101–200","Más de 200","Aún sin alumnos"]))+authInput("Correo de contacto (opcional)","contact_email","email",'maxlength="254" autocomplete="email"')+'<label>Código de invitación (opcional)<input name="referral_code" maxlength="32" value="'+esc(referralInvite)+'"></label><button class="submit">Crear academia</button></form>')}
async function load(){if(studentMode)return loadStudentPortal();try{let data=await api("bootstrap"+(academy?"?academy="+encodeURIComponent(academy):""));if(!data.me&&data.refreshable){try{await api("auth/refresh",{},false);data=await api("bootstrap"+(academy?"?academy="+encodeURIComponent(academy):""))}catch{}}googleEnabled=data.google===true;billingEnabled=data.billing===true;testBillingEnabled=data.testBilling===true;merchantBillingEnabled=data.merchantBilling===true;me=data.me;if(!me){authUI();return}$("#account").innerHTML='<span class="muted">'+esc(me.email)+'</span><button class="secondary" data-action="logout">Salir</button>';if(!me.memberships.length){document.body.classList.add("auth-page");document.body.classList.remove("signed-in");const pending=await api("onboarding/status");if(pending.status==="pending"){authView="request-sent";app.innerHTML=authShell('<h1>Solicitud pendiente</h1><p>Esperando la aprobación de '+esc(pending.academy_name)+'.</p><button class="submit" data-action="retry-load">Actualizar estado</button><button class="auth-back" data-action="work-solo">Crear mi propia academia</button><button class="auth-back" data-action="logout">Cerrar sesión</button>')}else roleUI();return}document.body.classList.remove("auth-page");dash=data.dashboard;if(!dash)throw Error("No pudimos cargar la academia.");academy=dash.academy.id;const target=dash;agendaLoads.set(target,{});await loadDues();if(dash===target&&me)render()}catch(e){if(e.code===401){authUI();return}msg(e.message);app.innerHTML=authShell('<h1>No pudimos cargar SIJAK</h1><p>Comprueba tu conexión y vuelve a intentar.</p><button type="button" class="secondary" data-action="retry-load">Reintentar</button>')}}
async function loadDues(){const current=academy,target=dash;const stillCurrent=()=>dash===target&&academy===current;try{const v=await api("monthly-billing?academy="+encodeURIComponent(current));if(stillCurrent()){target.dues=v.dues;target.assignments=v.assignments;target.charge_templates=v.charge_templates??null}}catch{if(!stillCurrent())return;target.assignments=null;target.charge_templates=null;try{const v=await api("dues?academy="+encodeURIComponent(current));if(stillCurrent())target.dues=v}catch{if(stillCurrent())target.dues=null}}}
async function loadEvents(){const current=academy,target=dash;try{const v=await api("agenda-events",{academy_id:current,action:"list"});if(dash===target&&academy===current)target.events=Array.isArray(v)?v:null}catch{if(dash===target&&academy===current)target.events=null}}
async function loadInstructors(){const current=academy,target=dash;try{const v=await api("class-instructors?academy="+encodeURIComponent(current));if(dash===target&&academy===current)target.instructors=Array.isArray(v)?v:null}catch{if(dash===target&&academy===current)target.instructors=null}}
const agendaLoads=new WeakMap();
const needsAgenda=()=>uiDetail?['class-detail','new-class','edit-class','event-detail','new-event','edit-event'].includes(uiDetail.key):tab==='Agenda';
function agendaLoading(target){
 const state=agendaLoads.get(target);
 if(!state||state.ready||!needsAgenda())return false;
 if(!state.promise)state.promise=Promise.all([loadEvents(),loadInstructors()]).finally(()=>{state.ready=true;if(dash===target&&me&&needsAgenda())render()});
 return true;
}
let refreshGeneration=0;
async function refresh(){const current=academy,request=++refreshGeneration,target=await api("dashboard?academy="+encodeURIComponent(current));if(academy!==current||!me||request!==refreshGeneration)return;dash=target;agendaLoads.set(target,{});await loadDues();if(dash===target&&academy===current&&me)render()}
const navPages=[
 ["Inicio","M3 10l9-7 9 7v10h-6v-6H9v6H3z"],
 ["Alumnos","M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M16 3.13a4 4 0 0 1 0 7.75 M20 21v-2a4 4 0 0 0-3-3.87"],
 ["Agenda","M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2 M7 3v4 M17 3v4 M3 10h18 M7 14h4 M7 17h3"],
 ["Finanzas","M3 6h18v12H3z M3 10h18 M6 15h3 M15 15h3"],
 ["Más","M5 12h.01 M12 12h.01 M19 12h.01"]
];
const navIcon=path=>'<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+path+'"/></svg>';
const primaryNav=()=>'<nav class="workspace-nav" aria-label="Navegación principal">'+navPages.map(([name,path])=>'<button type="button" data-action="tab" data-tab="'+name+'" '+(tab===name?'class="active" aria-current="page"':'')+'>'+navIcon(path)+'<span>'+(name==='Finanzas'?'Cobros':name)+'</span></button>').join("")+'</nav>';
const actionPanel=(label,content)=>'<details class="action-panel"><summary><span aria-hidden="true">＋</span> '+label+'<span class="action-chevron" aria-hidden="true">⌄</span></summary><div class="action-content">'+content+'</div></details>';

// QR Model 2 version 4-L: 80 data words, 20 Reed–Solomon words; fixed mask 0.
// Links use opaque tokens only, generated locally without a third-party QR service.
function qrMatrix(value){
 const bytes=new TextEncoder().encode(value);if(bytes.length>78)throw Error("Enlace demasiado largo");
 const data=[];const bits=(v,n)=>{for(let i=n-1;i>=0;i--)data.push((v>>>i)&1)};bits(4,4);bits(bytes.length,8);for(const b of bytes)bits(b,8);bits(0,Math.min(4,640-data.length));while(data.length%8)data.push(0);
 let words=[];for(let i=0;i<data.length;i+=8)words.push(data.slice(i,i+8).reduce((n,b)=>2*n+b,0));for(let i=0;words.length<80;i++)words.push(i%2?17:236);
 const mul=(a,b)=>{let v=0;while(b){if(b&1)v^=a;b>>=1;a<<=1;if(a&256)a^=285}return v};
 let g=[1],root=1;for(let i=0;i<20;i++){let next=Array(g.length+1).fill(0);for(let j=0;j<g.length;j++){next[j]^=g[j];next[j+1]^=mul(g[j],root)}g=next;root=mul(root,2)}
 let rem=Array(20).fill(0);for(const w of words){const f=w^rem.shift();rem.push(0);for(let i=0;i<20;i++)rem[i]^=mul(g[i+1],f)}words.push(...rem);
 const n=33,m=Array.from({length:n},()=>Array(n).fill(null));const put=(x,y,v)=>{if(x>=0&&x<n&&y>=0&&y<n)m[y][x]=v?1:0};
 for(const [cx,cy] of [[3,3],[n-4,3],[3,n-4]])for(let y=-4;y<=4;y++)for(let x=-4;x<=4;x++){const d=Math.max(Math.abs(x),Math.abs(y));put(cx+x,cy+y,d!==2&&d!==4)}
 for(let i=8;i<n-8;i++){put(i,6,i%2===0);put(6,i,i%2===0)}
 for(let y=-2;y<=2;y++)for(let x=-2;x<=2;x++)put(26+x,26+y,Math.max(Math.abs(x),Math.abs(y))!==1);
 const f=0x77c4,fb=i=>(f>>>i)&1;for(let i=0;i<=5;i++)put(8,i,fb(i));put(8,7,fb(6));put(8,8,fb(7));put(7,8,fb(8));for(let i=9;i<15;i++)put(14-i,8,fb(i));for(let i=0;i<8;i++)put(n-1-i,8,fb(i));for(let i=8;i<15;i++)put(8,n-15+i,fb(i));put(8,n-8,1);
 let bit=0;for(let right=n-1;right>=1;right-=2){if(right===6)right=5;for(let vert=0;vert<n;vert++){const y=((right+1)&2)===0?n-1-vert:vert;for(let x=right;x>=right-1;x--){if(m[y][x]!==null)continue;let v=bit<words.length*8?(words[bit>>>3]>>>(7-(bit&7)))&1:0;bit++;m[y][x]=v^((x+y)%2===0?1:0)}}}return m;
}
function qrSvg(url){const m=qrMatrix(url);let d="";m.forEach((r,y)=>r.forEach((v,x)=>{if(v)d+="M"+(x+4)+" "+(y+4)+"h1v1h-1z"}));return '<svg class="ref-qr" role="img" aria-label="Código QR de invitación" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 41 41" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h41v41H0z"/><path fill="#111" d="'+d+'"/></svg>'}
let billingEnabled=false,merchantBillingEnabled=false,refMode=null,refData=null,selectedCode="",referralInvite="",morePage=null;
const refLink=(scope,code)=>"https://sijakcrm.pages.dev/?"+(scope==="student"?"student_ref":"ref")+"="+code;
const rewardName=(type,value,label)=>type==="percent"?value+"% de descuento":type==="fixed"?clp(value)+" de crédito":type==="month"?"1 mes sin cargo":label;
const refSide=x=>x==="referrer"?"Quien invita":x==="referred"?"Nuevo inscrito":"Ambos";
const refOption=(v,label,active)=>'<option value="'+esc(v)+'" '+(String(v)===String(active)?"selected":"")+'>'+esc(label)+'</option>';
const refField=(label,name,values,active)=>'<label>'+label+'<select name="'+name+'">'+values.map(([v,l])=>refOption(v,l,active)).join("")+'</select></label>';
async function loadRef(scope){const requestedAcademy=academy;const v=await api("referrals?academy="+encodeURIComponent(academy)+"&scope="+scope);if(academy!==requestedAcademy||(tab!=="Más"||morePage!=="invites"))return;refMode=scope;refData=v;if(!v.codes.some(x=>x.code===selectedCode))selectedCode=v.codes[0]?.code||"";render()}

const referralNav=()=>'<nav class="section-nav referral-tabs" aria-label="Tipo de referidos">'+[["academy","Academias"],["student","Alumnos"]].map(([k,label])=>'<button type="button" data-ui="ref-scope" data-id="'+k+'" '+(refMode===k?'class="active" aria-current="page"':'')+'>'+label+'</button>').join("")+'</nav>';
function referralUI(scope,students,paid){
 const d=refData||{},c=d.campaign,isStudent=scope==="student",history=d.history||[],leads=d.leads||[],list=d.codes||[];
 const names=id=>students.find(s=>s.id===id)?.name||"Alumno";
 const pending=leads.filter(l=>l.status==="pending"),processed=leads.filter(l=>l.status!=="pending");
 const eligible=history.filter(r=>r.progress?.status==="eligible_review").length;
 let html='<div class="referral-view">'+referralNav();
 if(isStudent){
  html+='<div class="ref-campaign"><div><strong>'+esc(c?.name||"Campaña de alumnos")+'</strong><small>'+(c?.enabled?esc(rewardName(c.reward_type,c.reward_value,c.reward_label))+' · '+esc(refSide(c.beneficiary)):"Inactiva")+'</small></div>'+(paid?'<button type="button" class="secondary" data-ui="ref-campaign">'+'Configurar campaña'+'</button>':'')+'</div>';
 }else html+='<div class="ref-benefits"><div><small>Tu academia</small><strong>1 mes SIJAK</strong></div><div><small>Academia invitada</small><strong>50% de su primera cuota</strong></div></div><p class="muted ref-note">Crédito sujeto a revisión tras dos cuotas mensuales verificadas.</p>';
 if(!isStudent||c?.enabled||list.length){
  const current=list.find(x=>x.code===selectedCode)||list[0];
  html+='<section class="ref-panel"><div class="ref-panel-title"><h2>Compartir invitación</h2>'+(isStudent&&c?.enabled&&paid&&students.length?'<button type="button" class="secondary" data-ui="ref-code">+ Crear invitación</button>':'')+'</div>';
  if(current&&(!isStudent||c?.enabled)){
   const link=refLink(scope,current.code);
   if(isStudent)html+='<label>Alumno que invita<select id="ref-code">'+list.map(x=>refOption(x.code,names(x.student_id),current.code)).join("")+'</select></label>';
   html+='<div class="ref-share-actions"><button type="button" data-action="ref-copy" data-url="'+esc(link)+'">Copiar enlace</button><a class="btn secondary ref-whatsapp" target="_blank" rel="noopener noreferrer" href="https://wa.me/?text='+encodeURIComponent(link)+'">WhatsApp</a></div><details class="ref-expand"><summary>Ver código QR</summary><div class="ref-qr-box">'+qrSvg(link)+'<p class="ref-link">'+esc(link)+'</p></div></details>';
  }else html+='<p class="muted">'+(isStudent&&!c?.enabled?'Activa la campaña para compartir invitaciones.':isStudent&&!students.length?'Agrega un alumno para crear su invitación.':'Aún no hay invitaciones.')+'</p>';
  html+='</section>';
 }
 if(isStudent){
  const leadRow=l=>'<article class="ref-record"><div class="ref-record-top"><strong>'+esc(l.name)+'</strong><span class="ref-state">'+esc({pending:"Pendiente",accepted:"Inscrito",rejected:"Rechazado"}[l.status]||l.status)+'</span></div><small>'+esc(l.email)+(l.phone?' · '+esc(l.phone):'')+'</small><small>'+esc(date(l.created_at))+'</small>'+(l.status==="pending"&&paid?'<div class="ref-record-actions"><button type="button" data-action="ref-accept" data-id="'+esc(l.id)+'">Inscribir</button><button type="button" class="secondary" data-action="ref-reject" data-id="'+esc(l.id)+'">Rechazar</button></div>':'')+'</article>';
  html+='<section class="ref-panel"><div class="ref-panel-title"><h2>Solicitudes</h2><span class="muted">'+pending.length+' pendientes</span></div>'+(pending.map(leadRow).join("")||'<p class="muted">Sin solicitudes pendientes.</p>')+(processed.length?'<details class="ref-expand"><summary>Ver solicitudes anteriores ('+processed.length+')</summary>'+processed.map(leadRow).join("")+'</details>':'')+'</section>';
 }
 html+='<section class="ref-panel"><div class="ref-panel-title"><h2>Historial</h2><span class="muted">'+history.length+' referidos · '+eligible+' por revisar</span></div>'+(history.map(r=>{
  const title=isStudent?names(r.referrer_student)+" → "+names(r.referred_student):r.counterparty+" · "+(r.direction==="outgoing"?"Invitada":"Te invitó");
  const ready=r.progress?.status==="eligible_review",payments=r.progress?.payments||0;
  return '<article class="ref-record"><div class="ref-record-top"><strong>'+esc(title)+'</strong><span class="ref-state'+(ready?' ready':'')+'">'+(ready?"Por revisar":"Pendiente")+'</span></div><small>'+esc(payments+"/"+r.required_payments+" pagos verificados")+' · '+esc(date(r.created_at))+'</small><details class="ref-expand"><summary>Recompensas</summary>'+((r.rewards||[]).map(w=>'<p class="muted">'+esc(refSide(w.beneficiary)+": "+(w.label||rewardName(w.type,w.value,w.label)))+'</p>').join("")||'<p class="muted">Sin recompensas registradas.</p>')+'</details></article>'
 }).join("")||'<p class="muted">Todavía no hay referidos.</p>')+'</section><p class="muted ref-note">Recompensas en revisión. Los importes, descuentos y cobros reales no se modifican.</p></div>';
 return html;
}
async function publicReferral(code){
 document.body.classList.remove("signed-in");app.innerHTML=authShell("<h1>Invitación</h1><p>Comprobando el enlace…</p>");
 try{const v=await api("referrals/public?code="+encodeURIComponent(code));app.innerHTML=authShell('<h1>Entrena en '+esc(v.academy)+'</h1><p>Solicita tu inscripción. La academia te contactará para confirmar los detalles.</p><form data-form="public-referral"><input type="hidden" name="code" value="'+esc(code)+'">'+authInput("Nombre y apellido","name","text",'required minlength="2" maxlength="120"')+authInput("Correo electrónico","email","email",'required maxlength="254"')+authInput("Teléfono (opcional)","phone","tel",'maxlength="30"')+'<label><span><input type="checkbox" name="consent" required> Acepto compartir mis datos con esta academia para que me contacte sobre la inscripción.</span></label><button class=submit>Solicitar inscripción</button></form>')}catch(e){app.innerHTML=authShell('<h1>Invitación no disponible</h1><p>'+esc(e.message)+'</p><a href="/">Ir a SIJAK CRM</a>')}
}

// Each item in Más is an independent screen, not an accordion.
// Brand artwork: SIJAK public/sijak-icon.svg (sijak-t0), WhatsApp Logo green.svg (Wikimedia / Meta), Mercado Pago SVG from Dezigma (mercadopago.com source; symbol cropped).
const moreLogos={"membership":"data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyMDAgMjAwIiByb2xlPSJpbWciIGFyaWEtbGFiZWxsZWRieT0idGl0bGUiPgogIDx0aXRsZSBpZD0idGl0bGUiPlNJSkFLIHNwYXJrIGljb248L3RpdGxlPgogIDxwYXRoIGQ9Ik0xMDAgMTggQzEwNCA1MiAxMTggNzYgMTUxIDEwMCBDMTE4IDEyNCAxMDQgMTQ4IDEwMCAxODIgQzk2IDE0OCA4MiAxMjQgNDkgMTAwIEM4MiA3NiA5NiA1MiAxMDAgMThaIiBmaWxsPSJub25lIiBzdHJva2U9IiNDNkZGMDAiIHN0cm9rZS13aWR0aD0iOCIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIgLz4KICA8cGF0aCBkPSJNMTAwIDQyIEMxMDQgNjYgMTE0IDg0IDEzNiAxMDAgQzExNCAxMTYgMTA0IDEzNCAxMDAgMTU4IEM5NiAxMzQgODYgMTE2IDY0IDEwMCBDODYgODQgOTYgNjYgMTAwIDQyWiIgZmlsbD0ibm9uZSIgc3Ryb2tlPSIjQzZGRjAwIiBzdHJva2Utd2lkdGg9IjUiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIC8+Cjwvc3ZnPg==","mp":"data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjEwOCA1NSAzMDIgMzAyIj48cGF0aCBkPSJNMjYzLjYxIDExMS4xNmMtNzYuNzcgMC0xMzguOTkgMzkuODEtMTM4Ljk5IDg4LjkyczYyLjIzIDkyLjc3IDEzOC45OSA5Mi43NyAxMzguOTktNDMuNjcgMTM4Ljk5LTkyLjc3LTYyLjIzLTg4LjkyLTEzOC45OS04OC45MiIgZmlsbD0iIzAwYjVlZiIgLz48cGF0aCBkPSJNMjE4LjM4IDE3Mi41OWMtLjA3LjE0LTEuNDMgMS41NC0uNTUgMi42NyAyLjE1IDIuNzUgOC43OSA0LjMyIDE1LjUgMi44MSA0LS45IDkuMTItNC45NyAxNC4wOC04LjkxIDUuMzgtNC4yNyAxMC43Mi04LjU1IDE2LjA4LTEwLjI1IDUuNjgtMS44MSA5LjMyLTEuMDMgMTEuNzItLjMxIDIuNjQuNzkgNS43NCAyLjUyIDEwLjY5IDYuMjQgOS4zMiA3LjAxIDQ2Ljc5IDM5LjcxIDUzLjI2IDQ1LjM2IDUuMjEtMi4zNSAzMC4wNS0xMi4zOSA2MS41NC0xOS4zMy0yLjc0LTE2Ljc5LTEyLjg0LTMyLjc5LTI4LjMzLTQ1LjM3LTIxLjU5IDkuMDctNDkuNzQgMTQuNS03NS41NCAxLjktLjEzLS4wNS0xNC4wOS02LjY2LTI3Ljg3LTYuMzQtMjAuNDcuNDgtMjkuMzQgOS4zMy0zOC43MiAxOC43MWwtMTEuODkgMTIuODFaIiBmaWxsPSIjZmZmIiAvPjxwYXRoIGQ9Ik0zMzcuNjUgMjEzLjc3Yy0uNDQtLjM5LTQ0LjA2LTM4LjU2LTUzLjk0LTQ1Ljk5LTUuNzItNC4yOS04LjktNS4zOC0xMi4yNC01LjgxLTEuNzQtLjIyLTQuMTQuMS01LjgyLjU2LTQuNiAxLjI1LTEwLjYxIDUuMjctMTUuOTQgOS41LTUuNTIgNC40LTEwLjczIDguNTQtMTUuNTcgOS42My02LjE4IDEuMzgtMTMuNzItLjI1LTE3LjE2LTIuNTgtMS4zOS0uOTMtMi4zOC0yLjAyLTIuODUtMy4xMi0xLjI3LTIuOTUgMS4wNy01LjMgMS40Ni01LjdsMTIuMDQtMTMuMDJjMS40LTEuMzkgMi44MS0yLjc5IDQuMjUtNC4xNy0zLjg5LjUxLTcuNDggMS41LTEwLjk3IDIuNDctNC4zNiAxLjIyLTguNTYgMi4zOS0xMi44IDIuMzktMS43NyAwLTExLjI3LTEuNTUtMTMuMDctMi4wNC0xMC45LTIuOTgtMjMuMjQtNS44OC0zNy41Mi0xMi41NS0xNy4xMSAxMi43NC0yOC4yNiAyOC4zOC0zMS41NiA0NS45MiAyLjQ2LjY1IDguOSAyLjEyIDEwLjU3IDIuNDkgMzguNzMgOC42MSA1MC43OSAxNy40OCA1Mi45OCAxOS4zMyAyLjM3LTIuNjQgNS43OS00LjMgOS42LTQuMyA0LjI5IDAgOC4xNSAyLjE2IDEwLjUgNS40OSAyLjIyLTEuNzUgNS4yNy0zLjI1IDkuMjMtMy4yNSAxLjggMCAzLjY2LjMzIDUuNTQuOTcgNC4zNyAxLjUgNi42MyA0LjQxIDcuOCA3LjA0IDEuNDYtLjY2IDMuMjctMS4xNSA1LjM5LTEuMTUgMi4wOSAwIDQuMjYuNDggNi40NCAxLjQyIDcuMTQgMy4wNiA4LjI1IDEwLjA4IDcuNiAxNS4zNi41MS0uMDYgMS4wMi0uMDggMS41NC0uMDggOC40NiAwIDE1LjM1IDYuODkgMTUuMzUgMTUuMzYgMCAyLjYyLS42NyA1LjA5LTEuODQgNy4yNSAyLjMgMS4zIDguMTcgNC4yMiAxMy4zMyAzLjU3IDQuMTEtLjUyIDUuNjgtMS45MiA2LjI0LTIuNzIuMzktLjU0Ljc5LTEuMTguNDEtMS42NGwtMTAuOTMtMTIuMTRzLTEuOC0xLjctMS4yLTIuMzZjLjYxLS42OCAxLjczLjI5IDIuNTEuOTUgNS41NiA0LjY0IDEyLjM1IDExLjY1IDEyLjM1IDExLjY1LjEyLjA4LjU3Ljk2IDMuMDggMS40MSAyLjE2LjM5IDUuOTkuMTYgOC42NC0yLjAxLjY3LS41NSAxLjM0LTEuMjQgMS45LTEuOTQtLjA1LjA0LS4wOC4wOC0uMTMuMSAyLjgtMy41OC0uMzEtNy4xOS0uMzEtNy4xOWwtMTIuNzYtMTQuMzNzLTEuODMtMS42OS0xLjItMi4zNmMuNTUtLjU5IDEuNzMuMyAyLjUzLjk2IDQuMDQgMy4zOCA5Ljc0IDkuMSAxNS4yMSAxNC40NiAxLjA3Ljc4IDUuODcgMy43NSAxMi4yNC0uNDIgMy44Ny0yLjUzIDQuNjQtNS42NSA0LjUzLTcuOTktLjI3LTMuMTEtMi42OS01LjMyLTIuNjktNS4zMmwtMTcuNDItMTcuNTJzLTEuODUtMS41Ny0xLjE5LTIuMzdjLjUzLS42NyAxLjcyLjI5IDIuNTEuOTUgNS41NSA0LjY0IDIwLjU3IDE4LjQyIDIwLjU3IDE4LjQyLjIyLjE1IDUuNDEgMy44NSAxMS44Mi0uMjQgMi4zLTEuNDcgMy43Ni0zLjY4IDMuODgtNi4yNS4yMi00LjQ1LTIuOTItNy4xLTIuOTItNy4xWiIgZmlsbD0iI2ZmZiIgLz48cGF0aCBkPSJNMjUzLjEzIDIzNS45N2MtMi43LS4wMy01LjY2IDEuNTgtNi4wNCAxLjM0LS4yMi0uMTQuMTctMS4yMy40Mi0xLjg1LjI2LS42MiAzLjgyLTExLjMzLTQuODUtMTUuMDQtNi42NC0yLjg1LTEwLjcuMzYtMTIuMDkgMS44LS4zNi4zOC0uNTMuMzUtLjU3LS4xMy0uMTQtMS45My0xLTcuMTUtNi43My04LjktOC4xOS0yLjUtMTMuNDUgMy4yMS0xNC43OSA1LjI3LS42LTQuNjctNC41NC04LjI5LTkuMzctOC4zLTUuMjUgMC05LjUxIDQuMjUtOS41MSA5LjQ5IDAgNS4yNSA0LjI1IDkuNTEgOS41IDkuNTFhOS40NCA5LjQ0IDAgMCAwIDYuNTctMi42NWMuMDUuMDUuMDguMTQuMDUuMzItLjQgMi4zNS0xLjE0IDEwLjg5IDcuODEgMTQuMzcgMy41OSAxLjM5IDYuNjQuMzYgOS4xNy0xLjQxLjc1LS41My44Ny0uMzEuNzcuNC0uMzIgMi4yLjA5IDYuOSA2LjY4IDkuNTcgNS4wMiAyLjA0IDcuOTgtLjA0IDkuOTMtMS44NS44NS0uNzcgMS4wOC0uNjQgMS4xMi41NS4yNCA2LjM2IDUuNTIgMTEuNDEgMTEuOTMgMTEuNDEgNi42MSAwIDExLjk2LTUuMzMgMTEuOTctMTEuOTQgMC02LjYxLTUuMzUtMTEuODktMTEuOTUtMTEuOTdaIiBmaWxsPSIjZmZmIiAvPjxwYXRoIGQ9Ik0yNjMuNTkgMTA3LjQ4Yy03OC4yMyAwLTE0MS42NCA0MS42MS0xNDEuNjQgOTIuNjQgMCAxLjMyLS4wMiA0Ljk2LS4wMiA1LjQyIDAgNTQuMTUgNTUuNDMgOTggMTQxLjY0IDk4czE0MS42Ni00My44NCAxNDEuNjYtOTcuOTl2LTUuNDNjMC01MS4wNC02My40MS05Mi42NC0xNDEuNjQtOTIuNjRtMTM1LjI1IDgyLjM4Yy0zMC43OCA2Ljg0LTUzLjc0IDE2Ljc4LTU5LjUgMTkuMzQtMTMuNDQtMTEuNzItNDQuNDktMzguNzMtNTIuOS00NS4wNC00LjgxLTMuNjItOC4wOS01LjUyLTEwLjk2LTYuMzgtMS4yOS0uMzktMy4wOC0uODMtNS4zOC0uODQtMi4xNCAwLTQuNDQuMzktNi44MyAxLjE1LTUuNDQgMS43Mi0xMC44NSA2LjAyLTE2LjA5IDEwLjE5bC0uMjcuMjFjLTQuODggMy44OC05LjkyIDcuODktMTMuNzQgOC43NC0xLjY3LjM3LTMuMzguNTctNS4wOS41Ny00LjI4IDAtOC4xMi0xLjI0LTkuNTYtMy4wNy0uMjQtLjMtLjA4LS43OS40Ny0xLjVsLjA3LS4xIDExLjgyLTEyLjc0YzkuMjYtOS4yNiAxOC0xOCAzOC4xMy0xOC40Ni4zMyAwIC42Ny0uMDIgMS0uMDIgMTIuNTMgMCAyNS4wNiA1LjYyIDI2LjQ2IDYuMjcgMTEuNzUgNS43MyAyMy44OCA4LjY0IDM2LjA2IDguNjUgMTIuNjcgMCAyNS43Ni0zLjEzIDM5LjUxLTkuNDUgMTQuMzYgMTIuMDggMjMuODggMjYuNjIgMjYuNzggNDIuNDdabS0xMzUuMjMtNzYuOTFjNDEuNTIgMCA3OC42OCAxMS45IDEwMy42NiAzMC42NS0xMi4wOCA1LjIyLTIzLjU4IDcuODctMzQuNjkgNy44Ni0xMS4zNi0uMDEtMjIuNzItMi43NC0zMy43NC04LjEyLS41OC0uMjgtMTQuNDEtNi44LTI4LjgtNi44MS0uMzggMC0uNzYgMC0xLjE0LjAxLTE2LjkxLjQtMjYuNDMgNi40LTMyLjg0IDExLjY2LTYuMjMuMTUtMTEuNiAxLjY2LTE2LjM5IDIuOTktNC4yNyAxLjE4LTcuOTUgMi4yMS0xMS41NSAyLjIxLTEuNDggMC00LjE0LS4xNC00LjM4LS4xNS00LjEyLS4xMi0yNC44NC01LjItNDEuMzgtMTEuNDUgMjQuOTMtMTcuNzIgNjEuMDUtMjguODYgMTAxLjI0LTI4Ljg2Wm0tMTA2LjE0IDMyLjU2YzE3LjI4IDcuMDcgMzguMjQgMTIuNTIgNDQuODYgMTIuOTUgMS44NS4xMiAzLjgyLjMzIDUuNzkuMzMgNC40IDAgOC43OC0xLjIzIDEzLjAzLTIuNDIgMi41MS0uNyA1LjI4LTEuNDcgOC4xOS0yLjAzLS43OC43Ni0xLjU1IDEuNTMtMi4zMyAyLjMyTDIxNSAxNjkuNjVjLS45NC45NS0zIDMuNS0xLjY0IDYuNjQuNTQgMS4yNiAxLjYzIDIuNDggMy4xNiAzLjUgMi44NiAxLjkzIDcuOTkgMy4yMyAxMi43NSAzLjIzIDEuOCAwIDMuNTItLjE4IDUuMDgtLjUzIDUuMDQtMS4xMyAxMC4zMi01LjM0IDE1LjkxLTkuNzggNC40Ni0zLjU0IDEwLjc5LTguMDQgMTUuNjQtOS4zNiAxLjM2LS4zNyAzLjAyLS42IDQuMzYtLjYuNCAwIC43OC4wMiAxLjEzLjA3IDMuMi40MSA2LjMgMS40OSAxMS44MyA1LjY0IDkuODYgNy40MSA1My40OCA0NS41NyA1My45MSA0NS45NS4wMy4wMiAyLjgxIDIuNDMgMi42MiA2LjQxLS4xIDIuMjMtMS4zNCA0LjItMy40OSA1LjU3LTEuODYgMS4xOC0zLjc4IDEuNzgtNS43MiAxLjc4LTIuOTIgMC00LjkyLTEuMzctNS4wNi0xLjQ2LS4xNi0uMTMtMTUuMS0xMy44NC0yMC42MS0xOC40NC0uODgtLjczLTEuNzMtMS4zOC0yLjU4LTEuMzgtLjQ2IDAtLjg3LjE5LTEuMTQuNTQtLjg2IDEuMDcuMSAyLjU0IDEuMjUgMy41MWwxNy40NiAxNy41NXMyLjE4IDIuMDMgMi40MiA0LjczYy4xNCAyLjkxLTEuMjUgNS4zNC00LjE0IDcuMjQtMi4wNiAxLjM2LTQuMTQgMi4wNS02LjE5IDIuMDUtMi42OSAwLTQuNTYtMS4yMi00Ljk4LTEuNTFsLTIuNS0yLjQ3Yy00LjU4LTQuNS05LjMxLTkuMTYtMTIuNzYtMTIuMDUtLjg1LS43LTEuNzQtMS4zNS0yLjYtMS4zNS0uNDMgMC0uOC4xNi0xLjEuNDctLjM5LjQ0LS42NyAxLjIzLjMyIDIuNTMuNC41NC44OC45OC44OC45OGwxMi43NCAxNC4zMWMuMS4xMyAyLjYzIDMuMTIuMjkgNi4xMWwtLjQ1LjU3Yy0uMzkuNDItLjc5LjgxLTEuMTkgMS4xNC0yLjE3IDEuNzgtNS4wNyAxLjk3LTYuMjMgMS45Ny0uNjIgMC0xLjIxLS4wNS0xLjcyLS4xNS0xLjI2LS4yMi0yLjEtLjU4LTIuNTEtMS4wNmwtLjE2LS4xNmMtLjY5LS43Mi03LjExLTcuMjgtMTIuNDMtMTEuNzEtLjctLjU5LTEuNTctMS4zMi0yLjQ4LTEuMzItLjQ1IDAtLjg0LjE3LTEuMTUuNTEtMS4wNSAxLjE1LjUzIDIuODcgMS4yIDMuNWwxMC44NiAxMS45OWMtLjAxLjExLS4xNC4zNS0uNDEuNzMtLjM5LjU0LTEuNzEgMS44Ni01LjY1IDIuMzUtLjQ3LjA2LS45Ni4wOS0xLjQ0LjA5LTQuMDcgMC04LjQtMS45OC0xMC42NC0zLjE2IDEuMDItMi4xNSAxLjU1LTQuNTIgMS41NS02Ljg5IDAtOC45NC03LjI2LTE2LjIyLTE2LjItMTYuMjMtLjE5IDAtLjM5IDAtLjU5LjAxLjI5LTQuMDktLjI4LTExLjgyLTguMjItMTUuMjItMi4yOC0uOTktNC41Ni0xLjQ5LTYuNzgtMS40OS0xLjczIDAtMy40LjMtNC45Ny45LTEuNjQtMy4yLTQuMzgtNS41Mi03Ljk0LTYuNzQtMS45Ny0uNjgtMy45My0xLjAyLTUuODItMS4wMi0zLjMgMC02LjM1Ljk3LTkuMDYgMi45LTIuNi0zLjI0LTYuNTMtNS4xNS0xMC42Ni01LjE1LTMuNjIgMC03LjEgMS40NS05LjY4IDQuMDEtMy4zOC0yLjU4LTE2LjgtMTEuMTEtNTIuNzEtMTkuMjYtMS43Mi0uMzktNS42MS0xLjUtOC4wNi0yLjIyIDMuMzctMTYuMTIgMTMuNjEtMzAuODQgMjguODEtNDIuOTJaTTIyNC4wOSAyMzlsLS4zOS0uMzVoLS4zOWMtLjMyIDAtLjY1LjEzLTEuMS40NC0xLjgzIDEuMjktMy41OCAxLjkxLTUuMzcgMS45MS0uOTggMC0xLjk5LS4yLTMtLjU4LTguMzMtMy4yNC03LjY3LTExLjEtNy4yNi0xMy40Ni4wNi0uNDgtLjA2LS44NS0uMzYtMS4xbC0uNTktLjQ4LS41NS41MmE4LjU3IDguNTcgMCAwIDEtNS45NyAyLjQyYy00Ljc3IDAtOC42NS0zLjg4LTguNjUtOC42NXMzLjg5LTguNjQgOC42Ni04LjYzYzQuMzEgMCA3Ljk4IDMuMjQgOC41MyA3LjU0bC4zIDIuMzIgMS4yOC0xLjk2Yy4xNC0uMjMgMy42NC01LjUxIDEwLjA2LTUuNTEgMS4yMiAwIDIuNDguMiAzLjc1LjU5IDUuMTIgMS41NiA1Ljk5IDYuMiA2LjEyIDguMTQuMDkgMS4xMy44OSAxLjE4IDEuMDUgMS4xOC40NCAwIC43Ny0uMjggMS0uNTJhOC43IDguNyAwIDAgMSA2LjM2LTIuNjljMS41MSAwIDMuMTEuMzYgNC43NyAxLjA4IDguMTQgMy40OSA0LjQ1IDEzLjgzIDQuNCAxMy45NC0uNyAxLjcxLS43MyAyLjQ3LS4wNyAyLjkxbC4zMi4xNWguMjRjLjM2IDAgLjgyLS4xNiAxLjU4LS40MSAxLjExLS4zOCAyLjc4LS45NiA0LjM0LS45NiA2LjEzLjA3IDExLjExIDUuMDYgMTEuMTEgMTEuMTEgMCA2LjEyLTQuOTkgMTEuMDktMTEuMTEgMTEuMDktNS45OSAwLTEwLjg2LTQuNjYtMTEuMDgtMTAuNTktLjAyLS41MS0uMDctMS44Ni0xLjIyLTEuODYtLjQ3IDAtLjg4LjI4LTEuMzQuNzEtMS4zMiAxLjIyLTMgMi40Ni01LjQ0IDIuNDYtMS4xMSAwLTIuMzEtLjI2LTMuNTktLjc4LTYuMzItMi41Ny02LjQxLTYuOTEtNi4xNS04LjY1LjA3LS40Ny4wOS0uOTUtLjIzLTEuMzNabTM5LjUzIDQ4LjIxYy03NS4yMiAwLTEzNi4yLTM5LjAxLTEzNi4yLTg3LjEzIDAtMS45NC4xMy0zLjg1LjMzLTUuNzYuNi4xNCA2LjU3IDEuNTcgNy44MSAxLjg1IDM2LjY5IDguMTUgNDguODEgMTYuNjIgNTAuODYgMTguMjItLjY5IDEuNjYtMS4wNiAzLjQ3LTEuMDYgNS4yNyAwIDcuNTggNi4xNiAxMy43NiAxMy43NCAxMy43Ni44NSAwIDEuNjktLjA4IDIuNTItLjIzIDEuMTQgNS41OCA0Ljc5IDkuODEgMTAuMzcgMTEuOTggMS42My42MyAzLjI4Ljk0IDQuOS45NCAxLjA1IDAgMi4xLS4xMiAzLjEzLS4zOSAxLjAzIDIuNjEgMy4zNSA1Ljg3IDguNTMgNy45OCAxLjgxLjczIDMuNjMgMS4xMSA1LjQgMS4xMSAxLjQ0IDAgMi44NS0uMjYgNC4yLS43NSAyLjQ4IDYuMDUgOC40IDEwLjA2IDE0Ljk4IDEwLjA2IDQuMzcgMCA4LjU2LTEuNzggMTEuNjItNC45MyAyLjYxIDEuNDYgOC4xNCA0LjA5IDEzLjczIDQuMS43MiAwIDEuMzktLjA1IDIuMDgtLjEzIDUuNTQtLjcgOC4xMi0yLjg3IDkuMy00LjU1LjIyLS4yOS40MS0uNjEuNTctLjkzIDEuMzEuMzcgMi43NS42OCA0LjQuNjkgMy4wMiAwIDUuOTMtMS4wMyA4Ljg3LTMuMTcgMi44OS0yLjA4IDQuOTQtNS4wNyA1LjIzLTcuNjEgMC0uMDMgMC0uMDcuMDEtLjExcTEuNDcuMyAyLjk3LjNjMy4xMiAwIDYuMTktLjk3IDkuMTEtMi44OSA1LjY2LTMuNyA2LjYzLTguNTQgNi41NC0xMS43MSAxIC4yMSAyIC4zMSAzLjAxLjMxIDIuOTIgMCA1LjgtLjg4IDguNTMtMi42MyAzLjUtMi4yNCA1LjYyLTUuNjcgNS45NC05LjY2LjIxLTIuNzEtLjQ2LTUuNDUtMS44OS03LjggOS40NS00LjA3IDMxLjA1LTExLjk1IDU2LjQ5LTE3LjY5LjExIDEuNDQuMTcgMi44OS4xNyA0LjM1IDAgNDguMTItNjAuOTcgODcuMTMtMTM2LjE5IDg3LjEzWm02MjcuMjEtMTUxLjIyYy01LjE0LTYuNDUtMTIuOTUtOS42Ny0yMy40My05LjY3cy0xOC4yOCAzLjIyLTIzLjQyIDkuNjdjLTUuMTUgNi40NC03LjcyIDE0LjA2LTcuNzIgMjIuODVzMi41NyAxNi41OCA3LjcyIDIyLjk0YzUuMTQgNi4zNCAxMi45NSA5LjUyIDIzLjQyIDkuNTJzMTguMjgtMy4xOCAyMy40My05LjUyYzUuMTUtNi4zNiA3LjcyLTE0IDcuNzItMjIuOTRzLTIuNTctMTYuNC03LjcyLTIyLjg1bS0xMi43NCAzNi45N2MtMi41IDMuMzEtNi4wNyA0Ljk3LTEwLjc0IDQuOTdzLTguMjUtMS42Ni0xMC43Ni00Ljk3Yy0yLjUyLTMuMzEtMy43Ny04LjAyLTMuNzctMTQuMTNzMS4yNS0xMC44IDMuNzctMTQuMWMyLjUyLTMuMjkgNi4xMS00Ljk0IDEwLjc2LTQuOTRzOC4yNCAxLjY1IDEwLjc0IDQuOTRjMi40OSAzLjMgMy43NCA4IDMuNzQgMTQuMXMtMS4yNSAxMC44Mi0zLjc0IDE0LjEzTTc1OS4zNyAxMzAuNmMtNS4yMS0yLjY0LTExLjE4LTMuOTctMTcuOS0zLjk3LTEwLjMzIDAtMTcuNjIgMi42OS0yMS44NiA4LjA3LTIuNjcgMy40NC00LjE3IDcuODQtNC41MSAxMy4xOWgxNS40M2MuMzgtMi4zNyAxLjEzLTQuMjMgMi4yNy01LjYxIDEuNTktMS44NyA0LjMtMi44IDguMTItMi44IDMuNDEgMCA2IC40NyA3Ljc3IDEuNDMgMS43NS45NSAyLjY0IDIuNjggMi42NCA1LjE4IDAgMi4wNi0xLjE1IDMuNTYtMy40NCA0LjU0LTEuMjguNTYtMy40MSAxLjAzLTYuMzkgMS40bC01LjQ3LjY3Yy02LjIxLjc5LTEwLjkzIDIuMS0xNC4xMiAzLjkzLTUuODQgMy4zNy04Ljc2IDguOC04Ljc2IDE2LjMyIDAgNS43OSAxLjggMTAuMjcgNS40NCAxMy40MyAzLjYyIDMuMTYgOC4yMyA0LjQ4IDEzLjc5IDQuNzQgMzQuODkgMS41NiAzNC41LTE4LjM4IDM0LjgyLTIyLjUzdi0yMi45NmMwLTcuMzYtMi42MS0xMi4zOC03LjgyLTE1LjA0Wm0tOC4xIDM0Ljg0Yy0uMTEgNS4zNC0xLjY0IDkuMDMtNC41OCAxMS4wNXMtNi4xNiAzLjAzLTkuNjQgMy4wM2MtMi4yMSAwLTQuMDgtLjYyLTUuNjItMS44My0xLjU0LTEuMjItMi4zLTMuMTktMi4zLTUuOTIgMC0zLjA2IDEuMjYtNS4zMiAzLjc3LTYuNzggMS40OS0uODYgMy45NC0xLjU5IDcuMzUtMi4xN2wzLjY0LS42OGMxLjgxLS4zNSAzLjI0LS43MiA0LjI4LTEuMTEgMS4wNS0uMzggMi4wNy0uODkgMy4wOS0xLjUzdjUuOTVabS03MS40Ni0yNS4xNGMzLjk5IDAgNi45MiAxLjIzIDguODIgMy43IDEuMjkgMS44MiAyLjEgMy44NyAyLjQyIDYuMTVoMTcuMjFjLS45NC04LjY5LTMuOTgtMTQuNzUtOS4xMS0xOC4xOC01LjE1LTMuNDItMTEuNzQtNS4xNC0xOS44LTUuMTQtOS40OCAwLTE2LjkyIDIuOTEtMjIuMyA4LjcyLTUuMzkgNS44Mi04LjA5IDEzLjk1LTguMDkgMjQuNDFxMCAxMy44OSA3LjMyIDIyLjYyYzQuODggNS44MSAxMi40OSA4LjcyIDIyLjgzIDguNzJzMTguMTctMy40OSAyMy40My0xMC40NmMzLjMtNC4zMiA1LjE1LTguOSA1LjU0LTEzLjc1aC0xNy4xNWMtLjM1IDMuMjEtMS4zNSA1LjgyLTMuMDEgNy44My0xLjY1IDItNC40NCAzLjAxLTguMzkgMy4wMS01LjU1IDAtOS4zNC0yLjUzLTExLjM0LTcuNjEtMS4xLTIuNzEtMS42Ni02LjI5LTEuNjYtMTAuNzZzLjU2LTguNDMgMS42Ni0xMS4yN2MyLjA5LTUuMzIgNS45Ny03Ljk5IDExLjYzLTcuOTlabS0zNS40Ny0xMy40N2MtMzUuMzYgMC0zMy4yNyAzMS4zLTMzLjI3IDMxLjN2MzEuOGgxNi4wNHYtMjkuODJjMC00Ljg5LjYyLTguNSAxLjg0LTEwLjg2IDIuMi00LjE3IDYuNTEtNi4yNyAxMi45Mi02LjI3LjQ4IDAgMS4xMi4wMyAxLjkuMDYuNzguMDQgMS42Ny4xMSAyLjY5LjIzdi0xNi4zMmMtLjcxLS4wNS0xLjE4LS4wNy0xLjM4LS4wOS0uMjEtLjAyLS40Ni0uMDMtLjc2LS4wM1ptLTQ2LjEzIDExLjg2Yy0yLjc3LTQuMTEtNi4yOS03LjExLTEwLjU0LTkuMDItNC4yNS0xLjg5LTkuMDItMi44NC0xNC4zMi0yLjg0LTguOTQgMC0xNi4yIDIuODItMjEuOCA4LjQ0LTUuNiA1LjY0LTguNCAxMy43My04LjQgMjQuMjkgMCAxMS4yNyAzLjEgMTkuNDEgOS4zMSAyNC40IDYuMTkgNSAxMy4zNiA3LjUxIDIxLjQ2IDcuNTEgOS44MyAwIDE3LjQ3LTIuOTcgMjIuOTMtOC45IDIuOTUtMy4xMSA0Ljc5LTYuMiA1LjU3LTkuMjVINTg1LjRjLS42Ny45Ni0xLjM5IDEuNzktMi4xOSAyLjQzLTIuMjcgMS44Ni01LjM0IDIuNDMtOC45NyAyLjQzLTMuNDMgMC02LjExLS41Mi04LjU0LTIuMDUtNC0yLjQ2LTYuMjYtNi42Mi02LjUtMTIuNzRoNDQuNGMuMDYtNS4yNy0uMTEtOS4zLS41My0xMi4xLS43My00Ljc3LTIuMzYtOC45OC00Ljg1LTEyLjZabS0zOC42MiAxNC4xOGMuNTctMy45NyAyLTcuMTEgNC4yNC05LjQzIDIuMjYtMi4zMiA1LjQyLTMuNDggOS41Mi0zLjQ4IDMuNzYgMCA2LjkxIDEuMDkgOS40NiAzLjI5IDIuNTMgMi4xOSAzLjk1IDUuNCA0LjI0IDkuNjJINTU5LjZabS00OC4zMi0yNi4yNWMtNy40NSAwLTEzLjg5IDMuMjYtMTguMjEgOC40OS00LjExLTUuMjMtMTAuNDQtOC40OS0xOC4yMy04LjQ5LTE1LjY3IDAtMjUuNzggMTEuNTEtMjUuNzggMjYuNzV2MzYuNTVoMTQuNjZ2LTM2LjljMC02Ljc0IDQuNTUtMTEuMzkgMTEuMTEtMTEuMzkgOS42NiAwIDEwLjY3IDguMDIgMTAuNjcgMTEuMzl2MzYuOWgxNC42NnYtMzYuOWMwLTYuNzQgNC42Ny0xMS4zOSAxMS4xMS0xMS4zOSA5LjY3IDAgMTAuNzggOC4wMiAxMC43OCAxMS4zOXYzNi45aDE0LjY1di0zNi41NWMwLTE1LjcxLTkuNDMtMjYuNzUtMjUuNDQtMjYuNzVabTMwNC4wNi03LjgxLS4wMiAxNy4xOWMtMS43OS0yLjg4LTQuMTEtNS4xMi02Ljk4LTYuNzRxLTQuMjktMi40My05Ljg0LTIuNDNjLTguMDIgMC0xNC40MSAyLjk5LTE5LjIgOC45NC00LjggNS45Ny03LjE5IDE0LjU3LTcuMTkgMjQuOTcgMCA5LjAzIDIuNDMgMTYuNDIgNy4zIDIyLjE4IDQuODcgNS43NSAxNC40IDguMjggMjIuODcgOC4yOCAyOS41NCAwIDI5LjItMjUuMzMgMjkuMi0yNS4zM3YtNTguM3MtMTYuMTQtMS43My0xNi4xNCAxMS4yNlptLTMuMDkgNTQuMjljLTIuMzQgMy4zNi01Ljc4IDUuMDMtMTAuMjkgNS4wM3MtNy44OC0xLjY5LTEwLjA5LTUuMDZjLTIuMjItMy4zOC0zLjMyLTguMjktMy4zMi0xMy45MiAwLTUuMjIgMS4wOC05LjU5IDMuMjYtMTMuMTFzNS42LTUuMjkgMTAuMjYtNS4yOWMzLjA2IDAgNS43NC45NyA4LjA2IDIuOSAzLjc2IDMuMjEgNS42NSA4Ljk3IDUuNjUgMTYuNDIgMCA1LjMyLTEuMTggOS42Ny0zLjUzIDEzLjAzbS0zMjkuMjggNDEuMzVjLTEzLjIxLS42Mi0xOS44OSAyLjUzLTI0LjI0IDUuODUtNi4wMSA0LjU4LTkuNjcgMTEuMzctOS42NyAyMi4yMXY1NS43NGg3Ljc3YzIuMDkgMCA0LjE2LS43MiA1LjY5LTIuMTMgMS43Mi0xLjU4IDIuNTctMy41MSAyLjU3LTUuNzh2LTIwLjgzYzEuODkgMy4yNiA0LjM5IDUuNjYgNy41NCA3LjIyIDIuOTggMS4zOSA2LjQ0IDIuMDkgMTAuMzcgMi4wOSA3LjM5IDAgMTMuNDUtMi45NCAxOC4xNi04Ljg0IDQuNzEtNi4wNiA3LjA3LTEzLjk2IDcuMDctMjMuNzNzLTIuMjMtMTYuNzMtNy41OC0yMy4yNWMtNC4zMi01LjI2LTEwLjg5LTguMjMtMTcuNy04LjU0Wm01LjQ3IDQ1Ljc1Yy0yLjM2IDMuMjctNS41OCA0Ljg5LTkuNjcgNC44OS00LjQgMC03Ljc5LTEuNjItMTAuMTQtNC44OS0yLjM2LTIuOTUtMy41NC03LjM1LTMuNTQtMTMuMjYgMC02LjM1IDEuMS0xMS4wMSAzLjI5LTEzLjk2IDIuMzctMy4yNSA1LjY3LTQuODkgOS45MS00Ljg5czcuNzggMS42NCAxMC4xNCA0Ljg5YzIuMzcgMy4yNiAzLjU0IDcuOTEgMy41NCAxMy45NiAwIDUuNi0xLjE4IDEwLjAxLTMuNTQgMTMuMjZabTEzMi4zNC00MGMtNS40NS00LjEzLTExLjAyLTYuMjktMjAuNjEtNi4wNC05LjcyLjI2LTE2LjggMi45OC0yMS4yIDguOTUtNC40IDUuOTYtNi41OSAxMy43Ni02LjU5IDIzLjM2IDAgOC4yMSAxLjY2IDE0Ljg0IDQuOTcgMTkuOSAzLjMyIDUuMDMgNy4zIDguNDggMTEuOTQgMTAuMzMgNC42MiAxLjg3IDkuMjkgMi4yNSAxNCAxLjE4IDQuNzEtMS4wOSA4LjQ2LTMuNzkgMTEuMjMtOC4xM3YzLjk0Yy0uMzIgNC45Ny0xLjUxIDguNjgtMy41OCAxMS4xNy0yLjEgMi40Ny00LjQxIDMuOTgtNi45NiA0LjUzLTIuNTMuNTMtNS4wOS4yNC03LjYzLS45My0yLjU2LTEuMTYtNC40NC0yLjgzLTUuNjgtNC45OWgtMTYuOTFjNC4zOCAxMy4xNiAxMi4yNCAxOC45NyAyNi40IDIwIDIyLjg1IDEuNjUgMzAuMTMtMTcuNyAzMC4xLTI4LjEzdi0zMi43OWMwLTEwLjg0LTMuNTMtMTcuNzktOS41LTIyLjMyWm0tNi43MiAzMi4yMWMtLjYyIDMuNjMtMS42MiA2LjMyLTMuMDEgOC4wMS0yLjkzIDQuMDMtNy40OSA1LjQ1LTEzLjY2IDQuMzFxLTkuMjctMS43NTUtOS4yNy0xNy43OWMwLTQuOTcuOTItOS4zOCAyLjc5LTEzLjI2IDEuODYtMy44NiA1LjQtNS44MSAxMC42NS01LjgxIDMuODYgMCA2LjggMS40IDguOCA0LjE4IDIuMDEgMi43OSAzLjI5IDUuOTYgMy44MyA5LjU0LjU0IDMuNTYuNDkgNy4xNy0uMTIgMTAuODFabS01NS40LTMzLjg0Yy01LjIyLTIuNjMtMTEuMTktMy45Ny0xNy45LTMuOTctMTAuMzMgMC0xNy42MSAyLjY5LTIxLjg1IDguMDctMi42NiAzLjQ0LTQuMTcgNy44My00LjUxIDEzLjE4aDE1LjQ0Yy4zOC0yLjM2IDEuMTMtNC4yMyAyLjI3LTUuNjEgMS41OS0xLjg3IDQuMy0yLjgxIDguMTItMi44MSAzLjQzIDAgNi4wMS40NyA3Ljc3IDEuNDMgMS43NS45NSAyLjY0IDIuNjggMi42NCA1LjE5IDAgMi4wNi0xLjE1IDMuNTctMy40NCA0LjU0LTEuMjguNTYtMy40MSAxLjAyLTYuMzkgMS40bC01LjQ2LjY2Yy02LjIxLjc5LTEwLjk0IDIuMS0xNC4xMiAzLjkzLTUuODUgMy4zNy04Ljc2IDguOC04Ljc2IDE2LjMxIDAgNS43OSAxLjggMTAuMjcgNS40NCAxMy40MyAzLjYyIDMuMTcgOC4yMyA0LjQ5IDEzLjggNC43NSAzNC44NyAxLjU2IDM0LjQ4LTE4LjM5IDM0LjgtMjIuNTN2LTIyLjk2YzAtNy4zNi0yLjYtMTIuMzctNy44MS0xNS4wM1ptLTguMTEgMzQuODNjLS4xIDUuMzUtMS42MyA5LjAzLTQuNTcgMTEuMDVzLTYuMTYgMy4wMy05LjY0IDMuMDNjLTIuMjEgMC00LjA4LS42Mi01LjYyLTEuODNzLTIuMzEtMy4xOS0yLjMxLTUuOTJxMC00LjU5IDMuNzgtNi43OGMxLjUtLjg2IDMuOTQtMS41OSA3LjM0LTIuMTdsMy42NS0uNjhjMS44Mi0uMzUgMy4yNC0uNzEgNC4yNy0xLjEgMS4wNi0uMzggMi4wOC0uODkgMy4xLTEuNTR2NS45NVptMTQwLjQtMjkuNzZjLTUuMTUtNi40NS0xMi45Ni05LjY3LTIzLjQzLTkuNjdzLTE4LjI3IDMuMjItMjMuNDEgOS42N2MtNS4xNSA2LjQ0LTcuNzIgMTQuMDUtNy43MiAyMi44M3MyLjU3IDE2LjU4IDcuNzIgMjIuOTNjNS4xNCA2LjMzIDEyLjk1IDkuNTEgMjMuNDEgOS41MXMxOC4yOC0zLjE4IDIzLjQzLTkuNTFjNS4xNC02LjM2IDcuNy0xNCA3LjctMjIuOTNzLTIuNTctMTYuMzktNy43LTIyLjgzbS0xMi43NSAzNi45NWMtMi40OSAzLjMxLTYuMDYgNC45OC0xMC43MiA0Ljk4cy04LjI1LTEuNjYtMTAuNzYtNC45OGMtMi41My0zLjMtMy43OC04LjAxLTMuNzgtMTQuMTFzMS4yNS0xMC44IDMuNzgtMTQuMDljMi41MS0zLjMgNi4xLTQuOTQgMTAuNzYtNC45NHM4LjIzIDEuNjUgMTAuNzIgNC45NGMyLjUgMy4yOSAzLjc0IDcuOTkgMy43NCAxNC4wOXMtMS4yNSAxMC44MS0zLjc0IDE0LjExIiBmaWxsPSIjMjYzMjg3IiAvPjwvc3ZnPg==","whatsapp":"data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAzNjAgMzYyIiBmaWxsPSJub25lIj4KPHBhdGggZmlsbC1ydWxlPSJldmVub2RkIiBjbGlwLXJ1bGU9ImV2ZW5vZGQiIGQ9Ik0zMDcuNTQ2IDUyLjU2NTVDMjczLjcwOSAxOC42ODUgMjI4LjcwNiAwLjAxNzE4OTUgMTgwLjc1NiAwQzgxLjk1MSAwIDEuNTM4NDYgODAuNDA0IDEuNTA0MDggMTc5LjIzNUMxLjQ4Njg5IDIxMC44MjkgOS43NDY0NiAyNDEuNjY3IDI1LjQzMTkgMjY4Ljg0NEwwIDM2MS43MzZMOTUuMDIzNiAzMzYuODExQzEyMS4yMDMgMzUxLjA5NiAxNTAuNjgzIDM1OC42MTYgMTgwLjY3OSAzNTguNjI1SDE4MC43NTZDMjc5LjU0NCAzNTguNjI1IDM1OS45NjYgMjc4LjIxMiAzNjAgMTc5LjM4MUMzNjAuMDE3IDEzMS40ODMgMzQxLjM5MiA4Ni40NTQ3IDMwNy41NDYgNTIuNTc0MVY1Mi41NjU1Wk0xODAuNzU2IDMyOC4zNTRIMTgwLjY5NkMxNTMuOTY2IDMyOC4zNDYgMTI3Ljc0NCAzMjEuMTYgMTA0Ljg2NSAzMDcuNTg5TDk5LjQyNDIgMzA0LjM1OEw0My4wMzQgMzE5LjE0OUw1OC4wODM0IDI2NC4xNjhMNTQuNTQyMyAyNTguNTNDMzkuNjMwNCAyMzQuODA5IDMxLjc0OSAyMDcuMzkxIDMxLjc2NjIgMTc5LjI0NEMzMS44MDA2IDk3LjEwMzYgOTguNjMzNCAzMC4yNzA3IDE4MC44MTcgMzAuMjcwN0MyMjAuNjEgMzAuMjg3OSAyNTguMDE1IDQ1LjgwMTUgMjg2LjE0NSA3My45NjY1QzMxNC4yNzYgMTAyLjEyMyAzMjkuNzU1IDEzOS41NjIgMzI5LjczOCAxNzkuMzY0QzMyOS43MDMgMjYxLjUxMyAyNjIuODcxIDMyOC4zNDYgMTgwLjc1NiAzMjguMzQ2VjMyOC4zNTRaTTI2Mi40NzUgMjE2Ljc3N0MyNTcuOTk3IDIxNC41MzQgMjM1Ljk3OCAyMDMuNzA0IDIzMS44NjkgMjAyLjIwOUMyMjcuNzYxIDIwMC43MTMgMjI0Ljc3OSAxOTkuOTY2IDIyMS43OTYgMjA0LjQ1MkMyMTguODE0IDIwOC45MzkgMjEwLjIyOCAyMTkuMDI5IDIwNy42MTUgMjIyLjAxMUMyMDUuMDAyIDIyNS4wMDIgMjAyLjM4OSAyMjUuMzcyIDE5Ny45MTEgMjIzLjEyOEMxOTMuNDM0IDIyMC44ODUgMTc5LjAwMyAyMTYuMTU4IDE2MS44OTEgMjAwLjkwMkMxNDguNTc4IDE4OS4wMjQgMTM5LjU4NyAxNzQuMzYyIDEzNi45NzUgMTY5Ljg3NUMxMzQuMzYyIDE2NS4zODkgMTM2LjcgMTYyLjk2NSAxMzguOTM0IDE2MC43MzlDMTQwLjk0NSAxNTguNzI4IDE0My40MTIgMTU1LjUwNSAxNDUuNjU1IDE1Mi44OTJDMTQ3Ljg5OSAxNTAuMjc5IDE0OC42MzggMTQ4LjQwNiAxNTAuMTMzIDE0NS40MjNDMTUxLjYyOSAxNDIuNDMyIDE1MC44ODEgMTM5LjgyIDE0OS43NjQgMTM3LjU3NkMxNDguNjQ2IDEzNS4zMzMgMTM5LjY5MSAxMTMuMjg3IDEzNS45NTIgMTA0LjMyM0MxMzIuMzE2IDk1LjU5MDkgMTI4LjYyMSA5Ni43NzcgMTI1Ljg3OSA5Ni42MzA5QzEyMy4yNjYgOTYuNTAxOSAxMjAuMjg0IDk2LjQ3NjIgMTE3LjI5MyA5Ni40NzYyQzExNC4zMDIgOTYuNDc2MiAxMDkuNDU0IDk3LjU5MzUgMTA1LjM0NiAxMDIuMDhDMTAxLjIzOCAxMDYuNTY2IDg5LjY2OTEgMTE3LjQwNCA4OS42NjkxIDEzOS40NDFDODkuNjY5MSAxNjEuNDc4IDEwNS43MTYgMTgyLjc4NSAxMDcuOTU5IDE4NS43NzZDMTEwLjIwMiAxODguNzY3IDEzOS41NDQgMjM0LjAwMSAxODQuNDY5IDI1My40MDhDMTk1LjE1MyAyNTguMDIzIDIwMy40OTggMjYwLjc4MiAyMTAuMDA0IDI2Mi44NDVDMjIwLjczMSAyNjYuMjU3IDIzMC40OTQgMjY1Ljc3NiAyMzguMjEyIDI2NC42MjRDMjQ2LjgxNiAyNjMuMzM1IDI2NC43MSAyNTMuNzg2IDI2OC40NCAyNDMuMzI2QzI3Mi4xNyAyMzIuODY2IDI3Mi4xNyAyMjMuODkzIDI3MS4wNTMgMjIyLjAyOEMyNjkuOTM2IDIyMC4xNjMgMjY2Ljk0NSAyMTkuMDM3IDI2Mi40NjcgMjE2Ljc5NEwyNjIuNDc1IDIxNi43NzdaIiBmaWxsPSIjMjVEMzY2IiAvPgo8L3N2Zz4="};
let portalState=null;
const portalSlug=a=>String(a.name||'academia').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,45)+'-'+String(a.id).slice(0,8);
const portalPath=slug=>'/a/'+encodeURIComponent(slug);
async function loadPortal(){const current=academy;const result=await api('portal/manage',{academy_id:current,action:'list'});if(academy===current&&morePage==='portal'){portalState={...result,academy:current};render()}}
function branchRow(v={}){
 const fields=[['name','Nombre de la sede',100],['city','Ciudad o comuna',100],['address','Dirección',200],['schedule','Horarios (opcional)',160]];
 return '<fieldset class="location-row" style="min-width:0;border:0;padding:12px 0">'+fields.map(([key,title,max])=>'<label>'+title+'<input data-branch-field="'+key+'" maxlength="'+max+'" '+(key==='schedule'?'':'required minlength="'+(key==='city'?1:2)+'"')+' value="'+esc(v[key]||'')+'"></label>').join('')+'<button type="button" class="secondary" data-drop-branch>Quitar sede</button></fieldset>'
}
function coverImage(src){
 return logoSrc(src)?'<img loading="lazy" alt="Foto de la academia" style="width:100%;max-height:240px;object-fit:cover;border-radius:16px" src="'+esc(src)+'">':''
}
function branchFields(p){
 return '<details style="grid-column:1/-1"><summary style="padding:14px 0;cursor:pointer">Sedes, foto y promoción</summary><div data-locations>'+(p.locations||[]).map(branchRow).join('')+'</div><button type="button" class="secondary" data-add-branch>+ Agregar sede</button><p>Los horarios de cada sede son informativos. Las reservas usan la agenda de la academia.</p><label>Foto pública<input type="file" data-cover accept="image/png,image/jpeg,image/webp"></label><input type="hidden" name="cover" value="'+esc(logoSrc(p.cover))+'"><div data-preview>'+coverImage(p.cover)+'</div><button class="secondary" type="button" data-clear-cover>Quitar foto</button><span role="status" data-cover-status></span>'+editInput('Promoción (opcional)','promotion',p.promotion||'','text','maxlength="140"')+editInput('Mostrar hasta','promotion_until',p.promotion_until||'','date','')+'</details>'
}
document.addEventListener('click',e=>{
 const btn=e.target.closest?.('[data-add-branch],[data-drop-branch],[data-clear-cover]');
 if(!btn)return;
 const f=btn.form,list=f.querySelector('[data-locations]');
 if(btn.hasAttribute('data-drop-branch'))btn.closest('.location-row').remove();
 else if(btn.hasAttribute('data-clear-cover')){
 if(f.dataset.coverBusy)return;
 f.elements.cover.value=f.querySelector('[data-cover]').value=f.querySelector('[data-preview]').innerHTML=f.querySelector('[data-cover-status]').textContent='';
 }else if(list.children.length<10){
 list.insertAdjacentHTML('beforeend',branchRow());list.lastElementChild.querySelector('input').focus();
 }else f.querySelector('[data-cover-status]').textContent='Puedes publicar hasta 10 sedes adicionales.';
});
document.addEventListener('change',async e=>{
 const input=e.target;if(!input.matches?.('[data-cover]')||!input.files?.length)return;
 const f=input.form,status=f.querySelector('[data-cover-status]');
 input.disabled=true;f.dataset.coverBusy='1';status.textContent='Preparando foto…';
 try{
 const src=await normalizeLogo(input.files[0]);f.elements.cover.value=src;f.querySelector('[data-preview]').innerHTML=coverImage(src);status.textContent='Foto lista para guardar.';
 }catch(err){status.textContent=err.message}
 finally{input.value='';input.disabled=false;delete f.dataset.coverBusy}
});
function branchSummary(a,compact=false){
 const locations=a.locations||[],promo=a.promotion?'<p><strong>Promoción · '+esc(a.promotion)+'</strong></p>':'';
 if(compact)return promo+(locations.length?'<p>Otras sedes · '+esc([...new Set(locations.map(l=>l.city))].join(', '))+'</p>':'');
 return coverImage(a.cover)+promo+(locations.length?'<h2>Otras sedes</h2>'+locations.map(l=>'<section><strong>'+esc(l.name)+' · '+esc(l.city)+'</strong>'+addressLink({...l,country:a.country})+'<p>'+esc(l.schedule||'')+'</p></section>').join(''):'')
}
function portalManagerView(a){
 if(!isManager())return uiEmpty('Solo administradores pueden gestionar la página.');
 if(portalState?.academy!==a.id)return '<p class="muted">Cargando página de alumnos…</p><button class="secondary" data-ui="portal-reload">Actualizar</button>';
 const p=portalState.profile||{},slug=p.slug||portalSlug(a),requests=portalState.requests||[];
 const settings=form('portal/manage','<input type="hidden" name="action" value="save">'+editInput('Enlace de la academia','slug',slug,'text','required minlength="3" maxlength="60" pattern="[a-z0-9][a-z0-9-]{2,59}"')+'<label>Descripción<textarea name="description" maxlength="1000" rows="4">'+esc(p.description||'')+'</textarea></label>'+editInput('Dirección pública (opcional)','address',p.address||'','text','maxlength="200"')+editInput('WhatsApp público con código de país (opcional)','whatsapp',p.whatsapp||'','tel','maxlength="24" placeholder="+56 9 1234 5678"')+branchFields(p)+editInput('Contacto público (opcional)','contact',p.contact||'','text','maxlength="254"')+'<label class="portal-check"><input type="checkbox" name="show_prices" '+(p.show_prices?'checked':'')+'> Mostrar precios de planes</label><label class="portal-check"><input type="checkbox" name="published" '+(p.published?'checked':'')+'> Publicar mi página y horarios</label>','Guardar cambios');
 return '<div class="portal-admin">'+(p.published?'<a class="portal-share" href="'+portalPath(slug)+'" target="_blank" rel="noopener">Abrir mi página pública '+navIcon('M7 17 17 7 M7 7h10v10')+'</a>':'<p class="muted">Tu página es privada hasta que decidas publicarla.</p>')+'<section class="ui-form">'+settings+'</section><h2 class="ui-section-title">Solicitudes de clase ('+requests.length+')</h2>'+ (requests.length?requests.map(r=>'<article class="portal-request"><strong>'+esc(r.name)+'</strong><small>'+esc(r.email)+(r.phone?' · '+esc(r.phone):'')+'</small><p>'+esc(r.class_name)+' · '+esc(fmtDay(uiDay(r.starts_at),{weekday:'short',day:'numeric',month:'short'}))+' · '+esc(localTime(r.starts_at))+'</p><div class="portal-request-actions"><button type="button" class="secondary" data-ui="portal-reject" data-id="'+esc(r.id)+'">Rechazar</button><button type="button" class="ui-primary" data-ui="portal-accept" data-id="'+esc(r.id)+'">Confirmar</button></div></article>').join(''):uiEmpty('Sin solicitudes pendientes'))+'</div>';
}
function portalPage(v,slug){
 const classes=v.classes||[],plans=v.plans||[],available=classes.filter(x=>Number(x.available)>0);
 const options=available.map(c=>'<option value="'+esc(c.id)+'">'+esc(fmtDay(uiDay(c.starts_at),{weekday:'short',day:'numeric',month:'short'})+' · '+localTime(c.starts_at)+' · '+c.name)+'</option>').join('');
 return '<div class="public-portal"><section class="portal-hero">'+(logoSrc(v.logo_data)?'<img src="'+esc(v.logo_data)+'" alt="">':'<span class="portal-mark"><img src="'+moreLogos.membership+'" alt=""></span>')+'<h1>'+esc(v.name)+'</h1><p>'+esc((v.disciplines||[]).join(' · '))+'</p><small>'+esc([v.city,v.country].filter(Boolean).join(', '))+'</small>'+(available.length?'<a class="portal-cta" href="#reservar">Solicitar una clase</a>':'')+'</section>'+
 ratingInfo(v)+branchSummary(v)+contactLinks(v,slug)+askEntry()+'<div class="detail-inline"><a href="/alumno">Ya soy alumno</a><a href="/descubrir">Explorar academias</a></div>'+
 (v.description?'<section><h2>Sobre la academia</h2><p>'+esc(v.description)+'</p></section>':'')+
 '<section><h2>Próximas clases</h2>'+ (classes.length?'<div class="portal-class-list">'+classes.map(c=>'<div class="portal-class"><span class="portal-date"><strong>'+Number(uiDay(c.starts_at).slice(-2))+'</strong><small>'+esc(fmtDay(uiDay(c.starts_at),{month:'short'}))+'</small></span><span><strong>'+esc(c.name)+'</strong><small>'+esc(fmtDay(uiDay(c.starts_at),{weekday:'long'})+' · '+localTime(c.starts_at))+'</small></span><small>'+ (Number(c.available)>0?esc(c.available+' cupos'):'Sin cupos')+'</small></div>').join('')+'</div>':'<p class="muted">No hay clases próximas publicadas.</p>')+'</section>'+
 (plans.length?'<section><h2>Planes</h2><div class="portal-class-list">'+plans.map(p=>'<div class="portal-class"><strong>'+esc(p.name)+'</strong><span>'+clp(p.price)+' / mes</span></div>').join('')+'</div></section>':'')+
 (available.length?'<section id="reservar"><h2>Solicitar una clase</h2><p>La academia confirmará tu solicitud. No se realizará ningún cobro.</p>'+form('portal/public','<input type="hidden" name="slug" value="'+esc(slug)+'"><label>Clase<select name="class_id" required><option value="">Selecciona un horario</option>'+options+'</select></label>'+editInput('Nombre y apellido','name','','text','required minlength="2" maxlength="120" autocomplete="name"')+editInput('Correo electrónico','email','','email','required maxlength="254" autocomplete="email"')+editInput('Teléfono (opcional)','phone','','tel','maxlength="30" autocomplete="tel"')+'<label class="portal-check"><input type="checkbox" name="consent" required> Acepto compartir mis datos con la academia para gestionar esta solicitud.</label>','Enviar solicitud')+'</section>':'')+
 (v.address||v.contact?'<section><h2>Información de contacto</h2>'+addressLink(v)+(v.contact?'<p>'+esc(v.contact)+'</p>':'')+'</section>':'')+'</div>';
}
async function publicPortal(slug){
 document.body.classList.remove('signed-in','auth-page');document.body.classList.add('portal-page');$('#account').innerHTML='';
 try{const v=await api('portal/public?slug='+encodeURIComponent(slug),undefined,false);publicAssistantData=v;app.innerHTML=portalPage(v,slug);if(location.hash==='#reservar')$('#reservar')?.scrollIntoView()}catch(e){app.innerHTML='<div class="public-portal"><h1>Página no disponible</h1><p>'+esc(e.message)+'</p><a href="/">Ir a SIJAK</a></div>'}
}
function waLink(number,name){
 const n=String(number||'');
 if(!/^[1-9][0-9]{7,14}$/.test(n))return '';
 return '<a class="community-link" target="_blank" rel="noopener noreferrer" href="https://wa.me/'+n+'?text='+encodeURIComponent('Hola, vi '+name+' en SIJAK. Me gustaría saber cómo tomar una clase de prueba.')+'">WhatsApp ↗</a>'
}
function contactLinks(a,slug){
 return '<div class="community-actions"><a class="community-link" href="/alumno?chat='+encodeURIComponent(slug)+'">Hablar con la academia</a>'+waLink(a.whatsapp,a.name)+'</div>'
}
const ratingInfo=a=>a.votes?'<span class="community-rating">★ '+esc(a.rating)+' de 5 · '+Number(a.votes)+' '+(a.votes===1?'valoración':'valoraciones')+'</span>':'';
function academyResult(a){
 const path='/a/'+encodeURIComponent(a.slug);
 return '<article class="directory-result"><div class="directory-location">'+esc([a.city,a.country].filter(Boolean).join(', '))+'</div><h2><a href="'+path+'">'+esc(a.name)+' <span aria-hidden="true">↗</span></a></h2><p>'+esc((a.disciplines||[]).join(' · '))+'</p>'+ratingInfo(a)+branchSummary(a,true)+(a.description?'<p class="muted">'+esc(a.description)+'</p>':'')+addressLink(a)+(a.price!=null?'<strong>Desde '+clp(a.price)+' al mes</strong>':'')+(a.next?'<div>Próximo cupo · '+esc(date(a.next))+'</div>':'')+'<a class="portal-cta" href="'+path+(a.next?'#reservar':'')+'">'+(a.next?'Elegir una clase':'Ver academia')+'</a>'+contactLinks(a,a.slug)+'</article>'
}
async function discovery(){
 document.body.classList.remove('signed-in','auth-page');document.body.classList.add('portal-page');$('#account').innerHTML='<a href="/alumno">Mi portal</a>';
 app.innerHTML='<div class="public-portal directory"><h1>Encuentra tu academia</h1><form id="discover-search"><label>Ciudad o comuna<input type="search" name="city" list="places" autocomplete="address-level2" placeholder="Ej. Coquimbo" maxlength="80"></label><datalist id="places"></datalist><label>Disciplina<select name="sport"><option value="">Todas las disciplinas</option></select></label><label>Academia<input type="search" name="q" placeholder="Nombre (opcional)" maxlength="80"></label><div class="community-actions"><button class="portal-cta">Buscar</button><button type="reset" class="community-link">Limpiar</button></div></form><section id="discover-results" aria-live="polite"></section><a href="/">Acceso de instructores</a></div>';
 const f=$('#discover-search'),results=$('#discover-results'),init=new URLSearchParams(location.search);
 let seq=0,timer,first=true;
 for(const k of ['city','q'])f.elements[k].value=init.get(k)||'';
 async function update(page=0){
  clearTimeout(timer);const id=++seq,params=new URLSearchParams(new FormData(f));if(first&&init.get('sport'))params.set('sport',init.get('sport'));if(page)params.set('page',page);
  results.textContent='Buscando…';
  try{
   const v=await api('directory?'+params,undefined,false);if(id!==seq)return;
   first=false;history.replaceState(null,'','/descubrir?'+params);
   $('#places').innerHTML=(v.cities||[]).map(c=>'<option value="'+esc(c)+'"></option>').join('');
   f.elements.sport.innerHTML='<option value="">Todas las disciplinas</option>'+(v.sports||[]).map(d=>'<option '+(params.get('sport')===d?'selected':'')+'>'+esc(d)+'</option>').join('');
   results.innerHTML=(v.items.slice(0,12).map(academyResult).join('')||'<p>No encontramos academias. Prueba otra ciudad o elimina un filtro.</p>')+'<div class="community-actions">'+(page?'<button class="community-link" data-page-back>Anterior</button>':'')+(v.items.length>12?'<button class="community-link" data-page-next>Siguiente</button>':'')+'</div>';
   for(const b of results.querySelectorAll('button'))b.onclick=()=>{update(page+(b.hasAttribute('data-page-next')?1:-1));results.scrollIntoView()};
  }catch(e){if(id===seq)results.textContent='No se pudo cargar el directorio. Vuelve a buscar.'}
 }
 f.onsubmit=e=>{e.preventDefault();update()};f.onreset=()=>setTimeout(()=>update(),0);
 f.oninput=()=>{clearTimeout(timer);seq++;timer=setTimeout(()=>update(),350)};
 await update(Math.min(1000,Math.max(0,parseInt(init.get('page'),10)||0)))
}
const leadSteps={new:'Interesado',contacted:'Contactado',trial:'Prueba reservada',attended:'Asistió',joined:'Inscrito',closed:'Cerrado'};
const stepOptions=stage=>Object.entries(leadSteps).map(([k,v])=>'<option value="'+k+'" '+(k===stage?'selected':'')+'>'+v+'</option>').join('');
function transferReview(raw,d){
 const lines=raw.trim().split(/\r?\n/);
 if(lines.length>200||raw.length>40000)throw Error('Revisa hasta 200 movimientos a la vez.');
 const norm=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
 const names=new Map(d.crm_students.map(s=>[s.id,s.name])),byAmount=new Map(),seen=new Map(),claims=new Map();
 for(const x of d.dues||[]){
 if(x.status!=='pending'||!names.has(x.student_id))continue;
 const amount=Number(x.amount);if(!byAmount.has(amount))byAmount.set(amount,[]);byAmount.get(amount).push(x)
 }
 const rows=lines.map(line=>{
 const cells=line.split(/[;\t]/).map(x=>x.trim()),[name,value,ref]=cells;
 if(cells.length!==3||!norm(name)||!ref||!/^\$?\s*(?:\d{1,9}|\d{1,3}(?:\.\d{3}){1,2})$/.test(value))return {name,error:'Formato inválido'};
 const amount=Number(value.replace(/\D/g,'')),key=ref.toLowerCase();
 seen.set(key,(seen.get(key)||0)+1);
 const matches=(byAmount.get(amount)||[]).filter(x=>norm(names.get(x.student_id))===norm(name));
 const id=matches.length===1?matches[0].id:null;
 if(id)claims.set(id,(claims.get(id)||0)+1);
 return {name,amount,key,id,ref,error:matches.length>1?'Varias cuotas posibles':!matches.length?'Sin coincidencia exacta':''}
 });
 for(const row of rows)if(seen.get(row.key)>1||claims.get(row.id)>1){row.error='Referencia o cuota repetida';row.id=null}
 return rows
}
function legacyReviewTransfers(){
 const d=dash,aid=academy,el=communityDialog('Revisar transferencias'),p=el.querySelector('.community-content');
 p.innerHTML='<p>Copia desde Excel tres columnas sin encabezados. Usa el nombre del alumno, el monto y la referencia del banco.</p><textarea rows="5" maxlength="40000" aria-label="Movimientos" placeholder="Ana Pérez;30000;TR123"></textarea><button class="submit">Buscar coincidencias</button><p>Comparación local. Verifica el abono en tu banco y revisa el historial antes de confirmar. Se bloquean referencias repetidas de esta importación y de otras ya confirmadas aquí.</p><div data-rows></div>';
 const box=p.querySelector('textarea'),out=p.querySelector('[data-rows]'),go=p.querySelector('button');
 box.oninput=()=>out.replaceChildren();
 go.onclick=()=>{
 try{
 if(dash!==d||academy!==aid||!isManager())return el.close();
 const rows=transferReview(box.value,d);
 out.innerHTML='<form>'+rows.map(row=>'<label class="portal-check">'+(row.id?'<input type="checkbox" name="pay" value="'+esc(row.id)+'">':'')+esc([row.name,row.amount?clp(row.amount):'',row.ref,row.error||'Revisar'].filter(Boolean).join(' · '))+'</label>').join('')+'<button class="submit" disabled>Selecciona pagos</button><p role="alert"></p></form>';
 const f=out.querySelector('form'),btn=f.querySelector('button');
 const selected=()=>{const ids=new Set(new FormData(f).getAll('pay'));return rows.filter(r=>r.id&&ids.has(r.id))};
 const summary=items=>items.length+' pagos · '+clp(items.reduce((t,x)=>t+x.amount,0));
 f.onchange=()=>{const items=selected();btn.disabled=!items.length;btn.textContent='Registrar '+summary(items)};
 f.onsubmit=async e=>{
 e.preventDefault();e.stopPropagation();const items=selected();
 if(!items.length||btn.disabled||!me||!isManager()||dash!==d||academy!==aid||!confirm('¿Confirmas que recibiste '+summary(items)+' por transferencia?'))return;
 btn.disabled=go.disabled=box.disabled=true;
 try{const checked=await Promise.all(items.map(async x=>({id:x.id,student:d.dues.find(r=>r.id===x.id).student_id,amount:x.amount,key:Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(aid+'|'+x.key))),b=>b.toString(16).padStart(2,'0')).join('')})));
 await api('match-transfers',{academy_id:aid,items:checked});el.close();await refresh();msg('Transferencias registradas.',true)}
 catch(x){f.querySelector('p').textContent=x.message+' Actualiza la página y verifica el historial antes de repetir.'}
 }
 }catch(x){out.textContent=x.message}
 }
}
function chileInstant(local){
 let t=Date.parse(local+'Z');
 if(!Number.isFinite(t))throw Error('Revisa la fecha y la hora.');
 for(let i=0;i<3;i++)t+=Date.parse(local+'Z')-Date.parse(eventLocalValue(t)+'Z');
 if(eventLocalValue(t)!==local||t<=Date.now())throw Error('Elige una hora futura válida en Chile.');
 return new Date(t).toISOString()
}
function launchAcademy(){
 if(!me||!isManager())return;
 const a=dash.academy,aid=a.id,el=communityDialog('Tu academia en línea'),body=el.querySelector('.community-content');
 const val=(label,name,value='',type='text',attrs='')=>editInput(label,name,value,type,attrs);
 const steps=[
 ['¿Dónde entrenan?', '<p>'+esc(a.name)+' · '+esc(a.city)+' · '+esc((a.disciplines||[]).filter(x=>x!=='Sin definir').join(', '))+'</p>'+((a.discipline==='Sin definir'||a.disciplines?.includes('Sin definir')||!a.disciplines?.length)?val('Disciplina','sport','','text','required minlength="2" maxlength="60" placeholder="Taekwon-Do ITF"'):'')+val('Dirección pública','address','','text','required maxlength="200"')+val('WhatsApp público (opcional)','whatsapp','','tel','placeholder="+56 9 1234 5678" maxlength="24"')],
 ['Tu primera clase',val('Nombre de la clase','title','','text','required minlength="2" maxlength="80"')+val('Edades','ages','','text','required maxlength="80" placeholder="Desde 8 años"')+val('Cupos','capacity','20','number','required min="1" max="500"')+val('Primera fecha y hora en Chile','first_at','','datetime-local','required')+'<small>Se crearán 4 clases, una por semana.</small>'],
 ['Tu oferta',val('Mensualidad en pesos chilenos','price','','number','required min="1" max="10000000"')+'<label class="portal-check"><input type="checkbox" name="trial"> Ofrezco la primera clase gratis</label>'+val('Enlace /a/','slug',portalSlug(a),'text','required pattern="[a-z0-9][a-z0-9-]{2,59}" maxlength="60"')],
 ['Revisa antes de guardar','<div data-review></div><label class="portal-check"><input name="published" type="checkbox"> Publicar en Descubrir con dirección, precios, horarios y WhatsApp si lo indiqué</label><p>Si lo dejas sin marcar, tu página quedará privada.</p>']];
 body.innerHTML='<form class="launch-guide"><small></small><progress style="width:100%;accent-color:#83a600" max="4"></progress>'+steps.map(([title,fields])=>'<section><h2>'+title+'</h2><div class="fields">'+fields+'</div></section>').join('')+'<p role="alert"></p><button class="submit"></button><button type="button" class="secondary">Volver</button></form>';
 const f=body.querySelector('form'),sections=[...f.querySelectorAll('section')],next=f.querySelector('.submit'),back=f.querySelector('.secondary'),err=f.querySelector('[role=alert]');
 let step=0,busy=false;
 function draw(){
 err.textContent='';f.querySelector('small').textContent='Paso '+(step+1)+' de 4';f.querySelector('progress').value=step+1;
 sections.forEach((s,i)=>{s.hidden=i!==step;s.querySelectorAll('input').forEach(x=>x.disabled=i!==step)});
 next.textContent=step===3?'Guardar academia':'Continuar';back.textContent=step?'Volver':'Configurar después';body.scrollTop=0
 }
 function values(){return Object.fromEntries([...f.querySelectorAll('input')].map(x=>[x.name,x.type==='checkbox'?x.checked:x.value.trim()]))}
 back.onclick=()=>{if(step){step--;draw()}else el.close()};
 f.onsubmit=async ev=>{
 ev.preventDefault();ev.stopPropagation();if(busy||aid!==academy)return;
 const v=values();v.whatsapp=v.whatsapp.replace(/[+ ()-]/g,'');
 try{
 if(v.whatsapp&&!/^[1-9]\d{7,14}$/.test(v.whatsapp))throw Error('Incluye el código de país. Ejemplo +56 9 1234 5678.');
 if(step===1||step===3)chileInstant(v.first_at);
 if(step<3){
 step++;draw();
 if(step===3)f.querySelector('[data-review]').innerHTML=infoList([['Disciplina',v.sport||(a.disciplines||[]).join(', ')],['Lugar',v.address],['WhatsApp',v.whatsapp||'Sin publicar'],['Clase',v.title+' · '+v.ages],['Inicio',v.first_at.replace('T',' ')],['Horario','4 semanas · '+v.capacity+' cupos'],['Plan mensual',clp(v.price)],['Prueba gratuita',v.trial?'Sí':'No'],['Página','/a/'+v.slug]]);
 return}
 busy=next.disabled=back.disabled=true;
 await api('launch',{...v,academy_id:aid});
 if(aid!==academy)return;
 el.close();portalState=null;await load();msg(v.published?'Página publicada. Plan y clases creados.':'Plan y clases creados. Página privada.',true);
 }catch(x){err.textContent=x.message;busy=next.disabled=back.disabled=false}
 };draw()
}
function localCommand(q){
 const t=q.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 if(/\b(caja|ganamos|resultado|gastos|ingresos)\b/.test(t))return 'cash';
 if(/\b(mensaje|aviso|apoderados)\b/.test(t))return 'notice';
 if(/\b(examen|seminario|campeonato|torneo)\b/.test(t))return t.includes('examen')?'exam':t.includes('seminario')?'seminar':'championship';
 if(/\b(crea|crear|agrega|programa|nueva)\b/.test(t)&&/\bclase\b/.test(t))return 'lesson';
 if(/\b(cambiar|cambia|mueve|reprograma|editar)\b/.test(t)&&/horario|clase/.test(t))return 'reschedule';
 return ''
}
function actionDraft(kind,q){
 if(!me||!isManager())return;
 const aid=academy,notice=kind==='notice',lesson=kind==='lesson',title={exam:'Examen de grado',seminar:'Seminario',championship:'Campeonato',lesson:'Nueva clase',notice:'Aviso para familias'}[kind];
 if(!title)return;
 const el=communityDialog(title),p=el.querySelector('.community-content');
 const day=uiDay(Date.now()),m=q.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/),weekday=['domingo','lunes','martes','miercoles','jueves','viernes','sabado'].findIndex(d=>q.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().includes(d));
 const offset=/mañana/i.test(q)?1:weekday<0?null:((weekday-new Date(day+'T12:00Z').getUTCDay()+7)%7||7);
 const start=offset===null?'':shiftDay(day,offset)+'T'+(m?m[1].padStart(2,'0')+':'+m[2]:'18:00');
 if(notice){
 p.innerHTML='<label>Mensaje editable<textarea rows="7" maxlength="1200"></textarea></label><button class="submit">Copiar mensaje</button><p role="status"></p>';
 const box=p.querySelector('textarea');box.value='Hola, familias de '+dash.academy.name+'. '+q.replace(/^.*?(?:avisando que|diciendo que|para decir que|:)/i,'').trim()+'\nGracias por confirmar su recepción.';
 p.querySelector('button').onclick=async()=>{try{await navigator.clipboard.writeText(box.value);p.querySelector('p').textContent='Copiado. Todavía no se ha enviado.'}catch{box.select();p.querySelector('p').textContent='Selecciona Copiar.'}};return}
 p.innerHTML='<form class="fields"><p>'+esc(q)+'</p>'+editInput('Nombre','name',title,'text','required minlength="2" maxlength="80"')+editInput('Fecha y hora en Chile','when',start,'datetime-local','required')+(lesson?editInput('Cupos','capacity',20,'number','min="1" max="500" required'):editInput('Lugar','location','','text','maxlength="200"'))+'<small>Revisa el horario propuesto antes de confirmar.</small><button class="submit">Confirmar y crear</button><p role="alert"></p></form>';
 const f=p.querySelector('form'),btn=f.querySelector('button');
 f.onsubmit=async e=>{e.preventDefault();e.stopPropagation();if(btn.disabled||aid!==academy)return;
 try{const v=Object.fromEntries(new FormData(f)),starts_at=chileInstant(v.when);btn.disabled=true;
 await api(lesson?'classes':'agenda-events',{academy_id:aid,name:v.name,starts_at,...(lesson?{capacity:Number(v.capacity)}:{action:'create',event_type:kind,location:v.location})});
 if(aid!==academy)return;el.close();agendaDay=uiDay(starts_at);tab='Agenda';uiDetail=null;await refresh();msg('Guardado en Agenda.',true)
 }catch(x){btn.disabled=false;f.querySelector('[role=alert]').textContent=x.message}}
}
const importModes={
 students:{title:'Alumnos',fields:{name:['nombre','nombre completo','nombre y apellido','nombres','alumno','name','estudiante'],last:['apellido','apellidos','last name'],email:['correo','correo electronico','email','mail','e mail'],phone:['telefono','celular','whatsapp','movil'],birth_date:['fecha de nacimiento','fecha nacimiento','nacimiento','birth date','birthdate']},required:['name','email']},
 transfers:{title:'Transferencias',fields:{payer:['nombre','nombre del ordenante','ordenante','titular','remitente','depositante','pagador','nombre origen','nombre emisor','transferente','alumno','descripcion','detalle'],amount:['monto','importe','abono','abonos','credito','creditos','monto abono','monto recibido'],ref:['referencia','referencia bancaria','numero operacion','n operacion','nro operacion','codigo operacion','id transaccion','folio','numero documento'],direction:['tipo','tipo movimiento','movimiento','naturaleza','cargo abono']},required:['payer','amount','ref']},
 classes:{title:'Clases',fields:{name:['nombre','clase','actividad','curso'],day:['fecha','dia','fecha clase','inicio'],time:['hora','horario','hora inicio'],capacity:['cupos','capacidad','maximo alumnos']},required:['name','day','time','capacity']},
 plans:{title:'Planes de alumnos',fields:{name:['nombre','plan','mensualidad','concepto'],amount:['precio','monto','valor','importe','mensualidad']},required:['name','amount']},
 attendance:{title:'Asistencia',fields:{name:['nombre','alumno','nombre y apellido','nombre completo'],email:['correo','email'],class_name:['clase','actividad','curso'],day:['fecha','dia'],time:['hora','horario'],state:['asistencia','estado','presente']},required:['name','class_name','day','time','state']},
 grades:{title:'Cinturones y grados',fields:{name:['nombre','alumno','nombre completo','nombre y apellido'],email:['correo','email'],discipline:['disciplina','arte marcial'],rank:['cinturon','grado','rango','graduacion']},required:['name','discipline','rank']},
 expenses:{title:'Gastos de hoy',fields:{name:['concepto','descripcion','detalle','gasto'],amount:['monto','importe','valor','total'],ref:['referencia','folio','numero documento','id','referencia bancaria']},required:['name','amount','ref']}
};
const importLabels={name:'Nombre',last:'Apellido',email:'Correo',phone:'Teléfono',birth_date:'Nacimiento',payer:'Pagador',amount:'Monto CLP',ref:'Referencia única',direction:'Tipo de movimiento',day:'Fecha',time:'Hora',capacity:'Cupos',class_name:'Clase',state:'Asistencia',discipline:'Disciplina',rank:'Cinturón o grado'};
function parseImportTable(raw){
 const input=String(raw||'').replace(/^\uFEFF/,'').trim();if(!input||input.length>150000)throw Error('Carga una tabla de hasta 200 registros.');
 const candidates=['\t',';',','];let best=null;
 for(const sep of candidates){
  let rows=[],row=[],field='',quoted=false,closed=false,valid=true;
  const add=()=>{row.push(field.trim());field='';closed=false};
  const push=()=>{add();if(row.some(Boolean))rows.push(row);row=[]};
  for(let i=0;i<input.length;i++){const c=input[i];if(quoted){if(c==='"'){if(input[i+1]==='"'){field+='"';i++}else{quoted=false;closed=true}}else field+=c;continue}if(c===sep){add();continue}if(c==='\r'||c==='\n'){if(c==='\r'&&input[i+1]==='\n')i++;push();continue}if(c==='"'&&!field.trim()&&!closed){quoted=true;continue}if(closed&&!/\s/.test(c)){valid=false;break}if(!closed)field+=c}
  if(quoted||!valid)continue;push();if(rows.length>221||rows.some(r=>r.length>26))continue;
  const counts=rows.slice(0,30).map(r=>r.length).filter(n=>n>1),freq=counts.reduce((m,n)=>(m[n]=(m[n]||0)+1,m),{});const score=Math.max(0,...Object.values(freq))*100+Math.max(0,...counts);
  if(score>0&&(!best||score>best.score))best={rows,score}
 }
 if(!best)throw Error('No pude leer las columnas. Usa XLSX, CSV o pega una tabla de Excel sin fórmulas.');
 return best.rows
}
function importMap(mode,headers){
 const fields=importModes[mode].fields,used=new Set(),map={};
 for(const [key,aliases] of Object.entries(fields)){const idx=headers.findIndex((h,i)=>!used.has(i)&&aliases.includes(importHeader(h)));if(idx>=0){map[key]=idx;used.add(idx)}}
 return map
}
function importHeaderRow(mode,rows){
 let index=0,score=-1;
 rows.slice(0,20).forEach((r,i)=>{const m=importMap(mode,r),s=importModes[mode].required.filter(k=>m[k]!=null).length*4+Object.keys(m).length;if(s>score){score=s;index=i}});
 return index
}
function clpImport(v){
 v=String(v||'').trim().replace(/^\$\s*/,'');
 if(!/^(?:[0-9]{1,9}|[0-9]{1,3}(?:\.[0-9]{3}){1,2})(?:,00)?$/.test(v))return null;
 const n=Number(v.replace(/,00$/,'').replaceAll('.',''));return Number.isSafeInteger(n)&&n>0?n:null
}
function importDate(v){
 let s=String(v||'').trim(),m=s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
 if(m)s=m[3]+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0');
 if(/^\d{4,5}$/.test(s)){const n=Number(s);if(n>60&&n<80000)s=new Date((n-25569)*86400000).toISOString().slice(0,10)}
 if(!/^\d{4}-\d{2}-\d{2}$/.test(s)||s.startsWith('0000')||!Number.isFinite(Date.parse(s))||new Date(s).toISOString().slice(0,10)!==s)return '';
 return s
}
function importClock(v){
 const s=String(v||'').trim(),m=s.match(/^([0-9]{1,2}):([0-9]{2})(?::00)?$/);
 if(m&&Number(m[1])<24&&Number(m[2])<60)return m[1].padStart(2,'0')+':'+m[2];
 if(/^(?:0(?:\.\d+)?|\.\d+)$/.test(s)){const minutes=Math.round(Number(s)*1440);if(minutes<1440)return String(Math.floor(minutes/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0')}
 return ''
}
function importInstant(day,time){
 const date=importDate(day),clock=importClock(time);if(!date||!clock)return '';
 const local=date+'T'+clock;let t=Date.parse(local+'Z');
 for(let i=0;i<3;i++)t+=Date.parse(local+'Z')-Date.parse(eventLocalValue(t)+'Z');
 return eventLocalValue(t)===local?new Date(t).toISOString():''
}
const importHash=async(s)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),x=>x.toString(16).padStart(2,'0')).join('');
const importUuid=h=>h.slice(0,8)+'-'+h.slice(8,12)+'-4'+h.slice(13,16)+'-8'+h.slice(17,20)+'-'+h.slice(20,32);
function importRecord(mode,v,d){
 const err=(error)=>({error}),name=[v.name,v.last].filter(Boolean).join(' ').trim(),amount=clpImport(v.amount);
 if(mode==='students'){
  const email=(v.email||'').toLowerCase().trim(),phone=v.phone||'',birth_date=v.birth_date?importDate(v.birth_date):null;
  if(name.length<2||name.length>120||email.length>254||!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)||phone.length>30||v.birth_date&&(!birth_date||birth_date>uiDay(Date.now())))return err('Revisa nombre, correo, teléfono o nacimiento');
  return {item:{name,email,phone,birth_date},label:name+' · '+email}
 }
 if(mode==='transfers'){
  const direction=importHeader(v.direction),payer=(v.payer||'').trim(),ref=(v.ref||'').trim();
  if(direction&&!['abono','credito','entrada','recepcion','recibida','recibido','deposito','transferencia recibida','transferencia abono'].includes(direction))return err('Movimiento no identificado como abono');
  if(!payer||!ref||ref.length>160||!amount)return err('Revisa pagador, monto positivo y referencia única');
  return {payer,ref,amount,label:payer+' · '+clp(amount)+' · '+ref}
 }
 if(mode==='plans'||mode==='expenses'){
  if(name.length<2||name.length>(mode==='plans'?100:140)||!amount||amount>(mode==='plans'?10000000:999999999)||mode==='expenses'&&(!v.ref||v.ref.length>160))return err('Revisa concepto, monto y referencia');
  return {item:{name,amount},ref:v.ref,label:name+' · '+clp(amount)}
 }
 if(mode==='grades'){
  const people=d.crm_students.filter(s=>importHeader(s.name)===importHeader(name)&&(!v.email||String(s.email||'').toLowerCase()===v.email.toLowerCase()));
  const discipline=academyDisciplines(d.academy).find(x=>importHeader(x)===importHeader(v.discipline));
  const matches=discipline?beltOptions(d.academy,discipline).filter(x=>importHeader(x)===importHeader(v.rank)):[];
  if(people.length!==1||matches.length!==1)return err('Alumno, disciplina o cinturón ambiguo o fuera de catálogo');
  if(people[0].belt_grades?.[discipline]&&people[0].belt_grades[discipline]!==matches[0])return err('El alumno ya tiene otro grado; revisa su ficha');
  return {item:{student_id:people[0].id,discipline,rank:matches[0]},label:name+' · '+discipline+' · '+matches[0]}
 }
 const starts_at=importInstant(v.day,v.time);
 if(!starts_at)return err('Fecha u hora inválida');
 if(mode==='classes'){
  const capacity=Number(v.capacity);if(name.length<2||name.length>100||!Number.isInteger(capacity)||capacity<1||capacity>500||Date.parse(starts_at)<=Date.now()||Date.parse(starts_at)>Date.now()+365*86400000)return err('Revisa clase futura y cupos');
  return {item:{name,starts_at,capacity},label:name+' · '+eventLocalValue(starts_at)+' · '+capacity+' cupos'}
 }
 const people=d.crm_students.filter(s=>importHeader(s.name)===importHeader(name)&&(!v.email||String(s.email||'').toLowerCase()===v.email.toLowerCase()));
 const classes=d.crm_classes.filter(c=>importHeader(c.name)===importHeader(v.class_name)&&Date.parse(c.starts_at)===Date.parse(starts_at));
 const state=importHeader(v.state),status=['presente','present','si','1','asistio','x'].includes(state)?'present':['ausente','absent','no','0','falto'].includes(state)?'absent':'';
 if(people.length!==1||classes.length!==1||!status||Date.parse(starts_at)>Date.now())return err('Alumno, sesión pasada o asistencia ambiguos');
 const booking=d.crm_bookings.find(b=>b.class_id===classes[0].id&&b.student_id===people[0].id);
 if(!booking||!['unmarked',status].includes(booking.attendance_status))return err('Sin inscripción o asistencia ya registrada con otro estado');
 return {item:{class_id:classes[0].id,student_id:people[0].id,status},label:name+' · '+v.class_name+' · '+(status==='present'?'Presente':'Ausente')}
}
function universalImport(initial='students'){
 if(!me||!isManager())return;
 const d=dash,aid=academy,el=communityDialog('Importación inteligente'),p=el.querySelector('.community-content'),status=el.querySelector('[role=status]');
 let mode=initial,rows=[],header=0,map={},batch=null,review=[],generation=0,busyImport=false;
 const alive=()=>el.open&&me&&academy===aid&&dash===d&&isManager();
 const fields=()=>importModes[mode];
 const setStatus=s=>{status.textContent=s};
 p.innerHTML='<label>Qué quieres importar<select data-mode>'+Object.entries(importModes).map(([k,v])=>'<option value="'+k+'" '+(k===mode?'selected':'')+'>'+v.title+'</option>').join('')+'</select></label><label>Archivo XLSX, CSV o TSV<input type="file" accept=".xlsx,.csv,.tsv,.txt" data-file></label><label>O pega una tabla<textarea rows="5" data-raw maxlength="150000" placeholder="Pega desde Excel o Google Sheets"></textarea></label><button class="submit" data-read>Analizar tabla</button><button class="community-link" data-history>Historial de importaciones</button><div data-stage></div>';
 const stage=p.querySelector('[data-stage]'),raw=p.querySelector('[data-raw]'),file=p.querySelector('[data-file]');
 const invalidate=()=>{generation++;stage.replaceChildren();batch=null;rows=[];setStatus('')};
 p.querySelector('[data-mode]').onchange=e=>{mode=e.target.value;invalidate()};
 raw.oninput=invalidate;
 file.onchange=async()=>{invalidate();const stamp=generation,f=file.files[0];if(!f)return;try{if(f.size>(/\.xlsx$/i.test(f.name)?1500000:150000))throw Error('Archivo demasiado grande. Divide la lista.');const value=/\.xlsx$/i.test(f.name)?await readStudentWorkbook(f):await f.text();if(alive()&&stamp===generation){raw.value=value;analyze()}}catch(x){setStatus(x.message||'No pude leer el archivo. Usa XLSX o CSV sin fórmulas.')}};
 function analyze(){if(!alive()||busyImport)return;try{rows=parseImportTable(raw.value);header=importHeaderRow(mode,rows);mapping();setStatus('')}catch(x){setStatus(x.message)}}
 p.querySelector('[data-read]').onclick=analyze;
 p.querySelector('[data-history]').onclick=async()=>{if(busyImport)return;invalidate();try{const stamp=generation,v=await api('universal-import',{academy_id:aid,action:'history'});if(!alive()||stamp!==generation)return;stage.innerHTML='<h2>Últimos lotes</h2>'+ (v.length?v.map(x=>'<p>'+esc(importModes[x.kind]?.title||x.kind)+' · '+esc(date(x.created_at))+' · '+esc(String(x.result.registered??x.result.created??0))+' registrados · '+esc(String(x.result.skipped??0))+' omitidos</p>').join(''):'<p>Sin importaciones.</p>')}catch(x){setStatus(x.message)}};
 function mapping(suggestion=null){
  const headers=rows[header],first=rows[header+1]||[];map=suggestion||importMap(mode,headers);
  stage.innerHTML='<h2>Relacionar columnas</h2><label>Fila de encabezados<select data-header>'+rows.slice(0,20).map((r,i)=>'<option value="'+i+'" '+(i===header?'selected':'')+'>Fila '+(i+1)+' · '+esc(r.join(' / ').slice(0,85))+'</option>').join('')+'</select></label><div data-mapping>'+Object.keys(fields().fields).map(k=>'<label>'+esc(importLabels[k]||k)+(fields().required.includes(k)?' *':'')+'<select data-key="'+k+'"><option value="">No usar</option>'+headers.map((h,i)=>'<option value="'+i+'" '+(map[k]===i?'selected':'')+'>'+esc((h||'Columna '+(i+1)).slice(0,80))+(first[i]?' · '+esc(first[i].slice(0,36)):'')+'</option>').join('')+'</select></label>').join('')+'</div><button class="secondary" data-ai>Sugerir columnas con IA</button><small>Solo se envían los encabezados, nunca las filas. Revisa que los encabezados no contengan datos privados.</small><button class="submit" data-preview>Validar registros</button><div data-review></div>';
  stage.querySelector('[data-header]').onchange=e=>{generation++;header=Number(e.target.value);mapping()};
  stage.querySelector('[data-mapping]').onchange=()=>{generation++;stage.querySelector('[data-review]').replaceChildren();batch=null};
  stage.querySelector('[data-ai]').onclick=async e=>{const btn=e.target,stamp=++generation;btn.disabled=true;try{const v=await api('import-map',{academy_id:aid,mode,headers:headers.map(h=>String(h||'').slice(0,64))});if(!alive()||stamp!==generation)return;mapping({...importMap(mode,headers),...v.map});setStatus(v.engine==='ai'?'Sugerencias IA listas. Confirma las columnas.':'IA no disponible. Puedes elegir las columnas manualmente.')}catch(x){setStatus(x.message)}finally{btn.disabled=false}};
  stage.querySelector('[data-preview]').onclick=()=>preview();
 }
 async function preview(){
  const stamp=++generation,out=stage.querySelector('[data-review]');out.textContent='Validando…';
  try{
   map=Object.fromEntries([...stage.querySelectorAll('[data-key]')].filter(x=>x.value!=='').map(x=>[x.dataset.key,Number(x.value)]));
   if(fields().required.some(k=>map[k]==null)||new Set(Object.values(map)).size!==Object.keys(map).length)throw Error('Completa las columnas obligatorias sin repetirlas.');
   const data=rows.slice(header+1);if(!data.length||data.length>200)throw Error('Importa entre 1 y 200 registros.');
   const records=data.map((r,i)=>{const values=Object.fromEntries(Object.entries(map).map(([k,j])=>[k,String(r[j]||'').trim()]));return {...importRecord(mode,values,d),values,index:header+i+2}});
   if(['students','classes','plans','grades','attendance'].includes(mode)){
    const identity=x=>mode==='students'?importHeader(x.name)+'|'+String(x.email||'').toLowerCase():mode==='classes'?importHeader(x.name)+'|'+x.starts_at:mode==='plans'?importHeader(x.name):mode==='grades'?x.student_id+'|'+x.discipline:x.class_id+'|'+x.student_id;
    const existing=mode==='students'?d.crm_students.map(identity):mode==='classes'?d.crm_classes.map(x=>identity({...x,starts_at:new Date(x.starts_at).toISOString()})):mode==='plans'?d.crm_plans.map(identity):[];
    const seen=new Set(existing);
    for(const row of records.filter(x=>!x.error)){const k=identity(row.item);if(seen.has(k))row.error='Ya existe o está repetido en la tabla';else seen.add(k)}
   }
   if(mode==='transfers'){
    const pending=(d.dues||[]).filter(x=>x.status==='pending'),names=new Map(d.crm_students.map(x=>[x.id,x.name]));
    for(const row of records.filter(x=>!x.error)){row.payer_key=await importHash(aid+'|payer|'+importHeader(row.payer));row.key=await importHash(aid+'|'+row.ref.toLowerCase())}
    const keys=[...new Set(records.map(x=>x.payer_key).filter(Boolean))],known=keys.length?await api('universal-import',{academy_id:aid,action:'payers',keys}):[];
    const refs=new Set();
    for(const row of records.filter(x=>!x.error)){
     if(refs.has(row.key)){row.error='Referencia repetida en el lote';continue}refs.add(row.key);
     row.choices=pending.filter(x=>Number(x.amount)===row.amount).map(x=>({id:x.id,student:x.student_id,label:(names.get(x.student_id)||'Alumno')+' · '+x.due_on+' · '+clp(x.amount)}));
     const matches=row.choices.filter(x=>importHeader(names.get(x.student))===importHeader(row.payer)||known.some(k=>k.payer_key===row.payer_key&&k.student_id===x.student));
     row.suggest=matches.length===1?matches[0].id:'';
     if(!row.choices.length)row.error='No existe cuota pendiente por este monto';
    }
   }else if(mode==='expenses'){for(const row of records.filter(x=>!x.error))row.item.id=importUuid(await importHash(aid+'|expense|'+row.ref.trim().toLowerCase()))}
   if(!alive()||stamp!==generation)return;
   review=records;batch=crypto.randomUUID();renderReview(out)
  }catch(x){if(alive()&&stamp===generation)out.textContent=x.message}
 }
 function renderReview(out){
  const valid=review.filter(x=>!x.error);
  out.innerHTML='<h2>Revisión</h2><p>'+valid.length+' válidos o por asignar · '+(review.length-valid.length)+' con observaciones</p><p>Desmarca los registros que no quieres guardar. Los errores no se importan. Puedes cambiar el mapeo o editar la tabla y analizar de nuevo.</p>'+(mode==='transfers'?'<p>Confirma solo abonos que hayas comprobado en tu banco. Puedes recordar el pagador para próximas cartolas.</p>':'')+(mode==='expenses'?'<p>Se anotan como gastos de hoy. La referencia evita duplicarlos.</p>':'')+'<form>'+review.map((row,i)=>'<div class="import-review-row"><label class="portal-check"><input type="checkbox" data-include value="'+i+'" '+(row.error?'disabled':mode==='transfers'&&!row.suggest?'':'checked')+'><span>Fila '+row.index+' · '+esc(row.label||Object.values(row.values).join(' · ').slice(0,160))+'</span></label>'+(row.error?'<small role="alert">'+esc(row.error)+'</small>':mode==='transfers'?'<label>Cuota<select data-due="'+i+'"><option value="">Elegir alumno y cuota</option>'+row.choices.slice(0,200).map(x=>'<option value="'+x.id+'" '+(x.id===row.suggest?'selected':'')+'>'+esc(x.label)+'</option>').join('')+'</select></label><label class="portal-check"><input type="checkbox" data-remember="'+i+'"> Recordar pagador</label>':'')+'</div>').join('')+'<button class="submit" '+(!valid.length?'disabled':'')+'>Confirmar importación</button><p role="alert"></p></form>';
  const form=out.querySelector('form'),btn=form.querySelector('button');
  form.onsubmit=async e=>{e.preventDefault();e.stopPropagation();if(!alive()||busyImport||!batch)return;
   const items=[];try{for(const b of form.querySelectorAll('[data-include]:checked')){
    const i=Number(b.value),row=review[i];if(row.error)continue;
    if(mode==='transfers'){const x=row.choices.find(x=>x.id===form.querySelector('[data-due="'+i+'"]').value);if(!x)throw Error('Elige una cuota para cada transferencia seleccionada.');items.push({id:x.id,student:x.student,amount:row.amount,key:row.key,payer_key:row.payer_key,remember:form.querySelector('[data-remember="'+i+'"]').checked})}else items.push(row.item)
   }
   if(!items.length)throw Error('Selecciona al menos un registro.');
   if(mode==='transfers'&&new Set(items.map(x=>x.id)).size!==items.length)throw Error('Dos transferencias apuntan a la misma cuota. Revisa la selección.');
   if(!confirm('¿Confirmas '+items.length+' registros de '+fields().title+'?'+(mode==='transfers'?' Total '+clp(items.reduce((n,x)=>n+x.amount,0))+'. Declaro haber recibido los abonos.':'')))return;
   busyImport=true;p.querySelectorAll('button,input,select,textarea').forEach(x=>x.disabled=true);
   const value=await api('universal-import',{academy_id:aid,action:'commit',kind:mode,batch,items});el.close();await refresh();msg(String(value.registered??value.created??0)+' registrados · '+String(value.skipped??0)+' omitidos',true)
   }catch(x){form.querySelector('[role=alert]').textContent=x.message;if(busyImport){busyImport=false;p.querySelectorAll('button,input,select,textarea').forEach(x=>x.disabled=false);for(const b of form.querySelectorAll('[data-include]'))if(review[Number(b.value)].error)b.disabled=true}btn.disabled=false}
  }
 }
}


function communityDialog(title){
 const el=document.createElement('dialog');el.className='community-dialog';el.setAttribute('aria-label',title);
 el.innerHTML='<div class="community-top"><strong>'+esc(title)+'</strong><button type="button" aria-label="Cerrar">×</button></div><div class="community-content"></div><div role="status"></div>';
 app.append(el);el.querySelector('button').onclick=()=>el.close();el.onclose=()=>el.remove();el.showModal();return el;
}
async function sijakChat(staff=false,slug='',direct=null,host=null){
 const current=staff?academy:null,scope=staff?{academy_id:current}:{};
 const el=host||communityDialog('SIJAK Chat'),panel=el.querySelector('.community-content'),error=el.querySelector('[role=status]');
 const alive=()=>el.isConnected&&(host||el.open)&&(!staff||current===academy);
 let version=0,timeout,filter='',offset=0;
 const rpc=(action,data={})=>api('chat',{...scope,action,...data});
 const report=e=>{if(alive())error.textContent=e.message};
 const close=()=>{clearTimeout(timeout);version++;el.remove()};el.onclose=close;
 async function inbox(){
  const stamp=++version;clearTimeout(timeout);error.textContent='';panel.innerHTML='<p>Cargando conversaciones…</p>';
  try{
   const rows=await rpc('list',{stage:filter,offset});if(stamp!==version||!alive())return;
   panel.innerHTML='<div class="community-actions">'+(staff?'<select aria-label="Etapa"><option value="">Todas las etapas</option>'+stepOptions(filter)+'</select>':'<a href="/descubrir">Buscar academias</a>')+'<button class="community-link" data-refresh>Actualizar</button></div><div class="chat-list">'+(rows.slice(0,30).map((t,i)=>'<button data-index="'+i+'"><strong>'+esc(t.label)+'</strong><small>'+esc([leadSteps[t.stage],date(t.updated_at),t.unread?t.unread+' sin leer':''].filter(Boolean).join(' · '))+'</small><span>'+esc(t.preview)+'</span></button>').join('')||'<p>Aquí aparecerán tus conversaciones.</p>')+'</div><div class="community-actions">'+(offset?'<button data-prev>Anterior</button>':'')+(rows.length>30?'<button data-next>Siguiente</button>':'')+'</div>';
   panel.querySelector('[data-refresh]').onclick=inbox;
   if(staff)panel.querySelector('select').onchange=e=>{filter=e.target.value;offset=0;inbox()};
   for(const b of panel.querySelectorAll('[data-index]'))b.onclick=()=>conversation(rows[b.dataset.index]);
   for(const b of panel.querySelectorAll('[data-prev],[data-next]'))b.onclick=()=>{offset+=b.hasAttribute('data-next')?30:-30;inbox()};
  }catch(e){report(e)}
 }
 async function conversation(t){
  const stamp=++version;let thread=t.id,history=[],loading=false,sending=false,nonce,prior;
  const valid=()=>alive()&&version===stamp;
  panel.innerHTML='<div class="chat-title"><button class="community-link" data-back>‹ Chats</button><strong>'+esc(t.label)+'</strong></div>'+(staff?'<label>Seguimiento<select>'+stepOptions(t.stage)+'</select></label>':'')+'<div class="chat-log" role="log"></div><form class="chat-compose"><input aria-label="Mensaje" placeholder="Escribe un mensaje" maxlength="1200" required autocomplete="off"><button>Enviar</button></form>';
  panel.querySelector('[data-back]').onclick=inbox;
  if(staff)panel.querySelector('select').onchange=async e=>{const b=e.target;b.disabled=true;try{await rpc('stage',{thread,stage:b.value});t.stage=b.value;error.textContent='Etapa guardada.'}catch(x){b.value=t.stage;report(x)}finally{b.disabled=false}};
  const log=panel.querySelector('.chat-log'),form=panel.querySelector('form'),input=form.querySelector('input');
  function display(v,older=false){
   if(!valid())return;thread=v.thread;
   const height=log.scrollHeight,top=log.scrollTop,follow=!history.length||height-top-log.clientHeight<80;
   const map=new Map(history.map(x=>[x.id,x]));for(const m of v.messages)map.set(m.id,m);
   if(history.length===map.size&&history.length){if(older)log.querySelector('[data-older]')?.remove();return}
   history=[...map.values()].sort((a,b)=>a.id-b.id);
   log.innerHTML=(history.length>=40&&(!older||v.messages.length===40)?'<button class="community-link" data-older>Ver anteriores</button>':'')+history.map(m=>'<p class="'+(m.mine?'outgoing':'incoming')+'">'+esc(m.body)+'<small>'+esc(date(m.created_at))+'</small></p>').join('');
   const b=log.querySelector('[data-older]');if(b)b.onclick=()=>read(true);
   if(older)log.scrollTop=top+log.scrollHeight-height;else log.scrollTop=follow?log.scrollHeight:top
  }
  async function read(older=false){
   if(!valid()||!thread||loading||sending)return;loading=true;
   try{display(await rpc('read',{thread,...(older?{before:history[0].id}:{})}),older)}catch(e){report(e)}finally{loading=false}
  }
  async function poll(){if(!valid())return;if(!document.hidden)await read();if(valid())timeout=setTimeout(poll,12000)}
  form.onsubmit=async e=>{e.preventDefault();e.stopPropagation();const body=input.value.trim();if(!body||sending)return;
   if(prior!==body){nonce=crypto.randomUUID();prior=body}sending=true;form.querySelector('button').disabled=true;error.textContent='';
   try{const v=await rpc('send',{thread,slug,body,nonce});if(!valid())return;display(v);if(input.value.trim()===body)input.value='';prior=null;log.scrollTop=log.scrollHeight;input.focus()}catch(x){report(x)}finally{sending=false;form.querySelector('button').disabled=false}
  };
  if(!thread)log.textContent='Tu mensaje y el correo de tu cuenta se compartirán con la administración de esta academia. Puedes volver a consultar sus respuestas en Mi portal.';
  poll()
 }
 if(direct){conversation(direct);return}
 if(slug){
  try{const profile=await api('portal/public?slug='+encodeURIComponent(slug));if(!alive())return;
   const found=await rpc('lookup',{slug});if(alive())conversation({id:found.thread||undefined,label:profile.name})
  }catch(e){report(e)}
 }else inbox()
}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-community]');if(!b)return;
 if(b.dataset.community==='launch'&&me&&isManager())launchAcademy();
 if(b.dataset.community==='transfer'&&me&&isManager())universalImport('transfers');
 if(b.dataset.community==='import'&&me&&isManager())universalImport(b.dataset.mode||'students');
 if(b.dataset.community==='inbox'&&me&&isManager())uiOpen('chat-inbox');
 if(b.dataset.community==='mine'&&studentSigned)sijakChat();
 if(b.dataset.community==='reports'&&me&&isManager())showReports()
});
function studentOverview(s){
 const ids=' data-aid="'+esc(s.academy_id)+'" data-sid="'+esc(s.id)+'"';
 const classes=s.classes.slice().sort((a,b)=>Number(b.booked)-Number(a.booked)||a.starts_at.localeCompare(b.starts_at));
 const rows=classes.map(c=>{
  const act=c.booked?'cancel':c.queued?'leave':c.available>0?'book':'wait';
  const label={cancel:'Cancelar',book:'Reservar',wait:'Lista de espera',leave:'Salir de la lista'}[act];
  return '<div class="student-portal-row"><div><strong>'+esc(c.name)+'</strong><small>'+esc(date(c.starts_at))+'</small><small>'+(c.booked?'Reserva confirmada':c.queued?'En espera':c.available+' cupos')+'</small></div>'+(s.active?'<button type="button" data-student-book="'+act+'"'+ids+' data-cid="'+esc(c.id)+'">'+label+'</button>':'')+'</div>'
 }).join('');
 const grades=Object.entries(s.belt_grades||{}).map(([d,g])=>'<div>'+esc(d)+' · '+esc(g)+'</div>').join('');
 const rate=s.attended&&s.active?'<form class="student-rating"'+ids+'><label>Valora tu academia<select name="stars" required><option value="">Selecciona una nota</option>'+[5,4,3,2,1].map(n=>'<option value="'+n+'" '+(n===s.rating?'selected':'')+'>'+n+' de 5</option>').join('')+'</select></label><button class="community-link">Guardar valoración</button></form>':'';
 return '<section class="student-record"><div class="portal-hero"><small>'+esc(s.academy)+'</small><h2>'+esc(s.name)+'</h2>'+grades+'<p>'+Number(s.attended||0)+' asistencias · Saldo pendiente '+clp(s.balance)+'</p></div>'+(s.slug?'<div class="community-actions"><a class="community-link" href="/a/'+encodeURIComponent(s.slug)+'">Ver academia</a><a class="community-link" href="/alumno?chat='+encodeURIComponent(s.slug)+'">Escribir</a></div>':'')+'<h3>Próximas clases</h3>'+(!s.active?'<p>Reservas no disponibles.</p>':'')+(rows||'<p>No hay clases para los próximos 30 días.</p>')+'<details><summary>Cuotas e historial</summary>'+(s.dues.map(d=>'<div class="student-portal-row"><div>'+esc(d.concept||d.due_on)+'<small>'+(d.status==='paid'?'Pagada':'Pendiente')+' · '+esc(d.due_on)+'</small></div><strong>'+clp(d.amount)+'</strong></div>').join('')||'<p>No hay cuotas registradas.</p>')+'</details>'+rate+'</section>'
}
let pendingChat='';
async function loadStudentPortal(){
 try{
  const rows=await api('student-portal');studentSigned=true;document.body.classList.remove('signed-in','auth-page');document.body.classList.add('portal-page');$('#account').innerHTML='<button class="community-link" id="student-logout">Salir</button>';
  app.innerHTML='<div class="public-portal student-private"><h1>Mi portal</h1><div class="community-actions"><a class="community-link" href="/descubrir">Descubrir</a><button data-community="mine" class="portal-cta">Mis chats</button></div>'+(rows.map(studentOverview).join('')||'<section><h2>¿Ya entrenas en una academia?</h2><p>Para ver clases y cuotas, pide a tu instructor que habilite tu acceso con el correo de tu ficha. Ya puedes conversar con las academias.</p></section>')+'<a href="/">Acceso de instructores</a></div>';
  $('#student-logout').onclick=async()=>{try{await api('logout',{},false);studentSigned=false;location.replace('/alumno')}catch(e){msg(e.message)}};
  for(const b of app.querySelectorAll('[data-student-book]'))b.onclick=async()=>{
   const action=b.dataset.studentBook;
   if(action==='wait'&&!confirm('Si otro alumno cancela desde su portal y eres el siguiente, tu reserva se confirmará automáticamente. ¿Entrar en la lista?'))return;
   if(action==='cancel'&&!confirm('¿Cancelar tu reserva y liberar el cupo?'))return;
   b.disabled=true;try{await api('student-portal',{action,academy_id:b.dataset.aid,student_id:b.dataset.sid,class_id:b.dataset.cid});await loadStudentPortal();msg(({book:'Reserva confirmada.',cancel:'Reserva cancelada.',leave:'Saliste de la lista.',wait:'Estás en lista de espera.'})[action],true)}catch(e){msg(e.message);b.disabled=false}
  };
  for(const f of app.querySelectorAll('.student-rating'))f.onsubmit=async e=>{e.preventDefault();e.stopPropagation();try{await api('student-portal',{action:'rate',academy_id:f.dataset.aid,student_id:f.dataset.sid,stars:f.elements.stars.value});f.querySelector('button').textContent='Valoración guardada'}catch(x){msg(x.message)}};
  if(pendingChat){const slug=pendingChat;pendingChat='';history.replaceState(null,'','/alumno');try{sessionStorage.removeItem('sijak_target')}catch{}await sijakChat(false,slug)}
 }catch(e){if(e.code===401){studentSigned=false;document.body.classList.remove('portal-page');authView='login';authMode='login';authUI()}else{app.innerHTML='<p>'+esc(e.message)+'</p><button id="student-retry">Reintentar</button>';$('#student-retry').onclick=loadStudentPortal}}
}
function csvContent(rows){
 return '\ufeff'+rows.map(row=>row.map(v=>{const s=String(v??'');return '"'+(/^[\s\u0000-\u001f]*[=+@-]/.test(s)?"'":'')+s.replaceAll('"','""')+'"'}).join(';')).join('\r\n')
}
function downloadCsv(rows,name){
 const url=URL.createObjectURL(new Blob([csvContent(rows)],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download=name+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
}
function studentTable(students,a,today,classes,bookings,mayExport){
 return '<div class="student-table-scroll" tabindex="0" aria-label="Tabla de alumnos"><table class="student-table"><thead><tr><th>Nombre</th><th>Edad</th><th>Categoría</th><th>Cinturón</th></tr></thead><tbody>'+students.map(s=>'<tr><td><button type="button" data-ui="student-detail" data-id="'+esc(s.id)+'">'+esc(s.name)+'</button></td><td>'+esc(studentAge(s.birth_date,today)??'—')+'</td><td>'+esc(studentGroups(s,classes,bookings).join(' · ')||'—')+'</td><td>'+esc(academyDisciplines(a).map(d=>s.belt_grades?.[d]).filter(Boolean).join(' · ')||'—')+'</td></tr>').join('')+'</tbody></table></div>'+(mayExport?'<div class="student-export"><button type="button" class="ui-text-link" data-ui="student-export">Exportar Excel</button><button type="button" class="ui-text-link" data-ui="student-export-csv">CSV</button></div>':'');
}
function exportStudents(csv=false){
 if(!isManager())return;
 const query=studentNormalize(studentSearch.trim()),rows=dash.crm_students.filter(s=>!query||[s.name,s.email,s.phone].some(v=>studentNormalize(v).includes(query))).sort((a,b)=>String(a.name).localeCompare(String(b.name),'es'));
 const data=[['Nombre','Correo','Teléfono','Nacimiento','Clases','Grados'],...rows.map(s=>[s.name,s.email,s.phone,s.birth_date,studentGroups(s,dash.crm_classes,dash.crm_bookings).join(' · '),Object.values(s.belt_grades||{}).join(' · ')])];
 if(csv){downloadCsv(data,'alumnos');return}
 const url=URL.createObjectURL(excelBook(data)),a=document.createElement('a');a.href=url;a.download='alumnos.xlsx';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
const studentNormalize=v=>String(v||'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLocaleLowerCase('es');
const studentViewGesture=(dx,dy)=>Math.abs(dy)>=28&&Math.abs(dy)>Math.abs(dx)*1.35;
function toggleStudentView(){studentView=studentView==='list'?'table':'list';render()}
function showReports(){uiOpen('cash-report')}
function cashReportMarkup(v){
 const total=Object.values(v.manual||{}).reduce((n,x)=>n+Number(x),0)+Number(v.card||0),cost=Number(v.cost||0),expenses=v.expenses||[];
 return '<section class="finance-summary"><small>Resultado de hoy</small><strong class="finance-total">'+clp(total-cost)+'</strong><div class="finance-summary-metrics"><span><small>Ingresos</small><strong>'+clp(total)+'</strong></span><span><small>Gastos</small><strong>'+clp(cost)+'</strong></span></div></section><h2 class="ui-section-title">Ingresos por medio</h2>'+infoList([['Efectivo',clp(v.manual?.cash||0)],['Transferencias',clp(v.manual?.transfer||0)],['Tarjetas',clp(v.card||0)],['Otros',clp(v.manual?.other||0)]])+'<div class="ui-section-heading"><h2 class="ui-section-title">Gastos de hoy</h2><button type="button" class="ui-text-link" data-ui="cash-expense">Registrar gasto</button></div>'+(expenses.length?'<div class="ui-group">'+expenses.map(x=>uiRow(x.concept,localTime(x.recorded_at),clp(x.amount),'')).join('')+'</div>':'<p class="muted">Sin gastos registrados.</p>')+(expenses.length===50?'<p class="muted">Se muestran los últimos 50 gastos.</p>':'');
}
function activityReportMarkup(d,v,today){
 const cutoff=shiftDay(today,-29),classes=new Set(d.crm_classes.filter(c=>Date.parse(c.starts_at)<=Date.now()&&uiDay(c.starts_at)>=cutoff).map(c=>c.id)),recent=d.crm_bookings.filter(b=>classes.has(b.class_id)),missed=new Map();
 for(const b of recent)if(b.attendance_status==='absent')missed.set(b.student_id,(missed.get(b.student_id)||0)+1);
 const risk=d.crm_students.filter(s=>missed.get(s.id)>=2).sort((a,b)=>missed.get(b.id)-missed.get(a.id)),ac=v.activity||{};
 return '<h2 class="ui-section-title">Últimos 30 días</h2>'+metricLine([['Alumnos con asistencia',ac.active||0],['Asistencias',recent.filter(b=>b.attendance_status==='present').length]])+infoList([['Retención',ac.previous?Math.round(ac.retained/ac.previous*100)+'%':'Sin datos previos'],['Reservas',String(recent.length)]])+'<h2 class="ui-section-title">Ausencias reiteradas</h2>'+(risk.length?'<div class="ui-group">'+risk.slice(0,30).map(s=>uiRow(s.name,missed.get(s.id)+' ausencias','','student-detail',s.id)).join('')+'</div>':'<p class="muted">No hay alumnos con dos o más ausencias.</p>')+(risk.length>30?'<p class="muted">Se muestran 30 de '+risk.length+' alumnos.</p>':'');
}
async function loadOperationsPage(key,d,today){
 const aid=academy,p=$('#operations-page');if(!p)return;
 const valid=()=>p.isConnected&&academy===aid&&dash===d&&uiDetail?.key===key;
 try{const v=await api('operations',{academy_id:aid,action:'summary'});if(valid())p.innerHTML=key==='cash-report'?cashReportMarkup(v):activityReportMarkup(d,v,today)}
 catch(e){if(valid())p.innerHTML='<p role="alert">'+esc(e.message)+'</p><button type="button" class="ui-primary" data-ui="'+key+'">Reintentar</button>'}
}
function mountExpenseForm(p){
 if(!p)return;
 const f=p.querySelector('form'),aid=academy;let nonce,previous,saving=false;
 f.onsubmit=async e=>{e.preventDefault();e.stopPropagation();if(saving||academy!==aid)return;
 const data=Object.fromEntries(new FormData(f)),k=JSON.stringify(data);if(k!==previous){nonce=crypto.randomUUID();previous=k}
 if(!confirm('¿Registrar '+clp(data.amount)+' en gastos de hoy?'))return;
 saving=true;const btn=f.querySelector('button');btn.disabled=true;
 try{await api('operations',{academy_id:aid,action:'expense',...data,nonce});if(p.isConnected&&academy===aid&&uiDetail?.key==='cash-expense'){uiDetail={key:'cash-report'};render();msg('Gasto registrado.',true)}}
 catch(x){if(p.isConnected)msg(x.message)}finally{saving=false;btn.disabled=false}
 };
}
function addressLink(a){
 const t=String(a.address||'').trim();if(!t)return '';
 if(/^(?:https?:\/\/)?(?:www\.)?(?:instagram\.com|facebook\.com|tiktok\.com|maps\.app\.goo\.gl|maps\.google\.com)\/[\w./@?=%&+-]+$/i.test(t)){
  return '<a href="https://'+esc(t.replace(/^https?:\/\//i,''))+'" target="_blank" rel="noopener noreferrer">'+esc(t)+' ↗</a>'
 }
 if(/^(?:\w+:|www\.|@)|^[^\s]+\.[a-z]{2,}(?:\/|$)/i.test(t))return '<span>'+esc(t)+'</span>';
 return '<a target="_blank" rel="noopener noreferrer" href="https://www.google.com/maps/search/?api=1&query='+encodeURIComponent([t,a.city,a.country].filter(Boolean).join(', '))+'">'+esc(t)+' ↗</a>'
}
// Small Open XML workbook with UTF-8 inline strings. Cells are never formulas.
function excelBook(rows){
 const enc=new TextEncoder(),parts=[],directory=[];let offset=0;
 const u16=n=>[n&255,n>>>8&255],u32=n=>[...u16(n),...u16(n>>>16)];
 const crcTable=Array.from({length:256},(_,n)=>{for(let i=0;i<8;i++)n=(n&1)?0xedb88320^(n>>>1):n>>>1;return n});
 function file(path,body){
  const name=enc.encode(path),data=enc.encode(body);let crc=-1;
  for(const n of data)crc=crcTable[(crc^n)&255]^(crc>>>8);
  const header=[...u16(20),...u16(0),...u16(0),...u16(0),...u16(33),...u32(~crc),...u32(data.length),...u32(data.length),...u16(name.length),...u16(0)];
  const local=Uint8Array.from([...u32(0x04034b50),...header,...name]);
  directory.push(Uint8Array.from([...u32(0x02014b50),...u16(20),...header,...Array(10).fill(0),...u32(offset),...name]));
  parts.push(local,data);offset+=local.length+data.length
 }
 const ns='http://schemas.openxmlformats.org/',rel=ns+'officeDocument/2006/relationships',main=ns+'spreadsheetml/2006/main';
 file('[Content_Types].xml','<Types xmlns="'+ns+'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>');
 const link=(kind,target)=>'<Relationships xmlns="'+ns+'package/2006/relationships"><Relationship Id="rId1" Type="'+rel+'/'+kind+'" Target="'+target+'"/></Relationships>';
 file('_rels/.rels',link('officeDocument','xl/workbook.xml'));
 file('xl/workbook.xml','<workbook xmlns="'+main+'" xmlns:r="'+rel+'"><sheets><sheet name="Alumnos" sheetId="1" r:id="rId1"/></sheets></workbook>');
 file('xl/_rels/workbook.xml.rels',link('worksheet','worksheets/sheet1.xml'));
 const last=String.fromCharCode(64+rows[0].length)+rows.length;
 file('xl/worksheets/sheet1.xml','<worksheet xmlns="'+main+'"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="'+rows[0].length+'" width="30" customWidth="1"/></cols><sheetData>'+rows.map((r,i)=>'<row r="'+(i+1)+'">'+r.map((v,j)=>'<c r="'+String.fromCharCode(65+j)+(i+1)+'" t="inlineStr"><is><t xml:space="preserve">'+esc(String(v??'').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,''))+'</t></is></c>').join('')+'</row>').join('')+'</sheetData><autoFilter ref="A1:'+last+'"/></worksheet>');
 const count=directory.length;
 return new Blob([...parts,...directory,Uint8Array.from([...u32(0x06054b50),0,0,0,0,...u16(count),...u16(count),...u32(directory.reduce((n,x)=>n+x.length,0)),...u32(offset),0,0])],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})
}
async function readStudentWorkbook(file){
 const bytes=new Uint8Array(await file.arrayBuffer()),data=new DataView(bytes.buffer),dec=new TextDecoder();
 const u32=i=>data.getUint32(i,true),u16=i=>data.getUint16(i,true);
 let end=bytes.length-22;while(end>=0&&u32(end)!==0x06054b50)end--;
 if(end<0||u16(end+10)>500)throw Error();
 const entries=new Map();let at=u32(end+16);
 for(let i=0;i<u16(end+10);i++){
  if(u32(at)!==0x02014b50)throw Error();
  const n=u16(at+28),key=dec.decode(bytes.subarray(at+46,at+46+n));
  entries.set(key,{method:u16(at+10),size:u32(at+20),raw:u32(at+24),local:u32(at+42)});
  at+=46+n+u16(at+30)+u16(at+32)
 }
 async function xml(path){
  const entry=entries.get(path);if(!entry||entry.raw>2000000||![0,8].includes(entry.method))throw Error();
  const {local,method,size}=entry;if(u32(local)!==0x04034b50)throw Error();
  const start=local+30+u16(local+26)+u16(local+28);
  let raw=bytes.subarray(start,start+size);
  if(method===8){
   const reader=new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(),chunks=[];let total=0;
   for(;;){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>2000000){await reader.cancel();throw Error()}chunks.push(value)}
   raw=new Uint8Array(await new Blob(chunks).arrayBuffer())
  }
  if(raw.length!==entry.raw)throw Error();const content=dec.decode(raw);
  if(/<!DOCTYPE|<!ENTITY/i.test(content))throw Error();
  const doc=new DOMParser().parseFromString(content,'application/xml');if(doc.querySelector('parsererror'))throw Error();return doc
 }
 const sheet=await xml('xl/worksheets/sheet1.xml'),strings=entries.has('xl/sharedStrings.xml')?[...(await xml('xl/sharedStrings.xml')).getElementsByTagNameNS('*','si')].map(x=>x.textContent):[];
 const out=[];for(const row of sheet.getElementsByTagNameNS('*','row')){
  const cells=[];for(const c of row.getElementsByTagNameNS('*','c')){
   const col=c.getAttribute('r')?.match(/^([A-Z]+)\d+$/)?.[1];if(!col||col.length>1)continue;
   if(c.getElementsByTagNameNS('*','f').length)throw Error();
   const t=c.getAttribute('t'),val=c.getElementsByTagNameNS('*','v')[0]?.textContent||'';
   const j=col.charCodeAt(0)-65;
   let value=t==='s'?strings[Number(val)]:t==='inlineStr'?c.textContent:val;
   if(out.length&&/^(fecha de nacimiento|fecha nacimiento|nacimiento|birth date|birthdate)$/.test(importHeader(out[0][j]))&&/^\d{4,5}$/.test(value))value=new Date((Number(value)-25569)*86400000).toISOString().slice(0,10);
   cells[j]=String(value??'').replace(/[\r\n\t]/g,' ')
  }
  if(cells.some(Boolean))out.push(cells);if(out.length>201)throw Error()
 }
 return out.map(r=>r.map(x=>'"'+x.replaceAll('"','""')+'"').join('\t')).join('\n')
}
const communityStyle=document.createElement('style');communityStyle.textContent=`
.community-actions,.chat-title,.chat-compose,.community-top,.community-auth{display:flex;gap:10px;align-items:center;justify-content:space-between}
.community-actions>*{flex:1;min-width:0}.community-link,.community-actions>button,.chat-compose button,.community-top button,.directory button{display:inline-flex;align-items:center;justify-content:center;min-height:46px;padding:10px 14px;font-weight:650;text-decoration:none;border-radius:12px;font-size:15px;text-align:center}
.community-link,.community-actions>button:not(.portal-cta),.community-top button,.directory button.community-link{background:#fff;color:#141713;border:1px solid #d5d7ce}
.community-actions .portal-cta,.directory .portal-cta,.chat-compose button{background:#c6ff00;color:#141713}
.community-auth{justify-content:center;flex-wrap:wrap;margin:8px 0;font-size:14px}.community-auth a,.directory a:not(.portal-cta),body.portal-page #account a,.student-private a:not(.portal-cta){color:#181c17}
.directory h1,.student-private h1{font-size:clamp(30px,6vw,42px);line-height:1.08}.directory form,.directory-result{display:grid;gap:14px}.directory label,.community-dialog label{font-weight:650;font-size:15px}.directory input,.directory select,.community-dialog input,.community-dialog select,.student-rating select{display:block;min-width:0;width:100%;font-size:16px;min-height:48px;border-radius:12px;background:white;color:#141713;padding:10px 12px;border:1px solid #c4c7bf}
.directory-result{border-top:1px solid #d1d4c9;padding:22px 0 12px;gap:9px;overflow-wrap:anywhere}.directory-result h2 a{display:flex;justify-content:space-between;text-decoration:none;font-size:26px}.directory-location,.community-rating{font-size:14px;font-weight:650;color:#51574d}.directory .portal-cta{margin-top:6px}
.student-private .portal-hero{display:grid;gap:6px;margin:0}.student-private .portal-hero h2{color:white;font-size:26px}.student-private h3{margin:10px 0 0}.student-private .student-portal-row{margin:0;padding:6px 0 14px}.student-private .student-portal-row button{max-width:42%;flex:none}.student-private summary,.community-dialog summary{font-weight:650;cursor:pointer;padding:12px 0}.student-rating{display:flex;gap:12px;align-items:end;flex-wrap:wrap}
.community-dialog{padding:0;margin:auto;width:min(100%,570px);max-width:100%;border:0;border-radius:20px;color:#10140f;background:#f7f7f2;max-height:94dvh;overflow:hidden}.community-dialog[open]{display:flex;flex-direction:column;height:min(760px,92dvh)}.community-dialog::backdrop{background:#10141077}.community-top{padding:12px 18px;border-bottom:1px solid #d9dbd2;font-size:21px}.community-top button{font-size:24px;width:46px}.community-content{display:flex;flex-direction:column;gap:12px;padding:16px;flex:1;min-height:0;overflow:auto}.community-dialog [role=status]:not(:empty){padding:12px 18px;color:#72391e;background:white}.chat-list,.chat-log,.sheet-scroll{flex:1;min-height:0;overflow:auto}.chat-list button{display:grid;text-align:left;gap:4px;padding:14px 0;width:100%;border-radius:0;border:0;border-bottom:1px solid #d8dcd1;background:transparent;color:#121611;overflow-wrap:anywhere}.chat-list small,.chat-log small{display:block;font-size:12px;opacity:.8}.chat-log p{padding:12px 15px;margin:8px 0;max-width:88%;width:fit-content;border-radius:16px;white-space:pre-wrap;overflow-wrap:anywhere}.chat-log .outgoing{margin-left:auto;background:#172015;color:white;border-bottom-right-radius:4px}.chat-log .incoming{background:white;border-bottom-left-radius:4px}.chat-title strong{overflow-wrap:anywhere;min-width:0}.chat-title button{flex:none}.chat-compose input{flex:1}.chat-compose{padding-bottom:env(safe-area-inset-bottom)}
.sheet-dialog{width:min(100%,1040px)}.sheet-scroll table{border-collapse:collapse;width:100%;background:white}.sheet-scroll td,.sheet-scroll th{padding:8px;text-align:left;border-bottom:1px solid #e1e3db;white-space:nowrap}.sheet-scroll th{position:sticky;top:0;background:#edf0e8}.sheet-scroll th button{background:transparent;color:#161915;padding:10px}.sheet-scroll input[type=tel]{min-width:170px}.sheet-scroll input[type=checkbox]{width:22px;height:22px;min-height:22px}.report-body{overflow:auto}.report-body button{width:100%;margin:4px 0}.community-content .community-actions span{text-align:center}.community-content button:disabled{color:#4b5563;background:#e5e7eb;opacity:1}
@media(max-width:580px){.community-dialog[open]{margin:auto auto 0;border-radius:20px 20px 0 0;height:94dvh}.community-actions{gap:7px}.community-actions>*{padding-inline:8px}.community-auth{gap:14px}}
`;document.head.append(communityStyle);
document.addEventListener('click',e=>{const b=e.target.closest('[data-student-access]');if(!b)return;if(!confirm(b.dataset.studentAccess==='grant'?'¿Habilitar acceso al correo verificado de este alumno?':'¿Revocar el acceso de este alumno?'))return;action(async()=>{await api('student-portal',{action:b.dataset.studentAccess,academy_id:academy,student_id:b.dataset.id});msg('Acceso actualizado.',true)})});
const studentPortalStyle=document.createElement('style');studentPortalStyle.textContent='.student-portal-row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 0;border-bottom:1px solid #d5d6ce}.student-portal-row small{display:block;color:#555}.student-portal-row button{min-height:48px;background:#c8ff00;color:#111;border-radius:8px;padding:8px 14px}.student-private .portal-hero{margin-bottom:16px}';document.head.append(studentPortalStyle);
const moreItems={
 portal:{title:"Página de alumnos",icon:"M3 5h18v14H3z M3 9h18 M8 13h8 M8 16h5"},
 academy:{title:"Mi academia",icon:"M3 21h18 M5 21V7l7-4 7 4v14 M9 21v-5h6v5 M9 10h.01 M15 10h.01"},
 membership:{title:"Membresía",icon:"M3 6h18v12H3z M3 10h18 M7 15h4"},
 cards:{title:"Gestionar tarjetas",icon:"M3 6h18v12H3z M3 10h18 M7 15h4"},
 billingHistory:{title:"Historial de pagos",icon:"M5 3h14v18l-3-2-4 2-4-2-3 2z M9 8h6 M9 12h6"},
 plans:{title:"Planes",icon:"M12 2 3 7l9 5 9-5-9-5z M3 12l9 5 9-5 M3 17l9 5 9-5"},
 invites:{title:"Referidos",icon:"M3 8h18v4H3z M5 12v9h14v-9 M12 8v13 M12 8H8a3 3 0 1 1 4-3 M12 8h4a3 3 0 1 0-4-3"},
 mp:{title:"Mercado Pago",icon:"M4 6h16v12H4z M4 10h16 M8 15h3 M15 15h1"},
 whatsapp:{title:"WhatsApp",icon:"M20 11.5a8 8 0 0 1-12 7L3 20l1.5-5A8 8 0 1 1 20 11.5z M8 8c0 4 3 7 7 7l1-2-3-1-1 1-2-2 1-1-1-3z"},
 account:{title:"Mi cuenta",icon:"M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2"}
};
const moreRow=(id,note="")=>{
 const item=moreItems[id];
 return '<button type="button" class="more-row" data-action="'+"more-open"+'" '+'data-page="'+id+'"'+'><span class="more-icon'+(id==="membership"?" more-sijak":"")+'">'+(moreLogos[id]?'<img src="'+moreLogos[id]+'" alt="" aria-hidden="true">':navIcon(item.icon))+'</span><span class="more-row-label">'+item.title+'</span>'+(note?'<span class="more-note">'+esc(note)+'</span>':'')+'<span class="more-chevron">'+navIcon("M9 18l6-6-6-6")+'</span></button>'
};
// One discoverable destination for secondary tools, using the same flat list
// row pattern as account settings rather than competing dashboard buttons.
const moreGroup=(title,rows)=>rows.length?'<section class="more-group" aria-label="'+esc(title)+'"><h2>'+esc(title)+'</h2>'+rows.join("")+'</section>':'';
const moreTool=(title,icon,attributes,description='')=>'<button type="button" class="more-row more-tool" '+attributes+'><span class="more-icon">'+navIcon(icon)+'</span><span class="more-row-label">'+esc(title)+(description?'<small>'+esc(description)+'</small>':'')+'</span><span class="more-chevron">'+navIcon("M9 18l6-6-6-6")+'</span></button>';
const isManager=()=>{const membership=me.memberships.find(x=>x.academies.id===dash.academy.id);return ['owner','admin'].includes(membership?.role)};
const academyCard=a=>'<button type="button" class="academy-card" data-action="more-open" data-page="academy" aria-label="'+(isManager()?'Editar mi academia':'Mi academia')+'"><span class="academy-card-icon">'+academyLogoImage(a.logo_data)+'</span><span class="academy-card-content"><small>Mi academia</small><strong>'+esc(a.name)+'</strong><span>'+esc(a.city||a.country||'')+'</span></span><span class="academy-card-edit">'+navIcon(isManager()?'M12 20h9 M16 4l4 4-11 11H5v-4z':'M9 18l6-6-6-6')+'</span></button>';
const moreMenu=(d,paid)=>{
 const manager=isManager();
 const community=[...(manager?[moreTool("SIJAK Chat","M4 4h16v12H9l-5 4z M8 8h8 M8 12h5",'data-community="inbox"',"Alumnos e interesados"),moreRow("portal")]:[]),moreRow("invites")];
 return '<nav class="more-menu" aria-label="Opciones de Más">'+academyCard(d.academy)+
 moreGroup("Comunidad",community)+
 moreGroup("Gestión",manager&&paid?[moreTool("Actividad","M3 3v18h18 M7 17v-5 M12 17V7 M17 17v-8",'data-ui="activity-report"',"Asistencia y retención")]:[])+
 moreGroup("Configuración",[moreRow("membership",Date.parse(d.academy.trial_until)>Date.now()&&!(Date.parse(d.academy.paid_until)>Date.now())?"Prueba":paid?"Activa":"Pendiente"),moreRow("mp",!merchantBillingEnabled?"No disponible":d.connected?"Conectado":"Sin conectar"),moreRow("whatsapp","Contacto público"),moreRow("account")])+'</nav>';
};
const editInput=(label,name,value='',type='text',attrs='')=>'<label>'+label+'<input type="'+type+'" name="'+name+'" value="'+esc(value)+'" '+attrs+'></label>';
const editSelect=(label,name,values,selected)=>'<label>'+label+'<select name="'+name+'" required><option value="">Selecciona</option>'+values.map(([v,l])=>'<option value="'+esc(v)+'" '+(String(v)===String(selected)?'selected':'')+'>'+esc(l)+'</option>').join('')+'</select></label>';
const sameOptions=values=>values.map(v=>[v,v]);
const roles=["Dueño/a de academia","Instructor/a","Administrador/a","Otro"];
const academyForm=a=>form('academies/edit',logoField(a.logo_data)+editInput('Nombre de la academia','name',a.name,'text','required minlength="2" maxlength="120"')+editInput('País','country',a.country,'text','required maxlength="80"')+editInput('Ciudad / comuna','city',a.city,'text','required maxlength="100"')+disciplinePicker((a.disciplines?.length?a.disciplines:[a.discipline]).filter(Boolean))+editSelect('Cantidad aproximada de alumnos','student_range',sameOptions(["1–20","21–50","51–100","101–200","Más de 200","Aún sin alumnos"]),a.student_range)+editInput('Correo de contacto','contact_email',a.contact_email||'','email','maxlength="254"'),'Guardar cambios');
const profileForm=p=>form('account/profile',editInput('Nombre y apellido','full_name',p.full_name||'','text','required minlength="2" maxlength="160" autocomplete="name"')+editInput('Teléfono','phone',p.phone||'','tel','maxlength="30" autocomplete="tel"')+editSelect('Función','occupation',sameOptions(roles),p.occupation),'Guardar cambios');
const passwordFields=()=>editInput('Contraseña actual','current_password','','password','required autocomplete="current-password" maxlength="128"')+editInput('Nueva contraseña','password','','password','required autocomplete="new-password" maxlength="128"')+passwordChecklist()+editInput('Repetir contraseña','confirm_password','','password','required autocomplete="new-password" maxlength="128"')+'<p id="password-match" class="password-match" aria-live="polite"></p>';
const editIcon=(label,key,id='')=>'<button type="button" class="ui-edit" data-ui="'+key+'" data-id="'+esc(id)+'" aria-label="'+label+'" title="'+label+(key==='new-student'?' · Mantén pulsado para importar':'')+'">'+navIcon('M12 20h9 M16 4l4 4-11 11H5v-4z')+'</button>';
const moreSection=(title,content)=>'<section class="more-section"><h2>'+title+'</h2>'+content+'</section>';
const infoList=rows=>'<dl class="more-info">'+rows.map(([name,value])=>'<div><dt>'+esc(name)+'</dt><dd>'+esc(value||"—")+'</dd></div>').join("")+'</dl>';
const memberStyle='<style>.member-catalog{max-width:720px;margin:0 auto 32px}.member-catalog .member-hero{background:#111213;color:#f5f6ee;border-radius:12px;padding:24px;margin:0 0 24px}.member-catalog .member-hero img{width:34px;height:34px;object-fit:contain}.member-catalog .member-hero h2{font-size:26px;letter-spacing:-.04em;line-height:1.2;margin:12px 0 8px;color:inherit}.member-catalog .member-hero p{color:#c4c8bd;font-size:14px;margin:8px 0;line-height:1.5}.member-catalog .member-price{font-size:38px;font-weight:600;letter-spacing:-.05em;margin:16px 0 8px}.member-catalog .member-price small{font-size:14px;letter-spacing:0;font-weight:400;color:#c4c8bd}.member-catalog .member-status{display:inline-block;color:#111213;background:#c6ff00;border-radius:24px;font-size:12px;font-weight:600;padding:5px 10px;margin-top:8px}.member-catalog .member-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin:12px 0 26px}.member-catalog .member-tile{display:flex;flex-direction:column;align-items:flex-start;justify-content:flex-start;gap:10px;text-align:left;background:#fdfdfb;color:#111213;border:1px solid #d5d6ce;border-radius:8px;padding:15px;min-height:140px;white-space:normal;line-height:1.3}.member-catalog .member-tile svg{width:27px;height:27px;stroke:#111213}.member-catalog .member-tile strong{font-size:17px}.member-catalog .member-tile small{font-size:13px;color:#62665e;font-weight:400}.member-catalog .member-list{padding:0;margin:12px 0 26px;list-style:none}.member-catalog .member-list li{display:flex;align-items:center;gap:12px;padding:13px 0;border-bottom:1px solid #d5d6ce}.member-catalog h2{font-size:19px;font-weight:600;letter-spacing:-.025em;margin:0 0 12px}.member-catalog .member-next{font-size:14px;color:#62665e;margin:0 0 16px}.member-catalog .member-next-row{display:flex;align-items:center;justify-content:space-between;padding:15px 0;border-bottom:1px solid #d5d6ce;font-size:15px;gap:12px}.member-catalog .member-next-row small{font-size:12px;color:#62665e}.member-catalog .member-cta{background:#c6ff00;border:0;color:#111213;border-radius:6px;min-height:48px;width:100%;font-weight:600;margin-top:14px}.member-catalog .member-hero .member-cta{margin-bottom:0}.member-catalog .member-check svg{width:20px;height:20px;stroke:#111213}.member-catalog .member-hero-logo{display:flex;align-items:center;gap:10px;font-weight:600}.member-catalog .member-tile:focus-visible{outline:2px solid #111213;outline-offset:2px}@media(max-width:360px){.member-catalog .member-hero{padding:18px}.member-catalog .member-tile{padding:12px}}</style>';
const membershipCatalog=()=>me.membershipPlans||[{id:'dojo',name:'Dojo',price:Number(me.price)||29990,students:100},{id:'academia',name:'Academia',price:44990,students:200}];
const billingDate=v=>Number.isFinite(Date.parse(v))?new Intl.DateTimeFormat('es-CL',{day:'numeric',month:'long',year:'numeric',timeZone:'America/Santiago'}).format(new Date(v)):'—';
const membershipPlanName=(subscription)=>membershipCatalog().find(p=>p.price===Number(subscription?.amount))?.name||'SIJAK CRM';
const billingCss='<style>.billing-view{max-width:720px;margin:0 auto 28px}.billing-view h2{font-size:19px;margin:26px 0 10px}.billing-plan{background:#111213;color:#f5f6ee;border-radius:18px;padding:22px;margin-bottom:18px}.billing-plan h2{color:inherit;margin:0;font-size:22px}.billing-plan-head{display:flex;justify-content:space-between;align-items:center;gap:12px}.billing-status{font-size:13px;color:#c6ff00}.billing-price{font-size:36px;font-weight:600;margin:20px 0 6px;letter-spacing:-.04em}.billing-price small{font-size:14px;font-weight:400;letter-spacing:0}.billing-plan p,.billing-plan small{color:#c4c8bd}.billing-trial-line{display:flex;align-items:center;justify-content:space-between;gap:6px;white-space:nowrap;color:#c6ff00;font-size:clamp(10px,2.6vw,14px);font-weight:500;margin:14px 0 0}.billing-progress{height:5px;background:#40413c;border-radius:8px;margin:12px 0}.billing-progress span{height:100%;display:block;background:#c6ff00;border-radius:8px}.billing-action{width:100%;min-height:50px;background:#c6ff00;color:#111213;display:block;border:0;border-radius:10px;font-weight:700;margin:16px 0 0}.billing-action:disabled{background:#e5e7e0;color:#565950}.billing-view .billing-links{background:#fff;border-radius:12px;padding:0 16px;margin:0}.billing-links .more-row{width:100%;text-align:left}.billing-view .billing-line{min-height:52px;display:flex;align-items:center;justify-content:space-between;gap:8px;border-bottom:1px solid #d8d9d1;padding:10px 0}.billing-view .billing-line small{color:#62665e}.billing-view .billing-empty{color:#62665e;padding:12px 0}.billing-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}.billing-option{background:white;border:1px solid #d8d9d1;border-radius:15px;padding:20px;display:flex;flex-direction:column}.billing-option h2{margin:0}.billing-option .billing-price{font-size:31px}.billing-option ul{list-style:none;padding:0;margin:16px 0;display:grid;gap:10px;font-size:14px}.billing-option li:before{content:"✓";margin-right:9px}.billing-option .billing-action{margin-top:auto}.billing-option.current{border:2px solid #111213}.billing-option.recommended{border:2px solid #a3d800;box-shadow:0 0 0 1px #c6ff00}.billing-option-head{display:flex;align-items:center;justify-content:space-between;gap:8px}.billing-recommended{background:#c6ff00;color:#111213;padding:5px 9px;border-radius:5px;font-weight:700;font-size:12px;line-height:1.3;white-space:nowrap}.billing-option:not(.recommended) .billing-action:not(:disabled){background:#111213;color:white}.billing-option .plan-current{font-size:13px;color:#555952;margin-top:6px}.billing-cancel{display:block;width:auto;min-height:44px;margin:16px auto 0;padding:10px 14px;background:#fff5f5;color:#9c2929;border:1px solid #e6bebe;border-radius:10px;font-size:14px;font-weight:650;text-align:center;text-decoration:none}.billing-cancel:focus-visible{outline:2px solid #9c2929;outline-offset:2px}.billing-help{font-size:14px;color:#62665e;line-height:1.5;margin:15px 0}.billing-method{display:flex;align-items:center;gap:12px;min-height:52px}.billing-method img{width:34px;height:34px;object-fit:contain}.billing-method span{display:block}.billing-method small{color:#62665e}.billing-method .billing-coming{margin-left:auto;font-size:13px}.billing-card{background:#fff;border:1px solid #d8d9d1;border-radius:12px;padding:14px;margin:8px 0 18px}.billing-card-row{display:flex;align-items:center;gap:12px;min-height:44px}.billing-card-row svg{width:24px;height:24px;flex:none}.billing-card-row strong,.billing-card-row small{display:block}.billing-card-row small{color:#62665e;font-size:13px;margin-top:4px}.billing-card-actions{display:flex;gap:16px;flex-wrap:wrap;margin-top:10px}.billing-card-actions button,.billing-card summary{min-height:44px;padding:10px 14px;background:#fff;border:1px solid #d5d7ce;border-radius:10px;color:#111213;font-weight:650;font-size:14px;cursor:pointer;text-decoration:none}.billing-card-actions .remove-card{color:#9c2929}.billing-card .billing-add{display:flex;align-items:center;gap:8px;list-style:none}.billing-card summary::-webkit-details-marker{display:none}.billing-card .billing-plan-choice{display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;background:#f5f6ee;border:1px solid #d8d9d1;border-radius:8px;min-height:48px;margin:8px 0;padding:10px;font-size:14px;font-weight:600;text-align:left}.billing-card .billing-help{margin:8px 0}.billing-card #membership-card-editor:empty{display:none}.billing-card:has(#membership-card-editor:not(:empty))>.billing-card-actions,.billing-card:has(#membership-card-editor:not(:empty))>details{display:none}.billing-card .embedded-checkout{margin:0}.billing-card .embedded-checkout .more-heading h2{margin:0}.billing-card .embedded-checkout .checkout-summary{padding:14px;margin:8px 0 14px}.billing-card #membership-card-editor:not(:empty){margin-top:16px;border-top:1px solid #d8d9d1;padding-top:16px}.billing-manage{width:100%;display:flex;align-items:center;justify-content:space-between;min-height:52px;background:none;border:0;border-bottom:1px solid #d8d9d1;font-weight:600;text-align:left;padding:10px 0}.billing-manage:disabled{color:#686c62}.billing-manage svg{width:20px;height:20px}@media(max-width:640px){.billing-grid{grid-template-columns:1fr}}</style>';
const canCancelMembership=platform=>isManager()&&billingEnabled&&platform?.provider_id&&['authorized','paused','pending'].includes(platform.status);
const cancelMembershipButton=platform=>canCancelMembership(platform)?'<button type="button" class="billing-cancel" data-action="cancel" data-id="'+esc(platform.id)+'">Cancelar suscripción</button>':'';
function memberCatalog(a,paid,platform){
 const canChoose=isManager()&&billingEnabled&&!platform,canChange=isManager()&&billingEnabled&&platform?.provider_id&&['authorized','paused','pending'].includes(platform.status);
 const current=membershipCatalog().find(p=>p.price===Number(platform?.amount));
 return billingCss+'<section class="billing-view"><div class="billing-grid">'+membershipCatalog().slice().sort((a,b)=>Number(b.price)-Number(a.price)).map(p=>'<article class="billing-option'+(current?.id===p.id?' current':'')+(p.id==='academia'?' recommended':'')+'"><div class="billing-option-head"><h2>'+esc(p.name)+'</h2>'+(p.id==='academia'?'<span class="billing-recommended">Recomendada</span>':'')+'</div>'+(current?.id===p.id?'<span class="plan-current">Plan actual</span>':'')+'<div class="billing-price">'+clp(p.price)+' <small>CLP / mes</small></div><ul><li>Gestión de alumnos</li><li>Agenda y asistencia</li><li>Cuotas y cobros</li><li>Referidos</li><li>Diseñado para hasta '+p.students+' alumnos</li></ul>'+(current?.id===p.id?'<button class="billing-action" disabled>Plan actual</button>':canChoose?'<button class="billing-action" data-action="subscribe-platform" data-plan="'+p.id+'">Elegir '+esc(p.name)+'</button>':canChange?'<button class="billing-action" data-action="switch-membership" data-id="'+esc(platform.id)+'" data-plan="'+p.id+'">'+(p.price>Number(platform.amount)?'Mejorar plan':'Cambiar plan')+'</button>':'<button class="billing-action" disabled>Elegir '+esc(p.name)+'</button>')+'</article>').join('')+'</div><p class="billing-help">'+(!billingEnabled?'Contratación en configuración. No se realizarán cobros.':!isManager()?'Solo el administrador puede gestionar la membresía.':paid&&!platform?'Contrata ahora. Conservas el acceso vigente y el primer cobro se programa para después de su vencimiento.':platform?'Si cambias de plan, se cancela la renovación anterior. Conservas tu acceso vigente y puedes contratar el nuevo plan ahora.':'Renovación mensual. Cancela cuando quieras.')+'</p>'+cancelMembershipButton(platform)+'</section>';
}
function membershipPaymentCard(platform){
 const manager=isManager(),linked=Boolean(platform?.provider_id),canManage=canCancelMembership(platform),pending=platform?.status==='pending';
 const cardIcon=navIcon('M3 6h18v12H3z M3 10h18 M7 15h4');
 const summary='<div class="billing-card-row">'+cardIcon+'<div><strong id="membership-card-label">'+(linked?(pending?'Autorización pendiente':'Tarjeta de suscripción'):platform?'Suscripción pendiente de confirmación':'Sin tarjetas registradas')+'</strong><small id="membership-card-caption">'+(linked?(pending?'Mercado Pago aún no confirma el medio de pago':'Método de pago vinculado'):(platform?'Revisa el estado antes de contratar nuevamente':'Agrega un método de pago para renovar tu membresía.'))+'</small></div></div>';
 const actions=canManage?'<div class="billing-card-actions">'+(!pending?'<button type="button" data-action="manage-card">Editar tarjeta</button>':'')+'<button type="button" class="remove-card" data-action="remove-card" data-id="'+esc(platform.id)+'">Eliminar '+(pending?'solicitud':'tarjeta')+'</button></div>':manager&&!platform&&billingEnabled?'<details><summary class="billing-add">+ Añadir tarjeta</summary><p class="billing-help">Elige el plan que quieres autorizar. Conservas tu acceso vigente.</p>'+membershipCatalog().slice().sort((a,b)=>Number(b.price)-Number(a.price)).map(p=>'<button type="button" class="billing-plan-choice" data-action="add-membership-card" data-plan="'+esc(p.id)+'"><span>'+esc(p.name)+'</span><span>'+clp(p.price)+' / mes</span></button>').join('')+'</details>':manager&&!billingEnabled?'<p class="billing-help">Método de pago no disponible por el momento.</p>':'';
 return '<section class="billing-card" aria-label="Tarjeta de pago">'+summary+actions+'<div id="membership-card-editor"></div></section>';
}
async function loadMembershipCardSummary(platform){
 const label=$('#membership-card-label'),caption=$('#membership-card-caption');
 if(!label||!caption||!canCancelMembership(platform)||platform.status==='pending')return;
 try{
  const v=await api('membership/card-summary?academy='+encodeURIComponent(academy));
  if(!label.isConnected)return;
  if(v.brand)label.textContent=v.brand+(v.last_four?' •••• '+v.last_four:'');
  else if(v.last_four)label.textContent='Tarjeta •••• '+v.last_four;
 }catch{} // Keep the verified local subscription state if provider lookup fails.
}
function polishedMembershipView(d,a,paid,platform,subs){
 const now=Date.now(),active=Date.parse(a.paid_until)>now,trial=Date.parse(a.trial_until)>now&&!active,days=trial?Math.min(30,Math.max(1,Math.ceil((Date.parse(a.trial_until)-now)/86400000))):0,manager=isManager();
 const latest=platform||subs.filter(s=>s.kind==='platform'&&s.status==='cancelled').sort((x,y)=>Date.parse(y.created_at)-Date.parse(x.created_at))[0];
 const label=trial?'En prueba':active?(platform?'Activa':'Sin renovación'):platform?'Pendiente':'Sin membresía';
 const price=platform?.amount||latest?.amount||Math.min(...membershipCatalog().map(p=>Number(p.price)));
 const state=trial?(platform?'Prueba gratuita · '+membershipPlanName(platform):'Prueba gratuita'):latest?membershipPlanName(latest):'Sin plan contratado';
 
 return billingCss+'<div class="billing-view"><section class="billing-plan"><div class="billing-plan-head"><h2>'+esc(state)+'</h2>'+(trial?'':'<span class="billing-status">'+label+'</span>')+'</div><div class="billing-price">'+(!platform&&!latest?'<small>Desde </small>':'')+clp(price)+'<small> CLP / mes</small></div>'+(trial?'<div class="billing-trial-line"><span>Día '+(31-days)+' de 30</span><span>Finaliza el '+billingDate(a.trial_until)+'</span></div><div class="billing-progress" role="progressbar" aria-label="Días restantes de prueba" aria-valuemin="0" aria-valuemax="30" aria-valuenow="'+days+'"><span style="width:'+(days/30*100)+'%"></span></div>':active?'<p>Acceso hasta '+billingDate(a.paid_until)+'</p>':'<p>'+ (platform?'Esperando confirmación del pago.':'Selecciona un plan para continuar.')+'</p>')+'<button class="billing-action" data-action="more-open" data-page="plans">'+(platform?'Mejorar o cambiar plan':'Ver planes')+'</button></section><h2>Método de pago</h2><div class="billing-method"><img src="'+moreLogos.mp+'" alt=""><strong>Mercado Pago</strong></div>'+membershipPaymentCard(platform)+'<button type="button" class="billing-manage" data-action="more-open" data-page="billingHistory">Historial de pagos '+navIcon('M9 18l6-6-6-6')+'</button>'+cancelMembershipButton(platform)+'</div>';
}
function membershipHistory(d,subs){
 const records=d.crm_payments.filter(p=>subs.some(s=>s.kind==='platform'&&s.id===p.subscription_id)).sort((x,y)=>Date.parse(y.approved_at||y.created_at)-Date.parse(x.approved_at||x.created_at));
 const statuses={approved:'Pagado',pending:'Pendiente',in_process:'En proceso',rejected:'Rechazado',cancelled:'Cancelado',refunded:'Reembolsado',charged_back:'Contracargo',failed:'Fallido'};
 return billingCss+'<section class="billing-view">'+(records.length?records.map(p=>'<div class="billing-line"><div>'+esc(billingDate(p.approved_at||p.created_at))+'<br><small>'+esc(statuses[p.status]||p.status)+'</small></div><strong>'+clp(p.amount)+'</strong></div>').join(''):'<p class="billing-empty">Aún no hay pagos.</p>')+'</section>';
}
function moreDetail(d,a,paid,badge,billing,platform,subs){
 if(morePage==="portal")return '<button data-community="inbox" class="community-link">SIJAK Chat · Interesados</button>'+portalManagerView(a);
 if(morePage==="academy")return isManager()?(paid&&!d.crm_classes.length&&!d.crm_plans.length&&!d.crm_students.length?'<button class="context-tool setup-tool" type="button" data-community="launch">'+navIcon("M12 5v14 M5 12h14")+'Configurar primera clase y página</button>':'')+'<section class="ui-form">'+academyForm(a)+'</section>'+uiRow('Cinturones y grados','','','belt-catalogs')+uiRow('Equipo e invitaciones','','','team'):(a.logo_data?'<div class="logo-readonly">'+academyLogoImage(a.logo_data)+'</div>':'')+infoList([["Nombre",a.name],["País",a.country],["Ciudad",a.city],["Disciplinas",(a.disciplines?.length?a.disciplines:[a.discipline]).filter(Boolean).join(", ")],["Alumnos",a.student_range],["Contacto",a.contact_email]]);
 if(morePage==="membership")return polishedMembershipView(d,a,paid,platform,subs)+(testBillingEnabled&&isManager()?'<button class="secondary" data-action="test-checkout">Probar checkout de Mercado Pago</button>':'');
 if(morePage==="plans")return memberCatalog(a,paid,platform);
 if(morePage==="cards")return polishedMembershipView(d,a,paid,platform,subs);
 if(morePage==="billingHistory")return membershipHistory(d,subs);
 if(morePage==="mp")return '<div class="member-catalog">'+memberStyle+'<section class="member-hero"><div class="member-hero-logo"><img src="'+moreLogos.mp+'" alt="">Mercado Pago</div><h2>'+(d.connected?'Cuenta conectada':'Conecta tu cuenta')+'</h2><p>Recibe las cuotas de tus alumnos en la cuenta de tu academia.</p></section>'+(!merchantBillingEnabled?'<p class="member-next">La integración de cobros todavía no está habilitada.</p>':!paid?'<p class="member-next">Necesitas una membresía vigente para conectar tu cuenta.</p>':isManager()?'<button class="member-cta" data-action="connect">'+(d.connected?'Renovar conexión':'Conectar Mercado Pago')+'</button>':'<p class="member-next">Solo el administrador puede conectar la cuenta.</p>')+'</div>';
 if(morePage==="whatsapp")return '<p>Publica el WhatsApp de tu academia para que puedan escribirte desde el buscador y tu página.</p>'+(isManager()?'<button class="portal-cta" data-action="more-open" data-page="portal">Configurar contacto público</button>':'<p>Pídele a la administración que configure el número.</p>');
 if(morePage==="invites")return isManager()?referralNav()+'<p class="muted">Selecciona un programa para ver sus invitaciones.</p>':uiEmpty("Solo administradores pueden gestionar referidos.");
 if(morePage==="account"){const p=me.profile||{};return '<section class="account-view"><div class="account-profile"><h2>'+esc(p.full_name||"Datos personales")+'</h2>'+infoList([['Función',p.occupation],['Teléfono',p.phone],['Correo electrónico',me.email]])+uiButton('Editar datos personales','edit-profile')+'</div>'+(p.can_change_credentials===false?'':'<div class="ui-group">'+uiRow("Cambiar correo electrónico","","","edit-email")+uiRow("Cambiar contraseña","","","edit-password")+'</div>')+'<button type="button" class="secondary more-logout" data-action="logout">Cerrar sesión</button></section>';}

 return moreMenu(d,paid)
}
const moreHeading=()=>'<div class="more-heading"><button class="more-back" type="button" aria-label="Volver" data-action="more-back">'+navIcon("M15 18l-6-6 6-6")+'</button><h1>'+moreItems[morePage].title+'</h1></div>';


// Mobile-first operational workspace; billing authorization remains server-side.
const STUDENT_PAGE_SIZE=30;
let studentPage=0,studentView="list",viewGesture=null;
let uiDetail=null,studentSearch='',agendaMode='Semana',agendaDay='',financeMonth='',sessionView='Lista';
const monthShift=(m,n)=>{const d=new Date(m+'-01T12:00:00Z');d.setUTCMonth(d.getUTCMonth()+n);return d.toISOString().slice(0,7)};
const uiButton=(label,key,id='')=>'<button type="button" class="ui-primary" data-ui="'+key+'" data-id="'+esc(id)+'">'+label+'</button>';
const dayFormat=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Santiago',year:'numeric',month:'2-digit',day:'2-digit'});
const uiDay=x=>!Number.isFinite(Date.parse(x))&&typeof x!=='number'?'':dayFormat.format(new Date(x));
// The dashboard previews only the nearest occurrence of each named class.
const nextDistinctClasses=(classes,now)=>{const seen=new Set();return classes.filter(c=>Date.parse(c.starts_at)>=now).sort((x,y)=>Date.parse(x.starts_at)-Date.parse(y.starts_at)).filter(c=>{const key=String(c.name||'').trim().replace(/\s+/g,' ').toLocaleLowerCase('es');if(seen.has(key))return false;seen.add(key);return true}).slice(0,5)};
const shiftDay=(d,n)=>{const x=new Date(d+'T12:00:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10)};
const localTime=x=>new Date(x).toLocaleTimeString('es-CL',{hour:'2-digit',minute:'2-digit',timeZone:'America/Santiago'});
const agendaTime=x=>new Intl.DateTimeFormat('es-CL',{hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'America/Santiago'}).format(new Date(x));
const paymentLabel=s=>({approved:'Aprobado',authorized:'Autorizada',pending:'Pendiente',paid:'Pagado',rejected:'Rechazado',cancelled:'Cancelado',failed:'Fallido',refunded:'Devuelto',in_process:'En proceso',creating:'En preparación',paused:'Pausada'}[s]||String(s||'—'));
const uiEmpty=title=>'<p class="ui-empty">'+esc(title)+'</p>';
const agendaEmpty=(day,mode)=>{
 const message=mode==='Día'?'No hay actividades programadas para este '+fmtDay(day,{weekday:'long'}):mode==='Semana'?'No hay actividades programadas esta semana':'No hay actividades programadas en este mes';
 return '<section class="ui-empty ui-agenda-empty">'+navIcon('M4 5h16v16H4z M8 3v4 M16 3v4 M4 10h16 M9 15h2 M14 15h2')+'<h2>'+esc(message)+'</h2><p>Las clases y eventos que programes aparecerán aquí.</p>'+'</section>';
};
const uiRow=(title,sub,tail='',action='',id='')=>'<'+(action?'button type="button" data-ui="'+action+'" data-id="'+esc(id)+'"':'div')+' class="ui-row"><span class="ui-row-text"><strong>'+esc(title)+'</strong>'+(sub?'<small>'+esc(sub)+'</small>':'')+'</span>'+(tail?'<span class="ui-row-tail">'+esc(tail)+'</span>':'')+(action?navIcon('M9 18l6-6-6-6'):'')+'</'+(action?'button':'div')+'>';
const instructorNames=(c,roster)=>(c?.instructor_ids||[]).map(id=>roster?.find(x=>x.id===id)?.name||'Instructor no disponible');
const initials=name=>name.split(/\s+/).filter(Boolean).slice(0,2).map(x=>x[0]).join('').toUpperCase();
const shortInstructor=name=>{const parts=name.split(/\s+/).filter(Boolean);return name==='Instructor no disponible'?name:parts.length>1?parts[0]+' '+parts.at(-1)[0]+'.':name};
const instructorLine=(c,roster,full=false)=>{const names=instructorNames(c,roster);if(!names.length)return full?'<p class="instructor-detail muted">Sin instructor asignado</p>':'';const label=names.length===1?'Instructor: ':'Instructores: ';return '<span class="instructor-line'+(full?' instructor-detail':'')+'" aria-label="'+esc(label+names.join(', '))+'"><span class="instructor-avatars" aria-hidden="true">'+names.slice(0,2).map(n=>'<span>'+esc(initials(n))+'</span>').join('')+(names.length>2?'<span>+'+(names.length-2)+'</span>':'')+'</span><span>'+esc(label+(full?names.join(', '):names.slice(0,2).map(shortInstructor).join(', ')+(names.length>2?' +'+(names.length-2):'')))+'</span></span>'};
const instructorPicker=(d,c)=>{const roster=d.instructors;if(!Array.isArray(roster))return '<p class="muted">No pudimos cargar los instructores. La asignación existente se conservará.</p>';if(!roster.length)return '<p class="muted">No hay instructores disponibles en tu equipo.</p>';const ids=c?.instructor_ids||[];return '<fieldset class="instructor-picker"><legend>Instructores</legend><input type="hidden" name="instructor_selection" value="yes">'+(ids.some(id=>!roster.some(x=>x.id===id))?'<p class="muted">Los miembros que ya no están en el equipo se quitarán al guardar.</p>':'')+roster.map(x=>'<label><input type="checkbox" name="instructor_ids" value="'+esc(x.id)+'" '+(ids.includes(x.id)?'checked':'')+'><span>'+esc(x.name)+'</span></label>').join('')+'</fieldset>'};
const eventTypes={championship:'Campeonato',exam:'Examen',seminar:'Seminario'};
const addIcons={student:'M16 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2 M9.5 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M19 8v6 M16 11h6',import:'M12 3v12 M7 10l5 5 5-5 M4 15v5h16v-5',class:'M4 5h16v16H4z M8 3v4 M16 3v4 M4 10h16 M9 15h6',event:'M12 3l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3l-5.6 2.9 1.1-6.2L3 9.6l6.2-.9z',pay:'M3 6h18v12H3z M3 10h18 M7 15h3',plus:'M12 5v14 M5 12h14'};
const uiAdd=(label,items,iconsOnly=false)=>'<details class="ui-add-menu'+(iconsOnly?' icons-only':'')+'"><summary class="ui-add" aria-label="'+esc(label)+'" title="'+esc(label)+'">'+navIcon(addIcons.plus)+'</summary><div class="ui-add-options" role="group" aria-label="'+esc(label)+'">'+items.map(([key,title,icon])=>'<button type="button" data-ui="'+key+'" aria-label="'+esc(title)+'" title="'+esc(title)+'">'+navIcon(addIcons[icon]||addIcons.plus)+(iconsOnly?'':'<span>'+esc(title)+'</span>')+'</button>').join('')+'</div></details>';
const eventLocalValue=x=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Santiago',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(x)).replace(' ','T');
const eventForm=(event,day)=>form('agenda-events','<input type="hidden" name="action" value="'+(event?'edit':'create')+'">'+(event?'<input type="hidden" name="id" value="'+esc(event.id)+'">':'')+editSelect('Tipo de evento','event_type',Object.entries(eventTypes),event?.event_type||'')+editInput('Nombre del evento','name',event?.name||'','text','required minlength="2" maxlength="120"')+editInput('Fecha y hora','starts_at',event?eventLocalValue(event.starts_at):day+'T18:00','datetime-local','required')+editInput('Lugar (opcional)','location',event?.location||'','text','maxlength="200"'),event?'Guardar cambios':'Crear evento');
const metricLine=items=>'<div class="ui-metric-line">'+items.map(([label,value])=>'<div><small>'+label+'</small><strong>'+esc(String(value))+'</strong></div>').join('')+'</div>';
const fmtDay=(d,options)=>new Intl.DateTimeFormat('es-CL',{...options,timeZone:'UTC'}).format(new Date(d+'T12:00:00Z'));
const uiHeading=(title,extra="")=>'<div class="more-heading"><button type="button" class="more-back" data-ui="back" aria-label="Volver">'+navIcon('M15 18l-6-6 6-6')+'</button><h1>'+esc(title)+'</h1>'+extra+'</div>';
const academyDisciplines=a=>[...new Set((a.disciplines?.length?a.disciplines:[a.discipline]).filter(Boolean))];
const blackRanks=n=>Array.from({length:n},(_,i)=>'Negro · '+(i+1)+'º Dan');
const beltDefaults={
 'Taekwon-Do ITF':['Blanco · 10º Gup','Blanco punta amarilla · 9º Gup','Amarillo · 8º Gup','Amarillo punta verde · 7º Gup','Verde · 6º Gup','Verde punta azul · 5º Gup','Azul · 4º Gup','Azul punta roja · 3º Gup','Rojo · 2º Gup','Rojo punta negra · 1º Gup',...blackRanks(9)],
 'Taekwondo WT':['Blanco','Amarillo','Verde','Azul','Rojo','Negro',...blackRanks(9)],
 'Karate':['Blanco','Amarillo','Naranja','Verde','Azul','Marrón',...blackRanks(10)],
 'Judo':['Blanco','Amarillo','Naranja','Verde','Azul','Marrón',...blackRanks(10)],
 'Jiu-jitsu brasileño (BJJ)':['Blanco','Gris','Amarillo','Naranja','Verde','Azul','Morado','Marrón','Negro','Coral','Rojo'],
 'Aikido':['Blanco','Amarillo','Naranja','Verde','Azul','Marrón',...blackRanks(8)]
};
const beltOptions=(a,d)=>Object.hasOwn(a.belt_catalogs||{},d)?a.belt_catalogs[d]:(Object.hasOwn(beltDefaults,d)?beltDefaults[d]:[]);
const beltColor=rank=>{const v=String(rank||'').toLowerCase();return [['blanco','#fff'],['amarillo','#e9bd29'],['naranja','#ed8c28'],['verde','#25884d'],['azul','#295bbd'],['morado','#7b489b'],['marrón','#79533a'],['rojo','#c84539'],['negro','#171819'],['gris','#9b9b9b'],['coral','#e17b6e']].find(([k])=>v.startsWith(k))?.[1]||'#d8d9d1'};
const beltMark=rank=>{if(!rank)return '';const tip=String(rank).match(/\bpunta\s+(\w+)/i)?.[1],base=beltColor(rank),accent=tip?beltColor(({amarilla:'amarillo',roja:'rojo',negra:'negro',blanca:'blanco',morada:'morado',naranja:'naranja'})[tip.toLowerCase()]||tip):null;return '<span class="belt-mark" aria-hidden="true" style="background:'+(accent?'linear-gradient(to right,'+base+' 0 76%,'+accent+' 76% 100%)':base)+'"></span>'};
const studentAge=(birth,today=uiDay(Date.now()))=>{if(typeof birth!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(birth)||birth>today)return null;const parsed=new Date(birth+'T00:00:00Z');if(!Number.isFinite(parsed.getTime())||parsed.toISOString().slice(0,10)!==birth)return null;return Number(today.slice(0,4))-Number(birth.slice(0,4))-(today.slice(5)<birth.slice(5)?1:0)};
const studentClassSchedules=(student,classes,bookings,now)=>{const grouped=new Map();for(const c of classes.filter(c=>bookings.some(b=>b.class_id===c.id&&b.student_id===student.id)).sort((a,b)=>Date.parse(a.starts_at)-Date.parse(b.starts_at))){if(!grouped.has(c.name))grouped.set(c.name,[]);grouped.get(c.name).push(c)}return [...grouped].map(([name,items])=>{const upcoming=items.filter(c=>Date.parse(c.starts_at)>=now),relevant=upcoming.length?upcoming:items.slice(-1),byTime=new Map();for(const c of relevant){const time=agendaTime(c.starts_at),day=fmtDay(uiDay(c.starts_at),{weekday:'short'});if(!byTime.has(time))byTime.set(time,new Set());byTime.get(time).add(day)}return {name,id:relevant[0].id,schedule:[...byTime].map(([time,days])=>[...days].join(' · ')+' · '+time).join(' / ')}})};
const whatsappReminder=(student,amount)=>{let phone=String(student.phone||'').replace(/[^0-9]/g,'');if(phone.length===9&&phone.startsWith('9'))phone='56'+phone;if(!/^\d{10,15}$/.test(phone))return '';return 'https://wa.me/'+phone+'?text='+encodeURIComponent('Hola '+student.name+', te compartimos un recordatorio de tu saldo pendiente de '+clp(amount)+'. Gracias.')};
const studentGroups=(student,classes,bookings)=>[...new Set(classes.filter(c=>bookings.some(b=>b.class_id===c.id&&b.student_id===student.id)).map(c=>c.name).filter(Boolean))];
const oldestDue=(student,dues)=>dues.filter(x=>x.student_id===student.id&&x.status==='pending').sort((a,b)=>String(a.due_on).localeCompare(String(b.due_on))||String(a.id).localeCompare(String(b.id)))[0];
const swipeDirection=(dx,dy)=>Math.abs(dx)>=48&&Math.abs(dx)>Math.abs(dy)*1.35?(dx>0?'pay':'belt'):null;
const studentCard=(a,s,today,classes=[],bookings=[],dues=[],mayPay=false)=>{
 const age=studentAge(s.birth_date,today),disciplines=academyDisciplines(a),grades=disciplines.filter(d=>s.belt_grades?.[d]),groups=studentGroups(s,classes,bookings),due=mayPay?oldestDue(s,dues):null;
 const beltText=grades.length?grades.map(d=>s.belt_grades[d]+(disciplines.length>1?' · '+d:'')).join('; '):'Sin cinturón asignado';
 const belts=grades.length?grades.map(d=>beltMark(s.belt_grades[d]).replace('to right','to bottom')).join(''):'<span class="belt-mark" aria-hidden="true" style="background:#d8d9d1"></span>';
 const sub=[age===null?'Edad sin registrar':age+' años',groups.length?groups.join(' · '):'Sin categoría'].join(' · ');
 const pay='<span class="student-swipe-hint">'+navIcon('M5 12l4 4L19 6')+'<span>'+ (due?'Registrar pago':mayPay?'Sin cuotas pendientes':'Pago no disponible')+'</span></span>';
 const gradePanel='<div class="student-belt-text">'+(grades.length?grades.map(d=>'<span><strong>'+esc(s.belt_grades[d])+'</strong>'+(disciplines.length>1?'<small>'+esc(d)+'</small>':'')+'</span>').join(''):'<span>Sin cinturón asignado</span>')+'</div>';
 return '<div class="student-swipe" data-student-card data-side="none"'+(due?' data-student-pay="'+esc(due.id)+'"':'')+'><div class="student-swipe-pay" data-student-panel="pay" hidden>'+pay+'</div><div class="student-swipe-belt" data-student-panel="belt" hidden>'+gradePanel+'</div><button type="button" class="student-swipe-front student-card-main" data-ui="student-detail" data-id="'+esc(s.id)+'" aria-label="'+esc(s.name+' · '+sub+' · '+beltText)+'"><span class="student-belt-stripe" aria-hidden="true">'+belts+'</span><span class="student-card-copy"><strong>'+esc(s.name)+'</strong><small>'+esc(sub)+'</small></span>'+navIcon('M9 18l6-6-6-6')+'</button></div>';
};
function setStudentCardSide(card,side){
 if(!card)return;
 if(side!=='none')document.querySelectorAll?.('[data-student-card]').forEach(other=>{if(other!==card&&other.dataset.side!=='none')setStudentCardSide(other,'none')});
 card.dataset.side=side;card.classList.remove('dragging');card.style.removeProperty('--swipe-x');
 card.querySelectorAll('[data-student-panel]').forEach(el=>{el.hidden=el.dataset.studentPanel!==side});
}
const swipeClamp=(value,width)=>Math.max(-width*.60,Math.min(width*.40,value));
const swipeTarget=(initial,dx,dy)=>{const dir=swipeDirection(dx,dy);return !dir?initial:initial!=='none'&&dir!==initial?'none':dir};
const swipeTab=(current,dx)=>{const i=navPages.findIndex(([name])=>name===current),next=i+(dx<0?1:-1);return i>=0&&next>=0&&next<navPages.length?navPages[next][0]:null};
let studentGesture=null,navGesture=null,suppressSwipeClick=false;
document.addEventListener('pointerdown',e=>{
 suppressSwipeClick=false;
 if(e.button!==0||e.isPrimary===false)return;
 const view=e.target.closest(".student-view-toggle");if(view){viewGesture={id:e.pointerId,x:e.clientX,y:e.clientY};view.setPointerCapture?.(e.pointerId);return}
 const front=e.target.closest('.student-swipe-front');
 if(front){const card=front.closest('[data-student-card]'),width=card.clientWidth,initial=card.dataset.side;studentGesture={card,front,id:e.pointerId,x:e.clientX,y:e.clientY,width,initial,start:initial==='belt'?-width*.60:initial==='pay'?width*.40:0,active:false};return}
 if(e.pointerType!=='touch'||!me||!dash||busy||uiDetail||morePage||!e.target.closest('main')||e.target.closest('input,textarea,select,dialog,[contenteditable],.workspace-nav,.ui-add-menu,[data-student-card],form,.ui-week,.ui-month,.section-nav,.student-table-scroll,.student-view-toggle,[role="dialog"]'))return;
 if(e.clientX<20||e.clientX>window.innerWidth-20)return;
 navGesture={id:e.pointerId,x:e.clientX,y:e.clientY};
});
document.addEventListener('pointermove',e=>{
 const g=studentGesture;if(!g||g.id!==e.pointerId)return;
 const dx=e.clientX-g.x,dy=e.clientY-g.y;
 if(!g.active){
  if(Math.abs(dy)>12&&Math.abs(dy)>Math.abs(dx)){studentGesture=null;return}
  if(Math.abs(dx)<10||Math.abs(dx)<=Math.abs(dy)*1.35)return;
  g.active=true;g.front.setPointerCapture?.(e.pointerId);g.card.classList.add('dragging');
  document.querySelectorAll('[data-student-card]').forEach(other=>{if(other!==g.card&&other.dataset.side!=='none')setStudentCardSide(other,'none')});
  g.card.querySelectorAll('[data-student-panel]').forEach(el=>{el.hidden=false});
 }
 g.card.style.setProperty('--swipe-x',swipeClamp(g.start+dx,g.width)+'px');
});
document.addEventListener('pointercancel',e=>{if(viewGesture?.id===e.pointerId)viewGesture=null;if(studentGesture?.id===e.pointerId){const g=studentGesture;studentGesture=null;setStudentCardSide(g.card,g.initial)}if(navGesture?.id===e.pointerId)navGesture=null});
document.addEventListener('pointerup',e=>{
 if(viewGesture?.id===e.pointerId){const g=viewGesture;viewGesture=null;if(studentViewGesture(e.clientX-g.x,e.clientY-g.y)){suppressSwipeClick=true;toggleStudentView()}return}
 const g=studentGesture;
 if(g?.id===e.pointerId){
  studentGesture=null;const dx=e.clientX-g.x,dy=e.clientY-g.y,side=swipeTarget(g.initial,dx,dy);
  if(g.active||side!==g.initial){suppressSwipeClick=true;setStudentCardSide(g.card,side==='pay'&&g.card.dataset.studentPay?'none':side);if(side==='pay'&&g.card.dataset.studentPay)openStudentPayment(g.card.dataset.studentPay)}
  else setStudentCardSide(g.card,g.initial);
  return;
 }
 const n=navGesture;if(!n||n.id!==e.pointerId)return;navGesture=null;
 const dx=e.clientX-n.x,dy=e.clientY-n.y;
 if(Math.abs(dx)>=72&&Math.abs(dx)>Math.abs(dy)*1.6){const next=swipeTab(tab,dx);suppressSwipeClick=true;if(next)uiGo(next)}
});
document.addEventListener('click',e=>{
 if(suppressSwipeClick&&e.detail!==0){suppressSwipeClick=false;e.preventDefault();e.stopImmediatePropagation();return}
 const card=e.target.closest('[data-student-card]');
 if(!card)document.querySelectorAll?.('[data-student-card]').forEach(el=>{if(el.dataset.side!=='none')setStudentCardSide(el,'none')});
},true);
document.addEventListener('keydown',e=>{const card=e.target.closest('[data-student-card]');if(!card)return;if(e.key==='Escape')setStudentCardSide(card,'none');else if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();if(e.key==='ArrowRight'&&card.dataset.studentPay){setStudentCardSide(card,'none');openStudentPayment(card.dataset.studentPay)}else setStudentCardSide(card,e.key==='ArrowRight'?'pay':'belt')}});
function openStudentPayment(id){
 if(busy||!isManager()||!(Date.parse(dash.academy.trial_until)>Date.now()||Date.parse(dash.academy.paid_until)>Date.now()))return;
 const due=dash.dues?.find(x=>x.id===id&&x.status==='pending');if(!due)return;
 const student=dash.crm_students.find(x=>x.id===due.student_id);
 const previous=document.querySelector('.student-pay-sheet');if(previous)return;
 const sheet=document.createElement('dialog');sheet.className='student-pay-sheet';sheet.setAttribute('aria-labelledby','quick-pay-title');
 sheet.innerHTML='<div class="student-sheet-head"><h2 id="quick-pay-title">Registrar pago</h2><button type="button" data-close-sheet aria-label="Cerrar">×</button></div><p>'+esc(student?.name||'Alumno')+' · '+esc(due.concept||fmtDay(due.due_on,{month:'long',year:'numeric'}))+'</p><form><label class="student-amount-label">Monto recibido (CLP)<input class="student-sheet-amount" type="number" name="amount" inputmode="numeric" min="1" max="'+Number(due.amount)+'" step="1" value="'+Number(due.amount)+'" required></label><small>Saldo pendiente: '+clp(due.amount)+'</small><fieldset><legend>Medio de pago recibido</legend><label><input type="radio" name="method" value="cash" required> Efectivo</label><label><input type="radio" name="method" value="transfer" required> Transferencia</label></fieldset><p role="alert" class="student-sheet-error"></p><button type="submit" class="ui-primary">Confirmar pago</button></form>';
 app.append(sheet);sheet.showModal();let saving=false;
 const close=()=>{if(!saving)sheet.close()};sheet.querySelector('[data-close-sheet]').onclick=close;
 sheet.addEventListener('cancel',e=>{if(saving)e.preventDefault()});sheet.addEventListener('close',()=>sheet.remove(),{once:true});
 sheet.querySelector('form').addEventListener('submit',async e=>{e.preventDefault();if(saving||busy)return;const data=new FormData(e.target),method=data.get('method'),amount=Number(data.get('amount'));if(!['cash','transfer'].includes(method)||!Number.isInteger(amount)||amount<1||amount>Number(due.amount))return;saving=true;busy=true;const submit=e.target.querySelector('[type=submit]');submit.disabled=true;try{await api('dues',{academy_id:academy,id,action:'pay',method,amount,expected_amount:Number(due.amount)});saving=false;sheet.close();await refresh();msg(amount<Number(due.amount)?'Abono registrado.':'Pago registrado.',true)}catch(err){sheet.querySelector('.student-sheet-error').textContent=err.message;submit.disabled=false}finally{saving=false;busy=false}});
}
const beltCss='<style>.belt-mark{display:inline-block;flex:none;width:23px;height:10px;border:1px solid #94958b;border-radius:2px;vertical-align:middle;margin-right:8px}.belt-row{display:flex;align-items:center;gap:10px;min-height:60px;background:none;border:0;border-bottom:1px solid #d8d9d1;width:100%;text-align:left;padding:10px 0;color:inherit}.belt-row>span:nth-child(2){flex:1;min-width:0}.belt-row strong,.belt-row small{display:block}.belt-row small{color:#656663;font-size:13px;margin-top:4px}.belt-row svg{flex:none;width:20px;height:20px}.belt-editor textarea{min-height:180px;width:100%;font-size:16px;line-height:1.45;padding:12px;resize:vertical}.belt-editor .muted{font-size:14px}</style>';
const graduationRole=()=>me.memberships.find(x=>x.academies.id===dash.academy.id)?.role;
const studentGraduations=(a,s,canGrade)=>beltCss+'<h2 class="ui-section-title">Cinturones y grados</h2>'+ (academyDisciplines(a).map(d=>{const rank=s.belt_grades?.[d]||'';return '<'+(canGrade?'button type="button" data-ui="grade-edit" data-id="'+esc(s.id)+'" data-discipline="'+esc(d)+'"':'div')+' class="belt-row"><span>'+beltMark(rank)+'</span><span><strong>'+esc(d)+'</strong><small>'+esc(rank||'Sin graduación asignada')+'</small></span>'+(canGrade?navIcon('M9 18l6-6-6-6'):'')+'</'+(canGrade?'button':'div')+'>'}).join('')||'<p class="muted">Configura las disciplinas de tu academia.</p>');
const importHeader=x=>String(x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim().replace(/[^a-z0-9]+/g,' ').trim();
function parseStudentImport(raw,today=uiDay(Date.now())){
 const input=String(raw||'').replace(/^\uFEFF/,'').trim();if(!input||input.length>150000)throw new Error('Pega los datos o elige un CSV de hasta 200 alumnos.');
 const first=input.split(/\r?\n/)[0],sep=first.includes('\t')?'\t':first.includes(';')?';':',';
 let rows=[],row=[],field='',quoted=false,closed=false;
 const pushField=()=>{row.push(field.trim());field='';closed=false};
 const pushRow=()=>{pushField();if(row.some(Boolean))rows.push(row);row=[]};
 for(let i=0;i<input.length;i++){const c=input[i];if(quoted){if(c==='"'){if(input[i+1]==='"'){field+='"';i++}else{quoted=false;closed=true}}else field+=c;continue}if(c===sep){pushField();continue}if(c==='\r'||c==='\n'){if(c==='\r'&&input[i+1]==='\n')i++;pushRow();continue}if(c==='"'&&!field.trim()&&!closed){quoted=true;continue}if(closed&&!/\s/.test(c))throw new Error('Revisa las comillas del archivo.');if(!closed)field+=c}
 if(quoted)throw new Error('Hay una celda con comillas sin cerrar.');pushRow();
 const headers=(rows.shift()||[]).map(importHeader),find=names=>headers.findIndex(h=>names.includes(h));
 const nameIdx=find(['nombre y apellido','nombre completo','nombre','nombres','name','full name']),lastIdx=find(['apellido','apellidos','last name']),emailIdx=find(['correo','correo electronico','email','e mail','mail']),phoneIdx=find(['telefono','celular','phone','whatsapp']),birthIdx=find(['fecha de nacimiento','fecha nacimiento','nacimiento','birth date','birthdate']);
 if(nameIdx<0||emailIdx<0)throw new Error('La primera fila debe incluir Nombre y apellido y Correo.');
 if(!rows.length||rows.length>200)throw new Error('Importa entre 1 y 200 alumnos por vez.');
 const students=[],errors=[];
 rows.forEach((r,i)=>{const at=j=>j<0?'':String(r[j]||'').trim(),name=[at(nameIdx),at(lastIdx)].filter(Boolean).join(' '),email=at(emailIdx).toLowerCase(),phone=at(phoneIdx);let birth_date=at(birthIdx),m=birth_date.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/);if(m)birth_date=m[3]+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0');
  const dateOk=!birth_date||(/^\d{4}-\d{2}-\d{2}$/.test(birth_date)&&birth_date<=today&&birth_date.slice(0,4)!=='0000'&&studentAge(birth_date,today)!==null);
  if(name.length<2||name.length>120||email.length>254||!/^\S+@[^@\s]+\.[^@\s]+$/.test(email)||email.split('@').length!==2||phone.length>30||!dateOk){errors.push('Fila '+(i+2)+': revisa nombre, correo, teléfono o fecha de nacimiento.');return}
  students.push({name,email,phone,birth_date:birth_date||null})
 });
 return {students,errors};
}
let importDraft='',importPreview=null;
function updateFinanceAssignment(f,target){
 const item=f.elements.item_choice,monthly=item.value.startsWith('plan:'),due=f.elements.due_on,boxes=[...f.querySelectorAll('[name=student_ids]')],all=f.querySelector('[data-assign-all]');
 due.min=monthly?due.dataset.monthlyMin:'';due.max=monthly?due.dataset.monthlyMax:'';f.querySelector('[data-assignment-date-label]').textContent=monthly?'Primer vencimiento':'Vencimiento';
 boxes.forEach(x=>{x.disabled=monthly&&x.dataset.monthlyEligible!=='yes';if(x.disabled)x.checked=false;x.closest('label').style.display=x.disabled?'none':''});
 const visible=boxes.filter(x=>!x.disabled);
 if(target===all){const checked=all.checked;visible.forEach((x,i)=>x.checked=checked&&i<200)}
 const n=visible.filter(x=>x.checked).length;all.checked=visible.length>0&&n===visible.length;all.indeterminate=n>0&&n<visible.length;
 f.querySelector('[data-assign-all-row]').style.display=visible.length?'':'none';f.querySelector('[data-assign-all-label]').textContent=visible.length>200?'Seleccionar primeros 200':'Seleccionar todos';
 const empty=f.querySelector('[data-assignment-empty]');empty.hidden=visible.length>0;empty.textContent=monthly?'No hay alumnos disponibles sin plan.':'Añade alumnos primero.';
 f.querySelector('[data-assign-summary]').textContent=n+' seleccionados';f.querySelector('button.submit').disabled=!item.value||n<1||n>200;
}
function bulkPaySummary(f){const boxes=[...f.querySelectorAll('[name="due_ids"]')],selected=boxes.filter(x=>x.checked),total=selected.reduce((n,x)=>n+Number(x.dataset.amount||0),0),all=f.querySelector('[data-bulk-all]');if(all){all.checked=boxes.length>0&&selected.length===boxes.length;all.indeterminate=selected.length>0&&selected.length<boxes.length}const summary=f.querySelector('[data-bulk-summary]'),button=f.querySelector('button.submit');if(summary)summary.textContent=selected.length+' seleccionadas · '+clp(total);if(button){button.disabled=!selected.length||selected.length>200;button.textContent=selected.length?'Registrar '+selected.length+' pago'+(selected.length===1?'':'s'):'Registrar pagos'}}
function render(){
 document.body.classList.remove("auth-page");
 const d=dash,a=d.academy,trial=Date.parse(a.trial_until)>Date.now()&&!(Date.parse(a.paid_until)>Date.now()),paid=trial||Date.parse(a.paid_until)>Date.now(),students=d.crm_students,plans=d.crm_plans,classes=d.crm_classes,subs=d.crm_subscriptions,studentSubs=subs.filter(x=>x.kind==='student'),platform=subs.find(x=>x.kind==='platform'&&!['failed','cancelled'].includes(x.status));
 const studentSubById=new Map(studentSubs.map(s=>[s.id,s])),studentById=new Map(students.map(s=>[s.id,s]));
 const now=Date.now(),today=uiDay(now),month=today.slice(0,7),payments=d.crm_payments.filter(p=>studentSubById.has(p.subscription_id)),gross=payments.filter(p=>p.status==='approved'&&p.approved_at&&uiDay(p.approved_at).startsWith(month)).reduce((n,p)=>n+Number(p.amount||0),0);
 const dues=Array.isArray(d.dues)?d.dues:[],openDues=dues.filter(x=>x.status==='pending'),paidDues=dues.filter(x=>x.status==='paid'),monthlyPaid=paidDues.filter(x=>uiDay(x.paid_at).startsWith(month)).reduce((n,x)=>n+Number(x.amount),0);
 const studentPaid=id=>!openDues.some(x=>x.student_id===id)&&(paidDues.some(x=>x.student_id===id&&x.due_on.startsWith(month))||studentSubs.some(s=>s.student_id===id&&Date.parse(s.paid_until)>now)),todayClasses=classes.filter(c=>uiDay(c.starts_at)===today),upcoming=nextDistinctClasses(classes,now);
 const overdueDues=openDues.filter(x=>x.due_on<today),futureDues=openDues.filter(x=>x.due_on>=today),hasBalance=studentSubs.filter(s=>s.paid_until&&Date.parse(s.paid_until)<=now&&!['cancelled','failed'].includes(s.status));
 const badge=trial?'Prueba gratuita hasta '+date(a.trial_until):paid?'Activa hasta '+date(a.paid_until):'Pendiente de activación',choices=me.memberships.map(x=>x.academies);
 document.body.classList.add('signed-in');
 $('#account').innerHTML=choices.length>1?'<select id="academy" aria-label="Cambiar academia">'+opts(choices,x=>x.name)+'</select>':'<span class="academy-name">'+(logoSrc(a.logo_data)?'<img class="header-academy-logo" src="'+esc(a.logo_data)+'" alt="">':'')+esc(a.name)+'</span>';
 if(choices.length>1)$('#academy').value=a.id;
 if(agendaLoading(d)){app.innerHTML=(uiDetail?uiHeading('Agenda'):primaryNav()+'<h1>Agenda</h1>')+'<p class="muted" role="status">Cargando agenda…</p>';return;}
 const billing=trial?'<p class="membership-price">'+clp(me.price)+' / mes después de la prueba</p>':paid?'':me.price&&billingEnabled?'<p class="membership-price">'+clp(me.price)+' / mes</p><button data-action="subscribe-platform">'+(platform?'Continuar contratación':'Activar membresía')+'</button>':uiEmpty('Contratación no disponible');
 const locked=()=>{uiDetail=null;tab='Más';morePage='membership';refMode=null;refData=null;render();};
 const manager=isManager(),activePlans=plans.filter(p=>p.active!==false),assignments=d.assignments||[],availableStudents=students.filter(s=>!assignments.some(x=>x.student_id===s.id)&&!studentSubs.some(x=>x.student_id===s.id&&!['cancelled','failed'].includes(x.status))),canAssign=manager&&paid&&Array.isArray(d.assignments)&&availableStudents.length&&activePlans.length,canCharge=manager&&paid&&merchantBillingEnabled&&availableStudents.length&&activePlans.length&&d.connected;
 const templates=Array.isArray(d.charge_templates)?d.charge_templates:[]; const events=Array.isArray(d.events)?d.events:[];
 const agendaRow=(x,action,sub,view='',extra='')=>'<button type="button" class="agenda-activity'+(action==='event-detail'?' event':'')+'" data-ui="'+action+'" data-id="'+esc(x.id)+'"'+(view?' data-session-view="'+view+'"':'')+'><span class="agenda-time">'+esc(agendaTime(x.starts_at))+'</span><span class="agenda-copy"><strong>'+esc(x.name)+'</strong><small>'+esc(sub)+'</small>'+extra+'</span>'+navIcon('M9 18l6-6-6-6')+'</button>';
 const eventRow=x=>agendaRow(x,'event-detail',(eventTypes[x.event_type]||'Evento')+(x.location?' · '+x.location:''));
 const classRow=c=>{const b=d.crm_bookings.filter(v=>v.class_id===c.id),marked=b.filter(v=>v.attendance_status==='present'||v.attendance_status==='absent'),past=Date.parse(c.starts_at)<=now;return agendaRow(c,'class-detail',marked.length?b.filter(v=>v.attendance_status==='present').length+' de '+b.length+' presentes':b.length+(b.length===1?' inscrito':' inscritos'),past&&marked.length?'Notas':'Lista',instructorLine(c,d.instructors))};
  const selected=financeMonth||month,periodDues=dues.filter(x=>x.due_on.startsWith(selected)),periodOpen=periodDues.filter(x=>x.status==='pending'),late=periodOpen.filter(x=>x.due_on<today),financeUpcoming=periodOpen.filter(x=>x.due_on>=today),paidRows=dues.filter(x=>x.status==='paid'&&uiDay(x.paid_at||'').startsWith(selected)),periodPayments=payments.filter(p=>uiDay(p.approved_at||p.provider_updated_at||'').startsWith(selected)),sum=x=>x.reduce((n,v)=>n+Number(v.amount||0),0),collected=sum(paidRows)+sum(periodPayments.filter(p=>p.status==='approved')),pending=sum(financeUpcoming),overdue=sum(late),total=collected+pending+overdue,ratio=periodDues.some(x=>!x.parent_due_id)?Math.round(periodDues.filter(x=>x.status==='paid'&&!x.parent_due_id).length/periodDues.filter(x=>!x.parent_due_id).length*100):0;
  const group=(title,rows)=>rows.length?'<h2 class="ui-section-title">'+title+' ('+rows.length+')</h2><div class="ui-group">'+rows.join('')+'</div>':'';
  const studentName=id=>studentById.get(id)?.name||'Alumno';
  const dueRow=x=>uiRow(studentName(x.student_id),(x.concept?x.concept+' · ':'')+(x.status==='paid'?(x.parent_due_id?'Abono ':'Pagó ')+fmtDay(uiDay(x.paid_at),{day:'numeric',month:'short'})+' · '+(x.method==='cash'?'Efectivo':x.method==='transfer'?'Transferencia':'Otro'):(x.due_on<today?'Venció ':'Vence ')+fmtDay(x.due_on,{day:'numeric',month:'short'})),clp(x.amount),'due-detail',x.id);
  const ordered=(list,key)=>[...list].sort((a,b)=>String(a[key]||'').localeCompare(String(b[key]||'')));
  const history=[...paidRows.map(x=>({at:x.paid_at,row:dueRow(x)})),...periodPayments.map(p=>({at:p.approved_at||p.provider_updated_at||'',row:uiRow(studentName(studentSubById.get(p.subscription_id)?.student_id),paymentLabel(p.status)+' · Mercado Pago',clp(p.amount),'payment-detail',p.provider_id)}))].sort((a,b)=>String(b.at).localeCompare(String(a.at))).map(x=>x.row);
  const prior=overdueDues.filter(x=>x.due_on.slice(0,7)<selected),legend=[['Cobrado',collected,'received'],['Pendiente',pending,'pending'],['Vencido',overdue,'late']];
  const financeDetails=(key)=>{
   if(key==='finance-dues')return uiHeading('Cuotas pendientes')+(periodOpen.length?'<div class="ui-group">'+ordered(periodOpen,'due_on').map(dueRow).join('')+'</div>':uiEmpty(Array.isArray(d.dues)?'Sin cuotas pendientes en este período':'Cuotas no disponibles'));
   if(key==='finance-history')return uiHeading('Historial de movimientos')+(history.length?'<div class="ui-group">'+history.join('')+'</div>':uiEmpty('Sin pagos en este período'))+group('Suscripciones de Mercado Pago',studentSubs.map(s=>uiRow(studentName(s.student_id),paymentLabel(s.status),clp(s.amount),'charge-detail',s.id)));
   if(key==='finance-plans')return uiHeading('Planes y cobros')+'<h2 class="ui-section-title">Planes mensuales</h2>'+(plans.length?'<div class="ui-group">'+plans.map(p=>uiRow(p.name,assignments.filter(x=>x.plan_id===p.id).length+' alumnos · '+(p.active===false?'Inactivo':'Mensual'),clp(p.price),'plan-detail',p.id)).join('')+'</div>':uiEmpty('Sin planes mensuales'))+'<h2 class="ui-section-title">Pagos específicos</h2>'+(templates.length?'<div class="ui-group">'+templates.map(t=>uiRow(t.name,'Pago único',clp(t.amount),'charge-template',t.id)).join('')+'</div>':uiEmpty(d.charge_templates===null?'No se pudieron cargar los cobros':'Sin pagos específicos'))+(manager&&paid?uiButton('Crear','finance-create'):'')+(canCharge?uiButton('Cobro automático con Mercado Pago','new-charge'):'');

   return null;
  };
 if(uiDetail){
  const {key,id='',discipline}=uiDetail;
  if(manager&&paid&&['cash-report','activity-report'].includes(key)){app.innerHTML=uiHeading(key==='cash-report'?'Caja diaria':'Actividad')+'<section id="operations-page" aria-live="polite"><p>Cargando…</p></section>';void loadOperationsPage(key,d,today);return}
  if(manager&&paid&&key==='cash-expense'){app.innerHTML=uiHeading('Registrar gasto')+'<section class="ui-form" id="expense-page"><form><div class="fields"><label>Concepto<input name="concept" required minlength="2" maxlength="140"></label><label>Monto (CLP)<input name="amount" type="number" inputmode="numeric" min="1" max="999999999" required></label><button class="submit" type="submit">Guardar gasto</button></div></form></section>';mountExpenseForm($('#expense-page'));return}
  if(manager&&key==='chat-inbox'){app.innerHTML=uiHeading('SIJAK Chat')+'<section id="staff-chat" class="staff-chat"><p role="status"></p><div class="community-content"></div></section>';const host=$('#staff-chat');if(host)void sijakChat(true,'',null,host);return}

  if(key==='new-event'||key==='edit-event'||key==='event-detail'){
   const x=events.find(v=>v.id===id);
   if(key==='event-detail'&&x){app.innerHTML=uiHeading(x.name,paid&&manager?editIcon('Editar evento','edit-event',id):'')+infoList([['Tipo',eventTypes[x.event_type]],['Fecha',date(x.starts_at)],['Lugar',x.location||'—']]);return}
   if(paid&&manager&&(key==='new-event'||x)){app.innerHTML=uiHeading(key==='new-event'?'Nuevo evento':'Editar evento')+'<section class="ui-form">'+eventForm(x,agendaDay||today)+'</section>';return}
  }
  const financeDetail=financeDetails(key);if(financeDetail!==null){app.innerHTML=financeDetail;return;}
  if(key==='belt-catalogs'&&manager){app.innerHTML=uiHeading('Cinturones y grados')+beltCss+academyDisciplines(a).map(d=>'<button class="belt-row" type="button" data-ui="belt-catalog-edit" data-discipline="'+esc(d)+'"><span></span><span><strong>'+esc(d)+'</strong><small>'+beltOptions(a,d).length+' grados</small></span>'+navIcon('M9 18l6-6-6-6')+'</button>').join('');return}
  if(key==='belt-catalog-edit'&&manager&&academyDisciplines(a).includes(discipline)){app.innerHTML=uiHeading(discipline)+beltCss+'<section class="ui-form belt-editor">'+form('graduations','<input type="hidden" name="action" value="catalog"><input type="hidden" name="discipline" value="'+esc(discipline)+'"><label>Cinturones en orden<textarea name="ranks" maxlength="5000" rows="10">'+esc(beltOptions(a,discipline).join('\n'))+'</textarea></label><p class="muted">Un cinturón o grado por línea, desde el inicial al más avanzado. Adáptalo a tu federación.</p>','Guardar cinturones')+'</section>';return}
  if(key==='grade-edit'&&paid&&['owner','admin','instructor'].includes(graduationRole())&&academyDisciplines(a).includes(discipline)){const student=students.find(x=>x.id===id);if(student){const rank=student.belt_grades?.[discipline]||'',options=[...new Set([...beltOptions(a,discipline),...(rank?[rank]:[])])],field=(beltOptions(a,discipline).length||Object.hasOwn(a.belt_catalogs||{},discipline))?'<label>Cinturón o grado<select name="rank"><option value="" '+(!rank?'selected':'')+'>Sin graduación</option>'+options.map(x=>'<option value="'+esc(x)+'" '+(rank===x?'selected':'')+'>'+esc(x)+'</option>').join('')+'</select></label>':Object.hasOwn(a.belt_catalogs||{},discipline)?'<label>Cinturón o grado<select name="rank"><option value="">Sin graduación</option></select></label>':editInput('Cinturón o grado','rank',rank,'text','maxlength="80"');app.innerHTML=uiHeading(discipline)+beltCss+'<section class="ui-form"><p>'+esc(student.name)+'</p>'+form('graduations','<input type="hidden" name="action" value="grade"><input type="hidden" name="student_id" value="'+esc(id)+'"><input type="hidden" name="discipline" value="'+esc(discipline)+'">'+field,'Guardar graduación')+'</section>';return}}
  if(['edit-profile','edit-email','edit-password'].includes(key)){
    const title=key==='edit-profile'?'Datos personales':key==='edit-email'?'Cambiar correo':'Cambiar contraseña';
    const content=key==='edit-profile'?profileForm(me.profile||{}):key==='edit-email'?form('account/email',editInput('Nuevo correo','email','','email','required autocomplete="email" maxlength="254"')+editInput('Contraseña actual','current_password','','password','required autocomplete="current-password" maxlength="128"'),'Enviar confirmación'):form('account/password',passwordFields(),'Cambiar contraseña');
    app.innerHTML=uiHeading(title)+'<section class="ui-form">'+content+'</section>';return;
  }
  if(['edit-student','edit-plan','edit-class'].includes(key)){
    if(!paid||!manager){uiDetail=null;render();return}
    const x=(key==='edit-student'?students:key==='edit-plan'?plans:classes).find(x=>x.id===id);
    if(x){const hidden='<input type="hidden" name="id" value="'+esc(id)+'">';
      const localDate=v=>{const d=new Date(v);return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16)};
      const content=key==='edit-student'?form('students/edit',hidden+editInput('Nombre y apellido','name',x.name,'text','required minlength="2" maxlength="120"')+editInput('Fecha de nacimiento (opcional)','birth_date',x.birth_date||'','date','max="'+today+'" autocomplete="bday"')+editInput('Correo','email',x.email,'email','required maxlength="254"')+editInput('Teléfono','phone',x.phone||'','tel','maxlength="30"'),'Guardar cambios'):key==='edit-plan'?form('plans/edit',hidden+editInput('Nombre','name',x.name,'text','required minlength="2" maxlength="100"')+editInput('Cuota mensual (CLP)','price',x.price,'number','required min="1" max="10000000" step="1"')+editSelect('Estado','active',[['true','Activo'],['false','Inactivo']],x.active!==false)+'<p class="muted">El precio nuevo aplica a nuevas asignaciones. Las actuales conservan su precio.</p>','Guardar cambios'):form('classes/edit',hidden+editInput('Nombre','name',x.name,'text','required maxlength="120"')+editInput('Fecha y hora local','starts_at',localDate(x.starts_at),'datetime-local','required')+editInput('Cupos','capacity',x.capacity,'number','required min="'+Math.max(1,d.crm_bookings.filter(b=>b.class_id===id).length)+'" max="500" step="1"')+instructorPicker(d,x),'Guardar cambios');
      app.innerHTML=uiHeading(key==='edit-student'?'Editar alumno':key==='edit-plan'?'Editar plan':'Editar clase')+'<section class="ui-form">'+content+'</section>';return;
    }
  }
  if(key==='team'){app.innerHTML=uiHeading('Equipo')+'<button class="ui-primary" data-ui="team-generate">Generar código de invitación</button><p id="team-code" class="muted"></p><h2 class="ui-section-title">Solicitudes pendientes</h2><div id="team-requests">Cargando…</div>';return}
  if(key==='plan-detail'){const p=plans.find(x=>x.id===id);if(p){app.innerHTML=uiHeading(p.name,paid&&manager?editIcon('Editar plan','edit-plan',id):'')+infoList([['Cuota mensual',clp(p.price)],['Estado',p.active===false?'Inactivo':'Activo']])+ '<h2 class="ui-section-title">Alumnos asignados</h2>'+ (assignments.filter(x=>x.plan_id===id).map(x=>uiRow(students.find(s=>s.id===x.student_id)?.name||'Alumno','Cuota mensual',clp(x.amount),'student-detail',x.student_id)).join('')||uiEmpty('Sin alumnos asignados'))+(canAssign&&p.active!==false?uiButton('Asignar plan','assign-many-plan',id):'');return}}

  if(key==='ref-campaign'||key==='ref-code'){const heading=key==='ref-campaign'?'Campaña de referidos':'Crear invitación';if(!paid){locked(heading);return}const c=refData?.campaign||{name:'Invita a un amigo',enabled:false,reward_type:'percent',reward_value:10,beneficiary:'referrer',required_payments:1};const content=key==='ref-campaign'?form("referrals/campaign",'<label>Nombre<input name="name" maxlength="100" minlength="2" required value="'+esc(c.name)+'"></label>'+refField("Estado","enabled",[["true","Activa"],["false","Inactiva"]],c.enabled)+refField("Recompensa","reward_type",[["percent","Porcentaje"],["fixed","Monto fijo (CLP)"],["month","Mes gratis"],["custom","Personalizada"]],c.reward_type)+'<label data-reward-value '+(['percent','fixed'].includes(c.reward_type)?'':'hidden')+'>Valor ('+(c.reward_type==='percent'?'%':'CLP')+')<input name="reward_value" type="number" min="1" max="'+(c.reward_type==='percent'?100:10000000)+'" value="'+esc(c.reward_value||1)+'" '+(['percent','fixed'].includes(c.reward_type)?'required':'disabled')+'></label><label data-reward-label '+(c.reward_type==='custom'?'':'hidden')+'>Descripción<input name="reward_label" maxlength="120" value="'+esc(c.reward_label||"")+'" '+(c.reward_type==='custom'?'required':'disabled')+'></label>'+refField("Beneficiario","beneficiary",[["referrer","Quien invita"],["referred","Nuevo alumno"],["both","Ambos"]],c.beneficiary)+refField("Validación","required_payments",[[1,"Primer pago mensual"],[2,"Dos pagos mensuales"]],c.required_payments),"Guardar campaña"):form("referrals/code",select("Alumno que invita","student_id",opts(students,s=>s.name)),"Generar código");app.innerHTML=uiHeading(heading)+'<section class="ui-form">'+content+'</section>';return}
  const titles={'new-student':'Nuevo alumno','new-class':'Programar clases','new-plan':'Crear plan','new-charge':'Nuevo cobro','book':'Reservar clase'};
  if(titles[key]){
   if(!paid){locked(titles[key]);return}
   let content='';
   if(key==='new-student')content=form('students',input('Nombre y apellido','name')+editInput('Fecha de nacimiento (opcional)','birth_date','','date','max="'+today+'" autocomplete="bday"')+input('Correo','email','email')+'<label>Teléfono<input name="phone" type="tel"></label><label>Código de referido (opcional)<input name="referral_code" maxlength="32"></label>','Guardar alumno');
   if(key==='new-class')content=form('classes',input('Nombre de la clase','name')+input('Primera fecha y hora','starts_at','datetime-local')+input('Cupos por clase','capacity','number','min=1 max=500 step=1')+'<label class="class-repeat-toggle"><input name="repeat_weekly" id="repeat-weekly" type="checkbox" value="yes">Repetir cada semana</label><fieldset class="class-repeat-options" id="class-repeat-options" hidden disabled><legend>Días de la semana</legend><p>Elige los días y la fecha hasta la que se repetirá.</p><div class="class-weekdays">'+weekdayOptions.map(([label,day])=>'<label><input type="checkbox" name="repeat_days" value="'+day+'">'+label+'</label>').join('')+'</div>'+input('Repetir hasta','repeat_until','date')+'</fieldset>'+instructorPicker(d),'Guardar horario');
   if(key==='new-plan')content=form('plans',input('Nombre','name')+input('Cuota mensual (CLP)','price','number','min=1 max=10000000 step=1'),'Crear plan');
   if(key==='new-charge')content='<p class="muted">El pagador autoriza el cobro en Mercado Pago.</p>'+form('subscribe-student',select('Alumno','student_id',opts(availableStudents,x=>x.name))+select('Plan mensual','plan_id',opts(activePlans,x=>x.name+' · '+clp(x.price))),'Crear enlace');
   if(key==='book')content=form('book',select('Clase','class_id',opts(classes,x=>x.name+' · '+date(x.starts_at)))+select('Alumno','student_id',opts(students,x=>x.name)),'Reservar');
   app.innerHTML=uiHeading(titles[key])+'<section class="ui-form">'+content+'</section>';if(key==='book'&&id)app.querySelector('[name=class_id]').value=id;if(key==='new-charge'&&id)app.querySelector('[name=student_id]').value=id;return;
  }
  if(key==='student-detail'||key==='student-payment-history'){const s=students.find(x=>x.id===id);if(s){
   const ss=studentSubs.filter(x=>x.student_id===id),assignment=assignments.find(x=>x.student_id===id),studentDues=dues.filter(x=>x.student_id===id),pending=studentDues.filter(x=>x.status==='pending').sort((x,y)=>x.due_on.localeCompare(y.due_on)),balance=pending.reduce((n,x)=>n+Number(x.amount||0),0),oldest=pending[0],history=studentDues.filter(x=>x.status==='paid').sort((x,y)=>String(y.paid_at).localeCompare(String(x.paid_at))),studentPayments=payments.filter(p=>ss.some(x=>x.id===p.subscription_id)).sort((x,y)=>String(y.approved_at||'').localeCompare(String(x.approved_at||''))),age=studentAge(s.birth_date,today),groups=studentGroups(s,classes,d.crm_bookings),schedules=studentClassSchedules(s,classes,d.crm_bookings,now),contact=whatsappReminder(s,balance);
   const dueTitle=x=>x.concept||fmtDay(x.due_on,{month:'long',year:'numeric'});
   if(key==='student-payment-history'){app.innerHTML=uiHeading('Historial de pagos')+'<div class="detail-subtitle">'+esc(s.name)+'</div><div class="detail-flat-list">'+(history.map(x=>uiRow(dueTitle(x), (x.parent_due_id?'Abono · ':'')+date(x.paid_at)+' · '+({cash:'Efectivo',transfer:'Transferencia',other:'Otro'}[x.method]||'Pago'),clp(x.amount),'due-detail',x.id)).join('')+studentPayments.map(x=>uiRow(paymentLabel(x.status),date(x.approved_at)+' · Mercado Pago',clp(x.amount),'payment-detail',x.provider_id)).join('')||uiEmpty('Aún no hay pagos.'))+'</div>';return}
   const plan=assignment?'<div class="detail-inline"><span><strong>'+esc(assignment.plan_name)+'</strong><small>'+clp(assignment.amount)+' / mes'+(assignment.first_due?' · vence el día '+Number(assignment.first_due.slice(-2)):'')+'</small></span>'+(manager&&paid?'<button type="button" class="ui-text-link" data-ui="manage-student-plan" data-id="'+esc(id)+'">Cambiar</button>':'')+'</div>':'<div class="detail-inline"><span>'+(ss.some(x=>!['failed','cancelled'].includes(x.status))?'Cobro automático activo':Array.isArray(d.assignments)?'Sin plan asignado':'Plan no disponible')+'</span>'+(canAssign&&availableStudents.some(x=>x.id===id)?'<button type="button" class="ui-text-link" data-ui="assign-plan" data-id="'+esc(id)+'">Asignar plan</button>':'')+'</div>';
   app.innerHTML=uiHeading(s.name,manager&&paid?editIcon('Editar alumno','edit-student',id):'')+'<div class="student-detail-content"><p class="detail-subtitle">'+esc(groups.join(' · ')||'Sin categoría')+'</p><section class="student-personal-info" aria-label="Datos personales">'+infoList([['Edad',age===null?'Sin registrar':age+' años'],['Correo',s.email],['Teléfono',s.phone]])+'</section>'+(manager&&paid?'<div class="detail-inline"><button type="button" class="ui-text-link" data-student-access="grant" data-id="'+esc(id)+'">Habilitar portal</button><button type="button" class="ui-text-link" data-student-access="revoke" data-id="'+esc(id)+'">Revocar acceso</button></div>':'')+studentGraduations(a,s,paid&&['owner','admin','instructor'].includes(graduationRole()))+'<section class="detail-section"><h2>Cuotas</h2>'+plan+'<div class="student-balance"><small>Saldo pendiente</small><strong class="'+(pending.some(x=>x.due_on<today)?'overdue':'')+'">'+(Array.isArray(d.dues)?clp(balance):'No disponible')+'</strong></div><div class="detail-flat-list">'+pending.map(x=>uiRow(dueTitle(x),x.due_on<today?'Vencida':'Vence '+fmtDay(x.due_on,{day:'numeric',month:'short'}),clp(x.amount),'due-detail',x.id)).join('')+'</div>'+(manager&&paid&&oldest?'<button type="button" class="ui-primary detail-primary" data-ui="quick-student-pay" data-id="'+esc(oldest.id)+'">Registrar pago</button>'+(contact?'<a class="detail-outline" href="'+esc(contact)+'" target="_blank" rel="noopener noreferrer">'+navIcon('M20 11.5a8 8 0 0 1-12 7L3 20l1.5-5A8 8 0 1 1 20 11.5z')+'Enviar recordatorio</a>':''):'')+uiRow('Historial de pagos','','','student-payment-history',id)+ss.map(x=>uiRow('Cobro automático',paymentLabel(x.status),clp(x.amount),'charge-detail',x.id)).join('')+(canCharge&&availableStudents.some(x=>x.id===id)?uiRow('Configurar cobro automático','','','new-charge',id):'')+'</section><section class="detail-section"><h2>Clases</h2><div class="detail-flat-list">'+(schedules.map(c=>uiRow(c.name,c.schedule,'','class-detail',c.id)).join('')||uiEmpty('Sin clases inscritas.'))+'</div></section></div>';return}}
  if(key==='class-detail'){const c=classes.find(x=>x.id===id);if(c){
   const bookings=d.crm_bookings.filter(b=>b.class_id===id),canEdit=paid&&['owner','admin','instructor'].includes(graduationRole()),previous=classes.filter(x=>x.name===c.name&&Date.parse(x.starts_at)<Date.parse(c.starts_at)&&x.session_notes?.trim()).sort((x,y)=>Date.parse(y.starts_at)-Date.parse(x.starts_at))[0],present=bookings.filter(b=>b.attendance_status==='present').length;
   const tags=['Tul','Combate','Físico','Defensa'];
   const list='<div class="session-summary"><div><strong>'+present+' / '+bookings.length+' presentes</strong><small>'+bookings.length+'/'+c.capacity+' inscritos</small></div><progress value="'+present+'" max="'+Math.max(1,bookings.length)+'" aria-label="Asistencia"></progress></div>'+(canEdit&&bookings.some(b=>b.attendance_status!=='present')?'<button class="session-mark-all ui-text-link" type="button" data-ui="attendance-all" data-id="'+esc(id)+'">Marcar todos presentes</button>':'')+(!bookings.length?uiEmpty('Todavía no hay alumnos inscritos.'):bookings.map(b=>{const student=students.find(x=>x.id===b.student_id),n=student?.name||'Alumno',state=b.attendance_status||'unmarked',ranks=academyDisciplines(a).map(d=>student?.belt_grades?.[d]).filter(Boolean);return '<div class="session-attendance-row"><span class="session-ranks" title="'+esc(ranks.join(' · ')||'Sin cinturón')+'">'+(ranks.length?ranks.map(x=>beltMark(x).replace('to right','to bottom')).join(''):'<span class="belt-mark" style="background:#d8d9d1"></span>')+'</span><div class="session-person"><strong>'+esc(n)+'</strong><small>'+({present:'Presente',absent:'Ausente',unmarked:'Por marcar'}[state]||'Por marcar')+'</small></div>'+(canEdit?'<div role="group" aria-label="Asistencia de '+esc(n)+'"><button type="button" data-ui="attendance" data-id="'+esc(id)+'" data-student="'+esc(b.student_id)+'" data-state="present" aria-pressed="'+String(state==='present')+'" aria-label="Presente">'+navIcon('M5 12l4 4L19 6')+'</button><button type="button" data-ui="attendance" data-id="'+esc(id)+'" data-student="'+esc(b.student_id)+'" data-state="absent" aria-pressed="'+String(state==='absent')+'" aria-label="Ausente">'+navIcon('M6 6l12 12 M18 6L6 18')+'</button></div>':'')+'</div>'}).join(''))+(manager&&paid&&students.length&&bookings.length<c.capacity?'<button type="button" class="detail-action-row" data-ui="book" data-id="'+esc(id)+'">'+navIcon(addIcons.student)+'<span>Inscribir alumno</span>'+navIcon('M9 18l6-6-6-6')+'</button>':'');
   const notes='<details class="session-previous"><summary>Clase anterior</summary><p>'+esc(previous?.session_notes||'No hay notas anteriores para esta clase.')+'</p></details><form data-form="class-session-notes" class="session-notes"><input type="hidden" name="class_id" value="'+esc(id)+'"><label>Notas de hoy<textarea name="notes" maxlength="5000" rows="7" '+(canEdit?'':'readonly')+'>'+esc(c.session_notes||'')+'</textarea></label><div class="session-tags" role="group" aria-label="Contenido de la clase">'+tags.map(t=>'<label><input type="checkbox" name="tags" value="'+t+'" '+((c.session_tags||[]).includes(t)?'checked':'')+' '+(canEdit?'':'disabled')+'><span>'+t+'</span></label>').join('')+'</div>'+(canEdit?'<button class="ui-primary submit" type="submit">Guardar notas</button>':'')+'</form>';
   app.innerHTML=uiHeading(c.name,manager&&paid?editIcon('Editar clase','edit-class',id):'')+'<p class="detail-subtitle">'+esc(fmtDay(uiDay(c.starts_at),{weekday:'long',day:'numeric',month:'long'})+' · '+agendaTime(c.starts_at))+'</p>'+beltCss+instructorLine(c,d.instructors,true)+'<div class="session-tabs" role="group" aria-label="Vista de clase">'+['Lista','Notas'].map(v=>'<button type="button" data-ui="session-view" data-id="'+v+'" aria-pressed="'+String(sessionView===v)+'">'+(v==='Lista'?'Asistencia':v)+'</button>').join('')+'</div>'+(sessionView==='Notas'?notes:list);return}}
  if(key==='finance-create'&&manager&&paid){app.innerHTML=uiHeading('Crear')+'<section class="ui-form">'+form('finance-create',editSelect('Tipo de cobro','kind',[['plan','Plan mensual'],['charge','Pago específico']],'plan')+editInput('Nombre','name','','text','required minlength="2" maxlength="120"')+input('Monto (CLP)','amount','number','min=1 max=10000000 step=1'),'Crear')+'</section>';return}
  if(key==='create-specific'&&manager&&paid){app.innerHTML=uiHeading('Crear pago específico')+'<section class="ui-form">'+form('finance-catalog','<input type="hidden" name="action" value="create">'+editInput('Nombre del cobro','name','','text','required minlength="2" maxlength="120" placeholder="Ej. Examen de grado"')+input('Monto (CLP)','amount','number','min=1 max=10000000 step=1'),'Crear pago')+'</section>';return}
  if(key==='charge-template'&&manager){const t=templates.find(x=>x.id===id);if(t){app.innerHTML=uiHeading(t.name)+infoList([['Monto',clp(t.amount)],['Tipo','Pago único']])+(paid?'<button type="button" class="ui-primary" data-ui="assign-many-charge" data-id="'+esc(id)+'">Asignar a alumnos</button>':'');return}}
  if(['finance-assign','assign-many-plan','assign-many-charge'].includes(key)&&manager&&paid){
   const choices=[...activePlans.map(x=>['plan',x]),...templates.map(x=>['charge',x])],preferredType=key==='assign-many-charge'?'charge':'plan',chosen=(id?choices.find(([kind,x])=>kind===preferredType&&x.id===id):null)||choices.find(([kind])=>kind===preferredType)||choices[0],value=chosen?chosen[0]+':'+chosen[1].id:'',monthly=chosen?.[0]==='plan',eligible=new Set(availableStudents.map(x=>x.id)),people=students.slice().sort((a,b)=>a.name.localeCompare(b.name,'es')),count=people.filter(x=>!monthly||eligible.has(x.id)).length;
   const options=(kind,items)=>items.length?'<optgroup label="'+(kind==='plan'?'Planes mensuales':'Pagos específicos')+'">'+items.map(x=>'<option value="'+kind+':'+esc(x.id)+'" '+(value===kind+':'+x.id?'selected':'')+'>'+esc(x.name+' · '+clp(kind==='plan'?x.price:x.amount)+(kind==='plan'?' / mes':''))+'</option>').join('')+'</optgroup>':'';
   app.innerHTML=uiHeading('Asignar')+'<section class="ui-form"><form data-form="finance-assign"><div class="fields"><label>Plan o pago específico<select name="item_choice" required><option value="">Selecciona</option>'+options('plan',activePlans)+options('charge',templates)+'</select></label>'+(!choices.length?'<p class="muted">Primero crea un plan o pago específico.</p>'+uiButton('Crear','finance-create'):'')+'<label><span data-assignment-date-label>'+(monthly?'Primer vencimiento':'Vencimiento')+'</span><input type="date" name="due_on" required value="'+today+'" data-monthly-min="'+today+'" data-monthly-max="'+shiftDay(monthShift(month,2)+'-01',-1)+'" '+(monthly?'min="'+today+'" max="'+shiftDay(monthShift(month,2)+'-01',-1)+'"':'')+'></label></div><h2 class="ui-section-title">Alumnos</h2><p class="muted" data-assignment-empty '+(count?'hidden':'')+'>'+(monthly?'No hay alumnos disponibles sin plan.':'Añade alumnos primero.')+'</p><label class="bulk-all" data-assign-all-row '+(count?'':'style="display:none"')+'><input type="checkbox" data-assign-all> <span data-assign-all-label>'+(count>200?'Seleccionar primeros 200':'Seleccionar todos')+'</span></label><div class="ui-group bulk-list">'+people.map(x=>{const allowed=eligible.has(x.id),show=!monthly||allowed;return '<label class="bulk-row" '+(show?'':'style="display:none"')+'><input type="checkbox" name="student_ids" value="'+esc(x.id)+'" data-monthly-eligible="'+(allowed?'yes':'no')+'" '+(show?'':'disabled')+'><span><strong>'+esc(x.name)+'</strong></span></label>'}).join('')+'</div><section class="bulk-footer"><strong data-assign-summary>0 seleccionados</strong><button class="submit" disabled>Asignar</button></section></form></section>';return}
  if(key==='assign-plan'&&canAssign){const sid=id.startsWith('plan:')?'':id,pid=id.startsWith('plan:')?id.slice(5):'';app.innerHTML=uiHeading('Asignar plan')+'<section class="ui-form">'+form('monthly-billing','<input type="hidden" name="action" value="assign">'+editSelect('Alumno','student_id',availableStudents.map(x=>[x.id,x.name]),sid||availableStudents[0].id)+editSelect('Plan mensual','plan_id',activePlans.map(x=>[x.id,x.name+' · '+clp(x.price)]),pid||activePlans[0].id)+editInput('Primer vencimiento','first_due',today,'date','required min="'+today+'" max="'+shiftDay(monthShift(month,2)+'-01',-1)+'"')+'<p class="muted">SIJAK generará una cuota cada mes. El pago se registra cuando lo recibas; no se carga ninguna tarjeta.</p>','Asignar plan')+'</section>';return}
  if(key==='manage-student-plan'&&manager&&paid){const current=assignments.find(x=>x.student_id===id);if(current){app.innerHTML=uiHeading('Plan mensual')+infoList([['Plan',current.plan_name],['Monto',clp(current.amount)],['Vencimiento','Día '+Number(current.first_due?.slice(-2)||1)]])+(activePlans.some(x=>x.id!==current.plan_id)?uiRow('Cambiar plan','Desde el próximo mes','','change-student-plan',id):'')+uiRow('Finalizar plan','Las cuotas actuales se mantienen','','stop-plan',id);return}}
  if(key==='change-student-plan'&&manager&&paid){const current=assignments.find(x=>x.student_id===id),options=activePlans.filter(x=>x.id!==current?.plan_id);if(current&&options.length){const next=monthShift(month,1),last=shiftDay(monthShift(month,2)+'-01',-1);app.innerHTML=uiHeading('Cambiar plan')+'<section class="ui-form">'+form('monthly-billing','<input type="hidden" name="action" value="change"><input type="hidden" name="student_id" value="'+esc(id)+'">'+editSelect('Nuevo plan','plan_id',options.map(x=>[x.id,x.name+' · '+clp(x.price)]),options[0].id)+editInput('Primer vencimiento','first_due',next+'-01','date','required min="'+next+'-01" max="'+last+'"')+'<p class="muted">Las cuotas ya generadas se mantienen. El nuevo plan comienza el próximo mes.</p>','Cambiar plan')+'</section>';return}}
  if(key==='stop-plan'&&manager&&paid&&assignments.some(x=>x.student_id===id)){app.innerHTML=uiHeading('Finalizar plan')+'<section class="ui-form">'+form('monthly-billing','<input type="hidden" name="action" value="stop"><input type="hidden" name="student_id" value="'+esc(id)+'"><p>Las cuotas ya generadas se mantienen. No se crearán nuevas cuotas en los próximos meses.</p>','Finalizar plan')+'</section>';return}

  if(key==='import-students'&&manager&&paid){
   app.innerHTML=uiHeading('Importar alumnos')+'<section class="ui-form"><p class="muted">Carga un XLSX o CSV de Excel o pega las filas de tu planilla. Hasta 200 alumnos por importación.</p><form data-form="import-preview"><div class="fields"><label class="import-file">Elegir archivo XLSX o CSV<input type="file" id="student-import-file" accept=".xlsx,.csv,.tsv,.txt,text/csv,text/tab-separated-values"></label><a class="import-template" download="alumnos-sijak.csv" href="data:text/csv;charset=utf-8,%EF%BB%BFNombre%20y%20apellido%3BCorreo%3BTel%C3%A9fono%3BFecha%20de%20nacimiento%0D%0A">Descargar plantilla CSV</a><label>O pegar desde Excel / Google Sheets<textarea id="student-import-text" name="raw" rows="6" placeholder="Nombre y apellido;Correo;Teléfono;Fecha de nacimiento">'+esc(importDraft)+'</textarea></label><p class="muted">Nombre y correo obligatorios. Teléfono y fecha de nacimiento opcionales (DD/MM/AAAA).</p><button class="submit">Revisar alumnos</button></div></form></section>';return;
  }
  if(key==='import-review'&&manager&&paid&&importPreview){const {students:rows,errors}=importPreview;const seen=new Set(students.map(x=>x.name.trim().toLowerCase()+'|'+x.email.trim().toLowerCase()));let duplicateCount=0;const items=rows.map(x=>{const k=x.name.toLowerCase()+'|'+x.email.toLowerCase(),dupe=seen.has(k);seen.add(k);if(dupe)duplicateCount++;return uiRow(x.name,x.email,dupe?'Ya existe':'Nuevo')}).join('');app.innerHTML=uiHeading('Revisar importación')+'<div class="import-summary"><strong>'+ (rows.length-duplicateCount)+' nuevos</strong><small>'+duplicateCount+' duplicados omitidos · '+errors.length+' filas con error</small></div>'+ (errors.length?'<div class="import-errors" role="alert">'+errors.map(e=>'<p>'+esc(e)+'</p>').join('')+'</div>':'')+'<div class="ui-group">'+items+'</div>'+ (errors.length?uiButton('Corregir datos','import-students'):rows.length>duplicateCount?form('students/import','<p class="muted">No se modificarán alumnos existentes ni se generarán cobros.</p>','Importar '+(rows.length-duplicateCount)+' alumnos'):uiEmpty('No hay alumnos nuevos'))+ '<button type="button" class="secondary" data-ui="import-students">Editar lista</button>';return}
  if(key==='bulk-pay'&&manager&&paid){const selected=financeMonth||month,items=dues.filter(x=>x.status==='pending'&&x.due_on.startsWith(selected)).sort((x,y)=>(students.find(s=>s.id===x.student_id)?.name||'').localeCompare(students.find(s=>s.id===y.student_id)?.name||'','es')||x.due_on.localeCompare(y.due_on));app.innerHTML=uiHeading('Registrar pagos')+'<p class="muted bulk-period">'+esc(fmtDay(selected+'-01',{month:'long',year:'numeric'}))+'</p>'+ (items.length?'<form data-form="bulk-pay"><div class="bulk-method">'+select('Método de pago','method','<option value="transfer">Transferencia</option><option value="cash">Efectivo</option><option value="other">Otro</option>')+'</div><label class="bulk-all"><input type="checkbox" data-bulk-all> '+(items.length>200?'Seleccionar primeras 200':'Seleccionar todos')+'</label><div class="ui-group bulk-list">'+items.map(x=>'<label class="bulk-row"><input type="checkbox" name="due_ids" value="'+esc(x.id)+'" data-amount="'+Number(x.amount)+'"><span><strong>'+esc(students.find(s=>s.id===x.student_id)?.name||'Alumno')+'</strong><small>'+esc((x.concept?x.concept+' · ':'')+(x.due_on<today?'Venció ':'Vence ')+fmtDay(x.due_on,{day:'numeric',month:'short'}))+'</small></span><strong>'+clp(x.amount)+'</strong></label>').join('')+'</div><section class="bulk-footer"><strong data-bulk-summary>0 seleccionadas · '+clp(0)+'</strong><button class="submit" disabled>Registrar pagos</button></section></form>':uiEmpty('No hay cuotas pendientes en este mes'));return}
  if(key==='new-finance'&&manager&&paid){app.innerHTML=uiHeading('Añadir')+'<div class="ui-group">'+(openDues.some(x=>x.due_on.startsWith(financeMonth||month))?uiRow('Registrar pagos','Seleccionar varias cuotas','','bulk-pay'):'')+(canAssign?uiRow('Asignar plan','Generar cuotas mensuales','','assign-plan'):'')+(students.length&&Array.isArray(d.dues)?uiRow('Cuota extraordinaria','Pago puntual','','new-due'):'')+uiRow('Crear plan','','','new-plan')+(canCharge?uiRow('Cobro automático','Mercado Pago','','new-charge'):'')+'</div>';return}
  if(key==='payment-detail'){const p=payments.find(x=>x.provider_id===id);if(p){const sub=studentSubs.find(x=>x.id===p.subscription_id);app.innerHTML=uiHeading('Pago')+infoList([['Alumno',students.find(x=>x.id===sub?.student_id)?.name||'Alumno'],['Monto',clp(p.amount)],['Estado',paymentLabel(p.status)],['Fecha',date(p.approved_at)],['Referencia',p.provider_id]]);return}}
  if(key==='new-due'&&manager&&paid){app.innerHTML=uiHeading('Cuota extraordinaria')+'<section class="ui-form">'+form('dues',select('Alumno','student_id',opts(students,x=>x.name))+input('Monto (CLP)','amount','number','min=1 max=10000000 step=1')+editInput('Vencimiento','due_on',today,'date','required')+'<input type="hidden" name="action" value="create">','Crear cuota')+'</section>';return}
  if(key==='due-detail'){const x=dues.find(v=>v.id===id);if(x){app.innerHTML=uiHeading(students.find(v=>v.id===x.student_id)?.name||'Cuota')+infoList([...(x.concept?[['Concepto',x.concept]]:[]),['Monto',clp(x.amount)],['Vencimiento',x.due_on],['Estado',x.status==='paid'?'Pagada':'Pendiente']])+(x.status==='pending'&&manager&&paid?form('dues','<input type="hidden" name="id" value="'+esc(id)+'"><input type="hidden" name="action" value="pay">'+select('Método de pago','method','<option value="transfer">Transferencia</option><option value="cash">Efectivo</option><option value="other">Otro</option>'),'Registrar pago'):'');return}}
  if(key==='charge-detail'){const c=studentSubs.find(x=>x.id===id);if(c){app.innerHTML=uiHeading(students.find(x=>x.id===c.student_id)?.name||'Cuota')+infoList([['Cuota',clp(c.amount)],['Estado',c.status],['Vigencia',date(c.paid_until)]])+(c.provider_id&&c.status!=='cancelled'?'<button class="danger" data-action="cancel" data-id="'+esc(c.id)+'">Cancelar futuros cobros</button>':'');return}}
  uiDetail=null;
 }
 const title=tab==='Finanzas'?'Cobros':tab;
 const contextual=tab==='Alumnos'?'<button type="button" class="context-tool student-view-toggle" data-ui="student-view" aria-label="Vista actual: '+(studentView==='list'?'Lista':'Tabla')+'. Cambiar vista"><span><strong>'+(studentView==='list'?'Lista':'Tabla')+'</strong></span>'+navIcon('M8 8l4-4 4 4 M8 16l4 4 4-4')+'</button>':tab==='Inicio'?'<button type="button" class="context-tool home-assistant" data-ask>'+navIcon('M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4L12 2z')+'<span>Asistente</span></button>':'';

 const add=paid&&manager?(tab==='Alumnos'?uiAdd('Añadir alumno',[['import-students','Importar','import'],['new-student','Crear','student']]):tab==='Agenda'?uiAdd('Añadir a la agenda',[['new-class','Clase','class'],['new-event','Evento','event'],['import-classes','Importar','import']]):tab==='Finanzas'?uiAdd('Cobros',[['finance-assign','Asignar','student'],['finance-create','Crear','plus'],['import-transfers','Importar cartola','import']]):''):'';
 app.innerHTML=primaryNav()+(tab==='Más'&&morePage?moreHeading():'<div class="page-heading'+(tab==='Agenda'?' agenda-page-heading':'')+'"><h1>'+title+'</h1><div class="heading-actions">'+contextual+add+'</div></div>');
 if(tab==='Más'&&morePage==='invites'&&refMode&&refData){app.innerHTML+=referralUI(refMode,students,paid);return}
 if(tab==='Inicio'){
  app.innerHTML+=metricLine([['Alumnos',students.length],['Cobrado este mes',clp(gross+monthlyPaid)]])+(!paid?uiRow('Membresía pendiente','','','membership'):'');
  const pending=((hasBalance.length+overdueDues.length)?uiRow('Cuotas vencidas','',String(hasBalance.length+overdueDues.length),'charges'):'')+(todayClasses.length?uiRow('Clases de hoy','',String(todayClasses.length),'today'):'');
  if(pending)app.innerHTML+='<h2 class="ui-section-title">Pendientes</h2>'+pending;
  if(upcoming.length)app.innerHTML+='<div class="ui-section-heading"><h2 class="ui-section-title">Próximas clases</h2><button type="button" class="ui-text-link" data-ui="today">Ver agenda</button></div>'+upcoming.map(c=>uiRow(c.name,fmtDay(uiDay(c.starts_at),{weekday:'short',day:'numeric',month:'short'})+' · '+localTime(c.starts_at),d.crm_bookings.filter(b=>b.class_id===c.id).length+'/'+c.capacity,'class-detail',c.id)).join('');
  else if(paid)app.innerHTML+='<section class="home-empty"><h2 class="ui-section-title">Próximas clases</h2><p class="muted">No hay próximas clases programadas.</p></section>';
 }
 if(tab==='Alumnos'){
  const normalize=studentNormalize;
  const query=normalize(studentSearch.trim());
  const filtered=students.filter(s=>!query||[s.name,s.email,s.phone].some(v=>normalize(v).includes(query))).sort((a,b)=>String(a.name).localeCompare(String(b.name),'es',{sensitivity:'base'})||String(a.id).localeCompare(String(b.id)));
  const pageCount=Math.max(1,Math.ceil(filtered.length/STUDENT_PAGE_SIZE));studentPage=Math.max(0,Math.min(studentPage,pageCount-1));
  const visibleStudents=filtered.slice(studentPage*STUDENT_PAGE_SIZE,(studentPage+1)*STUDENT_PAGE_SIZE);
  const pagination=pageCount>1?'<nav class="student-pagination" aria-label="Páginas de alumnos"><button type="button" data-ui="student-page" data-id="'+(studentPage-1)+'" '+(studentPage===0?'disabled':'')+'>Anterior</button><span aria-live="polite">'+(studentPage*STUDENT_PAGE_SIZE+1)+'–'+Math.min((studentPage+1)*STUDENT_PAGE_SIZE,filtered.length)+' de '+filtered.length+'</span><button type="button" data-ui="student-page" data-id="'+(studentPage+1)+'" '+(studentPage===pageCount-1?'disabled':'')+'>Siguiente</button></nav>':'';
  app.innerHTML+=students.length?'<label class="ui-search">'+navIcon('M21 21l-5-5 M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0')+'<input id="ui-student-search" aria-label="Buscar alumnos" placeholder="Buscar alumno" value="'+esc(studentSearch)+'"></label><div id="ui-student-list">'+(filtered.length?(studentView==='table'?studentTable(visibleStudents,a,today,classes,d.crm_bookings,manager):'<div class="student-list">'+visibleStudents.map(s=>studentCard(a,s,today,classes,d.crm_bookings,dues,manager&&paid&&Array.isArray(d.dues))).join('')+'</div>')+pagination:uiEmpty('Sin coincidencias'))+'</div>':uiEmpty('Sin alumnos');
 }
 if(tab==='Agenda'){
  if(!agendaDay)agendaDay=today;const dayIndex=(new Date(agendaDay+'T12:00:00Z').getUTCDay()+6)%7,weekStart=shiftDay(agendaDay,-dayIndex),weekEnd=shiftDay(weekStart,6),list=[...classes,...events.map(x=>({...x,isEvent:true}))].filter(c=>{const x=uiDay(c.starts_at);return agendaMode==='Mes'?x.startsWith(agendaDay.slice(0,7)):agendaMode==='Semana'?x>=weekStart&&x<=weekEnd:x===agendaDay}).sort((x,y)=>Date.parse(x.starts_at)-Date.parse(y.starts_at));
  const dayLabel=day=>{const short=fmtDay(day,{weekday:'short'}).replace(/\.$/,'');return short.charAt(0).toUpperCase()+short.slice(1)+' '+Number(day.slice(-2))+(agendaMode==='Mes'?' '+fmtDay(day,{month:'short'}):'')};
  const grouped=(items,title,key)=>{
   if(!items.length)return '';
   const byDay=new Map();for(const c of items){const day=uiDay(c.starts_at);if(!byDay.has(day))byDay.set(day,[]);byDay.get(day).push(c)}
   return '<section class="agenda-section" data-agenda-section="'+key+'"><h2>'+title+'</h2>'+[...byDay].map(([day,items])=>'<div class="agenda-day-list"'+(day===agendaDay?' data-selected-day="true"':'')+'><h3 aria-label="'+esc(fmtDay(day,{weekday:'long',day:'numeric',month:'long'}))+'">'+esc(dayLabel(day))+'</h3>'+items.map(x=>x.isEvent?eventRow(x):classRow(x)).join('')+'</div>').join('')+'</section>';
  };
  const selectedEmpty=agendaMode==='Semana'&&list.length&&!list.some(c=>uiDay(c.starts_at)===agendaDay)?'<p class="agenda-day-empty"><span aria-label="'+esc(fmtDay(agendaDay,{weekday:'long',day:'numeric',month:'long'}))+'">'+esc(dayLabel(agendaDay))+'</span> · Sin actividades este día</p>':'';
  const agendaContent=list.length?selectedEmpty+grouped(list.filter(x=>!x.isEvent),'Clases','classes')+grouped(list.filter(x=>x.isEvent),'Eventos','events'):agendaEmpty(agendaDay,agendaMode);
  const period=agendaMode==='Mes'?fmtDay(agendaDay,{month:'long',year:'numeric'}):agendaMode==='Día'?fmtDay(agendaDay,{day:'numeric',month:'short',year:'numeric'}):fmtDay(weekStart,{day:'numeric',month:'short'})+' – '+fmtDay(weekEnd,{day:'numeric',month:'short',...(weekStart.slice(0,4)!==weekEnd.slice(0,4)?{year:'numeric'}:{})});
  const previousArrow='<button type="button" class="agenda-arrow" data-ui="agenda-prev" aria-label="'+(agendaMode==='Mes'?'Mes anterior':agendaMode==='Día'?'Día anterior':'Semana anterior')+'">'+navIcon('M15 18l-6-6 6-6')+'</button>',nextArrow='<button type="button" class="agenda-arrow" data-ui="agenda-next" aria-label="'+(agendaMode==='Mes'?'Mes siguiente':agendaMode==='Día'?'Día siguiente':'Semana siguiente')+'">'+navIcon('M9 18l6-6-6-6')+'</button>';
  app.innerHTML+='<div class="agenda-toolbar"><label class="agenda-period-picker"><span>'+esc(period)+'</span>'+navIcon('M6 9l6 6 6-6')+'<input type="date" id="ui-agenda-date" value="'+esc(agendaDay)+'" aria-label="Elegir fecha"></label><button type="button" class="agenda-today" data-ui="today">Hoy</button><label class="agenda-mode"><select id="agenda-view-mode" aria-label="Vista de agenda">'+['Semana','Mes',...(agendaMode==='Día'?['Día']:[])].map(x=>'<option value="'+x+'"'+(agendaMode===x?' selected':'')+'>'+x+'</option>').join('')+'</select>'+navIcon('M6 9l6 6 6-6')+'</label></div><div class="agenda-week-nav">'+previousArrow+(agendaMode==='Semana'?'<div class="ui-week">'+Array.from({length:7},(_,i)=>{const k=shiftDay(weekStart,i),hasClasses=[...classes,...events].some(c=>uiDay(c.starts_at)===k);return '<button type="button" data-ui="agenda-date" data-id="'+k+'" class="'+(k===agendaDay?'active ':'')+(k===today?'today':'')+'" aria-pressed="'+String(k===agendaDay)+'"><small>'+['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'][i]+'</small><span>'+Number(k.slice(-2))+'</span><i class="ui-week-dot'+(hasClasses?' has-classes':'')+'" aria-hidden="true"></i></button>'}).join('')+ '</div>':'<span class="agenda-other-period">'+esc(period)+'</span>')+nextArrow+'</div>' +(d.events===null?'<p class="muted">No pudimos cargar los eventos. <button type="button" class="ui-text-link" data-ui="retry-events">Reintentar</button></p>':'')+agendaContent;
 }
 if(tab==='Finanzas'){
  app.innerHTML+='<div class="finance-period"><button type="button" data-ui="finance-month" data-id="'+monthShift(selected,-1)+'" aria-label="Mes anterior">'+navIcon('M15 18l-6-6 6-6')+'</button><strong>'+esc(fmtDay(selected+'-01',{month:'long',year:'numeric'}))+'</strong><button type="button" data-ui="finance-month" data-id="'+monthShift(selected,1)+'" aria-label="Mes siguiente" '+(selected>=month?'disabled':'')+'>'+navIcon('M9 18l6-6-6')+'</button></div>'+
  '<section class="finance-summary"><small>Ingresos del mes</small><strong class="finance-total">'+clp(collected)+'</strong><div class="finance-bar" role="progressbar" aria-label="Cuotas del mes pagadas" aria-valuenow="'+ratio+'" aria-valuemin="0" aria-valuemax="100"><span style="width:'+ratio+'%"></span></div><div class="finance-summary-metrics"><span><small>Por cobrar</small><strong>'+clp(pending+overdue)+'</strong></span><span><small>Cuotas pagadas</small><strong>'+ratio+'%</strong></span></div></section>'+
  (manager&&paid&&periodOpen.length?'<button type="button" class="ui-primary bulk-pay-entry" data-ui="bulk-pay">'+navIcon('M5 12l4 4L19 6')+'Registrar pagos</button>':'')+
  '<div class="ui-group finance-links">'+uiRow('Cuotas pendientes',Array.isArray(d.dues)?late.length+' vencidas · '+financeUpcoming.length+' por vencer':'Cuotas no disponibles',String(periodOpen.length),'finance-dues')+
  (prior.length?uiRow('Deuda de meses anteriores',prior.length+' cuotas',clp(sum(prior)),'finance-month',ordered(prior,'due_on')[0].due_on.slice(0,7)):'')+
  uiRow('Historial de movimientos','',String(history.length),'finance-history')+uiRow('Planes y cobros','',String(plans.length+templates.length),'finance-plans')+
  (manager&&paid?'<button type="button" class="ui-row finance-report-row" data-community="reports"><span class="finance-report-icon">'+navIcon('M3 3v18h18 M7 17v-5 M12 17V7 M17 17v-8')+'</span><span class="ui-row-text"><strong>Caja diaria</strong><small>Ingresos y gastos de hoy</small></span>'+navIcon('M9 18l6-6-6-6')+'</button>':'')+'</div>';
 }

 if(tab==='Más'){app.innerHTML+=moreDetail(d,a,paid,badge,billing,platform,subs);if(morePage==='membership'||morePage==='cards')void loadMembershipCardSummary(platform);}
 
}
async function teamRequests(){const v=await api('onboarding/team',{academy_id:academy,action:'requests'});const target=$('#team-requests');if(target)target.innerHTML=(v.requests||[]).map(x=>'<div class="team-request"><strong>'+esc(x.name)+'</strong><small>'+esc(x.phone||'')+'</small><button data-ui="team-approve" data-id="'+esc(x.id)+'">Aceptar</button><button class="secondary" data-ui="team-reject" data-id="'+esc(x.id)+'">Rechazar</button></div>').join('')||uiEmpty('Sin solicitudes')}
function uiOpen(key,id='',discipline=''){const importMode={'import-students':'students','import-classes':'classes','import-transfers':'transfers'};if(Object.hasOwn(importMode,key)){if(me&&isManager()&&Math.max(Date.parse(dash.academy.trial_until)||0,Date.parse(dash.academy.paid_until)||0)>Date.now()){document.querySelector('.ui-add-menu[open]')?.removeAttribute('open');universalImport(importMode[key]);}return;}if(key==='import-students'&&!['import-review','import-students'].includes(uiDetail?.key)){importDraft='';importPreview=null}const parent=((uiDetail?.key==='cash-report'&&key==='cash-expense')||(uiDetail?.key==='activity-report'&&key==='student-detail'))?uiDetail:(['student-detail','student-payment-history','class-detail','manage-student-plan'].includes(uiDetail?.key)&&['due-detail','payment-detail','class-detail','edit-student','edit-class','book','stop-plan','change-student-plan','assign-plan','grade-edit'].includes(key))?uiDetail:null;uiDetail={key,id,discipline,...(parent?{parent}:{})};status.textContent='';render();window.scrollTo(0,0)}
function uiGo(next){importDraft='';importPreview=null;uiDetail=null;tab=next;morePage=null;refMode=null;refData=null;status.textContent='';render();window.scrollTo(0,0)}
document.addEventListener('click',e=>{const b=e.target.closest('[data-ui]');if(!b)return;const k=b.dataset.ui,id=b.dataset.id||'';if(k==='student-view'){toggleStudentView();return}if(k==='student-export'||k==='student-export-csv'){exportStudents(k==='student-export-csv');return}if(k==='student-page'){if(!b.disabled&&Number.isSafeInteger(Number(id))){studentPage=Number(id);render();window.scrollTo(0,0)}return}if(k==='session-view'){sessionView=id==='Notas'?'Notas':'Lista';render();return}if(k==='class-detail'){sessionView=b.dataset.sessionView==='Notas'?'Notas':'Lista';uiOpen(k,id);return}if(k==='quick-student-pay'){openStudentPayment(id);return}if(k==='attendance-all'){if(!confirm('¿Marcar a todos los alumnos inscritos como presentes?'))return;action(async()=>{await api('class-session',{academy_id:academy,class_id:id,action:'attendance-all'});await refresh();msg('Asistencia guardada.',true)});return}if(k==='attendance'){action(async()=>{await api('class-session',{academy_id:academy,class_id:id,student_id:b.dataset.student,action:'attendance',status:b.getAttribute('aria-pressed')==='true'?'unmarked':b.dataset.state});await refresh();msg('Asistencia guardada.',true)});return}if(k==='retry-events'){action(async()=>{await loadEvents();render()});return}if(k==='portal-reload'){action(loadPortal);return}if(k==='portal-accept'||k==='portal-reject'){if(!confirm(k==='portal-accept'?'¿Confirmar esta reserva? Se vinculará al alumno por correo o se creará su ficha.':'¿Rechazar esta solicitud?'))return;action(async()=>{await api('portal/manage',{academy_id:academy,action:k==='portal-accept'?'accept':'reject',id});await refresh();await loadPortal();msg('Solicitud actualizada.',true)});return}if(k==='finance-month'){financeMonth=id;render();return}if(k==='team'){uiOpen('team');action(async()=>{await teamRequests()});return}if(k==='team-generate'){action(async()=>{const v=await api('onboarding/team',{academy_id:academy,action:'generate'});$('#team-code').textContent=v.code+' · Válido 7 días, un uso.'});return}if(k==='team-approve'||k==='team-reject'){action(async()=>{await api('onboarding/team',{academy_id:academy,action:k.slice(5),id});await teamRequests()});return}if(k==='ref-scope'){if(busy||!isManager())return;if(refMode===id&&refData)return;selectedCode='';refMode=id;refData=null;render();action(async()=>{await loadRef(id)});return}if(k==='back'){if(app.querySelector('.ui-form form')&&[...app.querySelectorAll('.ui-form input,.ui-form select,.ui-form textarea')].some(x=>x.type==='checkbox'?x.checked!==x.defaultChecked:x.tagName==='SELECT'?[...x.options].some(o=>o.selected!==o.defaultSelected&&[...x.options].some(p=>p.defaultSelected)):x.value!==x.defaultValue)&&!confirm('¿Descartar los cambios sin guardar?'))return;uiDetail=uiDetail?.parent|| (uiDetail?.key==='student-payment-history'||uiDetail?.key==='manage-student-plan'||uiDetail?.key==='change-student-plan'?{key:'student-detail',id:uiDetail.id}:uiDetail?.key==='due-detail'&&tab==='Alumnos'?{key:'student-detail',id:dash.dues?.find(x=>x.id===uiDetail.id)?.student_id}:uiDetail?.key==='due-detail'&&tab==='Finanzas'?{key:'finance-dues'}:uiDetail?.key==='payment-detail'&&tab==='Finanzas'?{key:'finance-history'}:uiDetail?.key==='plan-detail'&&tab==='Finanzas'?{key:'finance-plans'}:uiDetail?.key==='import-review'?{key:'import-students'}:uiDetail?.key==='belt-catalog-edit'?{key:'belt-catalogs'}:uiDetail?.key==='grade-edit'?{key:'student-detail',id:uiDetail.id}:null);render();window.scrollTo(0,0);return}if(k==='mp-setup'){uiDetail=null;tab='Más';morePage='mp';refMode=null;refData=null;render();window.scrollTo(0,0);return}if(k==='membership'){uiDetail=null;tab='Más';morePage='membership';refMode=null;refData=null;render();window.scrollTo(0,0);return}if(k==='charges'){uiGo('Finanzas');return}if(k==='today'){agendaDay=uiDay(Date.now());agendaMode='Semana';uiGo('Agenda');return}if(k==='agenda-mode'){agendaMode=id;render();return}if(k==='agenda-date'){agendaDay=id;render();return}if(k==='agenda-prev'||k==='agenda-next'){const sign=k==='agenda-prev'?-1:1;if(agendaMode==='Mes'){const x=new Date(agendaDay+'T12:00:00Z');x.setUTCDate(1);x.setUTCMonth(x.getUTCMonth()+sign);agendaDay=x.toISOString().slice(0,10)}else agendaDay=shiftDay(agendaDay,sign*(agendaMode==='Semana'?7:1));render();return}uiOpen(k,id,b.dataset.discipline||'')});
// Native disclosure stays on the current page; outside click and Escape close it.
document.addEventListener('click',e=>{if(!e.target.closest('.ui-add-menu'))document.querySelector('.ui-add-menu[open]')?.removeAttribute('open')});
document.addEventListener('keydown',e=>{const menu=document.querySelector('.ui-add-menu[open]');if(e.key==='Escape'&&menu){menu.removeAttribute('open');menu.querySelector('summary')?.focus()}});
document.addEventListener('change',async e=>{const f=e.target.form;if(f?.dataset.form==='finance-assign'){updateFinanceAssignment(f,e.target);return}if(f?.dataset.form==='bulk-pay'){if(e.target.matches('[data-bulk-all]')){const checked=e.target.checked;[...f.querySelectorAll('[name="due_ids"]')].forEach((x,i)=>{x.checked=checked&&i<200})}bulkPaySummary(f);return}if(e.target.id==='student-import-file'){const file=e.target.files?.[0];if(!file)return;const xlsx=/\.xlsx$/i.test(file.name);if(file.size>(xlsx?1500000:150000)){msg('El archivo es demasiado grande. Divide la lista en grupos de hasta 200 alumnos.');return}try{const raw=xlsx?await readStudentWorkbook(file):await file.text();if(e.target.isConnected){importDraft=raw;f.elements.raw.value=raw;status.textContent=''}}catch{msg('Revisa la primera hoja. Usa hasta 200 filas sin fórmulas o guarda como CSV.')}}});
document.addEventListener('input',e=>{if(e.target.id!=='ui-student-search')return;studentSearch=e.target.value;studentPage=0;const pos=e.target.selectionStart;render();const el=$('#ui-student-search');el.focus();el.setSelectionRange(pos,pos)});
document.addEventListener('change',e=>{const f=e.target.form;if(f?.dataset.form!=="classes")return;if(e.target.id==="repeat-weekly"){const options=f.querySelector("#class-repeat-options");options.hidden=!e.target.checked;options.disabled=!e.target.checked}if(e.target.id==="repeat-weekly"||e.target.name==="starts_at"){const toggle=f.elements.repeat_weekly;if(!toggle?.checked)return;const days=[...f.querySelectorAll('[name="repeat_days"]')];if(days.some(day=>day.checked))return;const start=new Date(f.elements.starts_at.value);if(Number.isFinite(start.getTime())){const selected=days.find(day=>Number(day.value)===start.getDay());if(selected)selected.checked=true}}});
document.addEventListener('change',e=>{if(e.target.id==='agenda-view-mode'&&['Semana','Mes','Día'].includes(e.target.value)){agendaMode=e.target.value;render();return}if(e.target.id==='ui-agenda-date'&&e.target.value){agendaDay=e.target.value;render()}});

// The SDK creates secure iframes for PAN, expiry and CVV; no card data enters SIJAK.
let mpSdkPromise;
function loadMercadoPago(){if(window.MercadoPago)return Promise.resolve();if(mpSdkPromise)return mpSdkPromise;mpSdkPromise=new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='https://sdk.mercadopago.com/js/v2';script.async=true;const timer=setTimeout(()=>{script.remove();reject(new Error('No pudimos cargar el formulario seguro. Revisa tu conexión.'))},18000);script.onload=()=>{clearTimeout(timer);window.MercadoPago?resolve():reject(new Error('Formulario de pago no disponible.'))};script.onerror=()=>{clearTimeout(timer);script.remove();reject(new Error('No pudimos conectar con Mercado Pago.'))};document.head.append(script)}).catch(error=>{mpSdkPromise=null;throw error});return mpSdkPromise}
async function openMembershipCheckout(test=false,plan="dojo",replaceCard=false,inline=false){
 const mount=inline?$('#membership-card-editor'):app;if(!mount)return;
 const route=replaceCard?'membership/card':test?'membership/test-checkout':'membership/checkout';const cfg=await api(route+'?'+(test?'':'academy='+encodeURIComponent(academy)+'&')+'plan='+encodeURIComponent(plan));
 if(inline&&!mount.isConnected)return;
 const price=clp(cfg.price),scheduled=!test&&!replaceCard&&cfg.first_charge_not_before?billingDate(cfg.first_charge_not_before):null,scope=replaceCard?'Cambiar tarjeta':test?'Prueba de suscripción':'Contratar membresía';
 const css='<style>.embedded-checkout{max-width:520px;margin:0 auto 32px;color:#111213}.embedded-checkout .checkout-summary{background:#111213;color:#f5f6ee;padding:22px;border-radius:10px;margin:0 0 24px}.checkout-summary strong{display:block;font-size:34px;letter-spacing:-.05em;margin-top:8px}.checkout-summary small{color:#c4c8bd}.embedded-checkout form{display:grid;gap:14px}.embedded-checkout label{display:grid;gap:6px;font-size:14px;font-weight:600}.embedded-checkout .secure-field{height:49px;padding:0 10px;border:1px solid #c8cbc1;border-radius:6px;background:#fff;min-width:0}.embedded-checkout .secure-field iframe{width:100%;height:100%;border:0}.embedded-checkout input,.embedded-checkout select{width:100%;min-height:46px}.checkout-pair{display:grid;grid-template-columns:1fr 1fr;gap:12px;min-width:0}.checkout-consent{display:flex!important;gap:10px!important;align-items:flex-start;margin:8px 0;font-weight:400!important;line-height:1.5}.checkout-consent input{width:18px;min-height:18px;height:18px;flex:none;margin-top:3px;accent-color:#111213}.embedded-checkout .checkout-submit{width:100%;background:#c6ff00;color:#111213;border:0;border-radius:12px;font-size:17px;font-weight:700;min-height:56px;margin-top:8px}.embedded-checkout .checkout-submit:disabled{background:#e5e7eb;color:#4b5563;opacity:1}.embedded-checkout .checkout-submit:focus-visible{outline:3px solid #111213;outline-offset:3px}.checkout-provider{display:flex;justify-content:center;align-items:center;gap:8px;color:#62665e;font-size:13px}.checkout-provider img{width:32px;height:32px;object-fit:contain}.checkout-feedback{font-size:14px;line-height:1.45;margin:0;min-height:20px}.checkout-feedback.error{color:#9c2929}</style>';
 mount.innerHTML=css+'<section class="embedded-checkout"><div class="more-heading">'+(inline?'<button class="more-back" type="button" id="checkout-back" aria-label="Cerrar formulario">×</button>':(!test||me?'<button class="more-back" type="button" id="checkout-back" aria-label="Volver">'+navIcon('M15 18l-6-6 6-6')+'</button>':''))+(inline?'<h2>'+scope+'</h2>':'<h1>'+scope+'</h1>')+'</div><div class="checkout-summary">SIJAK CRM'+(!test&&!replaceCard&&cfg.plan_name?' · '+esc(cfg.plan_name):'')+'<strong>'+esc(price)+' <small>CLP / mes</small></strong><small>'+(replaceCard?'Actualiza el método de futuros cobros':test?'Simulación · No habilita una membresía real':(scheduled?'Primer cobro no antes del '+esc(scheduled)+' · Conservas tu acceso vigente':'Renovación mensual · Cancela cuando quieras'))+'</small></div><form id="form-checkout"><h2>Método de pago</h2><label for="mp-number">Número de tarjeta<div id="mp-number" class="secure-field" aria-label="Número de tarjeta"></div></label><div class="checkout-pair"><label for="mp-expiry">Vencimiento<div id="mp-expiry" class="secure-field" aria-label="Vencimiento"></div></label><label for="mp-cvv">Código de seguridad<div id="mp-cvv" class="secure-field" aria-label="Código de seguridad"></div></label></div><label>Titular de la tarjeta<input id="mp-name" autocomplete="cc-name" required></label><div class="checkout-pair"><label>Documento<select id="mp-id-type" required></select></label><label>Número<input id="mp-id-number" required></label></div><label>Banco emisor<select id="mp-issuer"></select></label><div hidden><select id="mp-installments" aria-label="Cuotas"></select></div><label>Correo del titular<input id="mp-email" type="email" autocomplete="email" value="'+esc(cfg.payer_email||'')+'" required></label>'+(test&&!me?'<label>Código de acceso de prueba<input id="mp-test-code" type="password" autocomplete="off" required></label>':'')+'<label class="checkout-consent"><input type="checkbox" id="mp-consent" required><span>'+(replaceCard?'Autorizo usar esta tarjeta para las futuras renovaciones de mi suscripción.':test?'Autorizo una suscripción ficticia de prueba. Se cancelará al finalizar.':'Autorizo el cobro recurrente de '+esc(price)+' CLP al mes'+(scheduled?' a partir del '+esc(scheduled)+' o después':'')+' hasta cancelar la suscripción.')+'</span></label>'+(scheduled?'<p class="muted">Mercado Pago puede realizar una validación de tarjeta con un importe mínimo reembolsable.</p>':'')+'<p class="checkout-feedback" role="status" id="mp-feedback">Cargando formulario seguro…</p><button type="submit" class="checkout-submit" id="mp-submit" disabled>'+(replaceCard?'Guardar tarjeta':test?'Probar suscripción':'Confirmar suscripción')+'</button><div class="checkout-provider"><img src="'+moreLogos.mp+'" alt="">Procesado por Mercado Pago</div></form></section>';
 if(inline)mount.scrollIntoView({block:'start',behavior:'smooth'});else window.scrollTo(0,0);
 const feedback=$('#mp-feedback'),submit=$('#mp-submit'),formEl=$('#form-checkout'),requestId=crypto.randomUUID();let cardForm,processing=false;
 const close=()=>{try{cardForm?.unmount?.()}catch{}if(inline){mount.innerHTML='';mount.closest('.billing-card')?.querySelector('details')?.removeAttribute('open')}else if(test&&!me)location.reload();else{morePage='membership';render()}};const back=$('#checkout-back');if(back)back.onclick=()=>{if(!processing)close()};
 const showError=message=>{feedback.textContent=message;feedback.classList.add('error')};
 try{await loadMercadoPago();if(!formEl.isConnected)return;const mp=new window.MercadoPago(cfg.public_key,{locale:'es-CL'});cardForm=mp.cardForm({amount:String(cfg.price),iframe:true,form:{id:'form-checkout',cardNumber:{id:'mp-number',placeholder:'0000 0000 0000 0000'},expirationDate:{id:'mp-expiry',placeholder:'MM/AA'},securityCode:{id:'mp-cvv',placeholder:'CVV'},cardholderName:{id:'mp-name'},issuer:{id:'mp-issuer'},installments:{id:'mp-installments'},identificationType:{id:'mp-id-type'},identificationNumber:{id:'mp-id-number'},cardholderEmail:{id:'mp-email'}},callbacks:{onFormMounted:error=>{if(error){showError('No se pudo iniciar el formulario de tarjeta. Vuelve a abrir la contratación.');return}feedback.textContent='';submit.disabled=false},onSubmit:async event=>{event.preventDefault();if(processing||!formEl.isConnected)return;if(!$('#mp-consent').checked){showError('Confirma la autorización de la suscripción.');return}const data=cardForm.getCardFormData();if(!data.token){showError('Revisa los datos de la tarjeta.');return}processing=true;submit.disabled=true;feedback.classList.remove('error');feedback.textContent='Verificando suscripción…';try{const body={card_token_id:data.token,payer_email:data.cardholderEmail,consent:true,membership_plan:plan,...(test?{access_code:$('#mp-test-code')?.value,academy_id:me?academy:undefined,request_id:requestId}:{academy_id:academy})};const result=await api(route,body);try{cardForm.unmount()}catch{}if(test){app.querySelector('.embedded-checkout form').innerHTML='<h2>'+esc(result.status==='authorized'?'Suscripción de prueba autorizada':'Resultado: '+result.status)+'</h2><p>'+esc(result.cancelled?'Suscripción de prueba cancelada. No se modificaron membresías reales.':'No se confirmó la cancelación. Revisa el panel de prueba antes de volver a intentar.')+'</p>'}else{morePage='membership';await refresh();msg(replaceCard?'Método de pago actualizado.':result.status==='authorized'?(scheduled?'Suscripción autorizada. Conservas tu acceso vigente; el primer cobro queda programado.':'Suscripción autorizada. El acceso se activa al confirmarse el pago.'):'Suscripción pendiente de confirmación.',true)}}catch(error){showError(error.message+' Revisa el estado antes de volver a intentar.');processing=false;if(error.code===400||error.code===403){submit.disabled=false}}},onFetching:()=>()=>{}}})}catch(error){showError(error.message);submit.disabled=true}
}

function showLink(url){const a=document.createElement("a");a.href=url;a.target="_blank";a.rel="noopener noreferrer";a.className="btn";a.textContent="Abrir autorización de pago";status.textContent="Enlace generado. Compártelo con el titular para que autorice el cobro. ";status.className="notice good";status.append(a)}
function loginCredentials(form){
 const email=String(form.elements.email.value||"").trim(),password=String(form.elements.password.value||"");
 if(!email||email.length>254||!/^\S+@[^@\s]+\.[^@\s]+$/.test(email))throw Error("Escribe un correo electrónico válido.");
 if(!password||password.length>128)throw Error("Escribe tu contraseña.");
 return {email,password};
}
function showAuthFieldError(form,error){const message=error.message||"No pudimos completar la solicitud. Revisa los datos.";const name=form.dataset.form;let field=/contraseña|password/i.test(message)?"password":/correo|email|intentos/i.test(message)?"email":/código|invitación/i.test(message)?(name==="verify-otp"?"token":"code"):/nombre/i.test(message)?(name==="onboarding/request"?"academy_name":name==="onboarding/academy"?"name":"full_name"):/ciudad|comuna/i.test(message)?"city":"";if(!field){if(name==="login")field="password";else if(name==="register"||name==="auth/recover")field="email";else if(name==="verify-otp")field="token";else if(name==="onboarding/join")field="code";else if(name==="onboarding/request")field="academy_name"}const input=field&&form.elements[field],feedback=field&&form.querySelector('[data-field-error="'+field+'"]');if(input&&feedback){feedback.textContent=message;feedback.hidden=false;input.setAttribute("aria-invalid","true");input.focus()}else msg(message)}
async function action(fn){if(busy)return;busy=true;const submit=app.querySelector("form button.submit"),login=activeAuthForm?.dataset.form==="login",original=login&&submit?submit.textContent:null;if(submit){submit.disabled=true;if(login){submit.textContent="Ingresando…";submit.setAttribute("aria-busy","true")}}status.textContent="";try{await fn()}catch(e){if(e.network)msg(e.message);else if(activeAuthForm?.closest(".auth"))showAuthFieldError(activeAuthForm,e);else msg(e.message);if(e.code===401&&!login)authUI()}finally{busy=false;activeAuthForm=null;if(submit){submit.disabled=false;if(login){submit.textContent=original;submit.removeAttribute("aria-busy")}}const reg=app.querySelector("form[data-form=register]");if(reg)validateRegistration(reg)}}
app.addEventListener("input",e=>{if(e.target.name==="token")e.target.value=e.target.value.replace(/\D/g,"").slice(0,6);const error=e.target.closest("label")?.querySelector(".auth-field-error");if(error){error.hidden=true;e.target.removeAttribute("aria-invalid")}const academyForm=e.target.closest("form[data-form=academies],form[data-form=\"academies/edit\"]");if(academyForm&&e.target.name==="custom_discipline")updateDisciplines(academyForm);const f=e.target.closest('form[data-form=register],form[data-form="account/password"]');if(f)validateRegistration(f)});
document.addEventListener("change",e=>{if(e.target.name==="reward_type"&&e.target.form?.dataset.form==="referrals/campaign"){const form=e.target.form,t=e.target.value,v=form.elements.reward_value,l=form.elements.reward_label,hasValue=["percent","fixed"].includes(t);v.disabled=!hasValue;v.required=hasValue;v.max=t==="percent"?100:10000000;v.closest("label").hidden=!hasValue;v.closest("label").firstChild.textContent="Valor ("+(t==="percent"?"%":"CLP")+")";l.disabled=t!=="custom";l.required=t==="custom";l.closest("label").hidden=t!=="custom"}const academyForm=e.target.closest("form[data-form=academies],form[data-form=\"academies/edit\"]");if(academyForm&&(e.target.name==="disciplines"||e.target.name==="custom_discipline"))updateDisciplines(academyForm);const f=e.target.closest('form[data-form=register],form[data-form="account/password"]');if(f)validateRegistration(f);if(e.target.id==="ref-code"){selectedCode=e.target.value;render()}if(e.target.id==="academy")action(async()=>{importDraft='';importPreview=null;academy=e.target.value;studentSearch='';studentPage=0;uiDetail=null;refMode=null;refData=null;selectedCode="";morePage=null;await refresh()})});
document.addEventListener("submit",e=>{const f=e.target.closest("form[data-form]");if(!f||!["login","register","verify-otp","auth/recover","auth/password","onboarding/academy","onboarding/join","onboarding/request"].includes(f.dataset.form))return;e.preventDefault();e.stopImmediatePropagation();if(busy)return;activeAuthForm=f;action(async()=>{const name=f.dataset.form,b=Object.fromEntries(new FormData(f));if(name==="login"){const credentials=loginCredentials(f);for(const field of ["email","password"]){const fb=f.querySelector('[data-field-error="'+field+'"]');if(fb)fb.hidden=true;f.elements[field].removeAttribute("aria-invalid")}await api("login",credentials);showStartupSplash();await load();return}if(name==="register"){registerName=String(b.full_name||"").trim();registerEmail=String(b.email||"").trim();if(!validateRegistration(f))throw new Error("La contraseña no cumple los requisitos.");const v=await api("register",{...b,full_name:registerName,email:registerEmail});if(v.authenticated){showStartupSplash();await load();return}confirmationUI(registerEmail);return}if(name==="verify-otp"){await api("verify-otp",{email:verifiedEmail,token:b.token});authView="role";showStartupSplash();await load();return}if(name==="auth/recover"){registerEmail=String(b.email||"").trim();await api("auth/recover",b);recoverySentUI();return}if(name==="auth/password"){await api("auth/password",b);await load();msg("Contraseña actualizada.",true);return}if(name==="onboarding/academy"){const result=await api("onboarding/academy",{...b,referral_code:referralInvite||""});academy=result.id;await load();msg("Academia creada.",true);if(me&&dash?.academy?.id===result.id)launchAcademy();return}if(name==="onboarding/join"){const result=await api("onboarding/join",b);academy=result.id;await load();return}if(name==="onboarding/request"){await api("onboarding/request",b);authView="request-sent";app.innerHTML=authShell('<h1>Solicitud enviada.</h1><p>Tu solicitud quedó pendiente. La academia revisará tus datos.</p><button type="button" class="submit" data-action="return-login">Listo</button>')}})});
document.addEventListener("click",e=>{const button=e.target.closest("[data-action]");if(!button)return;const actionName=button.dataset.action;if(!["show-password","return-login","toggle-auth","forgot-password","select-role","change-role","work-solo","resend-code","change-email"].includes(actionName))return;e.preventDefault();e.stopImmediatePropagation();if(actionName==="show-password"){const field=document.getElementById(button.getAttribute("aria-controls")),visible=field.type==="text";field.type=visible?"password":"text";button.innerHTML=eyeIcon+(visible?"Mostrar":"Ocultar");button.setAttribute("aria-label",(visible?"Mostrar":"Ocultar")+" contraseña");button.setAttribute("aria-pressed",String(!visible));return}if(actionName==="return-login"){authMode="login";authView="login";authUI();return}if(actionName==="toggle-auth"){status.textContent="";authMode=authMode==="login"?"register":"login";authView=authMode;authUI();return}if(actionName==="forgot-password"){const current=app.querySelector('form[data-form=login] [name=email]');if(current?.value)registerEmail=current.value;forgotPasswordUI();return}if(actionName==="select-role"){selectedRole=button.dataset.role;if(selectedRole==="owner")ownerOnboardingUI();else instructorOnboardingUI();return}if(actionName==="change-role"){selectedRole="";requestOpen=false;roleUI();return}if(actionName==="work-solo"){selectedRole="owner";ownerOnboardingUI();return}if(actionName==="change-email"){authMode="register";authView="register";registerEmail=verifiedEmail;authUI();return}if(actionName==="resend-code"){if(resendSeconds||busy)return;action(async()=>{await api("resend-otp",{email:verifiedEmail});resendSeconds=45;button.disabled=true;const timer=()=>{const current=document.getElementById("resend-code");if(!current){clearInterval(resendInterval);return}if(resendSeconds<=0){clearInterval(resendInterval);resendInterval=null;current.disabled=false;current.textContent="Reenviar código";return}current.disabled=true;current.textContent="Reenviar en "+resendSeconds+" s";resendSeconds--};timer();resendInterval=setInterval(timer,1000)})}});
document.addEventListener("submit",e=>{const f=e.target.closest("[data-form]");if(!f)return;e.preventDefault();action(async()=>{const name=f.dataset.form,b=Object.fromEntries(new FormData(f));if(["classes","classes/edit"].includes(name)){const data=new FormData(f);if(data.get("instructor_selection")==="yes")b.instructor_ids=data.getAll("instructor_ids");else delete b.instructor_ids;delete b.instructor_selection}if(name==="class-session-notes"){await api("class-session",{academy_id:academy,class_id:b.class_id,action:"notes",notes:b.notes,tags:new FormData(f).getAll("tags")});sessionView="Notas";await refresh();msg("Notas guardadas.",true);return}if(name==="portal/public"){await api(name,{...b,consent:b.consent==="on"},false);app.innerHTML='<div class="public-portal"><section class="portal-hero"><h1>Solicitud enviada</h1><p>La academia te contactará para confirmar tu reserva. Todavía no tienes un cupo confirmado.</p><a class="portal-cta" href="'+portalPath(b.slug)+'">Volver a la academia</a></section></div>';return}if(name==="portal/manage"){if(f.dataset.coverBusy)throw Error('Espera a que termine de prepararse la foto.');b.locations=[...f.querySelectorAll('.location-row')].map(row=>Object.fromEntries([...row.querySelectorAll('[data-branch-field]')].map(el=>[el.dataset.branchField,el.value.trim()])));const phone=String(b.whatsapp||'').trim();if(phone&&!/^\+?[0-9 ()-]+$/.test(phone))throw new Error('Revisa el WhatsApp público.');await api(name,{...b,whatsapp:phone.replace(/\D/g,''),academy_id:academy,published:b.published==="on",show_prices:b.show_prices==="on"});await loadPortal();msg("Página actualizada.",true);return}if(name==="finance-create"){const monthly=b.kind==="plan";if(!monthly&&b.kind!=="charge")throw new Error("Selecciona un tipo de cobro.");const v=await api(monthly?"plans":"finance-catalog",monthly?{academy_id:academy,name:b.name,price:Number(b.amount)}:{academy_id:academy,action:"create",name:b.name,amount:Number(b.amount)});uiDetail=v.id?{key:monthly?"plan-detail":"charge-template",id:v.id}:null;await refresh();msg(monthly?"Plan creado.":"Pago específico creado.",true);return}if(name==="finance-catalog"){const v=await api(name,{...b,academy_id:academy,amount:Number(b.amount)});uiDetail={key:"charge-template",id:v.id};await refresh();msg("Pago específico creado.",true);return}if(name==="finance-assign"){const ids=new FormData(f).getAll("student_ids");if(!ids.length||ids.length>200)throw new Error("Selecciona entre 1 y 200 alumnos.");const [kind,item_id]=String(b.item_choice||"").split(":");if(!["plan","charge"].includes(kind)||!item_id)throw new Error("Selecciona un plan o pago.");const v=await api("finance-catalog",{action:kind==="plan"?"assign-plan":"assign-charge",item_id,due_on:b.due_on,academy_id:academy,ids});uiDetail=null;await refresh();msg(v.assigned+" asignados"+(v.skipped?" · "+v.skipped+" ya tenían este cobro":"")+".",true);return}if(name==="bulk-pay"){const ids=new FormData(f).getAll("due_ids");if(!ids.length||ids.length>200)throw new Error("Selecciona entre 1 y 200 cuotas.");const v=await api("dues/bulk-pay",{academy_id:academy,ids,method:b.method});uiDetail=null;await refresh();msg(v.registered+" pagos registrados.",true);return}if(name==="import-preview"){importDraft=b.raw||"";importPreview=parseStudentImport(importDraft);uiDetail={key:"import-review"};render();window.scrollTo(0,0);return}if(name==="students/import"){if(!importPreview||importPreview.errors.length)throw new Error("Revisa la lista primero.");const v=await api(name,{academy_id:academy,students:importPreview.students});importDraft="";importPreview=null;uiDetail=null;await refresh();msg(v.created+" alumnos importados"+(v.skipped?" · "+v.skipped+" duplicados omitidos":"")+".",true);return}if(name==="graduations"){const payload={...b,academy_id:academy};if(b.action==="catalog")payload.ranks=String(b.ranks||"").split(/\r?\n/).map(x=>x.trim()).filter(Boolean);await api("graduations",payload);uiDetail=b.action==="catalog"?{key:"belt-catalogs"}:{key:"student-detail",id:b.student_id};await refresh();msg("Graduación guardada.",true);return}if(name==="monthly-billing"){await api(name,{...b,academy_id:academy});uiDetail=tab==="Alumnos"?{key:"student-detail",id:b.student_id}:null;await refresh();msg(b.action==="assign"?"Plan asignado.":b.action==="change"?"Plan cambiado.":"Plan finalizado.",true);return}if(name==="dues"){const sid=dash.dues?.find(x=>x.id===b.id)?.student_id;await api("dues",{...b,academy_id:academy,amount:b.amount?Number(b.amount):undefined});uiDetail=tab==="Alumnos"&&sid?{key:"student-detail",id:sid}:null;await refresh();msg("Cuota actualizada.",true);return}if(name==="public-referral"){b.consent=b.consent==="on";await api("referrals/lead",b);app.innerHTML=authShell("<h1>Solicitud recibida</h1><p>La academia revisará tu solicitud. Gracias por tu interés.</p><a href='/'>Ir a SIJAK CRM</a>");return}if(name==="register"){if(!validateRegistration(f))throw new Error("Revisa los requisitos de contraseña y la confirmación.");delete b.confirm_password;const v=await api(name,b);if(v.authenticated){authMode="login";await load();return}confirmationUI();return}if(name==="login"){await api(name,b);await load();return}if(name==="account/profile"||name==="account/email"||name==="account/password"){if(name==="account/password"&&!validateRegistration(f))throw new Error("Revisa los requisitos y la confirmación.");await api(name,b);uiDetail=null;if(name==="account/password"){authMode="login";authUI();msg("Contraseña actualizada. Inicia sesión nuevamente.",true);return}await load();msg(name==="account/email"?"Revisa tu correo actual y el nuevo para confirmar el cambio.":"Guardado",true);return}if(name==="academies"||name==="academies/edit"){if(f.querySelector("[data-logo-field]")?.dataset.processing==="true")throw new Error("Espera a que se prepare el logo.");b.logo_data=b.logo_data||null;let selected=new FormData(f).getAll("disciplines").map(x=>x==="__other"?String(b.custom_discipline||"").trim():x);if(!selected.length||selected.some(x=>!x)){f.querySelector(".discipline-picker").open=true;f.querySelector("#discipline-feedback").textContent="Selecciona al menos una disciplina.";throw new Error("Selecciona al menos una disciplina.")}b.disciplines=selected;delete b.custom_discipline;if(name==="academies/edit"){b.academy_id=academy;await api(name,b);uiDetail=null;morePage=null;await load();msg("Guardado",true);setTimeout(()=>{if(status.textContent==="Guardado")status.textContent=""},2500);return}let v=await api(name,b);academy=v.id;referralInvite="";try{localStorage.removeItem("sijak_referral")}catch{}await load();if(academy===v.id&&me&&dash?.academy?.id===academy)launchAcademy();return}b.academy_id=academy;if(name==="referrals/campaign"){b.enabled=b.enabled==="true";b.reward_value=Number(b.reward_value||0);b.required_payments=Number(b.required_payments);await api(name,b);uiDetail=null;await loadRef("student");msg("Campaña guardada",true);return}if(name==="referrals/code"){const v=await api(name,b);selectedCode=v.code;uiDetail=null;await loadRef("student");msg("Invitación generada",true);return}if(name==="plans"||name==="plans/edit"){b.price=Number(b.price);if(name==="plans/edit")b.active=b.active==="true"}if(name==="agenda-events"){const local=b.starts_at;let t=Date.parse(local+"Z");if(!Number.isFinite(t))throw new Error("Fecha inválida.");for(let i=0;i<3;i++){const delta=Date.parse(local+"Z")-Date.parse(eventLocalValue(t)+"Z");if(!delta)break;t+=delta}if(eventLocalValue(t)!==local)throw new Error("Esa hora no es válida en Chile.");b.starts_at=new Date(t).toISOString();await api(name,b);agendaDay=uiDay(b.starts_at);uiDetail=null;await refresh();msg("Evento guardado.",true);return}if(name==="classes/edit"){b.capacity=Number(b.capacity);b.starts_at=new Date(b.starts_at).toISOString()}if(name==="classes"){const data=new FormData(f);b.capacity=Number(b.capacity);b.starts_at=new Date(b.starts_at).toISOString();if(data.get("repeat_weekly")==="yes")b.occurrences=weeklyOccurrences(data.get("starts_at"),data.get("repeat_until"),data.getAll("repeat_days"));delete b.repeat_weekly;delete b.repeat_days;delete b.repeat_until;const result=await api("classes",b);uiDetail=null;await refresh();const created=Number(result.created)||1;msg(created===1?"Se programó 1 clase.":"Se programaron "+created+" clases.",true);return}if(name==="subscribe-student"){b.kind="student";let v=await api("subscribe",b);uiDetail=null;await refresh();showLink(v.url);return}const saved=await api(name,b);uiDetail=name==="book"?{key:"class-detail",id:b.class_id}:name==="classes/edit"?{key:"class-detail",id:b.id}:name==="students/edit"?{key:"student-detail",id:b.id}:name==="students"&&saved.id?{key:"student-detail",id:saved.id}:name==="plans"&&saved.id?{key:"plan-detail",id:saved.id}:null;await refresh();msg("Guardado",true)})});
document.addEventListener("click",e=>{const b=e.target.closest("[data-action]");if(!b)return;const a=b.dataset.action;if(a==="more-open"&&tab==="Más"&&Object.hasOwn(moreItems,b.dataset.page)){morePage=b.dataset.page;refMode=null;refData=null;selectedCode="";status.textContent="";if(morePage==="invites"&&isManager()){refMode="academy";render();action(async()=>{await loadRef("academy")})}else if(morePage==="portal"&&isManager()){portalState=null;render();action(loadPortal)}else render();window.scrollTo(0,0);return}if(a==="more-back"){if(["plans","cards","billingHistory"].includes(morePage))morePage="membership";else morePage=null;refMode=null;refData=null;selectedCode="";status.textContent="";render();window.scrollTo(0,0);return}if(a==="ref-back"){refMode=null;refData=null;render();return}if(a==="tab"){importDraft="";importPreview=null;uiDetail=null;morePage=null;refMode=null;refData=null;selectedCode="";tab=b.dataset.tab;status.textContent="";render();window.scrollTo(0,0);return}if(a==="show-password"){const field=$("#auth-password"),visible=field.type==="text";field.type=visible?"password":"text";b.textContent=visible?"Mostrar":"Ocultar";b.setAttribute("aria-pressed",String(!visible));return}if(a==="retry-load"){status.textContent="";showStartupSplash();action(load);return}if(a==="return-login"){authMode="login";authUI();return}if(a==="toggle-auth"){status.textContent="";authMode=authMode==="login"?"register":"login";authUI();return}action(async()=>{if(a==="ref-open"){selectedCode="";await loadRef(b.dataset.scope);window.scrollTo(0,0);return}if(a==="ref-copy"){await navigator.clipboard.writeText(b.dataset.url);msg("Enlace copiado",true);return}if(a==="ref-accept"||a==="ref-reject"){if(!confirm(a==="ref-accept"?"¿Inscribir este alumno?":"¿Rechazar esta solicitud?"))return;await api("referrals/"+(a==="ref-accept"?"accept":"reject"),{academy_id:academy,lead_id:b.dataset.id});dash=await api("dashboard?academy="+encodeURIComponent(academy));await loadRef("student");msg("Solicitud actualizada",true);return}if(a==="google"){const v=await api("auth/google",{});location.assign(v.url);return}if(a==="logout"){await api("logout",{});importDraft="";importPreview=null;academy=null;authUI()}if(a==="subscribe-platform"){await openMembershipCheckout(false,b.dataset.plan||"dojo")}if(a==="add-membership-card"){await openMembershipCheckout(false,b.dataset.plan||"dojo",false,true)}if(a==="manage-card"){await openMembershipCheckout(false,"dojo",true,true)}if(a==="switch-membership"){const plan=membershipCatalog().find(p=>p.id===b.dataset.plan);if(plan&&confirm("¿Cancelar la renovación actual para cambiar a "+plan.name+"? Conservas el acceso vigente. Podrás autorizar el nuevo plan ahora y programar su primer cobro al finalizarlo.")){await api("cancel",{academy_id:academy,subscription_id:b.dataset.id});morePage="plans";await refresh();msg("Renovación cancelada. Puedes contratar el nuevo plan.",true);await openMembershipCheckout(false,plan.id)}}if(a==="test-checkout"){await openMembershipCheckout(true)}if(a==="connect"){let v=await api("mp/connect",{academy_id:academy});location.assign(v.url)}if((a==="cancel"||a==="remove-card")&&confirm(a==="remove-card"?"¿Quitar el método de pago de SIJAK? Se cancelará la suscripción y sus futuras renovaciones. Conservas el acceso vigente. Esto no elimina la tarjeta de tu cuenta personal de Mercado Pago.":"¿Cancelar tu suscripción? No habrá nuevos cobros. Conservas tu acceso hasta que termine el período vigente.")){await api("cancel",{academy_id:academy,subscription_id:b.dataset.id});await refresh();msg("Suscripción cancelada. Conservas el acceso vigente.",true)}})});
async function start(){const initialUrl=new URL(location.href);if(/^\/descubrir\/?$/.test(initialUrl.pathname)){await discovery();return}try{if(/^\/alumno\/?$/.test(initialUrl.pathname))sessionStorage.setItem("sijak_student_mode","1");studentMode=/^\/alumno\/?$/.test(initialUrl.pathname)||initialUrl.searchParams.has("auth")&&sessionStorage.getItem("sijak_student_mode")==="1";if(!studentMode&&!initialUrl.searchParams.has('auth'))sessionStorage.removeItem('sijak_student_mode');if(studentMode){const target=initialUrl.searchParams.get('chat')||(initialUrl.searchParams.has('auth')?sessionStorage.getItem('sijak_target'):'');pendingChat=/^[a-z0-9][a-z0-9-]{2,59}$/.test(target||'')?target:'';sessionStorage.setItem('sijak_target',pendingChat)}if(studentMode&&initialUrl.pathname!=="/alumno"){initialUrl.pathname="/alumno";history.replaceState(null,"",initialUrl)}}catch{}const portalMatch=initialUrl.pathname.match(/^\/a\/([a-z0-9][a-z0-9-]{2,59})\/?$/);if(portalMatch){await publicPortal(portalMatch[1]);return}if(initialUrl.searchParams.get("checkout_test")==="1"){try{await openMembershipCheckout(true)}catch(error){app.innerHTML=authShell("<h1>Prueba de facturación</h1><p>"+esc(error.message)+"</p>")}return}const studentRef=initialUrl.searchParams.get("student_ref");if(studentRef){await publicReferral(studentRef);return}const invite=initialUrl.searchParams.get("ref");try{if(invite&&/^[a-f0-9]{32}$/.test(invite)){localStorage.setItem("sijak_referral",invite);authMode="register"}referralInvite=localStorage.getItem("sijak_referral")||""}catch{}const url=new URL(location.href),result=url.searchParams.get("auth");if(result){url.searchParams.delete("auth");history.replaceState(null,"",url);if(result==="error")msg("No pudimos completar el acceso. Si verificaste el correo desde otro navegador, inicia sesión con tu correo y contraseña.")}await load();if(result==="recovery"&&(me||studentSigned))newPasswordUI()}
const uiStyles=document.createElement("style");uiStyles.textContent="\n@font-face{font-family:Cal Sans;src:url(https://sijak-t0.vercel.app/_next/static/immutable/media/CalSansVF-s.p.2u0fk279yvfud.woff2) format('woff2');font-display:swap;font-weight:100 900}\n@font-face{font-family:Satoshi;src:url(https://sijak-t0.vercel.app/_next/static/immutable/media/Satoshi_Regular-s.p.2oultpqxb_gh9.woff2) format('woff2');font-display:swap;font-weight:400}\n@font-face{font-family:Satoshi;src:url(https://sijak-t0.vercel.app/_next/static/immutable/media/Satoshi_Medium-s.p.2gbh8zsgu5xby.woff2) format('woff2');font-display:swap;font-weight:500 600}\n@font-face{font-family:Satoshi;src:url(https://sijak-t0.vercel.app/_next/static/immutable/media/Satoshi_Bold-s.p.19z5sx2nusz2v.woff2) format('woff2');font-display:swap;font-weight:700 900}\n\n:root{font-family:Satoshi,system-ui,sans-serif;background:#f7f7f2}button,input,select,textarea{font-family:inherit}h1,h2,.brand,.stat strong{font-family:Cal Sans,Satoshi,system-ui,sans-serif;font-weight:500;letter-spacing:-.035em}.brand span{font-family:Satoshi,system-ui,sans-serif}.ref-link{font-family:ui-monospace,monospace}.signed-in header{background:#f7f7f2;color:#0e0f10;border-bottom:1px solid var(--border)}.signed-in .academy-name{color:#595e62;font-weight:600}.signed-in .brand span{background:transparent;font-size:12px;border-left:1px solid var(--border);border-radius:0;padding-left:9px}.signed-in .page-heading h1,.more-heading h1{font-size:30px}.signed-in .workspace-nav button{font-weight:600}.signed-in .workspace-nav button svg{display:block;visibility:visible;width:22px;height:22px}.workspace-nav button.active{background:#eeeee7}.ui-welcome{margin:0 0 18px}.ui-welcome small{color:#595e62;text-transform:capitalize}.ui-welcome h2{font-size:32px;line-height:1.05;margin:4px 0 0}.ui-member-link{width:100%;display:flex;gap:10px;align-items:center;text-align:left;background:#eeeee7;color:#0e0f10;padding:12px;margin:0 0 16px;border-radius:10px}.ui-member-link span{flex:1}.ui-member-link strong{font-size:13px}.ui-member-link svg{width:17px;height:17px;flex:none}.ui-onboarding{background:#fff;border:1px solid var(--border);border-radius:12px;padding:16px;margin:0 0 16px}.ui-section-head{display:flex;align-items:center;justify-content:space-between;gap:8px}.ui-section-head h2,.ui-section-title{font-size:19px;margin:0}.ui-section-title{margin:23px 0 8px}.ui-section-head small{color:#595e62}.ui-steps{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5px;margin:10px 0}.ui-steps button{background:#eeeee7;font-size:12px;padding:5px 3px}.ui-steps button.complete{background:#c6ff00}.ui-primary{background:var(--brand);color:#0e0f10;min-height:46px;padding:11px 17px}.ui-toolbar{display:flex;gap:10px;margin:0 0 15px}.ui-toolbar button{flex:1}.ui-metrics{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.ui-metrics .stat{border:1px solid var(--border);border-radius:10px;padding:15px;background:#fff}.ui-metrics .stat strong{font-size:clamp(22px,5vw,34px)}.ui-row{width:100%;display:flex;align-items:center;justify-content:space-between;gap:11px;background:transparent;text-align:left;padding:15px 4px;min-height:65px;border-radius:0;color:#0e0f10;border-bottom:1px solid var(--border)}.ui-row-text{flex:1;min-width:0;display:grid;gap:3px}.ui-row strong{font-weight:700;font-size:15px;overflow-wrap:anywhere}.ui-row small{color:#595e62;overflow-wrap:anywhere;font-size:13px;font-weight:400}.ui-row-tail{font-size:13px;color:#595e62;text-align:right}.ui-row svg{width:16px;height:16px;flex:none;color:#595e62}.ui-list{margin-top:15px}.ui-empty{padding:22px 3px 30px;text-align:left}.ui-empty h2{font-size:22px;margin:0 0 5px}.ui-empty p{font-size:14px;color:#595e62;margin:0 0 16px}.ui-search{display:flex;align-items:center;gap:8px;background:#fff;border:1px solid var(--border);border-radius:10px;padding:0 12px;margin:10px 0 16px}.ui-search svg{flex:none;width:20px}.ui-search input{border:0;margin:0;background:transparent;min-width:0;flex:1;padding:10px 0}.ui-search:focus-within{outline:2px solid #0e0f10}.ui-search input:focus-visible{outline:0}.ui-form{max-width:620px}.ui-form .fields{display:grid;grid-template-columns:1fr;gap:17px}.ui-form form label{font-size:14px}.ui-form input,.ui-form select{margin-top:6px;min-height:48px}.ui-form .fields>button{width:100%;margin-top:12px;min-height:48px}.ui-agenda-control{display:flex;align-items:center;gap:8px;margin-bottom:14px}.ui-agenda-control input{flex:1;min-width:0;text-align:center;margin:0}.ui-week{display:grid;grid-template-columns:repeat(7,1fr);gap:5px}.ui-week button{display:grid;gap:4px;background:white;border:1px solid var(--border);padding:7px 2px}.ui-week button.active{background:var(--brand);border-color:var(--brand)}.ui-week small{font-size:11px;line-height:1.1}.ui-academy-profile{display:flex;gap:14px;align-items:center;margin:0 0 22px;padding:8px 0 18px;border-bottom:1px solid var(--border)}.ui-academy-profile>span:last-child{display:grid;gap:2px}.ui-academy-profile strong{font-size:17px}.ui-academy-profile small{font-size:13px;color:#595e62}.ui-academy-profile .more-icon{width:48px;height:48px}.ui-academy-profile .more-icon img{width:38px;height:38px}.more-row-label{font-weight:600}.more-menu{gap:18px}.more-row{min-height:62px}.auth-layout .auth h1{font-size:34px}.auth-layout .auth input{border-radius:9px}.auth-layout .auth .submit{min-height:48px}.auth-layout .auth .section-label{font-family:Satoshi,system-ui,sans-serif;letter-spacing:0;text-transform:none}.auth-layout .auth .password-rules{font-size:12px}.auth-layout .auth .google-btn{min-height:48px}\n@media(max-width:720px){.signed-in .workspace-nav{border-radius:16px 16px 0 0;box-shadow:0 -4px 20px #0000000b;padding-top:9px}.signed-in .workspace-nav button.active{background:transparent}.signed-in .workspace-nav button.active svg{background:var(--brand);padding:5px 11px;margin:-5px -11px;border-radius:11px;box-sizing:content-box}.signed-in .workspace-nav button{font-size:11px;min-height:58px}.signed-in main{padding-top:21px}.ui-form .fields>button{position:sticky;bottom:calc(10px + env(safe-area-inset-bottom,0px));box-shadow:0 0 0 8px #f7f7f2}.ui-row-tail{max-width:36%}.auth-layout{border:0;background:transparent;margin-top:4px}.auth-aside{display:none}.auth-layout .auth{padding:22px 6px;background:transparent}.auth .switch{margin-top:16px}.auth-layout .auth h1{font-size:34px}.auth-layout .auth .fields{grid-template-columns:1fr}}\n\n/* SIJAK T0 brand tokens, shared across authenticated and public screens. */\n:root{--carbon:#0e0f10;--off-white:#f7f7f2;--signal:#c6ff00;--surface-dark:#151719;--graphite:#2a2d2f;--muted-dark:#8b9096;--surface:#eeeee7;--muted:#595e62;--border:#d5d6ce;--border-strong:#a7aaa1;--danger:#a12121;--success:#176b3a;--brand:var(--signal);color:var(--carbon);background:var(--off-white)}\nbody{background:var(--off-white);color:var(--carbon)}header,.signed-in header{background:var(--off-white);color:var(--carbon);border-color:var(--border)}header .muted{color:var(--muted)}header .brand span{background:var(--signal);color:var(--carbon)}.signed-in header .brand span{background:transparent}.ui-onboarding{background:var(--carbon);color:var(--off-white);border:1px solid var(--carbon);border-radius:4px}.ui-section-head small{color:var(--muted-dark)}.ui-steps button{background:var(--surface-dark);color:var(--off-white);border:1px solid var(--graphite);border-radius:4px}.ui-steps button.complete{background:var(--graphite);color:var(--signal)}.ui-onboarding .ui-primary{width:100%;border-radius:4px}.ui-metrics .stat:last-child{background:var(--carbon);color:var(--off-white);border-color:var(--carbon)}.ui-metrics .stat:last-child h3{color:var(--muted-dark)}.ui-metrics .stat:last-child strong{color:var(--off-white)}.signed-in .stat{border-radius:4px}.ui-primary,.auth .submit{background:var(--signal);color:var(--carbon);border-radius:4px}.ui-empty h2,.ui-section-title{color:var(--carbon)}.ui-member-link{background:var(--surface);border:1px solid var(--border);border-radius:4px;color:var(--carbon)}.ui-member-link strong{color:var(--carbon)}.workspace-nav button.active{background:var(--signal);color:var(--carbon)}.signed-in .workspace-nav button.active svg{color:var(--carbon)}.ui-search,.ui-week button,.section-nav{border-radius:4px}.section-nav button.active{background:var(--carbon);color:var(--off-white);box-shadow:none}.auth-aside{background:var(--carbon);color:var(--off-white)}.auth .hint,.muted{color:var(--muted)}.error,.danger{color:var(--danger)}.password-rules .met,.password-match.met{color:var(--success)}.more-row:hover:not(:disabled){background:var(--surface)}.more-icon.more-sijak{background:var(--carbon)}\n@media(max-width:720px){.signed-in .workspace-nav button.active{background:transparent}.signed-in .workspace-nav button.active svg{background:var(--signal);border-radius:4px}.signed-in .workspace-nav{border-radius:0;box-shadow:none;border-top:1px solid var(--border)}}\n";uiStyles.textContent+="\nbody.signed-in .page-heading{display:flex;align-items:center;justify-content:space-between;margin:0 0 18px;gap:12px}\nbody.signed-in .page-heading h1,body.signed-in .more-heading h1{margin:0}\nbody.signed-in .ui-add{display:grid;place-items:center;width:44px;height:44px;flex:0 0 44px;padding:0;background:#c6ff00;color:#0e0f10;border:0;border-radius:4px}\nbody.signed-in .ui-add svg{width:24px;height:24px}\nbody.signed-in .ui-empty{color:#656663;font-size:15px;margin:24px 0;padding:0;text-align:left}\nbody.signed-in .ui-metric-line{display:grid;grid-template-columns:1fr 1fr;border-bottom:1px solid #d8d9d1;margin:0 0 12px}\n.ui-metric-line>div{display:grid;gap:6px;padding:16px 8px 16px 0;min-width:0}\n.ui-metric-line>div+div{border-left:1px solid #d8d9d1;padding-left:16px}\n.ui-metric-line small{font-size:13px;color:#656663}.ui-metric-line strong{font-family:\"Cal Sans\",sans-serif;font-size:28px;font-weight:400}\nbody.signed-in .section-nav{display:flex;background:none;border-radius:0;padding:0;gap:0;border-bottom:1px solid #d8d9d1;margin:0 0 12px}\nbody.signed-in .section-nav button{background:transparent;color:#656663;border:0;border-radius:0;box-shadow:none;border-bottom:2px solid transparent;min-height:44px;padding:6px}\nbody.signed-in .section-nav button.active{background:transparent;color:#0e0f10;border-bottom-color:#0e0f10}\nbody.signed-in .more-group{padding:0;margin:0;border:0}\nbody.signed-in .more-group+.more-group{margin-top:10px;border-top:1px solid #d8d9d1}\nbody.signed-in .more-row{min-height:56px;padding:10px 0;gap:12px}\n.more-note{font-size:12px;color:#656663;white-space:nowrap;margin-left:auto}\nbody.signed-in .more-back{border:0;background:transparent;box-shadow:none;padding:0;width:44px;height:44px}\nbody.signed-in .more-heading{gap:6px;margin-bottom:18px}\nbody.signed-in .more-section{margin-top:24px;padding-top:12px}\nbody.signed-in .ui-agenda-control{grid-template-columns:44px 1fr 44px;align-items:center;text-align:center;gap:4px;margin:6px 0 8px}\nbody.signed-in .ui-agenda-control button{background:transparent;border:0;padding:8px;min-height:44px;display:grid;place-items:center}\n.ui-agenda-control svg{width:20px;height:20px}.ui-agenda-control span{font-size:15px}\nbody.signed-in .ui-week{gap:4px;margin:0 0 16px}\nbody.signed-in .ui-week button{border:0;background:transparent;border-radius:4px;padding:8px 0;min-height:44px}\nbody.signed-in .ui-week button.active{background:#c6ff00;color:#0e0f10}\nbody.signed-in .ui-today{background:#fff;border:1px solid #d5d7ce;border-radius:10px;color:#0e0f10;min-height:44px;padding:8px 12px;text-decoration:none}\nbody.signed-in .ui-row{min-height:52px;padding:12px 0}\nbody.signed-in .ui-row[data-ui=\"membership\"]{color:#0e0f10;background:transparent;margin:0;border-bottom:1px solid #d8d9d1}\nbody.signed-in .ui-row[data-ui=\"membership\"] .ui-row-tail{font-weight:700}\nbody.signed-in .membership-state{margin:0 0 16px;font-size:16px}.membership-price{font-size:24px}\nbody.signed-in .ui-section-title{margin:22px 0 6px}\n";uiStyles.textContent+="\nbody.signed-in .academy-card{width:100%;display:flex;align-items:center;text-align:left;gap:14px;background:#0e0f10;color:#f7f7f2;padding:20px 16px;border:0;border-radius:4px;min-height:112px;margin:0 0 10px}\nbody.signed-in .academy-card-icon{width:46px;height:46px;display:grid;place-items:center;background:#c6ff00;color:#0e0f10;flex:0 0 46px;border-radius:4px}\n.academy-card-icon svg{width:27px;height:27px}\n.academy-card-content{display:grid;gap:5px;min-width:0;flex:1}\n.academy-card-content small{font-size:12px;color:#d0d1ca}.academy-card-content strong{font-family:\"Cal Sans\",sans-serif;font-weight:400;font-size:22px;overflow-wrap:anywhere}\n.academy-card-content>span{font-size:13px;color:#d0d1ca;overflow-wrap:anywhere}\n.academy-card-edit{display:grid;place-items:center;color:#c6ff00;flex:0 0 24px}\nbody.signed-in .ui-edit{margin-left:auto;display:grid;place-items:center;min-width:44px;height:44px;padding:0;border:0;background:transparent;color:#0e0f10}\nbody.signed-in .ui-form .fields{display:grid;grid-template-columns:1fr;gap:16px}\nbody.signed-in .ui-form form{padding:0;background:transparent;border:0}\n";document.head.append(uiStyles);
const polishedWorkspaceStyles=document.createElement("style");
polishedWorkspaceStyles.textContent=`
body.signed-in .workspace-nav{border-color:#c8cbc1;box-shadow:0 2px 10px #00000008}
body.signed-in .workspace-nav button.active{background:#eeeee7;color:#0e0f10}
body.signed-in .workspace-nav button.active svg{color:#0e0f10;background:#edf6d3;border-radius:10px;padding:4px 9px;margin:-4px -9px;box-sizing:content-box}
body.signed-in .ui-add{border-radius:12px}
body.signed-in .ui-metrics .stat,body.signed-in .ui-member-link,body.signed-in .ui-search{border-radius:12px}
body.signed-in .ui-onboarding,body.signed-in .academy-card{border-radius:20px}
body.signed-in .ui-agenda-control{display:grid;grid-template-columns:44px minmax(0,1fr) 44px auto;align-items:center;text-align:center;gap:4px}
body.signed-in .ui-agenda-control .ui-today{min-width:48px;border-radius:10px;text-decoration:none;background:#eeeee7;font-weight:600}
body.signed-in .ui-week button{position:relative;align-content:center;justify-items:center;gap:4px;border:1px solid transparent;border-radius:10px;min-width:0}
body.signed-in .ui-week button.today{border-color:#a7aaa1;outline:1px solid #a7aaa1;outline-offset:1px}
body.signed-in .ui-week button.active,body.signed-in .ui-week button.active.today{background:#0e0f10;color:#fff;border-color:#0e0f10}
body.signed-in .ui-week button small{font-size:10px}
body.signed-in .ui-week button>span{font-size:14px;font-weight:600}
body.signed-in .ui-week-dot{width:4px;height:4px;border-radius:50%;background:transparent}
body.signed-in .ui-week-dot.has-classes{background:#0e0f10}
body.signed-in .ui-week button.active .ui-week-dot.has-classes{background:#c6ff00}
body.signed-in .ui-agenda-empty{display:grid;justify-items:center;gap:10px;max-width:560px;min-height:220px;margin:24px auto;padding:28px 20px;text-align:center;background:#fff;border:1px solid #e5e7e1;border-radius:20px;color:#0e0f10}
body.signed-in .ui-agenda-empty>svg{width:34px;height:34px;color:#73776f;stroke-width:1.7}
body.signed-in .ui-agenda-empty h2{font-size:20px;line-height:1.25;margin:0}
body.signed-in .ui-agenda-empty p{font-size:14px;color:#65685f;margin:0}
body.signed-in .ui-agenda-empty .ui-empty-action{min-height:48px;margin-top:4px;padding:10px 18px;border:0;border-radius:12px;background:#c6ff00;color:#0e0f10;font-weight:700}
body.signed-in .ui-agenda-fab{position:fixed;z-index:45;right:20px;bottom:calc(84px + env(safe-area-inset-bottom,0px));width:56px;height:56px;flex-basis:56px;border-radius:16px;box-shadow:0 5px 18px #00000024}
body.signed-in .ui-agenda-fab svg{width:27px;height:27px;stroke-width:2.4}
@media(max-width:720px){
 body.signed-in header{padding-top:8px;padding-bottom:8px}
 body.signed-in main{padding-top:12px}
 body.signed-in .workspace-nav{border-top-color:#c8cbc1;box-shadow:0 -3px 14px #0000000c}
 body.signed-in .workspace-nav button.active{background:transparent}
 body.signed-in .workspace-nav button.active svg{background:#edf6d3;border-radius:10px}
 body.signed-in .ui-agenda-fab{right:18px;bottom:calc(82px + env(safe-area-inset-bottom,0px))}
 body.signed-in .ui-agenda-control{grid-template-columns:40px minmax(0,1fr) 40px auto}
 body.signed-in .ui-agenda-control .ui-today{min-width:44px;padding:6px 8px;font-size:13px}
 body.signed-in .ui-week{gap:2px}
 body.signed-in .ui-week button{padding:7px 1px}
}
`;
document.head.append(polishedWorkspaceStyles);
const uxStyles=document.createElement('style');uxStyles.textContent=`
body.signed-in .ui-group{background:#fff;border:1px solid #e1e3d9;border-radius:16px;padding:0 14px}
body.signed-in .ui-group .ui-row{background:transparent;border:0;border-bottom:1px solid #e8e9e1;border-radius:0;margin:0;padding:16px 2px;min-height:64px}
body.signed-in .ui-group .ui-row:last-child{border-bottom:0}
body.signed-in .ui-add{display:grid;place-items:center;width:56px;height:56px;min-height:56px;flex:0 0 56px;padding:0;border-radius:50%;background:#c6ff00;color:#111213}
body.signed-in .ui-add svg{width:28px;height:28px}
body.signed-in .ui-section-heading{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:24px}
body.signed-in .ui-section-heading .ui-section-title{margin:0}
body.signed-in .ui-text-link{display:inline-flex;align-items:center;justify-content:center;gap:6px;background:#fff;border:1px solid #d5d7ce;border-radius:10px;color:#111213;text-decoration:none;font-size:14px;font-weight:650;min-height:44px;padding:9px 14px;white-space:normal;text-align:center}
body.signed-in #ui-student-list{margin-top:20px}
body.signed-in .student-card .ui-row-text{display:grid;gap:7px;min-width:0}
body.signed-in .student-card-title{display:flex;align-items:baseline;flex-wrap:wrap;column-gap:9px;row-gap:3px}
body.signed-in .student-card-title strong{overflow-wrap:anywhere}
body.signed-in .student-card-age{font-size:13px;font-weight:400;color:#555a50;white-space:nowrap}
body.signed-in .student-card-grades{display:grid;gap:6px}
body.signed-in .student-card-grade{display:flex;align-items:center;gap:7px;font-size:13px;font-weight:500;color:#333831;line-height:1.35}
body.signed-in .student-card-grade .belt-mark{display:inline-block;flex:0 0 32px;width:32px;height:12px;border-radius:2px;border:1px solid #90938a;box-sizing:border-box}
body.signed-in .student-card-discipline{color:#656963;font-weight:400}
body.signed-in .student-card-grades small{margin:0}
body.signed-in main,body.signed-in #app{touch-action:pan-y pinch-zoom}
body.signed-in main{min-height:calc(100svh - 64px)}
body.signed-in .student-list{display:block;width:100%;gap:0}
body.signed-in .student-pagination{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:16px 0 26px}
body.signed-in .student-pagination button{min-height:48px;padding:8px 12px;background:var(--off-white,#f7f7f2);border:1px solid #d8d9d1;color:#111213;border-radius:8px;font-size:14px}
body.signed-in .student-pagination button:disabled{background:#e5e7eb;color:#4b5563;opacity:1}
body.signed-in .student-pagination span{font-size:14px;color:#4b5563;font-variant-numeric:tabular-nums}
body.signed-in .student-swipe{position:relative;overflow:hidden;border:0;border-bottom:1px solid #d8d9d1;border-radius:0;background:var(--off-white,#f7f7f2);isolation:isolate;width:100%}
body.signed-in .student-swipe-front{position:relative;display:flex;align-items:stretch;width:100%;background:var(--off-white,#f7f7f2);min-height:68px;transition:transform .18s ease-out;touch-action:pan-y pinch-zoom;z-index:2;transform:translateX(var(--swipe-x,0px));user-select:none;-webkit-user-select:none}
body.signed-in .student-swipe.dragging .student-swipe-front{transition:none}
body.signed-in .student-belt-stripe{display:flex;flex-direction:column;flex:0 0 5px;border-right:1px solid #d8d9d1;overflow:hidden;margin:10px 0}
body.signed-in .student-belt-stripe .belt-mark{display:block;flex:1;width:5px;min-height:8px;margin:0;border:0;border-radius:0}
body.signed-in .student-card-main{flex-direction:row;justify-content:flex-start;text-align:left;color:#111213;border:0;border-radius:0;min-width:0;padding:0;gap:0;box-shadow:none}
body.signed-in .student-card-copy{display:flex;flex:1;min-width:0;flex-direction:column;justify-content:center;align-items:flex-start;padding:12px 10px;gap:3px}
body.signed-in .student-card-main strong{font-size:18px;line-height:1.2;letter-spacing:-.025em;overflow-wrap:anywhere;font-weight:650}
body.signed-in .student-card-main small{font-size:14px;font-weight:400;color:#555a50;line-height:1.35;overflow-wrap:anywhere}
body.signed-in .student-card-main>svg{align-self:center;width:17px;height:17px;flex:none;color:#555a50}
body.signed-in .student-card-main:focus-visible{outline:2px solid #111213;outline-offset:-3px}
body.signed-in .student-swipe [hidden]{display:none!important}
body.signed-in .student-swipe-pay,body.signed-in .student-swipe-belt{position:absolute;top:0;bottom:0;display:flex;align-items:center;overflow:hidden}
body.signed-in .student-swipe-pay{left:0;width:40%;background:#c6ff00;color:#111213;justify-content:center;text-align:center}
body.signed-in .student-swipe-belt{right:0;width:60%;background:#ebede5;padding:10px 16px}
body.signed-in .student-swipe[data-side=pay]{--swipe-x:40%}
body.signed-in .student-swipe[data-side=belt]{--swipe-x:-60%}
body.signed-in .student-swipe-hint{display:flex;flex-direction:column;align-items:center;gap:4px;font-size:13px;font-weight:650;padding:9px}
body.signed-in .student-swipe-hint svg{width:20px;height:20px}
body.signed-in .student-belt-text{display:grid;gap:5px;font-size:13px;line-height:1.3;overflow-wrap:anywhere;max-height:100%;overflow:auto}
body.signed-in .student-belt-text strong,body.signed-in .student-belt-text small{display:block}
body.signed-in .student-belt-text small{color:#555a50}
.import-review-row{padding:12px 0;border-bottom:1px solid #d8d9d1;overflow-wrap:anywhere}.import-review-row label{margin:6px 0}.import-review-row small{color:#932323}.community-content [data-mapping]{display:grid;gap:8px}.community-content [data-stage] select{max-width:100%;font-size:16px}.community-content [data-history]{margin:8px 0}.launch-guide section[hidden]{display:none!important}.launch-guide .fields{display:grid;grid-template-columns:1fr;gap:12px}.launch-guide button{width:100%;margin-top:10px;min-height:48px}.launch-guide progress{height:8px}.launch-guide h2{font-size:23px}.community-content textarea{width:100%;font-size:16px}.community-content [role=alert]{color:#932323}.ask-options{overflow-x:auto;max-height:112px}
.student-pay-sheet{position:fixed;inset:auto 0 0;width:min(100%,540px);max-width:100%;max-height:90svh;margin:0 auto;border:0;border-radius:20px 20px 0 0;padding:22px 20px max(22px,env(safe-area-inset-bottom));background:#fff;color:#111213;overflow:auto}
.student-pay-sheet::backdrop{background:#11121366}.student-sheet-head{display:flex;justify-content:space-between;align-items:center;gap:10px}.student-sheet-head h2{margin:0;font-size:22px}.student-sheet-head button{height:44px;width:44px;background:none;color:#111213;border:0;font-size:25px}.student-sheet-amount{display:block;font-size:32px;margin:12px 0}.student-pay-sheet fieldset{display:grid;gap:6px;padding:0;border:0;margin:16px 0}.student-pay-sheet legend{font-weight:600}.student-pay-sheet label{display:flex;align-items:center;gap:10px;min-height:44px}.student-pay-sheet input[type=radio]{width:20px;height:20px;accent-color:#111213}.student-sheet-error{color:#9c2929;font-size:13px}.student-pay-sheet .ui-primary{width:100%;margin:0}
@media(prefers-reduced-motion:reduce){body.signed-in .student-swipe-front{transition:none}}
body.signed-in .session-tabs{display:flex;gap:8px;margin:14px 0 20px}
body.signed-in .session-tabs button{flex:1;border:1px solid #d8d9d1;background:#fff;color:#111213;border-radius:9px;min-height:44px;padding:8px 16px;font-weight:600}
body.signed-in .session-tabs button[aria-pressed=true]{background:#111213;color:#fff;border-color:#111213}
body.signed-in .agenda-page-heading{margin:0;min-height:0}
body.signed-in .agenda-page-heading h1{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
@media(max-width:720px){body.signed-in .agenda-page-heading{height:0}}
body.signed-in .agenda-toolbar{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:2px 0 10px}
body.signed-in .agenda-period{display:flex;align-items:center;gap:2px;min-width:0}
body.signed-in .agenda-period strong{font-size:15px;font-weight:650;line-height:1.3;min-width:0;text-align:center}
body.signed-in .agenda-period button{display:grid;place-items:center;width:36px;min-width:36px;height:44px;padding:0;background:transparent;color:#111213;border:0;box-shadow:none}
body.signed-in .agenda-period button svg{width:20px;height:20px;stroke-width:2.2}
body.signed-in .agenda-mode{position:relative;display:flex;align-items:center;margin:0;flex:none}
body.signed-in .agenda-mode select{appearance:none;-webkit-appearance:none;background:transparent;color:#111213;border:0;box-shadow:none;min-height:44px;width:auto;margin:0;padding:8px 20px 8px 6px;font-size:16px;font-weight:600}
body.signed-in .agenda-mode svg{position:absolute;right:0;width:14px;height:14px;pointer-events:none}
body.signed-in .ui-week{margin:0 0 14px}
body.signed-in .ui-week button{min-height:58px;background:transparent;border:0;box-shadow:none;gap:2px;padding:5px 2px;border-radius:10px}
body.signed-in .ui-week button small{font-size:13px;font-weight:600}
body.signed-in .ui-week button>span{font-size:16px}
body.signed-in .ui-week button.active{background:#111213;color:white}
body.signed-in .agenda-return{display:flex;justify-content:flex-end;margin:-8px 0 0}
body.signed-in .agenda-return button{background:#fff;border:1px solid #d5d7ce;border-radius:10px;box-shadow:none;color:#111213;min-height:44px;padding:9px 14px;font-size:14px;font-weight:650;text-decoration:none}
body.signed-in .agenda-toolbar{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:8px;margin:2px 0 6px}
body.signed-in .agenda-period-picker,body.signed-in .agenda-today,body.signed-in .agenda-mode{position:relative;display:flex;align-items:center;justify-content:center;min-height:44px;border:1px solid #d8d9d1;border-radius:9px;background:#fff;color:#111213;margin:0;padding:6px 9px;box-shadow:none;font-size:14px}
body.signed-in .agenda-period-picker{justify-content:space-between;gap:4px;font-weight:650;min-width:0;cursor:pointer}
body.signed-in .agenda-period-picker svg{width:14px;height:14px;flex:none}
body.signed-in .agenda-period-picker input{position:absolute;inset:0;width:100%;height:100%;opacity:0;margin:0;padding:0;cursor:pointer}
body.signed-in .agenda-period-picker input::-webkit-calendar-picker-indicator{position:absolute;inset:0;width:100%;height:100%;margin:0;padding:0;cursor:pointer}
body.signed-in .agenda-period-picker:focus-within{outline:2px solid #111213}
body.signed-in .agenda-mode{padding:0}
body.signed-in .agenda-mode select{padding:6px 24px 6px 9px;font-size:14px;min-height:42px}
body.signed-in .agenda-mode svg{right:7px}
body.signed-in .agenda-week-nav{display:grid;grid-template-columns:32px minmax(0,1fr) 32px;align-items:center;margin:0 -10px 10px;padding-bottom:8px;border-bottom:1px solid #d8d9d1}
body.signed-in .agenda-arrow{display:grid;place-items:center;height:60px;min-width:32px;width:100%;background:transparent;border:0;padding:0;box-shadow:none;color:#111213}
body.signed-in .agenda-arrow svg{width:25px;height:25px;stroke-width:2.3}
body.signed-in .agenda-week-nav .ui-week{margin:0;min-width:0;gap:1px}
body.signed-in .agenda-week-nav .ui-week button{min-width:0;padding:5px 0}
body.signed-in .agenda-other-period{text-align:center;font-size:15px}
body.signed-in .instructor-line{display:flex;align-items:center;gap:6px;font-size:12px;color:#555a50;font-weight:400;line-height:1.35;margin-top:3px;min-width:0}
body.signed-in .instructor-line>span:last-child{overflow-wrap:anywhere}
body.signed-in .instructor-avatars{display:flex;flex:none;padding-left:0}
body.signed-in .instructor-avatars>span{display:grid;place-items:center;width:23px;height:23px;border-radius:50%;border:1px solid #f5f5ef;background:#25343b;color:#fff;font-size:9px;font-weight:600}
body.signed-in .instructor-avatars>span+span{margin-left:-5px;background:#dce1d8;color:#252b25}
body.signed-in .instructor-detail{margin:4px 0 12px;font-size:14px}
body.signed-in .instructor-picker{border:0;padding:0;margin:16px 0;min-width:0}
body.signed-in .instructor-picker legend{font-weight:650;margin-bottom:6px}
body.signed-in .instructor-picker label{display:flex;align-items:center;gap:10px;min-height:48px;margin:0;border-bottom:1px solid #d8d9d1}
body.signed-in .instructor-picker input[type=checkbox]{width:20px;height:20px;margin:0;accent-color:#a9dd00}
body.signed-in .agenda-section{margin:14px 0 23px}
body.signed-in .agenda-section h2{font-size:19px;line-height:1.25;margin:0 0 12px;font-weight:650;letter-spacing:-.02em}
body.signed-in .agenda-day-list h3,body.signed-in .agenda-day-empty{font-size:14px;font-weight:400;line-height:1.4;color:#555a50;margin:12px 0 4px}
body.signed-in .agenda-day-list+.agenda-day-list{margin-top:16px}
body.signed-in .agenda-activity{display:flex;align-items:center;gap:12px;justify-content:flex-start;background:transparent;color:#111213;width:100%;text-align:left;border:0;border-bottom:1px solid #d8d9d1;padding:12px 0;border-radius:0;min-height:64px;margin:0;box-shadow:none}
body.signed-in .agenda-time{flex:0 0 55px;font-size:19px;font-weight:700;line-height:1.2;font-variant-numeric:tabular-nums}
body.signed-in .agenda-copy{display:grid;flex:1;min-width:0;gap:2px}
body.signed-in .agenda-copy strong{font-size:18px;line-height:1.2;font-weight:650;overflow-wrap:anywhere}
body.signed-in .agenda-copy small{font-size:14px;font-weight:400;color:#555a50;line-height:1.35;overflow-wrap:anywhere}
body.signed-in .agenda-activity>svg{width:17px;height:17px;flex:none;color:#555a50}
body.signed-in .agenda-activity:focus-visible{outline:2px solid #111213;outline-offset:-2px}
body.signed-in .ui-agenda-empty{display:block;background:transparent;border:0;min-height:0;max-width:none;padding:12px 0;text-align:left;margin:18px 0;color:#555a50;font-size:14px}
body.signed-in .session-summary,body.signed-in .session-previous,body.signed-in .session-notes{background:#fff;border:1px solid #d8d9d1;border-radius:14px;padding:16px;margin:12px 0}
body.signed-in .session-summary small{display:block;color:#62665e;margin:6px 0 0}
body.signed-in .session-attendance-row{display:flex;align-items:center;justify-content:space-between;gap:10px;background:#fff;border-bottom:1px solid #e0e1d9;padding:12px 10px}
body.signed-in .session-attendance-row small{display:block;font-size:13px;color:#62665e}
body.signed-in .session-attendance-row [role=group]{display:flex;gap:6px}
body.signed-in .session-attendance-row button{height:44px;width:44px;border-radius:7px;border:1px solid #d8d9d1;background:#fff;color:#111213;padding:10px}
body.signed-in .session-attendance-row button[aria-pressed=true][data-state=present]{background:#25633e;color:white;border-color:#25633e}
body.signed-in .session-attendance-row button[aria-pressed=true][data-state=absent]{background:#a32d2d;color:white;border-color:#a32d2d}
body.signed-in .detail-subtitle{color:#555a50;font-size:15px;margin:0 0 12px;line-height:1.4;text-transform:none}
body.signed-in .student-detail-content .ui-section-title{margin:14px 0 4px}
body.signed-in .student-detail-content .belt-row{border-radius:0;min-height:60px;padding:8px 0}
body.signed-in .detail-section{margin:20px 0 0}
body.signed-in .detail-section h2{font-size:19px;margin:0 0 6px}
body.signed-in .detail-inline{display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:14px;min-height:44px;color:#555a50}
body.signed-in .detail-inline strong,body.signed-in .detail-inline small{display:block}
body.signed-in .detail-inline strong{color:#111213;font-size:16px}
body.signed-in .detail-inline small{margin-top:3px;font-size:13px}
body.signed-in .student-balance{display:grid;gap:4px;margin:12px 0 4px}
body.signed-in .student-balance small{font-size:14px;color:#555a50}
body.signed-in .student-balance strong{font-size:34px;line-height:1.15;letter-spacing:-.04em}
body.signed-in .student-balance strong.overdue{color:#a72d24}
body.signed-in .detail-flat-list .ui-row,body.signed-in .student-detail-content .detail-section>.ui-row{border:0;border-bottom:1px solid #d8d9d1;border-radius:0;background:transparent;box-shadow:none;padding:12px 0;margin:0;min-height:58px}
body.signed-in .detail-primary,body.signed-in .detail-outline{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;min-height:52px;margin:12px 0 8px;border-radius:9px;font-weight:650}
body.signed-in .detail-outline{background:transparent;border:1px solid #aeb1a7;color:#111213;text-decoration:none;margin:0 0 8px}
body.signed-in .detail-outline svg{width:20px;height:20px}
body.signed-in .student-personal-info{margin:0 0 14px}
body.signed-in .student-personal-info .more-info{margin:0}
body.signed-in .student-personal-info .more-info>div{padding:10px 0;min-height:44px}
body.signed-in .student-personal-info .more-info dd{overflow-wrap:anywhere}
body.signed-in .session-tabs{gap:0;margin:10px 0 12px;border-bottom:1px solid #d8d9d1}
body.signed-in .session-tabs button{background:transparent;border:0;border-radius:0;border-bottom:2px solid transparent;color:#555a50;box-shadow:none}
body.signed-in .session-tabs button[aria-pressed=true]{background:transparent;color:#111213;border-color:#111213}
body.signed-in .session-summary{background:transparent;border:0;border-radius:0;padding:4px 0;margin:12px 0 4px}
body.signed-in .session-summary>div{display:flex;justify-content:space-between;align-items:center;gap:8px}
body.signed-in .session-summary small{margin:0;font-size:13px}
body.signed-in .session-summary progress{display:block;appearance:none;width:100%;height:6px;margin-top:10px;border:0;border-radius:8px;background:#dcdfd5;overflow:hidden;accent-color:#111213}
body.signed-in .session-summary progress::-webkit-progress-bar{background:#dcdfd5}
body.signed-in .session-summary progress::-webkit-progress-value{background:#111213}
body.signed-in .session-mark-all{display:block;margin:0 0 0 auto;min-height:44px}
body.signed-in .session-attendance-row{background:transparent;padding:0;gap:10px;min-height:64px}
body.signed-in .session-ranks{align-self:stretch;display:flex;width:5px;flex:none;flex-direction:column;padding:7px 0}
body.signed-in .session-ranks .belt-mark{width:5px;height:auto;min-height:8px;flex:1;border:0;margin:0;border-radius:2px}
body.signed-in .session-person{flex:1;min-width:0;overflow-wrap:anywhere;padding:10px 0}
body.signed-in .session-attendance-row button[data-state=present]{color:#286838}
body.signed-in .session-attendance-row button[data-state=absent]{color:#a32d2d}
body.signed-in .session-attendance-row button[aria-pressed=true]{color:#fff}
body.signed-in .detail-action-row{display:flex;align-items:center;gap:10px;min-height:54px;padding:12px 0;background:transparent;border:0;border-bottom:1px solid #d8d9d1;color:#111213;width:100%;border-radius:0;box-shadow:none;text-align:left}
body.signed-in .detail-action-row span{flex:1;font-weight:650}
body.signed-in .detail-action-row svg{width:20px;height:20px}
body.signed-in .session-previous,body.signed-in .session-notes{background:transparent;border:0;border-radius:0;padding:8px 0;margin:8px 0}
.student-pay-sheet .student-amount-label{font-size:14px;font-weight:600}
.student-pay-sheet input.student-sheet-amount{display:block;width:100%;font-size:30px;padding:8px 10px;margin:6px 0;min-height:52px;font-weight:650;border:1px solid #aeb1a7;border-radius:8px}
body.signed-in .session-previous summary{font-weight:600;min-height:32px;cursor:pointer}
body.signed-in .session-previous p{margin:8px 0 0;white-space:pre-wrap;color:#62665e}
body.signed-in .session-notes textarea{width:100%;font-size:16px;line-height:1.5;background:#f5f6ee;border:1px solid #d8d9d1;border-radius:10px;resize:vertical;padding:12px}
body.signed-in .session-tags{display:flex;gap:6px;flex-wrap:wrap;margin:12px 0}
body.signed-in .session-tags label{position:relative;display:block}
body.signed-in .session-tags input{position:absolute;opacity:0;width:1px;height:1px}
body.signed-in .session-tags span{display:flex;align-items:center;min-height:44px;padding:8px 12px;border-radius:22px;border:1px solid #d8d9d1}
body.signed-in .session-tags input:checked+span{background:#111213;color:white;border-color:#111213}
body.signed-in .session-tags input:focus-visible+span{outline:2px solid #111213;outline-offset:2px}


.ui-add[data-ui="new-student"]{touch-action:manipulation;user-select:none;-webkit-touch-callout:none}.import-link{display:inline-flex;justify-content:center;align-items:center;background:#fff;color:#111213;padding:10px 14px;text-decoration:none;border:1px solid #d5d7ce;border-radius:10px;min-height:44px;text-align:center;margin-bottom:8px}.import-file input{margin-top:6px;width:100%;font-size:16px}.import-template{color:#111213;display:inline-flex;align-items:center;justify-content:center;background:#fff;border:1px solid #d5d7ce;border-radius:10px;padding:10px 14px;min-height:44px;font-weight:650;text-decoration:none}.ui-form textarea#student-import-text{width:100%;min-height:130px;font-size:16px;padding:12px;border:1px solid #aaa;border-radius:10px;resize:vertical}.import-summary{display:grid;background:#fff;border:1px solid #d8d9d1;border-radius:14px;padding:16px;gap:6px;margin-bottom:14px}.import-summary strong{font-size:24px}.import-summary small{color:#555a50}.import-errors{background:#fbe8e8;color:#862d24;border-radius:12px;padding:12px;margin:12px 0}.bulk-pay-entry{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;margin:16px 0 4px;min-height:52px}.bulk-pay-entry svg{width:20px;height:20px}.bulk-period{text-transform:capitalize}.bulk-all,.bulk-row{display:flex!important;flex-direction:row!important;align-items:center;gap:12px;min-height:52px;padding:12px 8px;margin:0!important}.bulk-list .bulk-row{padding:14px;border-bottom:1px solid #e0e1d9}.bulk-list .bulk-row:last-child{border-bottom:0}.bulk-row span{flex:1;min-width:0}.bulk-row strong{display:block;font-size:15px}.bulk-row small{display:block;color:#555a50;font-size:13px;margin-top:4px}.bulk-row input,.bulk-all input{width:22px!important;height:22px!important;min-height:0!important;flex:none;accent-color:#111213;margin:0!important}.bulk-footer{position:sticky;bottom:12px;background:#f5f6ee;border:1px solid #d8d9d1;padding:12px;border-radius:14px;display:grid;gap:8px;margin-top:16px;box-shadow:0 4px 16px #1112}.bulk-footer .submit:disabled{background:#e5e7eb;color:#4b5563;opacity:1}.bulk-footer .submit{min-height:52px}.bulk-method{margin:12px 0}body.signed-in .finance-period{display:flex;align-items:center;justify-content:space-between;margin:12px 0 16px}.finance-period strong{text-transform:capitalize;font-size:16px}.finance-period button{width:48px;height:48px;background:white;border:1px solid #d8d9d1;border-radius:12px;padding:10px;color:#111213}.finance-period button:disabled{background:#e6e7df;color:#76796e;opacity:1}.finance-period svg,.finance-plans svg{width:21px;height:21px}.finance-overview{background:#111213;color:#fff;border-radius:20px;padding:22px;display:grid;gap:8px}.finance-overview>small{color:#c7c9c1;font-size:14px}.finance-total{font-size:clamp(34px,8vw,50px);line-height:1.1;letter-spacing:-.04em}.finance-chart{display:flex;align-items:center;gap:22px;margin-top:12px}.finance-ring{width:clamp(105px,31vw,154px);aspect-ratio:1;border-radius:50%;background:conic-gradient(#c5ff00 0 var(--paid),#dedfd8 var(--paid) var(--open),#e07969 var(--open) 100%);display:grid;place-items:center;flex:none}.finance-ring:has(small):not([style]){background:#555}.finance-ring>span{width:78%;aspect-ratio:1;background:#111213;border-radius:50%;display:flex;flex-direction:column;justify-content:center;align-items:center}.finance-ring strong{font-size:24px}.finance-ring small{font-size:12px;color:#c7c9c1}.finance-legend{display:grid;gap:10px;min-width:0}.finance-legend>div{display:flex;align-items:flex-start;gap:8px;font-size:13px;color:#dedfd8}.finance-legend strong{display:block;font-size:16px;color:#fff;font-weight:650;margin-top:2px}.finance-dot{width:10px;height:10px;border-radius:3px;margin-top:4px;flex:none}.finance-dot.received{background:#c5ff00}.finance-dot.pending{background:#dedfd8}.finance-dot.late{background:#e07969}.finance-section-head{display:flex;align-items:baseline;justify-content:space-between;margin-top:24px}.finance-section-head h2{margin:0 0 12px!important}.finance-section-head button{background:#fff;border:1px solid #d5d7ce;border-radius:10px;text-decoration:none;padding:9px 14px;color:#111213;font-size:14px;font-weight:650;min-height:44px}.finance-plans{display:grid;gap:8px;margin-bottom:12px}.finance-plans button{display:flex;align-items:center;gap:10px;background:#fff;border:1px solid #d8d9d1;border-radius:14px;padding:16px;text-align:left;color:#111213;width:100%}.finance-plans button>span:first-child{flex:1;min-width:0}.finance-plans button>span:nth-child(2){text-align:right;flex:none}.finance-plans strong,.finance-plans small{display:block}.finance-plans small{font-size:13px;color:#555a50;margin-top:4px}.finance-plans svg{flex:none}body.signed-in .collection-summary{display:grid;gap:8px;padding:18px 0 24px}.collection-summary strong{font-size:clamp(36px,8vw,56px);line-height:1;letter-spacing:-.04em}.collection-summary progress{width:100%;height:11px;accent-color:#111213}.collection-summary small{font-size:15px;color:#555a50}
body.signed-in .ui-week button.active{background:#111213;color:#fff}
body.signed-in .team-request{display:grid;grid-template-columns:1fr auto auto;gap:8px;align-items:center;padding:12px 0;border-bottom:1px solid #ddd}.team-request small{grid-column:1}
@media(max-width:720px){body.signed-in .ui-add{position:fixed;right:16px;bottom:calc(76px + env(safe-area-inset-bottom,0px));z-index:3;box-shadow:0 5px 18px #0002}body.signed-in main{padding-bottom:calc(180px + env(safe-area-inset-bottom,0px))}body.signed-in .workspace-nav{z-index:5}}
`;document.head.append(uxStyles);
const financeSummaryStyle=document.createElement('style');financeSummaryStyle.textContent=`
.finance-summary{background:#111312;color:#f7f7f2;padding:22px;border-radius:20px;margin:12px 0 16px;display:grid;gap:12px}.finance-summary>small,.finance-summary-metrics small{color:#c5c8c0;font-size:14px}.finance-summary .finance-total{color:#c6ff00;font-size:clamp(32px,8vw,44px);line-height:1.15;overflow-wrap:anywhere}.finance-bar{height:8px;border-radius:999px;background:#41433e;overflow:hidden}.finance-bar span{display:block;height:100%;background:#c6ff00;border-radius:999px}.finance-summary-metrics{display:grid;grid-template-columns:1fr 1fr;gap:12px}.finance-summary-metrics span{display:grid;gap:3px}.finance-summary-metrics strong{font-size:20px;overflow-wrap:anywhere}.finance-links{margin-top:16px}.finance-links .ui-row{min-height:62px}
`;document.head.append(financeSummaryStyle);
const portalStyle=document.createElement('style');portalStyle.textContent=`
.public-portal{max-width:620px;margin:0 auto;display:grid;gap:24px;padding-bottom:32px}.public-portal section{display:grid;gap:12px}.public-portal h1,.public-portal h2,.public-portal p{margin:0}.portal-hero{background:#111312;color:#f7f7f2;border-radius:22px;padding:24px;overflow-wrap:anywhere}.portal-hero h1{font-size:clamp(30px,7vw,43px);color:#f7f7f2}.portal-hero p,.portal-hero small{color:#c9ccc4}.portal-hero>img,.portal-mark{width:72px;height:72px;border-radius:14px;object-fit:contain;background:#242523}.portal-mark img{width:100%;height:100%}.portal-cta,.portal-share{display:flex;align-items:center;justify-content:center;background:#c6ff00;color:#111312;text-decoration:none;padding:13px 16px;min-height:50px;border-radius:12px;font-weight:700;text-align:center}.portal-share{margin-bottom:16px;justify-content:space-between}.portal-share svg{width:18px;height:18px}.portal-class-list,.portal-request{background:white;border:1px solid #d8d9d1;border-radius:16px;overflow:hidden}.portal-class{display:flex;align-items:center;gap:12px;padding:14px;min-width:0}.portal-class+.portal-class{border-top:1px solid #e4e5dd}.portal-class>span:nth-child(2){flex:1;min-width:0}.portal-class strong,.portal-class small,.portal-request small{display:block;overflow-wrap:anywhere}.portal-class small,.portal-request small{color:#595e62;font-size:13px}.portal-date{flex:none;background:#eeeee7;border-radius:10px;min-width:45px;text-align:center;padding:7px}.portal-date strong{font-size:22px}.portal-check{display:flex!important;align-items:center;gap:10px;line-height:1.45}.portal-check input{width:22px!important;height:22px!important;min-height:0!important;flex:none;margin:0!important;accent-color:#111312}.portal-admin textarea{width:100%;font:inherit;font-size:16px;padding:12px;border:1px solid #a7aaa1;border-radius:10px}.portal-request{padding:16px;margin:10px 0}.portal-request-actions{display:flex;gap:10px}.portal-request-actions button{flex:1;min-height:48px}.public-portal form .fields{grid-template-columns:1fr}.public-portal form .submit{min-height:52px;border-radius:12px}
`;document.head.append(portalStyle);

const menuStyles=document.createElement('style');menuStyles.textContent=`
body.signed-in .ui-add-menu{position:fixed;right:16px;bottom:calc(96px + env(safe-area-inset-bottom,0px));z-index:6;width:56px}
body.signed-in .ui-add-menu .ui-add{position:static;display:grid;place-items:center;list-style:none;border:0;cursor:pointer;box-shadow:0 5px 18px #0002}
.ui-add-menu summary::-webkit-details-marker{display:none}
.ui-add-menu[open] summary svg{transform:rotate(45deg)}
.ui-add-menu summary svg{transition:transform .15s ease}
.ui-add-menu .ui-add-options{position:absolute;bottom:calc(100% + 10px);right:0;display:grid;gap:4px;padding:6px;background:#fff;border:1px solid #dedfd7;border-radius:16px;box-shadow:0 8px 28px #1112;width:max-content;max-width:calc(100vw - 32px)}
.ui-add-menu:not([open]) .ui-add-options{display:none}
.ui-add-options button{display:flex;align-items:center;gap:12px;text-align:left;min-height:48px;border:0;background:#fff;color:#111213;border-radius:10px;padding:10px 14px;font-weight:600;white-space:nowrap}
.ui-add-options button svg{width:24px;height:24px;flex:none}
.ui-add-options button:hover,.ui-add-options button:focus-visible{background:#eff2e5}
.ui-add-menu.icons-only .ui-add-options{width:56px;padding:3px}
.ui-add-menu.icons-only .ui-add-options button{width:48px;height:48px;padding:0;justify-content:center}
.ui-add-menu summary:focus-visible{outline:3px solid #111213;outline-offset:3px}
@media(min-width:721px){body.signed-in .ui-add-menu{position:relative;right:auto;bottom:auto}body.signed-in .ui-add-menu .ui-add-options{bottom:auto;top:calc(100% + 10px)}}
`;document.head.append(menuStyles);

const assistantTopics={
 schedule:'clase clases agenda horarios horario hora entrenar entrenamiento cuando proxima hay hoy dias',
 reserve:'reservar reserva inscribir inscribirme probar prueba asistir cupos asistir anotarme',
 price:'valor valores precios precio planes plan mensualidad cuesta costo arancel cuesta cuanto',
 contact:'ubicacion contacto direccion donde telefono whatsapp hablar llegar queda',
 debt:'deben deuda deudas vencidas vencidos atrasados morosos morosidad cobrar pendientes',
 receipt:'efectivo transferencia recibida recibido abono abonar registrar pagaron deposito depositaron',
 card:'tarjetas tarjeta mercadopago recurrente automatico suscripcion',
 absence:'ausencia ausencias asistencia faltaron faltas ausentes inactivos'
};
const tokensForAsk=x=>new Set(x.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu,'').split(/[^a-z0-9]+/).filter(Boolean));
function assistantIntent(q,internal){
 const words=tokensForAsk(q);
 let best='help',score=0;
 for(const key of internal?['card','receipt','absence','debt','schedule','price']:['reserve','contact','price','schedule']){
  const vocab=tokensForAsk(assistantTopics[key]);
  const hits=[...words].filter(w=>vocab.has(w)).length;
  if(hits>score){best=key;score=hits}
 }
 return best
}
function assistantReply(q,v,internal,manager=false,now=Date.now(),interpretation=null){
 if(!internal&&/edad|años|niñ|infantil|prueba gratis/i.test(q)&&v.description)return {text:/edad|años|infantil|adolescente|adulto|niñ|prueba gratuita/i.test(v.description)?v.description:'La academia todavía no publicó esa información. Puedes consultarla en «Hablar con una persona».',actions:[['ask-next','Ver horarios disponibles','Horarios']]};
 if(!internal&&/sedes?|ubicaci[oó]n|direcci[oó]n/i.test(q)&&v.locations?.length)return {text:[v.address,...v.locations.map(l=>[l.name,l.address,l.city,l.schedule].filter(Boolean).join(' · '))].filter(Boolean).join('\n'),actions:[]};
 const intent=interpretation?.intent||assistantIntent(q,internal),period=interpretation?.period||((tokensForAsk(q).has("hoy"))?"today":"any");
 const answer=(text,actions=[])=>({text,actions});
 const classes=(internal?v.crm_classes:v.classes)||[];
 const upcoming=classes.filter(c=>Date.parse(c.starts_at)>now).sort((a,b)=>Date.parse(a.starts_at)-Date.parse(b.starts_at));
 if(intent==='schedule'||intent==='reserve'){
  const list=upcoming.filter(c=>internal||Number(c.available)>0).filter(c=>period==='today'?uiDay(c.starts_at)===uiDay(now):period==='tomorrow'?uiDay(c.starts_at)===shiftDay(uiDay(now),1):period==='week'?Date.parse(c.starts_at)<now+7*86400000:true).slice(0,4);
  return answer(list.length?list.map(c=>c.name+' · '+fmtDay(uiDay(c.starts_at),{weekday:'short',day:'numeric',month:'short'})+' · '+agendaTime(c.starts_at)+(internal?'':' · '+c.available+' cupos')).join('\n'):'No encontré horarios disponibles para esa consulta.',internal?[['Agenda','Ver agenda']]:list.map(c=>['reserve','Solicitar '+c.name+' · '+fmtDay(uiDay(c.starts_at),{weekday:'short',day:'numeric',month:'short'})+' · '+agendaTime(c.starts_at),c.id]))
 }
 if(!internal&&intent==='contact')return answer([v.address,v.city,v.contact].filter(Boolean).join(' · ')||'La academia aún no publicó datos de contacto.');
 if(intent==='price'){
  const plans=(internal?v.crm_plans:v.plans)||[];
  return answer(plans.filter(p=>p.active!==false).map(p=>p.name+' · '+clp(p.price)+' al mes').join('\n')||'No hay planes disponibles.')
 }
 if(internal&&intent==='absence'){
  const missed=new Map(),recent=new Map(classes.filter(c=>Date.parse(c.starts_at)<=now&&Date.parse(c.starts_at)>=now-14*86400000).map(c=>[c.id,c]));
  for(const b of v.crm_bookings)if(b.attendance_status==='absent'&&recent.has(b.class_id))missed.set(b.student_id,(missed.get(b.student_id)||0)+1);
  return answer('Con dos o más ausencias registradas en los últimos 14 días',v.crm_students.filter(s=>missed.get(s.id)>=2).slice(0,10).map(s=>['student-detail',s.name+' · '+missed.get(s.id)+' faltas',s.id]))
 }
 if(internal&&manager&&intent==='card')return answer(merchantBillingEnabled&&v.connected?'Revisa los planes para crear un enlace de cobro recurrente. El alumno debe autorizarlo.':'Los cobros con tarjeta de esta academia aún no están conectados.',merchantBillingEnabled&&v.connected?[['finance-plans','Ver planes y cobros']]:[]);
 if(internal&&manager&&['debt','receipt'].includes(intent)){
  if(!Array.isArray(v.dues))return answer('No se pudieron consultar las cuotas. Vuelve a intentarlo.');
  let rows=v.dues.filter(d=>d.status==='pending'&&(intent==='receipt'||d.due_on<uiDay(now))).sort((a,b)=>a.due_on.localeCompare(b.due_on));
  const names=new Map(v.crm_students.map(s=>[s.id,s.name]));
  if(intent==='receipt'){
   const amountMatch=q.match(/(?:\$\s*)?(\d{1,3}(?:[.,]\d{3})+|\d{4,9})\s*(?:CLP|pesos)?/i),amount=amountMatch?Number(amountMatch[1].replace(/[.,]/g,'')):null;
   const words=tokensForAsk(q),named=v.crm_students.filter(s=>[...tokensForAsk(s.name)].some(w=>w.length>=3&&words.has(w)));
   if(named.length)rows=rows.filter(d=>named.some(s=>s.id===d.student_id));
   if(amount!==null){const exact=rows.filter(d=>Number(d.amount)===amount);if(exact.length)rows=exact;else if(!named.length)return answer('No encontré una cuota por '+clp(amount)+'. Indica el nombre del alumno para revisar un abono.');}
   if(amount!==null||named.length)return answer(rows.length?'Encontré '+rows.length+' posible(s) cuota(s). Revisa el comprobante o el efectivo antes de confirmar; SIJAK no ha verificado el ingreso bancario.':'No encontré cuotas pendientes para esos datos.',rows.slice(0,8).map(d=>['quick-student-pay',(names.get(d.student_id)||'Alumno')+' · '+d.due_on+' · '+clp(d.amount),d.id]));
  }
  return answer(rows.length?rows.length+' cuotas '+(intent==='receipt'?'pendientes':'vencidas')+' · '+clp(rows.reduce((n,d)=>n+Number(d.amount),0))+'\n'+(rows.length>8?'Primeras 8 por vencimiento. ':'')+'Selecciona la cuota para revisar el pago.':'No hay cuotas para esa consulta.',rows.slice(0,8).map(d=>['quick-student-pay',(names.get(d.student_id)||'Alumno')+' · '+d.due_on+' · '+clp(d.amount),d.id]))
 }
 return answer(internal?'Puedo consultar clases, planes y ausencias.'+(manager?' También puedes preguntar por cuotas vencidas, efectivo, transferencias o tarjetas.':''):'Puedo ayudarte con horarios, reservas, precios y contacto.')
}
let publicAssistantData=null;
const askEntry=()=>'<button type="button" class="ask-entry" data-ask>'+navIcon('M4 4h16v12H9l-5 4z M8 9h8 M8 12h4')+' Preguntar a SIJAK</button>';
document.addEventListener('click',event=>{
 const trigger=event.target.closest('[data-ask]');if(!trigger)return;
 const internal=!trigger.closest('.public-portal'),v=internal?dash:publicAssistantData;
 if(!v||internal&&(!me||academy!==v.academy.id))return;
 const manager=internal&&isManager();
 const modal=document.createElement('dialog');modal.className='ask-modal';modal.setAttribute('aria-label','Asistente SIJAK');
 modal.innerHTML='<header><strong>Asistente SIJAK</strong><button type="button" aria-label="Cerrar">×</button></header><div class="ask-log" role="log"></div><div class="ask-options"></div><form><input required maxlength="180" aria-label="Pregunta" placeholder="Escribe tu pregunta" autocomplete="off"><button aria-label="Enviar">↑</button></form>';
 app.append(modal);const log=modal.querySelector('.ask-log'),field=modal.querySelector('input');
 const line=(text,mine=false)=>{const p=document.createElement('p');p.textContent=text;if(mine)p.className='mine';log.append(p)};
 let thinking=false,previous="help";
 const ask=async q=>{
  if(!q.trim()||thinking)return;
  if(internal&&(dash!==v||!me||academy!==v.academy.id)){modal.close();return}
  line(q,true);field.value='';
  thinking=true;const send=modal.querySelector('form button');send.disabled=true;const pending=document.createElement('p');pending.textContent='Consultando…';log.append(pending);
  let interpretation=null;
  const command=manager?localCommand(q):'';
  if(command){
   pending.remove();thinking=false;send.disabled=false;
   if(command==='cash'){
    try{const result=await api('operations',{action:'summary',academy_id:academy});
    if(!modal.open||dash!==v)return;
    const total=Object.values(result.manual).reduce((sum,n)=>sum+Number(n),0)+Number(result.card);
    line('Caja de hoy · Ingresos '+clp(total)+' · Gastos '+clp(result.cost)+' · Resultado '+clp(total-result.cost))}
    catch{line('No pude leer la caja. Intenta de nuevo.')}return
   }
   const add=(label,fn)=>{const btn=document.createElement('button');btn.type='button';btn.textContent=label;btn.onclick=()=>{if(!me||dash!==v||!isManager())return;modal.close();fn()};log.append(btn)};
   if(command==='reschedule'){
    const list=v.crm_classes.filter(c=>Date.parse(c.starts_at)>Date.now()).sort((a,b)=>Date.parse(a.starts_at)-Date.parse(b.starts_at));
    line('Elige la sesión que quieres cambiar.');for(const c of list.slice(0,6))add(c.name+' · '+date(c.starts_at),()=>uiOpen('edit-class',c.id));
    add('Ver toda la agenda',()=>uiGo('Agenda'));return
   }
   line('Revisa el borrador antes de usarlo.');add(command==='notice'?'Editar mensaje':'Revisar datos',()=>actionDraft(command,q));return
  }
  try{const scope=internal?{academy_id:academy}:{slug:location.pathname.split('/')[2]};const result=await api('assistant',{...scope,question:q,previous},false);if(result.engine==='ai'){interpretation=result;previous=result.intent}}catch{}finally{thinking=false;send.disabled=false;pending.remove()}
  if(!modal.open||internal&&(dash!==v||!me||academy!==v.academy.id))return;
  const reply=assistantReply(q,v,internal,manager,Date.now(),interpretation);line(reply.text);
  for(const [key,label,id] of reply.actions){
   const b=document.createElement('button');b.type='button';b.textContent=label;log.append(b);
   b.onclick=()=>{if(key==='ask-next'){ask(id);return}modal.close();if(key==='reserve'){const select=app.querySelector('#reservar select');if(select){select.value=id;select.focus();select.scrollIntoView({block:'center'})}return}
    if(dash!==v||!me||academy!==v.academy.id)return;
    if(key==='Agenda')uiGo(key);else if(key==='quick-student-pay')openStudentPayment(id);else uiOpen(key,id)}
  }
  log.scrollTop=log.scrollHeight
 };
 line(internal?'¿Qué quieres revisar de la academia?':'¿En qué puedo ayudarte?');
 if(manager){const imp=document.createElement('button');imp.type='button';imp.className='community-link';imp.textContent='Importar archivo';imp.onclick=()=>{modal.close();universalImport()};modal.querySelector('form').after(imp)}
 if(!internal){const human=document.createElement('a');human.href='/alumno?chat='+encodeURIComponent(location.pathname.split('/')[2]);human.textContent='Hablar con una persona';human.style.color='#1c361b';modal.querySelector('form').after(human)}
 const hint=document.createElement('small');hint.textContent='No escribas contraseñas, números de tarjeta ni datos personales.';modal.querySelector('header').after(hint);
 for(const q of internal?['Próximas clases','Ausencias',...(manager?['Cuotas vencidas','Registrar transferencia','Tarjetas','Caja de hoy','Crear examen','Cambiar horario']:[])]:['Horarios','Reservar','Precios','Contacto',...(v.description?['Edades']:[])]){
  const b=document.createElement('button');b.type='button';b.textContent=q;b.onclick=()=>ask(q);modal.querySelector('.ask-options').append(b)
 }
 modal.querySelector('header button').onclick=()=>modal.close();modal.onclose=()=>modal.remove();
 modal.querySelector('form').onsubmit=e=>{e.preventDefault();e.stopPropagation();ask(field.value)};modal.showModal()
});
const askStyle=document.createElement('style');askStyle.textContent=`
.ask-entry{width:100%;display:flex;gap:10px;align-items:center;justify-content:center;background:#121512;color:white;min-height:50px;margin:12px 0;border-radius:14px}
.ask-entry svg{color:#c6ff00}.ask-modal{width:min(100%,520px);max-width:100%;margin:auto auto 0;padding:18px;border:0;border-radius:22px 22px 0 0;background:#f6f7f0;color:#141612}
.ask-modal[open]{display:flex;flex-direction:column;gap:12px;height:min(680px,88dvh)}.ask-modal::backdrop{background:#10131066}
.ask-modal header,.ask-modal form{position:static;display:flex;align-items:center;justify-content:space-between;gap:8px}.ask-modal input{min-width:0;flex:1;font-size:16px}.ask-modal button{min-height:46px;padding:10px 14px}.ask-modal header button,.ask-options button,.ask-log button{background:white;color:#151712;border:1px solid #d5d8ce}.ask-log{overflow:auto;flex:1}.ask-log p{white-space:pre-line;overflow-wrap:anywhere;padding:12px;background:white;border-radius:14px;margin:8px 15% 8px 0}.ask-log .mine{background:#20231e;color:white;margin:8px 0 8px 15%}.ask-options{display:flex;flex-wrap:wrap;gap:6px}.ask-log button{width:100%;text-align:left;margin:3px 0}
`;document.head.append(askStyle);


const navigationCleanupStyles=document.createElement('style');navigationCleanupStyles.textContent=`
body.signed-in .heading-actions{display:flex;align-items:center;gap:10px;flex:none}
body.signed-in .context-tool{display:inline-flex;align-items:center;justify-content:center;gap:8px;background:#fff;color:#111312;border:1px solid #d5d7ce;border-radius:10px;min-height:44px;padding:8px 12px;text-decoration:none;white-space:normal;font-size:14px;font-weight:650}
body.signed-in .context-tool svg{width:19px;height:19px;flex:none}
body.signed-in .context-tool:focus-visible{outline:2px solid #151712;outline-offset:2px}
body.signed-in .setup-tool{width:100%;margin-bottom:16px}
body.signed-in .finance-report-row .finance-report-icon{display:grid;place-items:center;width:30px;height:30px;flex:none;color:#444940}
body.signed-in .finance-report-row .finance-report-icon svg{width:21px;height:21px}
body.signed-in .more-menu{gap:22px}
body.signed-in .more-menu .more-group{border-top:0;padding-top:0}
body.signed-in .more-menu .more-group h2{font-size:14px;color:#62665e;font-weight:650;margin:0 0 9px;letter-spacing:0}
body.signed-in .more-menu .more-row{min-height:58px;padding:10px 12px;gap:10px;background:#fff;border:1px solid #dedfd7;border-radius:0}
body.signed-in .more-menu .more-row+.more-row{border-top:0}
body.signed-in .more-menu .more-row:first-of-type{border-radius:12px 12px 0 0}
body.signed-in .more-menu .more-row:last-of-type{border-radius:0 0 12px 12px}
body.signed-in .more-menu .more-row:only-of-type{border-radius:12px}
body.signed-in .more-menu .more-icon{width:32px;height:32px}
body.signed-in .more-menu .more-row-label small{font-size:12px;font-weight:450;color:#62665e;line-height:1.35}
body.signed-in .more-menu .more-note{font-size:12px;color:#62665e;text-align:right;max-width:30%;overflow-wrap:anywhere}
body.signed-in .more-menu .more-chevron{margin-left:2px}
body.signed-in .more-menu .more-row:hover:not(:disabled){background:#f2f4ea}
@media(max-width:720px){body.signed-in .ui-add-menu .ui-add-options{max-height:calc(100dvh - 185px - env(safe-area-inset-bottom,0px));overflow:auto}}
body.signed-in .home-assistant{background:#c6ff00;border-color:#c6ff00;min-height:48px;font-size:15px}
body.signed-in .student-view-toggle{touch-action:none;min-height:50px;gap:8px;text-align:left}
.student-view-toggle span{display:flex;align-items:center}.student-view-toggle strong{font-size:15px;line-height:1.1}
.student-table-scroll{overflow-x:auto;max-width:100%;touch-action:pan-x pan-y;background:#fff;border:1px solid #d5d7ce;border-radius:10px}
.student-table{border-collapse:collapse;min-width:100%;width:max-content;text-align:left;font-size:14px}.student-table th,.student-table td{padding:12px;border-bottom:1px solid #e3e4dc;max-width:240px;overflow-wrap:anywhere}.student-table th{background:#f0f1e9;font-size:12px;color:#53584d}.student-table td:first-child,.student-table th:first-child{position:sticky;left:0;background:#fff;box-shadow:1px 0 #e3e4dc}.student-table td button{border:1px solid #d5d7ce;border-radius:8px;background:#f7f7f2;color:#111213;font-weight:650;font-size:15px;padding:8px 12px;text-align:left;min-height:44px;max-width:100%;overflow-wrap:anywhere}.student-export{display:flex;gap:20px;margin-top:12px}.student-export button{min-height:44px}
.account-view{display:grid;gap:24px;max-width:640px}.account-profile h2{font-size:27px;line-height:1.15;margin:4px 0 18px}.account-view .more-info div{display:block;padding:12px 0}.account-view .more-info dt{font-size:14px;margin-bottom:6px;color:#52564e}.account-view .more-info dd{font-size:18px;font-weight:550;text-align:left;overflow-wrap:anywhere;margin:0}.account-view .ui-primary,.account-view .more-logout{width:100%;min-height:54px;font-size:17px;margin:12px 0 0}.account-view .ui-row{min-height:60px;font-size:17px}
.staff-chat{max-width:720px;margin:auto}.staff-chat .chat-list{display:grid;gap:0}.staff-chat .chat-list button{background:#fff;border:0;border-bottom:1px solid #dedfd7;border-radius:0;text-align:left;padding:14px;min-height:72px}.staff-chat .chat-log{max-height:55dvh;overflow:auto}.staff-chat .chat-compose{display:flex;gap:8px}.staff-chat .chat-compose input{min-width:0;flex:1}.staff-chat .chat-compose button{min-height:48px}
a[href]{text-decoration:none}
#app a[href]:not([class]),#account a[href]:not([class]){display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:44px;padding:9px 14px;border:1px solid #d5d7ce;border-radius:10px;background:#fff;color:#111213;font-size:14px;font-weight:650;text-align:center;line-height:1.35;max-width:100%;overflow-wrap:anywhere}
#app .directory-result h2 a{display:flex;justify-content:space-between;font-size:22px;text-align:left}
#app .community-auth,#app .detail-inline:has(>a){display:flex;flex-wrap:wrap;gap:8px}
#app .community-auth a,#app .detail-inline>a{flex:1 1 120px}
body.signed-in .ui-section-heading{flex-wrap:wrap}
body.signed-in .student-view-toggle{min-height:44px}
body.signed-in .home-empty{margin-top:20px}
body.signed-in .home-empty p{font-size:14px;margin:8px 0}
@media(max-width:360px){body.signed-in .more-menu .more-row{gap:8px}body.signed-in .more-menu .more-note{max-width:27%;font-size:11px}}
`;document.head.append(navigationCleanupStyles);

start();
