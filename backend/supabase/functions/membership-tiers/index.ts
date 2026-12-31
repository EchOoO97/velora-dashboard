import {createClient} from "npm:@supabase/supabase-js@2.121.0";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization,apikey,x-client-info,content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
const send=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});
const uuid=(v:unknown)=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return send({error:"Method not allowed"},405);
 try{
 const token=req.headers.get("Authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
 if(!token)return send({error:"Unauthorized"},401);
 const key=JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")||"{}").default,url=Deno.env.get("SUPABASE_URL");
 if(!key||!url)return send({error:"Server configuration error"},500);
 const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:auth,error:ae}=await db.auth.getUser(token);
 if(ae||!auth.user)return send({error:"Unauthorized"},401);
 let b;try{b=await req.json()}catch(_){return send({error:"Invalid JSON"},400)}
 if(!b||!uuid(b.store_id))return send({error:"Invalid store ID"},400);
 const args={p_store_id:b.store_id,p_actor_id:auth.user.id};
 let result;
 if(b.action==="settings")result=await db.rpc("get_tier_settings",args);
 else if(b.action==="save"){
 if(typeof b.enabled!=="boolean"||![b.silver,b.gold,b.vip].every(x=>typeof x==="number"&&Number.isFinite(x)&&x>0&&x<=1e9)||!(b.silver<b.gold&&b.gold<b.vip))return send({error:"Invalid tier thresholds"},400);
 result=await db.rpc("set_tier_settings",{...args,p_enabled:b.enabled,p_silver:b.silver,p_gold:b.gold,p_vip:b.vip});
 }else if(b.action==="customer"){
 if(!uuid(b.customer_id))return send({error:"Invalid customer ID"},400);
 result=await db.rpc("get_customer_tier",{...args,p_customer_id:b.customer_id});
 }else return send({error:"Invalid action"},400);
 if(result.error){const e=result.error;if(e.code==="42501")return send({error:"Access denied"},403);if(e.code==="P0002")return send({error:"Customer not found or blocked"},404);if(e.code==="22023")return send({error:"Invalid tier thresholds"},400);return send({error:"Unable to process membership levels"},500);}
 return send(result.data);
 }catch(_){return send({error:"Internal server error"},500)}
});