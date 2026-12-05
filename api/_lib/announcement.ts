export type AnnouncementMode = "current" | "empty";
export type ListNameMode = "full" | "first";
export type PixKeyType = "CPF" | "CNPJ" | "E-MAIL" | "TELEFONE" | "ALEATÓRIA";

export interface AnnouncementPrizeInput {
  position?: number;
  title?: string | null;
}

export interface AnnouncementCampaignInput {
  prizes?: AnnouncementPrizeInput[] | null;
  ticketPrice?: number | null;
  ticket_price?: number | null;
  totalQuotas?: number | null;
  total_quotas?: number | null;
  pixKey?: string | null;
  pix_key?: string | null;
  pixBeneficiary?: string | null;
  pix_beneficiary?: string | null;
}

export interface AnnouncementOrderLike {
  buyerName?: string | null;
  holderName?: string | null;
  buyer_name?: string | null;
  holder_name?: string | null;
}

export interface AnnouncementQuotaInput {
  number: number;
  status: string;
  order?: AnnouncementOrderLike | null;
  buyerName?: string | null;
  holderName?: string | null;
  buyer_name?: string | null;
  holder_name?: string | null;
}

export interface BuildRaffleAnnouncementOptions {
  mode?: AnnouncementMode;
  nameMode?: ListNameMode;
  brandName?: string | null;
}

const KEYCAP_DIGITS: Record<string, string> = {
  "0": "0\uFE0F\u20E3",
  "1": "1\uFE0F\u20E3",
  "2": "2\uFE0F\u20E3",
  "3": "3\uFE0F\u20E3",
  "4": "4\uFE0F\u20E3",
  "5": "5\uFE0F\u20E3",
  "6": "6\uFE0F\u20E3",
  "7": "7\uFE0F\u20E3",
  "8": "8\uFE0F\u20E3",
  "9": "9\uFE0F\u20E3",
};

export function toEmojiDigits(value: number | string): string {
  const digits = String(value).replace(/\D/g, "");
  return Array.from(digits)
    .map((d) => KEYCAP_DIGITS[d] ?? d)
    .join("");
}

export function detectPixKeyType(rawKey: string | null | undefined): PixKeyType {
  const key = String(rawKey ?? "").trim();
  if (!key) return "ALEATÓRIA";

  if (key.includes("@")) {
    return "E-MAIL";
  }

  // Random EVP / UUID or any alphanumeric key containing letters -> ALEATÓRIA
  if (/[a-zA-Z]/.test(key)) {
    return "ALEATÓRIA";
  }

  const digits = key.replace(/\D/g, "");
  if (!digits) return "ALEATÓRIA";

  if (key.startsWith("+") || key.includes("(") || key.includes(")")) {
    return "TELEFONE";
  }

  if (digits.length === 14) {
    return "CNPJ";
  }

  if (digits.length === 12 || digits.length === 13 || digits.length === 10) {
    return "TELEFONE";
  }

  if (digits.length === 11) {
    // Formatted CPF has dots (e.g. 123.456.789-01)
    if (key.includes(".")) {
      return "CPF";
    }
    // Formatted phone without country code (e.g. 42 99875-4986 or 4299875-4986)
    if (/\s/.test(key) || /-\d{4}$/.test(key)) {
      return "TELEFONE";
    }
    return "CPF";
  }

  return "ALEATÓRIA";
}

export function extractPrimaryBeneficiary(
  rawBeneficiary: string | null | undefined
): string {
  const trimmed = String(rawBeneficiary ?? "").trim();
  if (!trimmed) return "";
  const first = trimmed.split(/[;|]/)[0]?.trim() ?? "";
  return first;
}

export function formatAnnouncementName(
  quota: AnnouncementQuotaInput | undefined,
  nameMode: ListNameMode = "full"
): string {
  if (!quota) return "";
  const holder =
    quota.order?.holderName ??
    quota.order?.holder_name ??
    quota.holderName ??
    quota.holder_name ??
    "";
  const buyer =
    quota.order?.buyerName ??
    quota.order?.buyer_name ??
    quota.buyerName ??
    quota.buyer_name ??
    "";

  const resolved = String(holder).trim() || String(buyer).trim();
  if (!resolved) return "";

  if (nameMode === "first") {
    return resolved.split(/\s+/)[0] || "";
  }
  return resolved;
}

