// Deploy on SIJAK's own Supabase project only. Replace the placeholder with the
// SHA-256 digest of a random 32-byte hex token stored exclusively in Cloudflare.
const digest = "__PROXY_SECRET_SHA256__";
const routes: Record<string, string[]> = {
  academies: ["GET", "PATCH"], academy_members: ["GET"],
  crm_students: ["GET", "POST", "PATCH"], crm_plans: ["GET", "POST", "PATCH"], crm_classes: ["GET", "POST"],
  crm_bookings: ["GET"], crm_payments: ["GET"],
  crm_subscriptions: ["GET", "POST", "PATCH"],
  crm_mp_connections: ["GET", "POST", "PATCH"],
  crm_oauth_states: ["GET", "POST", "DELETE"],
  "rpc/crm_dashboard_bootstrap": ["POST"], "rpc/crm_referrals": ["POST"], "rpc/crm_student_create_with_birth_date": ["POST"], "rpc/crm_create_academy": ["POST"], "rpc/crm_create_academy_onboarding": ["POST"], "rpc/crm_join_academy": ["POST"], "rpc/crm_request_academy_access": ["POST"], "rpc/crm_book": ["POST"], "rpc/crm_edit_class": ["POST"], "rpc/crm_record_payment": ["POST"],
};
const reply = (status: number) => Response.json({error:"Request rejected"},{status,headers:{"Cache-Control":"no-store"}});
Deno.serve(async (req: Request) => {
  try {
    const token = req.headers.get("x-sijak-proxy-secret") || "";
    if (!/^[a-f0-9]{64}$/.test(token) || !/^[a-f0-9]{64}$/.test(digest)) return reply(401);
    const hash = new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token)));
    const expected = Uint8Array.from(digest.match(/../g)!,x=>parseInt(x,16));
    let mismatch=0;
    for(let i=0;i<32;i++) mismatch |= hash[i]^expected[i];
    if(mismatch) return reply(401);
    const resource = new URL(req.url).searchParams.get("resource") || "";
    if(resource.length>8192 || /[\r\n#]/.test(resource)) return reply(400);
    const split=resource.indexOf("?");
    const name=split===-1?resource:resource.slice(0,split);
    if(!Object.hasOwn(routes,name) || !routes[name].includes(req.method)) return reply(403);
    const query=split===-1?"":resource.slice(split);
    if ((req.method==="PATCH" || req.method==="DELETE") && !query) return reply(400);
    const prefer=req.headers.get("prefer") || "return=representation";
    if(!["return=representation","resolution=merge-duplicates,return=representation"].includes(prefer)) return reply(400);
    const key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const base=Deno.env.get("SUPABASE_URL");
    if(!key||!base) return reply(503);
    let body: string|undefined;
    if(req.method==="POST"||req.method==="PATCH") {
      body=await req.text();
      if(body.length>32768) return reply(413);
      const parsed=JSON.parse(body);
      const editFields: Record<string,string[]> = {
        academies:["name","country","city","discipline","disciplines","student_range","contact_email","logo_data"],
        crm_students:["name","email","phone","birth_date"],
        crm_plans:["name","price","active"],
      };
      if(req.method==="PATCH"&&Object.hasOwn(editFields,name)){
        const params=new URLSearchParams(query);
        const isId=(v:string|null)=>!!v&&/^eq\.[0-9a-f-]{36}$/i.test(v);
        if(!isId(params.get("id"))||name!=="academies"&&!isId(params.get("academy_id")))return reply(400);
        if(!parsed||Array.isArray(parsed)||Object.keys(parsed).some(k=>!editFields[name].includes(k)))return reply(400);
      }
    }
    const res=await fetch(base+"/rest/v1/"+name+query,{method:req.method,headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json",Prefer:prefer},body,redirect:"error",signal:AbortSignal.timeout(10000)});
    if(!res.ok) return reply(res.status);
    return new Response(res.body,{status:res.status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
  } catch { return reply(502); }
});
