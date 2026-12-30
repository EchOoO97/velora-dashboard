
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
    const searchTerm = String(body.search || body.query || "").trim();

    if (!storeId || searchTerm.length < 2) {
      return json({
        error: "store_id and a search term of at least 2 characters are required",
      }, 400);
    }

    // المالك أو المدير النشط فقط
    const { data: membership, error: membershipError } =
      await adminClient
        .from("store_members")
        .select("id, role, stores!inner(status)")
        .eq("store_id", storeId)
        .eq("user_id", authData.user.id)
        .eq("stores.status", "active")
        .eq("status", "active")
        .in("role", ["owner", "admin"])
        .maybeSingle();

    if (membershipError) {
      return json({ error: membershipError.message }, 400);
    }

    if (!membership) {
      return json({ error: "Access denied" }, 403);
    }

    // البحث بالاسم أو رقم الهاتف داخل المتجر فقط
    // Allow only literal name/phone characters, excluding PostgREST operators and wildcards.
    if (searchTerm.length > 100 || !/^[\p{L}\p{M}\p{N}\s+\-']+$/u.test(searchTerm)) {
      return json({ error: "Invalid search term" }, 400);
    }
    const safeSearch = searchTerm.replace(/\s+/g, " ").trim();
    const { data: customers, error: searchError } =
      await adminClient
        .from("customers")
        .select(
          "id, full_name, phone, email, points_balance, status, created_at"
        )
        .eq("store_id", storeId)
        .or(
          `full_name.ilike.%${safeSearch}%,phone.ilike.%${safeSearch}%`
        )
        .order("created_at", { ascending: false })
        .limit(50);

    if (searchError) {
      return json({ error: searchError.message }, 400);
    }

    return json({
      success: true,
      customers: customers ?? [],
      count: customers?.length ?? 0,
    });

  } catch (_error) {
    return json({ error: "Internal server error" }, 500);
  }
});
