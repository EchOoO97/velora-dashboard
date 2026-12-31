import {createClient} from "npm:@supabase/supabase-js@2.121.0";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
const send=(d:unknown,status=200)=>new Response(JSON.stringify(d),{status,headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});
const uuid=(v:unknown)=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const day=(v:unknown)=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&v>="2000-01-01"&&v<="2100-12-31";
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return send({error:"Method not allowed"},405);
 try{
 const token=req.headers.get("Authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
 if(!token)return send({error:"Unauthorized"},401);
 const key=JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")||"{}").default,url=Deno.env.get("SUPABASE_URL");
 if(!key||!url)return send({error:"Server configuration error"},500);
 const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:auth,error:ae}=await db.auth.getUser(token);if(ae||!auth.user)return send({error:"Unauthorized"},401);
 if(Number(req.headers.get("content-length")||0)>4096)return send({error:"Request too large"},413);
 const raw=await req.text();if(raw.length>4096)return send({error:"Request too large"},413);
 let b;try{b=JSON.parse(raw)}catch(_){return send({error:"Invalid JSON"},400)}
 if(b?.action==="return_visit"){
  if(!uuid(b.store_id)||!Number.isInteger(b.interval_days)||b.interval_days<1||b.interval_days>365||
     Object.keys(b).some(k=>!["store_id","action","interval_days"].includes(k)))return send({error:"Invalid preview input"},400);
  const {data,error}=await db.rpc("preview_return_visits",{
   p_store_id:b.store_id,p_actor_id:auth.user.id,p_days:b.interval_days
  });
  if(error)return send({error:error.code==="42501"?"Access denied":"تعذر تحميل معاينة الزيارات"},error.code==="42501"?403:500);
  return send(data);
 }
 if(!b||!uuid(b.store_id)||!day(b.from_date)||!day(b.to_date)||(b.branch_id!=null&&!uuid(b.branch_id)))return send({error:"Invalid report input"},400);
 const tz=b.timezone??"Africa/Cairo";if(!["Africa/Cairo","UTC"].includes(tz))return send({error:"Invalid timezone"},400);
 const {data,error}=await db.rpc("get_store_analytics",{p_store_id:b.store_id,p_actor_id:auth.user.id,p_from:b.from_date,p_to:b.to_date,p_timezone:tz,p_branch_id:b.branch_id??null});
 if(error)return send({error:error.code==="42501"?"Access denied":"تعذر إعداد التقرير. راجع الفترة والفرع."},error.code==="42501"?403:["22023","22007","22008"].includes(error.code)?400:500);
 return send(data);
 }catch(_){return send({error:"Internal server error"},500)}
});