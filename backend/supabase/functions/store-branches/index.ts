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
 if(b.action==="save"){
 if((b.branch_id!=null&&!uuid(b.branch_id))||typeof b.code!=="string"||!/^[a-z0-9][a-z0-9_-]{0,39}$/.test(b.code)||typeof b.name!=="string"||b.name.trim().length<2||b.name.trim().length>120||typeof b.address!=="string"||b.address.length>300||typeof b.is_active!=="boolean")return send({error:"بيانات الفرع غير صحيحة"},400);
 result=await db.rpc("save_store_branch",{...args,p_branch_id:b.branch_id??null,p_code:b.code,p_name:b.name,p_address:b.address,p_is_active:b.is_active});
 }else if(b.action==="report"){
 if(typeof b.from_date!=="string"||typeof b.to_date!=="string"||!Number.isFinite(Date.parse(b.from_date))||!Number.isFinite(Date.parse(b.to_date)))return send({error:"Invalid report period"},400);
 result=await db.rpc("get_branch_sales_report",{...args,p_from:b.from_date,p_to:b.to_date});
 }else return send({error:"Invalid action"},400);
 if(result.error){const e=result.error;if(e.code==="42501")return send({error:"Access denied"},403);if(e.code==="P0002")return send({error:"Branch not found"},404);if(e.code==="23505")return send({error:"رمز الفرع مستخدم بالفعل"},409);if(e.code==="22023")return send({error:e.message},400);return send({error:"Unable to process branch request"},500);}
 return send(result.data);
 }catch(_){return send({error:"Internal server error"},500)}
});