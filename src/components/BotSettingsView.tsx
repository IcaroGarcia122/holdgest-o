import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  Bot,
  Check,
  DatabaseBackup,
  KeyRound,
  Save,
  ShieldCheck,
  Webhook,
} from "lucide-react";
import {
  BotSettings,
  ConfirmationMode,
  ListNameMode,
  RaffleCampaign,
} from "../types/raffle";

interface BotSettingsViewProps {
  activeCampaign: RaffleCampaign | null;
  botSettings: BotSettings;
  hasLocalBackup: boolean;
  onSaveSettings: (
    patch: Partial<BotSettings> & {
      activeCampaignId?: string;
      pixKey?: string;
      pixBeneficiary?: string;
      reservationMinutes?: number;
      confirmationMode?: ConfirmationMode;
    }
  ) => Promise<{ ok: boolean; error?: string }>;
  onImportLocalData: () => Promise<{ ok: boolean; error?: string }>;
}

export const BotSettingsView: React.FC<BotSettingsViewProps> = ({
  activeCampaign,
  botSettings,
  hasLocalBackup,
  onSaveSettings,
  onImportLocalData,
}) => {
  const [groupName, setGroupName] = useState(botSettings.groupName);
  const [brandName, setBrandName] = useState(
    botSettings.brandName || "HOLD PRÊMIOS"
  );
  const [listNameMode, setListNameMode] = useState<ListNameMode>(
    botSettings.listNameMode === "first" ? "first" : "full"
  );
  const [groupJid, setGroupJid] = useState(botSettings.groupJid || "");
  const [outboundWebhookUrl, setOutboundWebhookUrl] = useState(
    botSettings.outboundWebhookUrl || ""
  );
  const [adminPhonesText, setAdminPhonesText] = useState(
    (botSettings.adminPhones || []).join(", ")
  );
  const [aiMinConfidence, setAiMinConfidence] = useState(
    String(botSettings.aiMinConfidence ?? 0.9)
  );
  const [aiMaxAmount, setAiMaxAmount] = useState(
    String(botSettings.aiMaxAmount ?? 100)
  );
  const [aiMaxPerPhoneDay, setAiMaxPerPhoneDay] = useState(
    String(botSettings.aiMaxPerPhoneDay ?? 5)
  );

  const [pixKey, setPixKey] = useState(activeCampaign?.pixKey || "");
  const [pixBeneficiary, setPixBeneficiary] = useState(
    activeCampaign?.pixBeneficiary || ""
  );
  const [reservationMinutes, setReservationMinutes] = useState(
    String(activeCampaign?.reservationMinutes || 30)
  );
  const [confirmationMode, setConfirmationMode] = useState<ConfirmationMode>(
    activeCampaign?.confirmationMode || "manual"
  );

  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  useEffect(() => {
    setGroupName(botSettings.groupName);
    setBrandName(botSettings.brandName || "HOLD PRÊMIOS");
    setListNameMode(botSettings.listNameMode === "first" ? "first" : "full");
    setGroupJid(botSettings.groupJid || "");
    setOutboundWebhookUrl(botSettings.outboundWebhookUrl || "");
    setAdminPhonesText((botSettings.adminPhones || []).join(", "));
    setAiMinConfidence(String(botSettings.aiMinConfidence ?? 0.9));
    setAiMaxAmount(String(botSettings.aiMaxAmount ?? 100));
    setAiMaxPerPhoneDay(String(botSettings.aiMaxPerPhoneDay ?? 5));
  }, [botSettings]);

  useEffect(() => {
    setPixKey(activeCampaign?.pixKey || "");
    setPixBeneficiary(activeCampaign?.pixBeneficiary || "");
    setReservationMinutes(String(activeCampaign?.reservationMinutes || 30));
    setConfirmationMode(activeCampaign?.confirmationMode || "manual");
  }, [activeCampaign]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);

    const parsedConfidence = Number(aiMinConfidence.replace(",", "."));
    if (!Number.isFinite(parsedConfidence) || parsedConfidence < 0.5 || parsedConfidence > 1) {
      setStatusMsg({
        type: "err",
        text: "A confiança mínima da IA deve estar entre 0.5 e 1.0.",
      });
      return;
    }
    const parsedMaxAmount = Number(aiMaxAmount.replace(",", "."));
    if (!Number.isFinite(parsedMaxAmount) || parsedMaxAmount <= 0) {
      setStatusMsg({
        type: "err",
        text: "O valor máximo por pedido na IA deve ser maior que zero.",
      });
      return;
    }
    const parsedMaxPerDay = Number(aiMaxPerPhoneDay);
    if (!Number.isInteger(parsedMaxPerDay) || parsedMaxPerDay < 1) {
      setStatusMsg({
        type: "err",
        text: "O limite diário por telefone deve ser um número inteiro maior ou igual a 1.",
      });
      return;
    }

    setSaving(true);
    const adminPhones = adminPhonesText
      .split(/[,\n]/)
      .map((p) => p.trim())
      .filter(Boolean);

    const res = await onSaveSettings({
      groupName: groupName.trim(),
      brandName: brandName.trim() || "HOLD PRÊMIOS",
      listNameMode,
      groupJid: groupJid.trim(),
      outboundWebhookUrl: outboundWebhookUrl.trim(),
      adminPhones,
      aiMinConfidence: parsedConfidence,
      aiMaxAmount: parsedMaxAmount,
      aiMaxPerPhoneDay: parsedMaxPerDay,
      ...(activeCampaign
        ? {
            activeCampaignId: activeCampaign.id,
            pixKey: pixKey.trim(),
            pixBeneficiary: pixBeneficiary.trim(),
            reservationMinutes: Math.max(5, Number(reservationMinutes) || 30),
            confirmationMode,
          }
        : {}),
    });
    setSaving(false);

    if (!res.ok) {
      setStatusMsg({
        type: "err",
        text: res.error || "Não foi possível salvar configurações.",
      });
    } else {
      setStatusMsg({
        type: "ok",
        text: "Configurações salvas no Supabase com sucesso.",
      });
    }
  };

  const handleImport = async () => {
    setStatusMsg(null);
    setImporting(true);
    const res = await onImportLocalData();
    setImporting(false);
    if (!res.ok) {
      setStatusMsg({
        type: "err",
        text: res.error || "Falha ao importar dados do navegador.",
      });
    } else {
      setStatusMsg({
        type: "ok",
        text: "Dados antigos do navegador migrados para o Supabase.",
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-semibold tracking-tight text-white">
            Configurações do Bot & Pix
          </h1>
          <p className="text-xs sm:text-sm text-zinc-400 mt-1">
            Chave Pix da rifa ativa, modo de confirmação (Banco, Manual ou IA),
            grupo WhatsApp e webhook de saída para o n8n.
          </p>
        </div>

        {hasLocalBackup && (
          <button
            type="button"
            disabled={importing}
            onClick={handleImport}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#181206] border border-[#FFB000]/50 text-xs font-semibold text-[#FFB000] hover:bg-[#FFB000] hover:text-black transition-colors self-start sm:self-auto"
          >
            <DatabaseBackup className="w-4 h-4" />
            <span>
              {importing ? "Importando..." : "Importar dados do navegador"}
            </span>
          </button>
        )}
      </div>

      {statusMsg && (
        <div
          className={`rounded-xl px-4 py-3 text-xs font-medium border flex items-center gap-2 ${
            statusMsg.type === "ok"
              ? "bg-emerald-500/10 border-emerald-500/35 text-emerald-300"
              : "bg-red-500/10 border-red-500/35 text-red-300"
          }`}
        >
          <Check className="w-4 h-4 shrink-0" />
          <span>{statusMsg.text}</span>
        </div>
      )}

      <form onSubmit={handleSave} className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Pix & Active Raffle Confirmation Rules */}
        <section className="lg:col-span-6 rounded-[22px] bg-[#121216] border border-[#1E1E26] p-6 space-y-4">
          <div className="flex items-center gap-2.5 pb-3 border-b border-[#1E1E26]">
            <KeyRound className="w-4 h-4 text-[#FF7900]" />
            <h2 className="text-base font-semibold text-white">
              Regras Pix da Rifa Ativa
            </h2>
          </div>

          {!activeCampaign ? (
            <p className="text-xs text-zinc-400">
              Nenhuma rifa ativa no momento. Crie ou reative uma rifa para
              configurar chave Pix, prazo de reserva e modo de confirmação.
            </p>
          ) : (
            <div className="space-y-4">
              <div className="rounded-xl bg-[#0D0D11] border border-[#1E1E26] px-3.5 py-2.5 text-xs text-zinc-300">
                Rifa ativa:{" "}
                <strong className="text-white">{activeCampaign.title}</strong>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Chave Pix Oficial
                </label>
                <input
                  type="text"
                  value={pixKey}
                  onChange={(e) => setPixKey(e.target.value)}
                  placeholder="CNPJ, telefone, e-mail ou chave aleatória"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#18181F] border border-[#262630] text-sm font-mono-tabular text-white focus:outline-none focus:border-[#FF7900]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Nome do Favorecido / Recebedor
                </label>
                <input
                  type="text"
                  value={pixBeneficiary}
                  onChange={(e) => setPixBeneficiary(e.target.value)}
                  placeholder="Ex: HOLD PREMIOS LTDA"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#18181F] border border-[#262630] text-sm text-white focus:outline-none focus:border-[#FF7900]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                    Expiração da Reserva (min)
                  </label>
                  <input
                    type="number"
                    min="5"
                    max="1440"
                    value={reservationMinutes}
                    onChange={(e) => setReservationMinutes(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#18181F] border border-[#262630] text-sm font-mono-tabular text-white focus:outline-none focus:border-[#FF7900]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                    Modo de Confirmação
                  </label>
                  <select
                    value={confirmationMode}
                    onChange={(e) =>
                      setConfirmationMode(e.target.value as ConfirmationMode)
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#18181F] border border-[#262630] text-sm text-white focus:outline-none focus:border-[#FF7900]"
                  >
                    <option value="banco">Banco (Pix recebido)</option>
                    <option value="manual">Manual (admin confere)</option>
                    <option value="ia">IA (regras rígidas)</option>
                  </select>
                </div>
              </div>

              {confirmationMode === "ia" && (
                <div className="rounded-xl bg-red-500/10 border border-red-500/45 p-3.5 text-xs text-red-300 flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                  <span>
                    A IA pode ser enganada por comprovante falso bem feito.
                    Confira o resumo diário com o extrato do banco.
                  </span>
                </div>
              )}

              <div className="rounded-xl bg-[#0D0D11] border border-[#1E1E26] p-3 text-[11px] text-zinc-400 flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>
                  Em modo <strong>Banco</strong>, o E2E precisa bater com o
                  webhook do PSP; em <strong>Manual</strong>, todo comprovante
                  fica em análise; em <strong>IA (regras rígidas)</strong>, a
                  confirmação automática só ocorre dentro dos limites abaixo.
                </span>
              </div>
            </div>
          )}

          {/* Strict AI Rules Settings (bot_settings) */}
          <div className="pt-2 border-t border-[#1E1E26] space-y-3">
            <div className="flex items-center gap-2">
              <Bot className="w-4 h-4 text-[#FFB000]" />
              <h3 className="text-sm font-semibold text-white">
                Limites Rígidos do Modo IA
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-zinc-300 mb-1.5">
                  Confiança Mínima (0.5–1.0)
                </label>
                <input
                  type="number"
                  min="0.5"
                  max="1"
                  step="0.01"
                  value={aiMinConfidence}
                  onChange={(e) => setAiMinConfidence(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#18181F] border border-[#262630] text-sm font-mono-tabular text-white focus:outline-none focus:border-[#FF7900]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-zinc-300 mb-1.5">
                  Valor Máx. Auto (R$)
                </label>
                <input
                  type="number"
                  min="1"
                  step="0.01"
                  value={aiMaxAmount}
                  onChange={(e) => setAiMaxAmount(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#18181F] border border-[#262630] text-sm font-mono-tabular text-white focus:outline-none focus:border-[#FF7900]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-zinc-300 mb-1.5">
                  Máx. / Telefone / Dia
                </label>
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={aiMaxPerPhoneDay}
                  onChange={(e) => setAiMaxPerPhoneDay(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#18181F] border border-[#262630] text-sm font-mono-tabular text-white focus:outline-none focus:border-[#FF7900]"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Bot WhatsApp & Outbound Webhook */}
        <section className="lg:col-span-6 rounded-[22px] bg-[#121216] border border-[#1E1E26] p-6 space-y-4">
          <div className="flex items-center gap-2.5 pb-3 border-b border-[#1E1E26]">
            <Webhook className="w-4 h-4 text-[#FFB000]" />
            <h2 className="text-base font-semibold text-white">
              Grupo WhatsApp & Webhook n8n
            </h2>
          </div>

          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Marca no Texto da Rifa (WhatsApp)
                </label>
                <input
                  type="text"
                  value={brandName}
                  onChange={(e) => setBrandName(e.target.value)}
                  placeholder="HOLD PRÊMIOS"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#18181F] border border-[#262630] text-sm text-white focus:outline-none focus:border-[#FF7900]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Nomes na Lista do Grupo
                </label>
                <select
                  value={listNameMode}
                  onChange={(e) =>
                    setListNameMode(e.target.value as ListNameMode)
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#18181F] border border-[#262630] text-sm text-white focus:outline-none focus:border-[#FF7900]"
                >
                  <option value="full">Nome completo (padrão do grupo)</option>
                  <option value="first">Somente primeiro nome</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                Nome do Grupo Oficial
              </label>
              <input
                type="text"
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#18181F] border border-[#262630] text-sm text-white focus:outline-none focus:border-[#FF7900]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                JID do Grupo WhatsApp (opcional)
              </label>
              <input
                type="text"
                value={groupJid}
                onChange={(e) => setGroupJid(e.target.value)}
                placeholder="120363000000000000@g.us"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#18181F] border border-[#262630] text-sm font-mono-tabular text-white focus:outline-none focus:border-[#FF7900]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                Telefones Administradores (separados por vírgula)
              </label>
              <input
                type="text"
                value={adminPhonesText}
                onChange={(e) => setAdminPhonesText(e.target.value)}
                placeholder="5511999999999, 5511988888888"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#18181F] border border-[#262630] text-sm font-mono-tabular text-white focus:outline-none focus:border-[#FF7900]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                URL do Webhook de Saída (n8n)
              </label>
              <input
                type="url"
                value={outboundWebhookUrl}
                onChange={(e) => setOutboundWebhookUrl(e.target.value)}
                placeholder="https://seu-n8n.com/webhook/hold-premios"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#18181F] border border-[#262630] text-sm font-mono-tabular text-white focus:outline-none focus:border-[#FF7900]"
              />
              <p className="text-[11px] text-zinc-500 mt-1">
                Recebe eventos{" "}
                <code className="text-zinc-300">ORDER_CREATED</code>,{" "}
                <code className="text-zinc-300">ORDER_PAID</code>,{" "}
                <code className="text-zinc-300">ORDER_CANCELLED</code> e{" "}
                <code className="text-zinc-300">RIFA_COMPLETA</code> com
                header Bearer.
              </p>
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#FF7900] hover:bg-[#FFB000] text-black text-xs font-semibold transition-colors disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? "Salvando..." : "Salvar Configurações"}</span>
            </button>
          </div>
        </section>
      </form>
    </div>
  );
};
