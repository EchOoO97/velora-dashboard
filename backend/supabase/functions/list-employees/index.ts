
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
    const token = req.headers
      .get("Authorization")
      ?.replace(/^Bearer\s+/i, "");

    if (!token) return json({ error: "Unauthorized" }, 401);

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const secretKeys = Deno.env.get("SUPABASE_SECRET_KEYS");

    if (!supabaseUrl || !secretKeys) {
      return json({ error: "Server configuration error" }, 500);
    }

    const serviceKey = JSON.parse(secretKeys).default;
    if (!serviceKey) {
      return json({ error: "Server configuration error" }, 500);
    }

    const adminClient = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: authData, error: authError } =
      await adminClient.auth.getUser(token);

    if (authError || !authData.user) {
      return json({ error: "Invalid session" }, 401);
    }

    const body = await req.json();
    const storeId = body.store_id;

    if (!storeId) {
      return json({ error: "store_id is required" }, 400);
    }

    // المالك النشط فقط
    const { data: owner, error: ownerError } = await adminClient
      .from("store_members")
      .select("id, stores!inner(status)")
      .eq("store_id", storeId)
      .eq("user_id", authData.user.id)
        .eq("stores.status", "active")
      .eq("role", "owner")
      .eq("status", "active")
      .maybeSingle();

    if (ownerError) return json({ error: ownerError.message }, 400);

    if (!owner) return json({ error: "Access denied" }, 403);

    const { data: employees, error: employeesError } =
      await adminClient
        .from("store_members")
        .select(`
          id,
          user_id,
          role,
          status,
          created_at,
          profiles (
            full_name,
            email
          )
        `)
        .eq("store_id", storeId)
        .in("role", ["admin", "cashier"])
        .order("created_at", { ascending: false });

    if (employeesError) {
      return json({ error: employeesError.message }, 400);
    }

    return json({
      success: true,
      employees: employees ?? [],
    });

  } catch (_error) {
    return json({ error: "Internal server error" }, 500);
  }
});
