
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
    const redemptionId = body.redemption_id;

    if (
      typeof storeId !== "string" ||
      typeof redemptionId !== "string"
    ) {
      return respond({ error: "Invalid request data" }, 400);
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

    const { data: store } = await adminClient
      .from("stores")
      .select("id, status")
      .eq("id", storeId)
      .maybeSingle();

    if (!store || store.status !== "active") {
      return respond({ error: "Store not found or inactive" }, 404);
    }

    const { data: redemption, error } = await adminClient
      .from("redemptions")
      .select(`
        id,
        store_id,
        customer_id,
        reward_id,
        points_spent,
        status,
        created_at,
        customers (
          id,
          full_name,
          phone
        ),
        rewards:rewards!redemptions_reward_store_fkey (
          id,
          name,
          points_required
        )
      `)
      .eq("id", redemptionId)
      .eq("store_id", storeId)
      .maybeSingle();

    if (error) {
      return respond({ error: "Could not retrieve redemption" }, 500);
    }

    if (!redemption) {
      return respond({ error: "Redemption not found" }, 404);
    }

    return respond({
      success: true,
      redemption
    });

  } catch (_error) {
    return respond({ error: "Internal server error" }, 500);
  }
});
