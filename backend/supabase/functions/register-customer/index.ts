import { validBirthday } from "./birthday.js";

import { createClient } from "npm:@supabase/supabase-js@2.121.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function response(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return response({ error: "Method not allowed" }, 405);
  }

  try {
    const url = Deno.env.get("SUPABASE_URL");
    const secretKeys = JSON.parse(
      Deno.env.get("SUPABASE_SECRET_KEYS") || "{}"
    );
    const secretKey = secretKeys["default"];

    if (!url || !secretKey) {
      return response({ error: "Server configuration error" }, 500);
    }

    const supabase = createClient(url, secretKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    // Reject oversized bodies and malformed JSON before database access.
    const declared=Number(req.headers.get("content-length")||0);
    if(declared>8192)return response({error:"Request too large"},413);
    if(!req.body)return response({error:"Invalid JSON"},400);
    const reader=req.body.getReader();const parts:Uint8Array[]=[];let size=0;
    while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>8192){await reader.cancel();return response({error:"Request too large"},413);}parts.push(value);}
    const bytes=new Uint8Array(size);let offset=0;for(const part of parts){bytes.set(part,offset);offset+=part.byteLength;}
    let body;try{body=JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));}catch(_){return response({error:"Invalid JSON"},400);}
    if(!body||typeof body!=="object"||Array.isArray(body))return response({error:"Invalid JSON"},400);

    for (const field of ["store_slug", "full_name", "phone"]) {
      if (typeof body[field] !== "string") return response({ error: "Invalid input" }, 400);
    }
    for (const field of ["email", "birthday", "referral_code"]) {
      if (body[field] != null && typeof body[field] !== "string")
        return response({ error: "Invalid input" }, 400);
    }
    const storeSlug = body.store_slug.trim().toLowerCase();
    const fullName = body.full_name.trim();
    const phone = body.phone.trim().replace(/[٠-٩]/g, (d: string) => String(d.charCodeAt(0)-1632))
      .replace(/[۰-۹]/g, (d: string) => String(d.charCodeAt(0)-1776)).replace(/[\s()-]/g, "");
    const email = body.email?.trim() || null;
    const birthday = body.birthday?.trim() || null;

    if (!storeSlug || !fullName || !phone) {
      return response({
        error: "اسم المتجر والاسم ورقم الهاتف مطلوبون",
      }, 400);
    }

    if (fullName.length > 120 || !/\p{L}/u.test(fullName) ||
        /[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(fullName) ||
        !/^[a-z0-9][a-z0-9-]{0,99}$/.test(storeSlug)) {
      return response({ error: "Invalid input" }, 400);
    }

    if (!/^\+?[0-9]{8,15}$/.test(phone)) {
      return response({ error: "رقم الهاتف غير صحيح" }, 400);
    }

    if (
      email &&
      (email.length > 254 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        /[\p{Cc}\p{Cf}]|^\.|\.\.|\.$|\.@|@\./u.test(email))
    ) {
      return response({ error: "البريد الإلكتروني غير صحيح" }, 400);
    }

    if (birthday && !validBirthday(birthday)) {
      return response({ error: "تاريخ الميلاد غير صحيح" }, 400);
    }

    const referral=typeof body.referral_code==="string"?body.referral_code.trim().toLowerCase():"";
    if(body.referral_code!=null&&body.referral_code!==""&&!/^[a-f0-9]{32}$/.test(referral))return response({error:"رابط الدعوة غير صالح"},400);

    const {data:limit,error:limitError}=await supabase.rpc("check_registration_limit",{p_store_slug:storeSlug,p_phone:phone});
    if(limitError||!limit)return response({error:"Registration temporarily unavailable"},503);
    if(!limit.allowed){
      if(limit.reason==="store_not_found")return response({error:"المتجر غير موجود أو غير نشط"},404);
      if(limit.reason==="rate_limit")return new Response(JSON.stringify({error:"محاولات كثيرة، حاول مرة أخرى بعد قليل",retry_after:limit.retry_after}),{status:429,headers:{...corsHeaders,"Content-Type":"application/json","Cache-Control":"no-store","Retry-After":String(limit.retry_after)}});
      return response({error:"بيانات التسجيل غير صحيحة"},400);
    }
    const { data, error } = await supabase.rpc(referral?"register_customer_with_referral":"register_customer_with_card", {
      ...(referral?{p_referral_code:referral}:{}),
      p_store_slug: storeSlug, p_full_name: fullName, p_phone: phone,
      p_email: email, p_birthday: birthday,
    });
    if (error) {
      if (error.code === "23505") return response({ error: "رقم الهاتف مسجل بالفعل في هذا المتجر" }, 409);
      if (error.code === "P0002") return response({ error: "المتجر غير موجود أو غير نشط" }, 404);
      if(referral&&error.code==="22023")return response({error:"الدعوة غير متاحة أو رقم الهاتف غير مؤهل"},400);
      if (["22023", "22007", "22008"].includes(error.code)) return response({ error: "بيانات التسجيل غير صحيحة" }, 400);
      return response({ error: "حدث خطأ أثناء التسجيل" }, 500);
    }
    return response(data, 201);
  } catch (error) {
    console.error("register-customer failed");
    return response({ error: "حدث خطأ أثناء التسجيل" }, 500);
  }
});
