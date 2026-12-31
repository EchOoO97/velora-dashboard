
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
    const cardId = body.card_id;

    if (
      typeof storeId !== "string" ||
      typeof cardId !== "string"
    ) {
      return respond({ error: "store_id and card_id are required" }, 400);
    }

    const { data: membership, error: membershipError } =
      await adminClient
        .from("store_members")
        .select("role")
        .eq("store_id", storeId)
        .eq("user_id", authData.user.id)
        .eq("status", "active")
        .maybeSingle();

    if (
      membershipError ||
      !membership ||
      !["owner", "admin"].includes(membership.role)
    ) {
      return respond({ error: "Access denied" }, 403);
    }

    const { data: store, error: storeError } = await adminClient
      .from("stores")
      .select("id, status")
      .eq("id", storeId)
      .maybeSingle();

    if (storeError || !store || store.status !== "active") {
      return respond({ error: "Store not found or inactive" }, 404);
    }

    const { data: card, error: cardError } = await adminClient
      .from("wallet_cards")
      .select(`
        id,
        store_id,
        customer_id,
        serial_number,
        card_version,
        wallet_type,
        status,
        created_at,
        customers (
          id,
          full_name,
          phone,
          points_balance,
          status
        )
      `)
      .eq("id", cardId)
      .eq("store_id", storeId)
      .maybeSingle();

    if (cardError) {
      return respond({ error: "Could not retrieve wallet card" }, 500);
    }

    if (!card) {
      return respond({ error: "Wallet card not found" }, 404);
    }

    // Only a masked hint is needed to disambiguate members during handoff.
    const member = Array.isArray(card.customers) ? card.customers[0] : card.customers;
    if (!member) return respond({ error: "Wallet card not found" }, 404);
    const { phone, ...profile } = member;
    const digits = String(phone ?? "").replace(/[^0-9]/g, "");
    const wallet_card = {
      ...card,
      customers: { ...profile, phone_suffix: digits.length >= 7 ? digits.slice(-4) : null },
    };
    if (member.status !== "active") return respond({success:true,wallet_card});

    const args = {p_store_id:storeId,p_actor_id:authData.user.id,p_customer_id:card.customer_id};
    const [program, credit, level] = await Promise.all([
      adminClient.rpc("get_stamp_state", args),
      adminClient.rpc("get_cashback_state", args),
      adminClient.rpc("get_customer_tier", args),
    ]);
    const results = [program,credit,level];
    if (results.some(r=>r.error?.code==="42501")) return respond({error:"Access denied"},403);
    if (results.some(r=>r.error?.code==="P0002")) return respond({error:"Membership changed"},409);
    // Reward configuration and spend history stay on the server.
    return respond({
      success:true, wallet_card,
      benefits: {
        points_enabled: program.data?.points_enabled ?? null,
        stamps: program.data?.enabled ? {
          balance:program.data.balance, required:program.data.stamps_required,
          reward:program.data.reward_name,
        } : null,
        credit: credit.data?.enabled || Number(credit.data?.balance)>0
          ? {balance:credit.data.balance,currency:credit.data.currency} : null,
        level:level.data?.tier?.level ?? null,
        incomplete:results.some(r=>r.error),
      },
    });

  } catch (_error) {
    return respond({ error: "Internal server error" }, 500);
  }
});
