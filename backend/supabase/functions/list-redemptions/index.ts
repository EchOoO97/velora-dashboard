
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

  const respond = (data: unknown, status = 200) =>
    new Response(JSON.stringify(data), {
      status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  if (req.method !== "POST") {
    return respond({ error: "Method not allowed" }, 405);
  }

  try {
    const accessToken = req.headers.get("Authorization")
      ?.replace(/^Bearer\s+/i, "");

    if (!accessToken) {
      return respond({ error: "Unauthorized" }, 401);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const secretKeys = JSON.parse(
      Deno.env.get("SUPABASE_SECRET_KEYS") || "{}"
    );
    const serviceKey = secretKeys.default;

    if (!supabaseUrl || !serviceKey) {
      return respond({ error: "Server configuration error" }, 500);
    }

    const adminClient = createClient(supabaseUrl, serviceKey);

    const { data: authData, error: authError } =
      await adminClient.auth.getUser(accessToken);

    if (authError || !authData.user) {
      return respond({ error: "Invalid session" }, 401);
    }

    const body = await req.json();

    const storeId = body.store_id;
    const customerId = body.customer_id;
    const status = body.status;
    const page = body.page ?? 1;
    const pageSize = body.page_size ?? 50;

    if (
      typeof storeId !== "string" ||
      !Number.isSafeInteger(page) ||
      page < 1 ||
      !Number.isSafeInteger(pageSize) ||
      pageSize < 1 ||
      pageSize > 100 ||
      (customerId !== undefined && typeof customerId !== "string") ||
      (status !== undefined &&
        !["pending", "completed", "cancelled"].includes(status))
    ) {
      return respond({ error: "Invalid request parameters" }, 400);
    }

    const { data: membership, error: membershipError } =
      await adminClient
        .from("store_members")
        .select("role")
        .eq("store_id", storeId)
        .eq("user_id", authData.user.id)
        .eq("status", "active")
        .maybeSingle();

    if (
      membershipError ||
      !membership ||
      !["owner", "admin"].includes(membership.role)
    ) {
      return respond({ error: "Access denied" }, 403);
    }

    const { data: store, error: storeError } = await adminClient
      .from("stores")
      .select("id, status")
      .eq("id", storeId)
      .maybeSingle();

    if (storeError || !store || store.status !== "active") {
      return respond({ error: "Store not found or inactive" }, 404);
    }

    if (customerId) {
      const { data: customer } = await adminClient
        .from("customers")
        .select("id")
        .eq("id", customerId)
        .eq("store_id", storeId)
        .maybeSingle();

      if (!customer) {
        return respond({ error: "Customer not found" }, 404);
      }
    }

    const start = (page - 1) * pageSize;
    const end = start + pageSize - 1;

    let query = adminClient
      .from("redemptions")
      .select(
        "id, customer_id, reward_id, points_spent, status, created_at",
        { count: "exact" }
      )
      .eq("store_id", storeId)
      .order("created_at", { ascending: false })
      .range(start, end);

    if (customerId) {
      query = query.eq("customer_id", customerId);
    }

    if (status) {
      query = query.eq("status", status);
    }

    const { data: redemptions, error, count } = await query;

    if (error) {
      return respond({ error: "Could not retrieve redemptions" }, 500);
    }

    return respond({
      success: true,
      page,
      page_size: pageSize,
      total: count || 0,
      redemptions: redemptions || [],
    });

  } catch (_error) {
    return respond({ error: "Internal server error" }, 500);
  }
});
