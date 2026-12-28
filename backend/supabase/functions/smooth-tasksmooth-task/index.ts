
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
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });

    const { data: authData, error: authError } =
      await adminClient.auth.getUser(token);

    if (authError || !authData.user) {
      return json({ error: "Invalid session" }, 401);
    }

    const actorId = authData.user.id;
    const body = await req.json();

    const { store_id, employee_user_id, role } = body;

    if (!store_id || !employee_user_id) {
      return json({ error: "Missing required fields" }, 400);
    }

    if (!["admin", "cashier"].includes(role)) {
      return json({ error: "Invalid employee role" }, 400);
    }

    if (actorId === employee_user_id) {
      return json({ error: "You cannot change your own role" }, 400);
    }

    // المالك النشط فقط يقدر يغيّر الصلاحيات
    const { data: ownerMembership, error: ownerError } =
      await adminClient
        .from("store_members")
        .select("id, stores!inner(status)")
        .eq("store_id", store_id)
        .eq("user_id", actorId)
        .eq("stores.status", "active")
        .eq("role", "owner")
        .eq("status", "active")
        .maybeSingle();

    if (ownerError) {
      return json({ error: ownerError.message }, 400);
    }

    if (!ownerMembership) {
      return json({ error: "Access denied" }, 403);
    }

    // تحديث موظف داخل نفس المتجر، دون المساس بالمالك
    const { data: employee, error: updateError } =
      await adminClient
        .from("store_members")
        .update({ role })
        .eq("store_id", store_id)
        .eq("user_id", employee_user_id)
        .in("role", ["admin", "cashier"])
        .select("id, user_id, role, status")
        .maybeSingle();

    if (updateError) {
      return json({ error: updateError.message }, 400);
    }

    if (!employee) {
      return json({ error: "Employee not found or cannot be modified" }, 404);
    }

    return json({
      success: true,
      employee,
    });

  } catch (_error) {
    return json({ error: "Internal server error" }, 500);
  }
});
