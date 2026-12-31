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
 const standalone=b?.verification_code!==undefined;
 const validTarget=standalone
  ? b.transaction_id===undefined && typeof b.verification_code==="string" && /^VL-[A-F0-9]{32}$/i.test(b.verification_code.trim())
  : uuid(b?.transaction_id);
 if(!validTarget||!uuid(b.store_id)||typeof b.reason!=="string"||b.reason.trim().length<3||b.reason.trim().length>200)
  return send({error:"أدخل سبب الإلغاء ورقم المعاملة أو كود التحقق فقط"},400);
 const args={p_store_id:b.store_id,p_actor_id:auth.user.id,p_reason:b.reason.trim()};
 const {data,error}=standalone
  ? await db.rpc("reconcile_standalone_receipt",{...args,p_code:b.verification_code.trim().toUpperCase()})
  : await db.rpc("cancel_sale_transaction",{...args,p_transaction_id:b.transaction_id});
 if(error){
 if(error.code==="42501")return send({error:"لا تملك صلاحية الإلغاء"},403);
 if(error.code==="P0002")return send({error:standalone?"لا توجد فاتورة ملغاة من المصدر لها أختام أو خصومات مستقلة بهذا الكود.":"المعاملة غير موجودة"},404);
 if(error.code==="22023"){const messages:Record<string,string>={"Use sale cancellation":"يوجد بيع مرتبط بالفاتورة. استخدم إلغاء عملية البيع.","Trusted receipt must be voided by its source before cancellation":"يلزم تأكيد إلغاء الفاتورة من مصدرها قبل عكس العملية.","Insufficient stamps to reverse sale":"رصيد الأختام غير كافٍ لعكس الفاتورة.","Linked stamp requires manual reconciliation":"يوجد ختم مرتبط بالإيصال؛ يلزم تسويته قبل الإلغاء.","Linked discount requires manual reconciliation":"يوجد خصم مرتبط بالإيصال؛ يلزم تسويته قبل الإلغاء.","Approved referral requires manual reconciliation":"الفاتورة مرتبطة بمكافأة دعوة معتمدة؛ يلزم تسويتها قبل الإلغاء.","Insufficient points to reverse sale":"رصيد النقاط غير كافٍ لعكس الفاتورة.","Insufficient cashback to reverse sale":"رصيد الخصومات غير كافٍ لعكس الفاتورة.","Only completed sales can be cancelled":"الإلغاء متاح للفواتير المكتملة فقط."};return send({error:messages[error.message]||"لا يمكن إلغاء المعاملة"},409);}
 return send({error:"تعذر تأكيد الإلغاء. راجع سجل المعاملات قبل المحاولة مرة أخرى."},500);
 }
 return send(data);
 }catch(_){return send({error:"Internal server error"},500)}
});