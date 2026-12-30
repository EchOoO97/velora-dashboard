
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
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  if (req.method !== "POST") {
    return respond({ error: "Method not allowed" }, 405);
  }

  try {
    const accessToken = req.headers.get("Authorization")
      ?.replace(/^Bearer\s+/i, "");

    if (!accessToken) return respond({ error: "Unauthorized" }, 401);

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
    const rewardId = body.reward_id;
    const name = body.name === undefined
      ? undefined
      : String(body.name).trim();
    const pointsRequired = body.points_required;
    const isActive = body.is_active;

    if (
      typeof storeId !== "string" ||
      typeof rewardId !== "string" ||
      (name === undefined && pointsRequired === undefined && isActive === undefined) ||
      (isActive !== undefined && typeof isActive !== "boolean") ||
      (name !== undefined && (name.length < 2 || name.length > 120)) ||
      (pointsRequired !== undefined &&
        (!Number.isSafeInteger(pointsRequired) ||
          pointsRequired <= 0 ||
          pointsRequired > 100000000))
    ) {
      return respond({ error: "Invalid reward data" }, 400);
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

    const updates: Record<string, unknown> = {};
    if (name !== undefined) updates.name = name;
    if (isActive !== undefined) updates.is_active = isActive;
    if (pointsRequired !== undefined) {
      updates.points_required = pointsRequired;
    }

    const { data: reward, error } = await adminClient
      .from("rewards")
      .update(updates)
      .eq("id", rewardId)
      .eq("store_id", storeId)
      .select("id, name, points_required, is_active, description")
      .maybeSingle();

    if (error) {
      return respond({ error: "Could not update reward" }, 400);
    }

    if (!reward) {
      return respond({ error: "Reward not found" }, 404);
    }

    return respond({ success: true, reward });
  } catch (_error) {
    return respond({ error: "Internal server error" }, 500);
  }
});
