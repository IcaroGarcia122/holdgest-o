import React, { useEffect, useState } from "react";
import { Check, Copy, MessageSquareText, X } from "lucide-react";

interface AnnouncementModalProps {
  isOpen: boolean;
  campaignTitle: string;
  text: string;
  onClose: () => void;
}

export const AnnouncementModal: React.FC<AnnouncementModalProps> = ({
  isOpen,
  campaignTitle,
  text,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (isOpen) setCopied(false);
  }, [isOpen, text]);

  if (!isOpen) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // ignore
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-2xl rounded-[24px] bg-[#121216] border border-[#262630] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-6 py-4 border-b border-[#1E1E26] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-full bg-[#FF7900]/15 border border-[#FF7900]/40 text-[#FF7900] flex items-center justify-center shrink-0">
              <MessageSquareText className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-white truncate">
                Texto pronto para postar no grupo
              </h2>
              <p className="text-xs text-zinc-400 truncate">
                {campaignTitle} · Lista vazia pronta para copiar e colar no WhatsApp
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal"
            className="p-2 rounded-full text-zinc-400 hover:text-white hover:bg-[#1B1B22] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto flex-1">
          <textarea
            readOnly
            value={text}
            rows={16}
            className="w-full rounded-2xl bg-[#0B0B0E] border border-[#22222C] p-4 text-xs font-mono leading-relaxed text-zinc-200 focus:outline-none focus:border-[#FF7900] resize-none"
          />
        </div>

        <div className="px-6 py-4 border-t border-[#1E1E26] bg-[#0D0D11] flex flex-wrap items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-full bg-[#18181F] hover:bg-[#23232D] border border-[#262630] text-xs font-medium text-zinc-300 transition-colors"
          >
            Fechar
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-[#FF7900] hover:bg-[#FFB000] text-black text-xs font-semibold transition-colors"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>Texto copiado</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Copiar texto da rifa</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
