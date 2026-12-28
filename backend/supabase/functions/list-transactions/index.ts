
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

    const body = await req.json();
    const { store_id, status, start_date, end_date } = body;

    if (!store_id) return json({ error: "store_id is required" }, 400);

    const page = Math.max(1, Number(body.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(body.limit) || 20));
    const from = (page - 1) * limit;
    const to = from + limit - 1;

    // المالك أو المدير النشط فقط
    const { data: membership, error: membershipError } =
      await adminClient
        .from("store_members")
        .select("id, stores!inner(status)")
        .eq("store_id", store_id)
        .eq("user_id", authData.user.id)
        .eq("stores.status", "active")
        .eq("status", "active")
        .in("role", ["owner", "admin"])
        .maybeSingle();

    if (membershipError) {
      return json({ error: membershipError.message }, 400);
    }

    if (!membership) return json({ error: "Access denied" }, 403);

    let query = adminClient
      .from("transactions")
      .select(`
        id,
        store_id,
        customer_id,
        amount,
        points_earned,
        reference_number,
        branch_id,
        store_branches:store_branches!transactions_branch_store_fkey(name),
        status,
        created_at,
        customers (
          full_name,
          phone
        )
      `, { count: "exact" })
      .eq("store_id", store_id)
      .order("created_at", { ascending: false });

    if (status) {
      if (!["completed", "pending", "cancelled"].includes(status)) {
        return json({ error: "Invalid transaction status" }, 400);
      }
      query = query.eq("status", status);
    }

    if (start_date) {
      const date = Date.parse(start_date);
      if (Number.isNaN(date)) return json({ error: "Invalid start_date" }, 400);
      query = query.gte("created_at", new Date(date).toISOString());
    }

    if (end_date) {
      const date = Date.parse(end_date);
      if (Number.isNaN(date)) return json({ error: "Invalid end_date" }, 400);
      query = query.lte("created_at", new Date(date).toISOString());
    }

    const { data: transactions, error: transactionsError, count } =
      await query.range(from, to);

    if (transactionsError) {
      return json({ error: transactionsError.message }, 400);
    }

    return json({
      success: true,
      transactions: transactions ?? [],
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
