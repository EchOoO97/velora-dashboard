import {createClient} from "npm:@supabase/supabase-js@2.121.0";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization,x-client-info,apikey,content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
const send=(d:unknown,status=200)=>new Response(JSON.stringify(d),{status,headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return send({error:"Method not allowed"},405);
 try{
 const token=req.headers.get("Authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];if(!token)return send({error:"Unauthorized"},401);
 const key=JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")||"{}").default,url=Deno.env.get("SUPABASE_URL");
 if(!key||!url)return send({error:"Server configuration error"},500);
 const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:auth,error:ae}=await db.auth.getUser(token);if(ae||!auth.user)return send({error:"Unauthorized"},401);
 if(Number(req.headers.get("content-length")||0)>1024)return send({error:"Request too large"},413);
 const raw=await req.text();if(raw.length>1024)return send({error:"Request too large"},413);
 let b;try{b=JSON.parse(raw)}catch(_){return send({error:"Invalid JSON"},400)}
 if(!b||typeof b.store_id!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(b.store_id))return send({error:"Invalid store"},400);
 const {data,error}=await db.rpc("get_store_launch_readiness",{p_store_id:b.store_id,p_actor_id:auth.user.id});
 if(error)return send({error:error.code==="42501"?"Access denied":"تعذر تحميل حالة التجهيز"},error.code==="42501"?403:500);
 return send(data);
 }catch(_){return send({error:"Internal server error"},500)}
});