import { createClient } from "npm:@supabase/supabase-js@2.121.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function response(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return response({ error: "Method not allowed" }, 405);

  // Reject invalid input before creating a privileged client or querying member data.
  const maxBytes = 2048;
  if (Number(req.headers.get("content-length") || 0) > maxBytes)
    return response({ error: "Request too large" }, 413);
  if (!req.body) return response({ error: "Invalid JSON" }, 400);
  let body;
  const reader = req.body.getReader();
  try {
    const decoder = new TextDecoder("utf-8", { fatal: true });
    let size = 0, raw = "";
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        try { await reader.cancel(); } catch (_) { /* Response remains a size rejection. */ }
        return response({ error: "Request too large" }, 413);
      }
      raw += decoder.decode(value, { stream: true });
    }
    raw += decoder.decode();
    body = JSON.parse(raw);
  } catch (_) {
    try { await reader.cancel(); } catch (_) { /* Ignore malformed/closed transport cleanup. */ }
    return response({ error: "Invalid JSON" }, 400);
  } finally {
    reader.releaseLock();
  }
  if (!body || typeof body !== "object" || Array.isArray(body) || typeof body.public_token !== "string")
    return response({ error: "Invalid card request" }, 400);
  const token = body.public_token.trim();
  if (!/^[a-f0-9]{32}$/i.test(token))
    return response({ error: "\u0631\u0645\u0632 \u0627\u0644\u0643\u0627\u0631\u062a \u063a\u064a\u0631 \u0635\u062d\u064a\u062d" }, 400);

  try {
    const url = Deno.env.get("SUPABASE_URL");
    const secretKeys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}");
    const secretKey = secretKeys.default;
    if (!url || !secretKey) return response({ error: "Server configuration error" }, 500);
    const supabase = createClient(url, secretKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: card, error } = await supabase.from("wallet_cards")
      .select("serial_number, wallet_type, status, customer_id, store_id")
      .eq("public_token", token.toLowerCase()).eq("wallet_type", "web").eq("status", "active").maybeSingle();
    if (error) throw error;
    if (!card) return response({ error: "\u0627\u0644\u0643\u0627\u0631\u062a \u063a\u064a\u0631 \u0645\u0648\u062c\u0648\u062f \u0623\u0648 \u063a\u064a\u0631 \u0646\u0634\u0637" }, 404);

    const { data: customer, error: customerError } = await supabase.from("customers")
      .select("full_name, points_balance, status").eq("id", card.customer_id)
      .eq("store_id", card.store_id).eq("status", "active").maybeSingle();
    if (customerError) throw customerError;
    if (!customer) return response({ error: "\u0627\u0644\u0639\u0645\u064a\u0644 \u063a\u064a\u0631 \u0645\u0648\u062c\u0648\u062f \u0623\u0648 \u063a\u064a\u0631 \u0646\u0634\u0637" }, 404);

    const { data: store, error: storeError } = await supabase.from("stores")
      .select("name, logo_url").eq("id", card.store_id).eq("status", "active").maybeSingle();
    if (storeError) throw storeError;
    if (!store) return response({ error: "\u0627\u0644\u0645\u062a\u062c\u0631 \u063a\u064a\u0631 \u0645\u062a\u0627\u062d" }, 404);

    const { data: branding, error: brandingError } = await supabase.rpc("get_card_branding", { p_public_token: token.toLowerCase() });
    if (brandingError) console.error("branding unavailable");
    const { data: referral, error: referralError } = await supabase.rpc("get_card_referral", { p_public_token: token.toLowerCase() });
    if (referralError) console.error("referral unavailable");
    const { data: cashback, error: cashbackError } = await supabase.rpc("get_card_cashback", { p_public_token: token.toLowerCase() });
    if (cashbackError) console.error("cashback unavailable");
    const { data: tier, error: tierError } = await supabase.rpc("get_card_tier", { p_public_token: token.toLowerCase() });
    if (tierError) console.error("tier unavailable");
    const { data: stampProgress, error: stampError } = await supabase.rpc("get_card_stamp_progress", { p_public_token: token.toLowerCase() });
    const { data: pointsProgram, error: pointsError } = await supabase.from("loyalty_programs")
      .select("id").eq("store_id", card.store_id).eq("is_active", true).limit(1);
    if (pointsError) console.error("points mode unavailable");
    if (stampError) console.error("stamp progress unavailable");
    return response({
      success: true,
      card: {
        customer_id: card.customer_id, store_id: card.store_id, serial_number: card.serial_number,
        customer_name: customer.full_name, points_balance: customer.points_balance,
        cashback: cashbackError ? null : cashback, referral: referralError ? null : referral,
        tier: tierError ? null : tier, points_enabled: pointsError ? null : (pointsProgram?.length ?? 0) > 0,
        stamps: stampError ? null : stampProgress, branding: brandingError ? null : branding,
        store_name: store.name, store_logo: store.logo_url, wallet_type: card.wallet_type, status: card.status,
      },
    });
  } catch (_) {
    console.error("get-customer-card failed");
    return response({ error: "\u062d\u062f\u062b \u062e\u0637\u0623 \u0623\u062b\u0646\u0627\u0621 \u062a\u062d\u0645\u064a\u0644 \u0627\u0644\u0643\u0627\u0631\u062a" }, 500);
  }
});
