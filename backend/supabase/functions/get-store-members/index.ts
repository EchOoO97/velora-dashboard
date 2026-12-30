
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

  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
    if (!token) return json({ error: "Unauthorized" }, 401);

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const secretKeys = Deno.env.get("SUPABASE_SECRET_KEYS");

    if (!supabaseUrl || !secretKeys) {
      return json({ error: "Server configuration error" }, 500);
    }

    const serviceKey = JSON.parse(secretKeys).default;
    if (!serviceKey) return json({ error: "Server configuration error" }, 500);

    const adminClient = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: authData, error: authError } =
      await adminClient.auth.getUser(token);

    if (authError || !authData.user) {
      return json({ error: "Invalid session" }, 401);
    }

    const { store_id } = await req.json();

    if (!store_id) return json({ error: "store_id is required" }, 400);

    const { data: membership, error: membershipError } = await adminClient
      .from("store_members")
      .select("role, status, stores!inner(status)")
      .eq("store_id", store_id)
      .eq("user_id", authData.user.id)
        .eq("stores.status", "active")
      .eq("status", "active")
      .maybeSingle();

    if (membershipError) return json({ error: membershipError.message }, 400);

    if (!membership || !["owner", "admin"].includes(membership.role)) {
      return json({ error: "Access denied" }, 403);
    }

    const { data, error } = await adminClient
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
      .eq("store_id", store_id)
      .order("created_at", { ascending: false });

    if (error) return json({ error: error.message }, 400);

    return json({ employees: data ?? [] });
  } catch (_error) {
    return json({ error: "Internal server error" }, 500);
  }
});
