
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

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return respond({ error: "Invalid redemption data" }, 400);
    }

    const storeId = body.store_id;
    const customerId = body.customer_id;
    const rewardId = body.reward_id;
    const requestId = body.request_id;
    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (typeof requestId !== "string" || !uuid.test(requestId)) {
      return respond({ error: "Invalid request ID" }, 400);
    }
    if (![storeId, customerId, rewardId].every(id => typeof id === "string" && uuid.test(id))) {
      return respond({ error: "Invalid redemption data" }, 400);
    }

    const {data,error} = await adminClient.rpc("redeem_reward_once", {
      p_store_id: storeId, p_customer_id: customerId, p_reward_id: rewardId,
      p_actor_id: authData.user.id, p_request_id: requestId,
    });

    if (error) {
      const message = error.message || "";

      if (error.code === "22023" && message === "Points redemption paused") {
        return respond({ error: message, code: "points_paused" }, 409);
      }

      if (message.includes("Insufficient points")) {
        return respond({ error: "Insufficient points" }, 400);
      }

      if (message.includes("Customer not found")) {
        return respond({ error: "Customer not found or inactive" }, 404);
      }

      if (message.includes("Reward not found")) {
        return respond({ error: "Reward not found" }, 404);
      }

      if (message.includes("Access denied")) {
        return respond({ error: "Access denied" }, 403);
      }

      return respond({ error: "Redemption failed" }, 400);
    }

    return respond(data, 201);

  } catch (_error) {
    return respond({ error: "Internal server error" }, 500);
  }
});
