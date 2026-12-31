import { createClient } from "npm:@supabase/supabase-js@2.121.0";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization,x-client-info,apikey,content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
const send=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return send({error:"Method not allowed"},405);
 try{
 const token=req.headers.get("Authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
 if(!token)return send({error:"Unauthorized"},401);
 const key=JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")||"{}").default;
 const url=Deno.env.get("SUPABASE_URL");if(!key||!url)return send({error:"Server configuration error"},500);
 const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:auth,error:ae}=await db.auth.getUser(token);
 if(ae||!auth.user)return send({error:"Unauthorized"},401);
 const body=await req.json();const store=body.store_id, cardToken=body.public_token;
 if(typeof store!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(store)||typeof cardToken!=="string"||!/^[0-9a-f]{32}$/i.test(cardToken))return send({error:"Invalid input"},400);
 const {data:member,error:me}=await db.rpc("require_pos_access",{
  p_store_id:store,p_actor_id:auth.user.id,p_lock:false
 });
 if(me?.code==="42501")return send({error:"Access denied"},403);
 if(me||!member)return send({error:"Could not verify membership"},500);
 let {data:card,error:ce}=await db.from("wallet_cards").select("serial_number,customer_id,store_id,wallet_type,status").eq("public_token",cardToken.toLowerCase()).eq("store_id",store).eq("status","active").maybeSingle();
 if(ce)return send({error:"Could not retrieve card"},500);
 if(!card){
 const {data:native,error:ne}=await db.rpc("resolve_native_wallet_scan",{p_store_id:store,p_actor_id:auth.user.id,p_scan_token:cardToken.toLowerCase()});
 if(ne)return send({error:"Could not retrieve card"},500);
 card=native;
 }
 if(!card)return send({error:"Card not found in this store"},404);
 const {data:customer,error:cu}=await db.from("customers").select("full_name,points_balance").eq("id",card.customer_id).eq("store_id",store).eq("status","active").maybeSingle();
 if(cu)return send({error:"Could not retrieve customer"},500);
 if(!customer)return send({error:"Customer not found or blocked"},404);
 const {data:tierData,error:tierError}=await db.rpc("get_customer_tier",{p_store_id:store,p_actor_id:auth.user.id,p_customer_id:card.customer_id});
 // The tier query also rechecks membership after the credential lookup.
 if(tierError?.code==="42501")return send({error:"Access denied"},403);
 if(tierError?.code==="P0002")return send({error:"Customer not found or blocked"},404);
 if(tierError)return send({error:"Could not verify customer access"},500);
 return send({success:true,card:{...card,customer_name:customer.full_name,points_balance:customer.points_balance,tier:tierData?.tier??null,store_name:member.store_name}});
 }catch(_){return send({error:"Internal server error"},500)}
});