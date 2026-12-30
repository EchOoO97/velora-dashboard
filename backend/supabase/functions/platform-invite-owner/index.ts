import { createClient } from "npm:@supabase/supabase-js@2.121.0";
const origin="https://velora-dashboard-nine.vercel.app";
const cors={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization,apikey,x-client-info,content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"};
const send=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return send({error:"Method not allowed"},405);
 try{
  const token=req.headers.get("Authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  if(!token)return send({error:"Unauthorized"},401);
  const url=Deno.env.get("SUPABASE_URL"),key=JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")||"{}").default;
  if(!url||!key)return send({error:"Server configuration error"},500);
  const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:auth,error:ae}=await db.auth.getUser(token);
  if(ae||!auth.user)return send({error:"Unauthorized"},401);
  const {data:profile,error:pe}=await db.from("profiles").select("platform_role").eq("id",auth.user.id).maybeSingle();
  if(pe)return send({error:"Could not verify administrator"},500);
  if(profile?.platform_role!=="super_admin")return send({error:"Access denied"},403);
  let body;try{body=await req.json()}catch(_){return send({error:"Invalid JSON"},400)}
  const email=typeof body?.email==="string"?body.email.trim().toLowerCase():"",name=typeof body?.full_name==="string"?body.full_name.trim():"";
  if(email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||name.length<2||name.length>120)return send({error:"Invalid owner details"},400);
  const {data:existing,error:ee}=await db.from("profiles").select("id").ilike("email",email.replace(/[%_\\]/g,c=>"\\"+c)).limit(1);
  if(ee)return send({error:"Could not check owner account"},500);
  if(existing?.length)return send({error:"Account already exists. Use the existing account to create the store."},409);
  const {data,error}=await db.auth.admin.inviteUserByEmail(email,{data:{full_name:name},redirectTo:origin+"/owner-activate.html"});
  if(error)return send({error:"Invitation could not be sent. Check Auth email settings or whether the account already exists."},400);
  if(!data.user)return send({error:"Invitation outcome uncertain"},502);
  return send({success:true,owner_id:data.user.id},201);
 }catch(_){return send({error:"Internal server error"},500)}
});