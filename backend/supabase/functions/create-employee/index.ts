
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const json = (data: unknown, status = 200) =>
    new Response(JSON.stringify(data), {
      status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  if (req.method !== "POST") {
    return json({ error: "Method not allowed" }, 405);
  }

  let createdUserId: string | null = null;

  try {
    const token = req.headers
      .get("Authorization")
      ?.replace(/^Bearer\s+/i, "");

    if (!token) return json({ error: "Unauthorized" }, 401);

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const secretKeys = Deno.env.get("SUPABASE_SECRET_KEYS");

    if (!supabaseUrl || !secretKeys) {
      return json({ error: "Server configuration error" }, 500);
    }

    const serviceKey = JSON.parse(secretKeys).default;

    if (!serviceKey) {
      return json({ error: "Server configuration error" }, 500);
    }

    const adminClient = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: authData, error: authError } =
      await adminClient.auth.getUser(token);

    if (authError || !authData.user) {
      return json({ error: "Invalid session" }, 401);
    }

    const body = await req.json();
    const { store_slug, full_name, email, password, role } = body;

    if (
      !store_slug ||
      !full_name?.trim() ||
      !email?.trim() ||
      !password ||
      !["admin", "cashier"].includes(role)
    ) {
      return json({ error: "Invalid input" }, 400);
    }

    if (typeof password !== "string" || password.length < 8) {
      return json({ error: "Password must be at least 8 characters" }, 400);
    }

    // التحقق من المتجر
    const { data: store, error: storeError } = await adminClient
      .from("stores")
      .select("id, status")
      .eq("slug", store_slug)
      .maybeSingle();

    if (storeError) return json({ error: storeError.message }, 400);

    if (!store || store.status !== "active") {
      return json({ error: "Store not found or inactive" }, 404);
    }

    // المالك النشط فقط يستطيع إنشاء موظفين
    const { data: ownerMembership, error: ownerError } =
      await adminClient
        .from("store_members")
        .select("id")
        .eq("store_id", store.id)
        .eq("user_id", authData.user.id)
        .eq("role", "owner")
        .eq("status", "active")
        .maybeSingle();

    if (ownerError) return json({ error: ownerError.message }, 400);

    if (!ownerMembership) {
      return json({ error: "Access denied" }, 403);
    }

    // إنشاء حساب الموظف
    const { data: newUser, error: createError } =
      await adminClient.auth.admin.createUser({
        email: email.trim().toLowerCase(),
        password,
        email_confirm: true,
        user_metadata: { full_name: full_name.trim() },
      });

    if (createError || !newUser.user) {
      return json({ error: createError?.message || "User creation failed" }, 400);
    }

    createdUserId = newUser.user.id;

    // إنشاء أو تحديث الملف الشخصي دون تغيير platform_role
    const { error: profileError } = await adminClient
      .from("profiles")
      .upsert({
        id: createdUserId,
        full_name: full_name.trim(),
        email: email.trim().toLowerCase(),
      }, { onConflict: "id" });

    if (profileError) {
      await adminClient.auth.admin.deleteUser(createdUserId);
      createdUserId = null;
      return json({ error: profileError.message }, 400);
    }

    // إضافة الموظف للمتجر بحالة نشطة
    const { data: membership, error: membershipError } =
      await adminClient
        .from("store_members")
        .insert({
          store_id: store.id,
          user_id: createdUserId,
          role,
          status: "active",
        })
        .select("id, user_id, role, status, created_at")
        .single();

    if (membershipError) {
      await adminClient.auth.admin.deleteUser(createdUserId);
      createdUserId = null;
      return json({ error: membershipError.message }, 400);
    }

    return json({
      success: true,
      employee: membership,
    });

  } catch (_error) {
    if (createdUserId) {
      // محاولة تنظيف الحساب إذا فشلت العملية
      // لا نعرض تفاصيل الخطأ الداخلي للعميل
    }
    return json({ error: "Internal server error" }, 500);
  }
});
