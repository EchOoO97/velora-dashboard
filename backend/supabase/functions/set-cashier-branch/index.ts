import {createClient} from "npm:@supabase/supabase-js@2.121.0";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization,x-client-info,apikey,content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
const send=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});
const uuid=(v:unknown)=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return send({error:"Method not allowed"},405);
 try{
 const token=req.headers.get("Authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];if(!token)return send({error:"Unauthorized"},401);
 const key=JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")||"{}").default,url=Deno.env.get("SUPABASE_URL");if(!key||!url)return send({error:"Configuration unavailable"},500);
 const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:auth,error:ae}=await db.auth.getUser(token);if(ae||!auth.user)return send({error:"Unauthorized"},401);
 if(Number(req.headers.get("content-length")||0)>2048)return send({error:"Request too large"},413);
 const raw=await req.text();if(raw.length>2048)return send({error:"Request too large"},413);
 let b;try{b=JSON.parse(raw)}catch(_){return send({error:"Invalid JSON"},400)}
 if(!b||!uuid(b.store_id)||!uuid(b.user_id)||!(b.branch_id===null||uuid(b.branch_id)))return send({error:"Invalid assignment"},400);
 const {data,error}=await db.rpc("set_cashier_branch",{p_store_id:b.store_id,p_actor_id:auth.user.id,p_user_id:b.user_id,p_branch_id:b.branch_id});
 if(error)return send({error:error.code==="42501"?"ليس لديك صلاحية تحديد فرع الموظف":"تعذر تحديد الفرع. اختر كاشير وفرعًا نشطين."},error.code==="42501"?403:error.code==="22023"?400:500);
 return send(data);
 }catch(_){return send({error:"Internal server error"},500)}
});