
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
    const fromDate = body.from_date;
    const toDate = body.to_date;

    if (
      typeof storeId !== "string" ||
      typeof fromDate !== "string" ||
      typeof toDate !== "string" ||
      !Number.isFinite(Date.parse(fromDate)) ||
      !Number.isFinite(Date.parse(toDate)) ||
      Date.parse(fromDate) >= Date.parse(toDate) ||
      Date.parse(toDate) - Date.parse(fromDate) > 366 * 86400000
    ) {
      return respond({ error: "Invalid report date range" }, 400);
    }

    const { data, error } = await adminClient.rpc("get_customer_report", {
      p_store_id: storeId,
      p_actor_id: authData.user.id,
      p_from_date: fromDate,
      p_to_date: toDate,
    });

    if (error) {
      return respond({ error: "Could not generate customer report" }, 400);
    }

    return respond(data);
  } catch (_error) {
    return respond({ error: "Internal server error" }, 500);
  }
});
