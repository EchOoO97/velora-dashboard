import {createClient} from "npm:@supabase/supabase-js@2.121.0";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
const send=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return send({error:"Method not allowed"},405);
 try{
 if(Number(req.headers.get("content-length")||0)>1024)return send({error:"Request too large"},413);
 if(!req.body)return send({error:"Invalid JSON"},400);
 const reader=req.body.getReader();let bytes=0;const decoder=new TextDecoder();let raw="";
 while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>1024){await reader.cancel();return send({error:"Request too large"},413)}raw+=decoder.decode(value,{stream:true})}
 raw+=decoder.decode();
 let b;try{b=JSON.parse(raw)}catch(_){return send({error:"Invalid JSON"},400)}
 if(!b||typeof b.store_slug!=="string"||!/^[a-z0-9][a-z0-9-]{0,99}$/.test(b.store_slug))return send({error:"Invalid store"},400);
 const key=JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")||"{}").default,url=Deno.env.get("SUPABASE_URL");if(!key||!url)return send({error:"Configuration unavailable"},500);
 const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data,error}=await db.rpc("get_enrollment_profile",{p_store_slug:b.store_slug});
 if(error)return send({error:"تعذر تحميل بيانات النشاط"},503);
 if(!data)return send({error:"النشاط غير متاح"},404);
 return send({success:true,profile:data});
 }catch(_){return send({error:"تعذر تحميل بيانات النشاط"},500)}
});