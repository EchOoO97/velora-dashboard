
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

    const page = Math.max(1, Number(body.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(body.limit) || 20));
    const from = (page - 1) * limit;
    const to = from + limit - 1;

    // التحقق من عضوية المالك أو المدير وأنها نشطة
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

    const { data: customers, error: customersError, count } =
      await adminClient
        .from("customers")
        .select(
          "id, full_name, phone, email, points_balance, status, created_at",
          { count: "exact" }
        )
        .eq("store_id", storeId)
        .order("created_at", { ascending: false })
        .range(from, to);

    if (customersError) {
      return json({ error: customersError.message }, 400);
    }

    return json({
      success: true,
      customers: customers ?? [],
      pagination: {
        page,
        limit,
        total: count ?? 0,
        total_pages: Math.ceil((count ?? 0) / limit),
      },
    });

  } catch (_error) {
    return json({ error: "Internal server error" }, 500);
  }
});
