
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

    const db = createClient(supabaseUrl, serviceKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    // Verify caller
    const { data: authData, error: authError } =
      await db.auth.getUser(accessToken);

    if (authError || !authData.user) {
      return reply({ success: false, error: "Unauthorized" }, 401);
    }

    const callerId = authData.user.id;
    const body = await req.json();

    const storeId = body.store_id;
    const employeeId = body.employee_user_id;
    const newRole = body.role;

    if (
      typeof storeId !== "string" ||
      typeof employeeId !== "string" ||
      !["admin", "cashier"].includes(newRole)
    ) {
      return reply({
        success: false,
        error: "Invalid request data",
      }, 400);
    }

    if (callerId === employeeId) {
      return reply({
        success: false,
        error: "You cannot change your own role",
      }, 403);
    }

    // Verify store owner
    const { data: owner, error: ownerError } = await db
      .from("store_members")
      .select("id, stores!inner(status)")
      .eq("store_id", storeId)
      .eq("user_id", callerId)
        .eq("stores.status", "active")
      .eq("role", "owner")
      .eq("status", "active")
      .maybeSingle();

    if (ownerError) throw ownerError;

    if (!owner) {
      return reply({
        success: false,
        error: "Only the store owner can change employee roles",
      }, 403);
    }

    // Verify target employee belongs to this store
    const { data: employee, error: employeeError } = await db
      .from("store_members")
      .select("id, role")
      .eq("store_id", storeId)
      .eq("user_id", employeeId)
      .maybeSingle();

    if (employeeError) throw employeeError;

    if (
      !employee ||
      !["admin", "cashier"].includes(employee.role)
    ) {
      return reply({
        success: false,
        error: "Employee not found",
      }, 404);
    }

    // Update only this store membership
    const { error: updateError } = await db
      .from("store_members")
      .update({ role: newRole })
      .eq("id", employee.id);

    if (updateError) throw updateError;

    return reply({
      success: true,
      employee_user_id: employeeId,
      old_role: employee.role,
      new_role: newRole,
      message: "Employee role updated successfully",
    });

  } catch (error) {
    console.error("update-employee-role error:", error);

    return reply({
      success: false,
      error: "Unable to update employee role",
    }, 500);
  }
});
