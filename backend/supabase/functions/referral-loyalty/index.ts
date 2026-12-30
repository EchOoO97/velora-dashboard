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
 const args={p_store_id:b.store_id,p_actor_id:auth.user.id};let result;
 if(b.action==="settings")result=await db.rpc("get_referral_settings",args);
 else if(b.action==="save"){
 if(typeof b.enabled!=="boolean"||!Number.isInteger(b.bonus_points)||b.bonus_points<1||b.bonus_points>1000000||typeof b.min_purchase!=="number"||!Number.isFinite(b.min_purchase)||b.min_purchase<=0||b.min_purchase>1e8)return send({error:"Invalid referral settings"},400);
 result=await db.rpc("set_referral_settings",{...args,p_enabled:b.enabled,p_bonus_points:b.bonus_points,p_min_purchase:b.min_purchase});
 }else if(b.action==="history"){
 const page=b.page??1,limit=b.limit??20;if(!Number.isInteger(page)||page<1||page>100000||!Number.isInteger(limit)||limit<1||limit>100)return send({error:"Invalid pagination"},400);
 result=await db.rpc("list_referrals",{...args,p_page:page,p_limit:limit});
 }else if(b.action==="review"){
 if(!uuid(b.referral_id)||typeof b.approve!=="boolean")return send({error:"Invalid review"},400);
 result=await db.rpc("review_referral",{...args,p_referral_id:b.referral_id,p_approve:b.approve});
 }else return send({error:"Invalid action"},400);
 if(result.error){const e=result.error;if(e.code==="42501")return send({error:"Access denied"},403);if(e.code==="P0002")return send({error:"Referral not found"},404);if(e.code==="22023")return send({error:e.message},400);return send({error:"Unable to process referral"},500);}
 return send(result.data);
 }catch(_){return send({error:"Internal server error"},500)}
});