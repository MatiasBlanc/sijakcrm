// Explicit cloud save/restore for fictional prototype data.
// Auth tokens are memory-only; reauthentication is required after reload.
const cloud = (() => {
 const cfg=window.SIJAK_CONFIG||{};
 let session=null, revision=null, busy=false;
 const configured=()=>/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(cfg.supabaseUrl||'') && /^sb_publishable_/.test(cfg.supabasePublishableKey||'');
 const request=async(path,method='GET',body,token,extra={})=>{
   if(!configured())throw Error('Configura el proyecto Supabase independiente.');
   const headers={apikey:cfg.supabasePublishableKey,'Content-Type':'application/json',...extra};
   if(token)headers.Authorization='Bearer '+token;
   const res=await fetch(cfg.supabaseUrl+path,{method,headers,...(body?{body:JSON.stringify(body)}:{})});
   if(!res.ok)throw Error(res.status===401?'Sesión caducada o credenciales incorrectas.':res.status===409?'Ya existe una copia. Cárgala primero.':'No se pudo conectar (HTTP '+res.status+').');
   return res.status===204?null:res.json();
 };
 return {configured,get session(){return session},get revision(){return revision},
   async login(email,password){const result=await request('/auth/v1/token?grant_type=password','POST',{email,password});if(!result.access_token||!result.user?.id)throw Error('Inicio de sesión no completado.');session=result;revision=null;},
   async logout(){const token=session?.access_token;session=null;revision=null;if(token)try{await request('/auth/v1/logout','POST',{},token)}catch{}},
   async load(){if(!session)throw Error('Inicia sesión.');const r=await request('/rest/v1/sijak_demo_workspaces?select=snapshot,revision&owner_id=eq.'+encodeURIComponent(session.user.id),'GET',null,session.access_token);revision=r[0]?.revision||null;return r[0]?.snapshot||null},
   async save(snapshot){if(!session)throw Error('Inicia sesión.');if(busy)throw Error('Guardado en curso.');busy=true;try{
      const body={owner_id:session.user.id,snapshot,updated_at:new Date().toISOString()};
      const params=revision===null?'':'?owner_id=eq.'+encodeURIComponent(session.user.id)+'&revision=eq.'+revision;
      const rows=await request('/rest/v1/sijak_demo_workspaces'+params,revision===null?'POST':'PATCH',{...body,revision:(revision||0)+1},session.access_token,{Prefer:'return=representation'});
      if(!rows?.length)throw Error('La copia cambió en otro equipo. Cárgala antes de guardar.');
      revision=rows[0].revision;
   }finally{busy=false}}
 };
})();
