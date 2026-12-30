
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
      return respond({ error: "Invalid redemption data" }, 400);
    }

    const { data, error } = await adminClient.rpc("cancel_redemption", {
      p_store_id: storeId,
      p_redemption_id: redemptionId,
      p_actor_id: authData.user.id,
    });

    if (error) {
      const message = error.message || "";

      if (message.includes("Access denied")) {
        return respond({ error: "Access denied" }, 403);
      }

      if (message.includes("Redemption not found")) {
        return respond({ error: "Redemption not found" }, 404);
      }

      if (message.includes("Only completed")) {
        return respond({
          error: "Only completed redemptions can be cancelled",
        }, 409);
      }

      return respond({ error: "Could not cancel redemption" }, 400);
    }

    return respond(data);

  } catch (_error) {
    return respond({ error: "Internal server error" }, 500);
  }
});
