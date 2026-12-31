import {createClient} from "npm:@supabase/supabase-js@2.121.0";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization,apikey,x-client-info,content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
const send=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});
const uuid=(v:unknown)=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const color=(v:unknown)=>typeof v==="string"&&/^#[0-9a-f]{6}$/i.test(v);
const str=(v:unknown,max:number)=>typeof v==="string"&&v.length<=max;
const image=(v:unknown)=>{if(v==="")return true;if(!str(v,2048))return false;try{const u=new URL(v as string);return u.protocol==="https:"&&!u.username&&!u.password&&!u.hash}catch(_){return false}};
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
 let r;
 if(b.action==="get")r=await db.rpc("get_store_card_branding",args);
 else if(b.action==="save"){
 if(!str(b.program_title,80)||!image(b.logo_url)||!image(b.cover_url)||!color(b.background_color)||!color(b.text_color)||!color(b.accent_color)||!str(b.reward_text,180)||!["classic","cover"].includes(b.layout))return send({error:"راجع الألوان والنصوص وروابط الصور HTTPS"},400);
 const hasPointValue=Object.prototype.hasOwnProperty.call(b,"value_per_point");
 if(hasPointValue&&!(b.value_per_point===null||(typeof b.value_per_point==="string"&&/^(?:0|[1-9][0-9]{0,3})(?:\.[0-9]{1,6})?$/.test(b.value_per_point)&&Number(b.value_per_point)>0&&Number(b.value_per_point)<=1000)))return send({error:"قيمة النقطة يجب أن تكون مبلغًا موجبًا بالجنيه حتى 6 منازل عشرية، أو فارغة لإخفائها."},400);
 const hasStampMark=Object.prototype.hasOwnProperty.call(b,"stamp_mark");
 if(hasStampMark&&(!hasPointValue||!["check","star","heart","coffee"].includes(b.stamp_mark)))return send({error:"اختار شكل ختم صالح مع إعداد قيمة النقطة."},400);
 const save={...args,p_title:b.program_title,p_logo:b.logo_url,p_cover:b.cover_url,p_background:b.background_color,p_text:b.text_color,p_accent:b.accent_color,p_reward:b.reward_text,p_layout:b.layout};
 r=hasStampMark?await db.rpc("save_store_card_branding_v3",{...save,p_value_per_point:b.value_per_point,p_stamp_mark:b.stamp_mark}):hasPointValue?await db.rpc("save_store_card_branding_v2",{...save,p_value_per_point:b.value_per_point}):await db.rpc("save_store_card_branding",save);
 }else return send({error:"Invalid action"},400);
 if(r.error){const e=r.error;return send({error:e.code==="42501"?"Access denied":"تعذر حفظ أو تحميل تصميم الكارت"},e.code==="42501"?403:["22023","23514"].includes(e.code)?400:500);}
 return send(r.data);
 }catch(_){return send({error:"Internal server error"},500)}
});