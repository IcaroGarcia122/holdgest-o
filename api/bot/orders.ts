import type { SupabaseClient } from "@supabase/supabase-js";
import type { ApiRequest, ApiResponse } from "../_lib/http.js";
import {
  getPathParamId,
  getQueryParam,
  readJsonBody,
  sendJson,
} from "../_lib/http.js";
import type { ActionHooks } from "../_lib/raffleEngine.js";
import {
  cleanString,
  enforceRateLimit,
  normalizePhone,
  phonesMatchBrazilian,
  validateQuotasInput,
  verifyBotToken,
} from "../_lib/security.js";
import { getSupabaseAdmin, isSupabaseConfigured } from "../_lib/supabase.js";
import {
  checkAndNotifyRaffleComplete,
  dispatchOutboundEvent,
} from "../_lib/webhook.js";

function validateReleaseNumbers(
  raw: unknown,
  maxQuota: number
): { ok: true; value: number[] | null } | { ok: false; message: string } {
  if (raw === undefined || raw === null) {
    return { ok: true, value: null };
  }
  if (!Array.isArray(raw)) {
    return {
      ok: false,
      message: "O campo numbers deve ser um array de números inteiros.",
    };
  }
  if (raw.length === 0) {
    return { ok: true, value: null };
  }
  if (raw.length > 100) {
    return {
      ok: false,
      message: "Informe no máximo 100 números por solicitação.",
    };
  }

  const seen = new Set<number>();
  const parsed: number[] = [];
  for (const item of raw) {
    if (typeof item === "boolean" || item === null || item === "") {
      return {
        ok: false,
        message: `Todos os números devem ser inteiros entre 1 e ${maxQuota}.`,
      };
    }
    const n = Number(item);
    if (!Number.isInteger(n) || n < 1 || n > maxQuota) {
      return {
        ok: false,
        message: `Todos os números devem ser inteiros entre 1 e ${maxQuota}.`,
      };
    }
    if (seen.has(n)) {
      return {
        ok: false,
        message: "Não informe números duplicados em numbers.",
      };
    }
    seen.add(n);
    parsed.push(n);
  }

  return { ok: true, value: parsed };
}

export async function handleBotOrders(
  req: ApiRequest,
  res: ApiResponse,
  supabaseOverride?: SupabaseClient
): Promise<void> {
  if (!verifyBotToken(req, res)) return;
  if (!supabaseOverride && !isSupabaseConfigured()) {
    sendJson(res, 503, { error: "supabase_unconfigured" });
    return;
  }

  const supabase = supabaseOverride ?? getSupabaseAdmin();

  if (req.method === "GET") {
    const rawPhone = getQueryParam(req, "phone");
    const phone = normalizePhone(rawPhone);
    if (!enforceRateLimit(req, res, "bot_orders_get", phone, 600, 45)) return;
    if (phone.length < 8) {
      sendJson(res, 422, { error: "invalid_phone" });
      return;
    }

    const { data: camp } = await supabase
      .from("campaigns")
      .select("id")
      .eq("status", "ativa")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!camp) {
      sendJson(res, 200, { orders: [] });
      return;
    }

    const { data: orders, error } = await supabase
      .from("orders")
      .select(
        "id, code, buyer_name, buyer_phone, quotas, total_amount, paid_amount, status, expires_at, created_at"
      )
      .eq("campaign_id", camp.id)
      .in("status", ["pendente", "em_analise"])
      .order("created_at", { ascending: false });

    if (error) {
      sendJson(res, 500, { error: "db_error", message: error.message });
      return;
    }

    const matched = (orders ?? []).filter(
      (o) =>
        normalizePhone(o.buyer_phone) === phone ||
        phonesMatchBrazilian(o.buyer_phone, phone)
    );

    sendJson(res, 200, {
      orders: matched.map((o) => ({
        id: o.id,
        code: o.code,
        buyerName: o.buyer_name,
        quotas: o.quotas,
        totalAmount: Number(o.total_amount),
        paidAmount: Number(o.paid_amount || 0),
        status: o.status,
        expiresAt: o.expires_at,
      })),
    });
    return;
  }

  if (req.method === "POST") {
    let body: Record<string, unknown>;
    try {
      body = await readJsonBody(req);
    } catch {
      sendJson(res, 400, { error: "invalid_json" });
      return;
    }

    const phone = cleanString(body.phone, 30);
    const normalizedPhone = normalizePhone(phone);
    if (!enforceRateLimit(req, res, "bot_orders_post", normalizedPhone, 300, 20)) {
      return;
    }

    if (normalizedPhone.length < 8) {
      sendJson(res, 422, { error: "invalid_phone", message: "Telefone inválido." });
      return;
    }

    const buyerName = cleanString(body.buyerName, 120);
    if (!buyerName) {
      sendJson(res, 422, { error: "invalid_buyer_name", message: "Nome obrigatório." });
      return;
    }
    const holderName = cleanString(body.holderName, 120) || null;
    const sourceMessageId = cleanString(body.sourceMessageId, 160) || null;

    let quotas: number[] | null = null;
    let quantity: number | null = null;

    if (body.quotas !== undefined && body.quotas !== null) {
      quotas = validateQuotasInput(body.quotas);
      if (!quotas) {
        sendJson(res, 422, {
          error: "invalid_quotas",
          message: "Informe números inteiros válidos entre 1 e 100 (máximo 20).",
        });
        return;
      }
    } else if (body.quantity !== undefined && body.quantity !== null) {
      const q = Number(body.quantity);
      if (!Number.isInteger(q) || q < 1 || q > 20) {
        sendJson(res, 422, {
          error: "invalid_quantity",
          message: "Quantidade deve ser um inteiro entre 1 e 20.",
        });
        return;
      }
      quantity = q;
    } else {
      sendJson(res, 422, {
        error: "missing_quotas_or_quantity",
        message: "Informe quotas ou quantity.",
      });
      return;
    }

    const { data: camp } = await supabase
      .from("campaigns")
      .select("id")
      .eq("status", "ativa")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!camp) {
      sendJson(res, 404, { error: "no_active_campaign" });
      return;
    }

    const { data: rpcRes, error } = await supabase.rpc("create_order", {
      p_campaign_id: camp.id,
      p_phone: phone,
      p_buyer_name: buyerName,
      p_holder_name: holderName,
      p_quotas: quotas,
      p_quantity: quantity,
      p_source_message_id: sourceMessageId,
    });

    if (error) {
      sendJson(res, 500, { error: "rpc_error", message: error.message });
      return;
    }

    const payload = rpcRes as Record<string, unknown>;
    const statusCode = Number(payload.status) || (payload.ok ? 201 : 400);

    if (!payload.ok) {
      sendJson(res, statusCode, {
        error: payload.error,
        taken: payload.taken,
        suggestions: payload.suggestions,
        message: payload.message,
      });
      return;
    }

    sendJson(res, 201, {
      order: payload.order,
      payment: payload.payment ?? null,
    });
    return;
  }

  sendJson(res, 405, { error: "method_not_allowed" });
}

