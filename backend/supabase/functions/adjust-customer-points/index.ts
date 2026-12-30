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
    const accessToken = req.headers
      .get("Authorization")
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
    const points = body.points;
    const reason = String(body.reason || "").trim();

    if (
      typeof storeId !== "string" ||
      typeof customerId !== "string" ||
      !Number.isSafeInteger(points) ||
      points === 0 ||
      Math.abs(points) > 1000000 ||
      reason.length < 3 ||
      reason.length > 250
    ) {
      return respond({ error: "Invalid adjustment data" }, 400);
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

    const { data, error } = await adminClient.rpc(
      "adjust_customer_points",
      {
        p_store_id: storeId,
        p_customer_id: customerId,
        p_points: points,
        p_reason: reason,
        p_actor_id: authData.user.id,
      }
    );

    if (error) {
      return respond({ error: "Points adjustment failed" }, 400);
    }

    return respond(data);
  } catch (_error) {
    return respond({ error: "Internal server error" }, 500);
  }
});
