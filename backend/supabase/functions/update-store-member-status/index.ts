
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
    const authHeader = req.headers.get("Authorization");
    const accessToken = authHeader?.replace(/^Bearer\s+/i, "");

    if (!accessToken) {
      return json({ error: "Unauthorized" }, 401);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const secretKeys = Deno.env.get("SUPABASE_SECRET_KEYS");

    if (!supabaseUrl || !secretKeys) {
      return json({ error: "Server configuration error" }, 500);
    }

    const parsedKeys = JSON.parse(secretKeys);
    const serviceKey = parsedKeys.default;

    if (!serviceKey) {
      return json({ error: "Server configuration error" }, 500);
    }

    const adminClient = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: authData, error: authError } =
      await adminClient.auth.getUser(accessToken);

    if (authError || !authData.user) {
      return json({ error: "Invalid session" }, 401);
    }

    const actorId = authData.user.id;
    const body = await req.json();

    const storeId = body.store_id;
    const employeeUserId = body.employee_user_id;
    const status = body.status;

    if (!storeId || !employeeUserId || !["active", "inactive"].includes(status)) {
      return json({ error: "Invalid input" }, 400);
    }

    const { data, error } = await adminClient.rpc(
      "update_store_member_status",
      {
        p_store_id: storeId,
        p_employee_user_id: employeeUserId,
        p_status: status,
        p_actor_id: actorId,
      }
    );

    if (error) {
      return json({ error: error.message }, 400);
    }

    return json(data);
  } catch (_error) {
    return json({ error: "Internal server error" }, 500);
  }
});
