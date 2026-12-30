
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
    const rewardId = body.reward_id;
    const requestId = body.request_id;
    if (requestId !== undefined && (typeof requestId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(requestId))) return respond({error:"Invalid request ID"},400);

    if (
      typeof storeId !== "string" ||
      typeof customerId !== "string" ||
      typeof rewardId !== "string"
    ) {
      return respond({ error: "Invalid redemption data" }, 400);
    }

    const args={p_store_id:storeId,p_customer_id:customerId,p_reward_id:rewardId,p_actor_id:authData.user.id};
    const {data,error}=await adminClient.rpc(requestId?"redeem_reward_once":"redeem_reward",requestId?{...args,p_request_id:requestId}:args);

    if (error) {
      const message = error.message || "";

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
