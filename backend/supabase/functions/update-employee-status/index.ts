
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function reply(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
    },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return reply({ success: false, error: "Method not allowed" }, 405);
  }

  try {
    // Verify caller session
    const authHeader = req.headers.get("Authorization");

    if (!authHeader?.startsWith("Bearer ")) {
      return reply({ success: false, error: "Unauthorized" }, 401);
    }

    const accessToken = authHeader.slice(7);

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const secretRaw = Deno.env.get("SUPABASE_SECRET_KEYS");

    if (!supabaseUrl || !secretRaw) {
      throw new Error("Server configuration is incomplete");
    }

    const secretKeys = JSON.parse(secretRaw);
    const serviceKey = secretKeys.default;

    if (!serviceKey) {
      throw new Error("Server key configuration is incomplete");
    }

    const adminClient = createClient(supabaseUrl, serviceKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    const { data: authData, error: authError } =
      await adminClient.auth.getUser(accessToken);

    if (authError || !authData.user) {
      return reply({ success: false, error: "Unauthorized" }, 401);
    }

    const callerId = authData.user.id;

    // Read request
    const body = await req.json();

    const storeId = body.store_id;
    const employeeId = body.employee_user_id;
    const active = body.active;

    if (
      typeof storeId !== "string" ||
      typeof employeeId !== "string" ||
      typeof active !== "boolean"
    ) {
      return reply({
        success: false,
        error: "Invalid request data",
      }, 400);
    }

    // Scope changes to this store only; never ban the global auth account.
    const { data, error } = await adminClient.rpc("update_store_member_status", {
      p_store_id: storeId,
      p_employee_user_id: employeeId,
      p_status: active ? "active" : "inactive",
      p_actor_id: callerId,
    });
    if (error || !data?.success) {
      return reply({ success: false, error: "Unable to update employee status" }, error?.code === "P0001" ? 403 : 500);
    }

    return reply({
      success: true,
      employee_user_id: employeeId,
      active,
      message: active
        ? "Employee reactivated successfully"
        : "Employee deactivated successfully",
    });

  } catch (error) {
    console.error("update-employee-status error:", error);

    return reply({
      success: false,
      error: "Unable to update employee status",
    }, 500);
  }
});
