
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

  const respond = (data: unknown, status = 200) =>
    new Response(JSON.stringify(data), {
      status,
      headers: { ...corsHeaders, "Content-Type": "application/json","Cache-Control":"no-store" },
    });

  if (req.method !== "POST") {
    return respond({ error: "Method not allowed" }, 405);
  }

  try {
    const accessToken = req.headers
      .get("Authorization")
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

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return respond({ error: "Invalid invoice data", code: "invalid" }, 400);
    }

    const storeId = body.store_id;
    const customerId = body.customer_id;
    const branchId = body.branch_id ?? null;
    const requestId = body.request_id;
    const uuid = (value: unknown) => typeof value === "string" &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
    if (!uuid(requestId)) return respond({ error: "Invalid request ID", code: "invalid" }, 400);
    if (branchId !== null && !uuid(branchId)) return respond({ error: "Invalid branch ID", code: "invalid" }, 400);
    const amount = body.amount;
    const referenceNumber = typeof body.reference_number === "string" ? body.reference_number.trim() : "";

    if (
      !uuid(storeId) ||
      !uuid(customerId) ||
      typeof amount !== "number" ||
      !Number.isFinite(amount) ||
      amount <= 0 ||
      amount > 100000000 ||
      referenceNumber.length < 1 ||
      referenceNumber.length > 100
    ) {
      return respond({ error: "Invalid invoice data" }, 400);
    }

    const { data, error } = await adminClient.rpc(
      "record_branch_sale_once",
      {
        p_store_id: storeId,
        p_customer_id: customerId,
        p_amount: amount,
        p_reference_number: referenceNumber,
        p_actor_id: authData.user.id,
        p_branch_id: branchId,
        p_request_id: requestId,
      }
    );

    if (error) {
      if (error.code === "23505") {
        return respond({
          error: "This invoice number has already been recorded",code:"duplicate",
        }, 409);
      }

      if(error.code==="22023")return respond({error:error.message,code:"invalid"},400);
      if(error.code==="42501")return respond({error:"Access denied",code:"denied"},403);
      if(error.code==="P0002")return respond({error:"Customer unavailable",code:"customer_not_found"},404);
      return respond({
        error: "Could not record transaction",
      }, 400);
    }

    return respond(data);
  } catch (_error) {
    return respond({ error: "Internal server error" }, 500);
  }
});