export function buildRaffleAnnouncement(
  campaign: AnnouncementCampaignInput,
  quotas: AnnouncementQuotaInput[],
  options: BuildRaffleAnnouncementOptions = {}
): string {
  const mode: AnnouncementMode = options.mode === "empty" ? "empty" : "current";
  const nameMode: ListNameMode = options.nameMode === "first" ? "first" : "full";
  const brandName =
    options.brandName && options.brandName.trim()
      ? options.brandName.trim()
      : "HOLD PRÊMIOS";

  const totalQuotas = Math.max(
    1,
    Number(campaign.totalQuotas ?? campaign.total_quotas ?? 100) || 100
  );
  const ticketPrice = Number(campaign.ticketPrice ?? campaign.ticket_price ?? 0) || 0;
  const pixKey = String(campaign.pixKey ?? campaign.pix_key ?? "").trim();
  const pixBeneficiary = extractPrimaryBeneficiary(
    campaign.pixBeneficiary ?? campaign.pix_beneficiary
  );
  const pixType = detectPixKeyType(pixKey);

  const sortedPrizes = [...(Array.isArray(campaign.prizes) ? campaign.prizes : [])]
    .filter((p) => p && String(p.title ?? "").trim().length > 0)
    .sort((a, b) => Number(a.position ?? 0) - Number(b.position ?? 0));

  const prizeBlocks = sortedPrizes.map((prize, idx) => {
    const pos = Number(prize.position ?? idx + 1) || idx + 1;
    const title = String(prize.title ?? "").trim().toUpperCase();
    return `🎯 ✅ ${toEmojiDigits(pos)}° PRÊMIO - ${title}`;
  });

  const quotaByNumber = new Map<number, AnnouncementQuotaInput>();
  for (const q of quotas) {
    quotaByNumber.set(Number(q.number), q);
  }

  const numberLines: string[] = [];
  for (let n = 1; n <= totalQuotas; n++) {
    if (mode === "empty") {
      numberLines.push(`${n}. `);
      continue;
    }

    const row = quotaByNumber.get(n);
    if (!row || row.status === "disponivel") {
      numberLines.push(`${n}. `);
      continue;
    }

    const displayName = formatAnnouncementName(row, nameMode);
    if (!displayName) {
      numberLines.push(`${n}. `);
      continue;
    }

    if (row.status === "paga") {
      numberLines.push(`${n}. ${displayName} 💵`);
    } else {
      numberLines.push(`${n}. ${displayName}`);
    }
  }

  const priceFormatted = ticketPrice.toFixed(2).replace(".", ",");
  const totalFormatted = String(totalQuotas).padStart(2, "0");

  const pixLines = [`Chave pix ${pixType}`];
  if (pixKey) {
    pixLines.push(pixKey);
  }
  if (pixBeneficiary) {
    pixLines.push(pixBeneficiary);
  }

  const sections: string[] = [
    `🎲🎯🏆 ${brandName} 🎲🎯🏆`,
    ...prizeBlocks,
    "🔴 ATENÇÃO: PARA EVITAR FRAUDE, ENVIAR PAGAMENTOS SOMENTE PARA A CHAVE PIX INFORMADA NESSA POSTAGEM OU FIXADA NO GRUPO . EM CASO DE DÚVIDA, CHAMAR UM ADM. DO GRUPO NO PV ANTES DE ENVIAR QUALQUER VALOR 🔴",
    `SERÃO  ${toEmojiDigits(totalQuotas)} NUMEROS \ndo 01 ao ${totalFormatted}`,
    `VALOR DO NÚMERO R$${priceFormatted}`,
    pixLines.join("\n"),
    numberLines.join("\n"),
    [
      "🎰 O Sorteio será realizado com live ao vivo através de sorteador online, após a confirmação de todos os pagamentos!",
      "👉Retirada do Prêmio por conta do Ganhador!",
      "           ☘️ Boa sorte a todos !",
    ].join("\n"),
  ];

  return sections.join("\n\n");
}
