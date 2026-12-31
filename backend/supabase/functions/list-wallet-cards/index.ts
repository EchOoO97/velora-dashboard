
import { createClient } from "npm:@supabase/supabase-js@2.121.0";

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
      headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" },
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
    const page = body.page ?? 1;
    const pageSize = body.page_size ?? 50;
    const customerId = body.customer_id;
    const status = body.status;
    const field = body.search_by ?? "name";
    if ((body.search !== undefined && typeof body.search !== "string") ||
        !["name","serial","phone"].includes(field) ||
        (status !== undefined && !["active","disabled"].includes(status))) {
      return respond({error:"راجع بيانات البحث."},400);
    }
    let term = (body.search ?? "").trim();
    if (term.length > 100 || /[%*\\\x00-\x1f]/.test(term)) {
      return respond({error:"اكتب اسم العميل أو رقم الكارت بدون رموز البحث."},400);
    }
    if (term && field !== "name") {
      term = term.replace(/[٠-٩۰-۹]/g, (digit:string) => String(digit.charCodeAt(0) & 15));
    }
    if (term && field === "phone") {
      term = term.replace(/[\s()-]/g,"").replace(/^\+/,"");
      if (!/^\d{4,15}$/.test(term)) return respond({error:"اكتب ٤ أرقام على الأقل من الهاتف."},400);
    }

    if (
      typeof storeId !== "string" ||
      !Number.isSafeInteger(page) ||
      page < 1 ||
      !Number.isSafeInteger(pageSize) ||
      pageSize < 1 ||
      pageSize > 100 ||
      (customerId !== undefined && typeof customerId !== "string")
    ) {
      return respond({ error: "Invalid request parameters" }, 400);
    }

    const { data: membership } = await adminClient
      .from("store_members")
      .select("role")
      .eq("store_id", storeId)
      .eq("user_id", authData.user.id)
      .eq("status", "active")
      .maybeSingle();

    if (!membership || !["owner", "admin"].includes(membership.role)) {
      return respond({ error: "Access denied" }, 403);
    }

    const { data: store } = await adminClient
      .from("stores")
      .select("id, status")
      .eq("id", storeId)
      .maybeSingle();

    if (!store || store.status !== "active") {
      return respond({ error: "Store not found or inactive" }, 404);
    }

    if (customerId) {
      const { data: customer } = await adminClient
        .from("customers")
        .select("id")
        .eq("id", customerId)
        .eq("store_id", storeId)
        .maybeSingle();

      if (!customer) {
        return respond({ error: "Customer not found" }, 404);
      }
    }

    const start = (page - 1) * pageSize;
    const end = start + pageSize - 1;

    let query = adminClient
      .from("wallet_cards")
      .select(
        "id, customer_id, serial_number, wallet_type, status, created_at, customers!inner(full_name)",
        { count: "exact" }
      )
      .eq("store_id", storeId)
      .eq("customers.store_id", storeId)
      .order("created_at", { ascending: false })
      .order("id")
      .range(start, end);

    if (customerId) {
      query = query.eq("customer_id", customerId);
    }

    if (status) query = query.eq("status",status);
    if (term) {
      const column = field === "name" ? "customers.full_name" : field === "phone" ? "customers.phone" : "serial_number";
      query = query.ilike(column,"%"+term.replaceAll("_","\\_")+"%");
    }

    const { data: cards, error, count } = await query;

    if (error) {
      return respond({ error: "Could not retrieve wallet cards" }, 500);
    }

    return respond({
      success: true,
      page,
      page_size: pageSize,
      total: count || 0,
      wallet_cards: cards || [],
    });

  } catch (_error) {
    return respond({ error: "Internal server error" }, 500);
  }
});