export async function handleBotOrderRelease(
  req: ApiRequest,
  res: ApiResponse,
  supabaseOverride?: SupabaseClient,
  hooks: ActionHooks = {}
): Promise<void> {
  if (!verifyBotToken(req, res)) return;
  if (req.method !== "POST") {
    sendJson(res, 405, { error: "method_not_allowed" });
    return;
  }
  if (!supabaseOverride && !isSupabaseConfigured()) {
    sendJson(res, 503, { error: "supabase_unconfigured" });
    return;
  }

  const orderId = cleanString(getPathParamId(req, "orders"), 80);
  if (!orderId) {
    sendJson(res, 422, { error: "missing_order_id", message: "ID do pedido obrigatório." });
    return;
  }

  let body: Record<string, unknown>;
  try {
    body = await readJsonBody(req);
  } catch {
    sendJson(res, 400, { error: "invalid_json" });
    return;
  }

  const rawPhone = cleanString(body.phone, 30);
  const phone = normalizePhone(rawPhone);
  if (!enforceRateLimit(req, res, "bot_order_release", phone, 300, 20)) return;
  if (phone.length < 8) {
    sendJson(res, 422, { error: "invalid_phone", message: "Telefone inválido." });
    return;
  }

  const supabase = supabaseOverride ?? getSupabaseAdmin();

  let maxQuota = 100;
  let campaignId: string | null = null;
  const { data: ordMeta } = await supabase
    .from("orders")
    .select("id, campaign_id")
    .eq("id", orderId)
    .maybeSingle();

  if (ordMeta?.campaign_id) {
    campaignId = String(ordMeta.campaign_id);
    const { data: campMeta } = await supabase
      .from("campaigns")
      .select("total_quotas")
      .eq("id", campaignId)
      .maybeSingle();
    if (campMeta?.total_quotas) {
      maxQuota = Math.max(1, Number(campMeta.total_quotas));
    }
  }

  const numbersCheck = validateReleaseNumbers(body.numbers, maxQuota);
  if (!numbersCheck.ok) {
    sendJson(res, 422, {
      error: "invalid_numbers",
      message: numbersCheck.message,
    });
    return;
  }

  const { data: rpcRes, error } = await supabase.rpc("release_quotas", {
    p_order_id: orderId,
    p_phone: rawPhone,
    p_numbers: numbersCheck.value,
  });

  if (error) {
    sendJson(res, 500, { error: "rpc_error", message: error.message });
    return;
  }

  const payload = (rpcRes ?? {}) as Record<string, unknown>;
  if (payload.ok === true) {
    const orderObj = (payload.order ?? {}) as Record<string, unknown>;
    const dispatchFn = hooks.dispatchOutboundEvent ?? dispatchOutboundEvent;
    const completeFn =
      hooks.checkAndNotifyRaffleComplete ?? checkAndNotifyRaffleComplete;

    if (payload.result === "cancelado") {
      await dispatchFn("ORDER_CANCELLED", {
        orderId: orderObj.id ?? orderId,
        orderCode: orderObj.code ?? null,
        campaignId,
        buyerName: orderObj.buyerName ?? null,
        quotas: payload.releasedQuotas ?? orderObj.quotas ?? [],
        refundAmount: Number(payload.refundAmount ?? 0),
      });
    } else if (payload.result === "pago") {
      await dispatchFn("ORDER_PAID", {
        orderId: orderObj.id ?? orderId,
        orderCode: orderObj.code ?? null,
        campaignId,
        buyerName: orderObj.buyerName ?? null,
        quotas: orderObj.quotas ?? [],
        totalAmount: Number(orderObj.totalAmount ?? 0),
        autoConfirmed: Boolean(payload.autoConfirmed),
      });
      if (campaignId) {
        await completeFn(campaignId);
      }
    }

    sendJson(res, 200, payload);
    return;
  }

  const errCode = String(payload.error || "");
  const statusCode =
    errCode === "not_found"
      ? 404
      : errCode === "forbidden"
      ? 403
      : errCode === "invalid_state" || errCode === "numbers_not_in_order"
      ? 409
      : 400;

  sendJson(res, statusCode, payload);
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  const action = getQueryParam(req, "action");
  const urlPath = (req.url || "").split("?")[0];
  if (
    action === "release" ||
    /\/orders\/[^/]+\/release\/?$/.test(urlPath)
  ) {
    return handleBotOrderRelease(req, res);
  }
  return handleBotOrders(req, res);
}

