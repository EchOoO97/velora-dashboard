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
 if(b.action==="state"){if(b.customer_id!=null&&!uuid(b.customer_id))return send({error:"Invalid customer ID"},400);result=await db.rpc("get_cashback_state",{...args,p_customer_id:b.customer_id??null});}
 else if(b.action==="history"){
 const page=b.page??1,limit=b.limit??20;if(!Number.isInteger(page)||page<1||page>100000||!Number.isInteger(limit)||limit<1||limit>100)return send({error:"Invalid pagination"},400);
 result=await db.rpc("list_cashback_events",{...args,p_page:page,p_limit:limit});
 } else if(b.action==="settings"){
 if(typeof b.enabled!=="boolean"||typeof b.rate!=="number"||!Number.isFinite(b.rate)||b.rate<=0||b.rate>100)return send({error:"Invalid cashback rate"},400);
 result=await db.rpc("set_cashback_program",{...args,p_enabled:b.enabled,p_rate:b.rate});
 }else if(b.action==="spend"){
 if(!uuid(b.customer_id)||!uuid(b.request_id)||typeof b.amount!=="number"||!Number.isFinite(b.amount)||b.amount<=0||b.amount>1e8||typeof b.reference_number!=="string"||b.reference_number.trim().length<1||b.reference_number.trim().length>100)return send({error:"Invalid credit request",code:"invalid"},400);
 result=await db.rpc("spend_cashback",{...args,p_customer_id:b.customer_id,p_request_id:b.request_id,p_amount:b.amount,p_reference_number:b.reference_number});
 }else return send({error:"Invalid action"},400);
 if(result.error){const e=result.error;if(e.code==="42501")return send({error:"Access denied",code:"denied"},403);if(e.code==="P0002")return send({error:"Customer not found or blocked",code:"customer_not_found"},404);if(e.code==="23505")return send({error:"Discount reference already used",code:"duplicate"},409);if(e.code==="22023")return send({error:e.message,code:"invalid"},400);return send({error:"Unable to process credit request"},500);}
 return send(result.data);
 }catch(_){return send({error:"Internal server error"},500)}
});