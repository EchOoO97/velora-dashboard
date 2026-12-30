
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
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: authData, error: authError } =
      await adminClient.auth.getUser(token);

    if (authError || !authData.user) {
      return json({ error: "Invalid session" }, 401);
    }

    const body = await req.json();
    const { store_id, customer_id, status } = body;

    if (!store_id || !customer_id) {
      return json({ error: "store_id and customer_id are required" }, 400);
    }

    if (!["active", "inactive", "blocked"].includes(status)) {
      return json({ error: "Status must be active or inactive" }, 400);
    }

    // المالك أو المدير النشط فقط
    const { data: membership, error: membershipError } =
      await adminClient
        .from("store_members")
        .select("id, stores!inner(status)")
        .eq("store_id", store_id)
        .eq("user_id", authData.user.id)
        .eq("stores.status", "active")
        .eq("status", "active")
        .in("role", ["owner", "admin"])
        .maybeSingle();

    if (membershipError) {
      return json({ error: membershipError.message }, 400);
    }

    if (!membership) {
      return json({ error: "Access denied" }, 403);
    }

    const { data: customer, error: updateError } =
      await adminClient
        .from("customers")
        .update({ status: status === "inactive" ? "blocked" : status })
        .eq("id", customer_id)
        .eq("store_id", store_id)
        .select("id, full_name, phone, points_balance, status")
        .maybeSingle();

    if (updateError) {
      return json({ error: updateError.message }, 400);
    }

    if (!customer) {
      return json({ error: "Customer not found" }, 404);
    }

    return json({
      success: true,
      customer,
    });

  } catch (_error) {
    return json({ error: "Internal server error" }, 500);
  }
});
