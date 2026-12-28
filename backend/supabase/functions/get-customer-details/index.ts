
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
    const storeId = body.store_id;
    const customerId = body.customer_id;

    if (!storeId || !customerId) {
      return json({ error: "store_id and customer_id are required" }, 400);
    }

    // المالك أو المدير النشط فقط
    const { data: membership, error: membershipError } =
      await adminClient
        .from("store_members")
        .select("id, stores!inner(status)")
        .eq("store_id", storeId)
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

    // بيانات العميل داخل المتجر فقط
    const { data: customer, error: customerError } =
      await adminClient
        .from("customers")
        .select("*")
        .eq("id", customerId)
        .eq("store_id", storeId)
        .maybeSingle();

    if (customerError) {
      return json({ error: customerError.message }, 400);
    }

    if (!customer) {
      return json({ error: "Customer not found" }, 404);
    }

    const { data: transactions, error: transactionsError } =
      await adminClient
        .from("transactions")
        .select("*")
        .eq("customer_id", customerId)
        .eq("store_id", storeId)
        .order("created_at", { ascending: false })
        .limit(50);

    if (transactionsError) {
      return json({ error: transactionsError.message }, 400);
    }

    const { data: pointsHistory, error: pointsError } =
      await adminClient
        .from("points_ledger")
        .select("*")
        .eq("customer_id", customerId)
        .eq("store_id", storeId)
        .order("created_at", { ascending: false })
        .limit(50);

    if (pointsError) {
      return json({ error: pointsError.message }, 400);
    }

    return json({
      success: true,
      customer,
      transactions: transactions ?? [],
      points_history: pointsHistory ?? [],
    });

  } catch (_error) {
    return json({ error: "Internal server error" }, 500);
  }
});
