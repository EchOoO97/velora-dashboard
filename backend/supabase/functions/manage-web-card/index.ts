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
 if(!b||!uuid(b.store_id)||!uuid(b.card_id)||!uuid(b.request_id)||!["disable","reissue"].includes(b.action)||typeof b.reason!=="string"||b.reason.trim().length<3||b.reason.trim().length>200)return send({error:"بيانات الطلب غير صحيحة"},400);
 if(!Number.isSafeInteger(b.expected_version)||b.expected_version<1||b.expected_version>2147483647)
  return send({error:"حدّث بيانات الكارت قبل تأكيد الإجراء."},400);
 const {data,error}=await db.rpc("manage_web_card",{p_store_id:b.store_id,p_actor_id:auth.user.id,p_card_id:b.card_id,p_request_id:b.request_id,p_action:b.action,p_reason:b.reason,p_expected_version:b.expected_version});
 if(error){const e=error;if(e.code==="42501")return send({error:"Access denied"},403);if(e.code==="P0002")return send({error:"Web card not found"},404);if(e.code==="22023"){
  const message=e.message==="Card changed since original request"?"اتعدّل الكارت من جلسة تانية. افتح بياناته تاني وراجع حالته قبل أي إجراء.":e.message==="Customer blocked"?"العضوية موقوفة. راجع حالة العميل أولًا.":"تعذر تأكيد الطلب. افتح بيانات الكارت من جديد.";
  return send({error:message,code:"card_conflict"},409);
 }return send({error:"Unable to confirm card action"},500);}
 return send(data);
 }catch(_){return send({error:"Internal server error"},500)}
});