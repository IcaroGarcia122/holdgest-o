import type { SupabaseClient } from "@supabase/supabase-js";
import type { ApiRequest, ApiResponse } from "../_lib/http.js";
import { getQueryParam, sendJson } from "../_lib/http.js";
import { enforceRateLimit, verifyBotToken } from "../_lib/security.js";
import { getSupabaseAdmin, isSupabaseConfigured } from "../_lib/supabase.js";
import {
  buildRaffleAnnouncement,
  type AnnouncementMode,
  type AnnouncementQuotaInput,
  type ListNameMode,
} from "../_lib/announcement.js";

export async function handleBotListText(
  req: ApiRequest,
  res: ApiResponse,
  supabaseOverride?: SupabaseClient
) {
  if (req.method !== "GET") {
    return sendJson(res, 405, { error: "method_not_allowed" });
  }
  if (!verifyBotToken(req, res)) return;
  if (!enforceRateLimit(req, res, "bot_list_text", undefined, 600, 60)) return;
  if (!supabaseOverride && !isSupabaseConfigured()) {
    return sendJson(res, 503, { error: "supabase_unconfigured" });
  }

  const rawMode = getQueryParam(req, "mode").trim().toLowerCase();
  if (rawMode !== "" && rawMode !== "current" && rawMode !== "empty") {
    return sendJson(res, 422, {
      error: "invalid_mode",
      message: "Parâmetro mode deve ser 'current' ou 'empty'.",
    });
  }
  const mode: AnnouncementMode = rawMode === "empty" ? "empty" : "current";

  const supabase = supabaseOverride ?? getSupabaseAdmin();

  const { data: camp, error: campErr } = await supabase
    .from("campaigns")
    .select("id, prizes, ticket_price, total_quotas, pix_key, pix_beneficiary")
    .eq("status", "ativa")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (campErr) {
    return sendJson(res, 500, { error: "db_error", message: campErr.message });
  }
  if (!camp) {
    return sendJson(res, 404, { error: "no_active_campaign" });
  }

  const [{ data: quotas, error: qErr }, { data: settings, error: sErr }] =
    await Promise.all([
      supabase
        .from("quotas")
        .select("number, status, order_id")
        .eq("campaign_id", camp.id)
        .order("number", { ascending: true }),
      supabase
        .from("bot_settings")
        .select("brand_name, list_name_mode")
        .eq("id", 1)
        .maybeSingle(),
    ]);

  if (qErr || sErr) {
    return sendJson(res, 500, {
      error: "db_error",
      message: (qErr || sErr)?.message,
    });
  }

  const orderIds = Array.from(
    new Set((quotas ?? []).map((q) => q.order_id).filter(Boolean))
  ) as string[];

  const orderMap = new Map<
    string,
    { buyer_name?: string | null; holder_name?: string | null }
  >();
  if (orderIds.length > 0) {
    const { data: orders, error: oErr } = await supabase
      .from("orders")
      .select("id, buyer_name, holder_name")
      .in("id", orderIds);

    if (oErr) {
      return sendJson(res, 500, { error: "db_error", message: oErr.message });
    }
    for (const o of orders ?? []) {
      orderMap.set(String(o.id), {
        buyer_name: o.buyer_name ? String(o.buyer_name) : null,
        holder_name: o.holder_name ? String(o.holder_name) : null,
      });
    }
  }

  const quotaInputs: AnnouncementQuotaInput[] = (quotas ?? []).map((q) => {
    const ord = q.order_id ? orderMap.get(String(q.order_id)) : undefined;
    return {
      number: Number(q.number),
      status: String(q.status),
      order: ord ?? null,
    };
  });

  const total = Math.max(1, Number(camp.total_quotas || 100));
  const paid = (quotas ?? []).filter((q) => q.status === "paga").length;
  const taken = (quotas ?? []).filter(
    (q) => q.status === "paga" || q.status === "reservada"
  ).length;

  const nameMode: ListNameMode =
    settings?.list_name_mode === "first" ? "first" : "full";
  const brandName = settings?.brand_name
    ? String(settings.brand_name)
    : "HOLD PRÊMIOS";

  const text = buildRaffleAnnouncement(camp, quotaInputs, {
    mode,
    nameMode,
    brandName,
  });

  return sendJson(res, 200, {
    text,
    taken,
    paid,
    total,
    mode,
  });
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  return handleBotListText(req, res);
}
