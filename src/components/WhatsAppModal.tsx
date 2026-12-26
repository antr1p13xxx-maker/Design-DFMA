import { useEffect, useState } from 'react';
import { Check, Copy, Printer, X } from 'lucide-react';
import {
  EngineeringProject,
  SubAssemblyTask,
  WorkshopRates,
} from '../types/engineering';
import { buildWhatsAppSummary, calculateProjectCost } from '../lib/costEngine';

interface Props {
  open: boolean;
  onClose: () => void;
  project: EngineeringProject;
  tasks: SubAssemblyTask[];
  rates: WorkshopRates;
  onPrintWhatsapp: () => void;
}

export function WhatsAppModal({ open, onClose, project, tasks, rates, onPrintWhatsapp }: Props) {
  const [text, setText] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    const cost = calculateProjectCost(tasks, rates, project.targetBudgetIdr, project.costAddons);
    setText(buildWhatsAppSummary(project, tasks, cost));
    setCopied(false);
  }, [open, project, tasks, rates]);

  if (!open) return null;

  const handleCopy = async () => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F1B2D]/45 p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-label="Ekspor Ringkasan WhatsApp"
    >
      <div className="w-full max-w-xl bg-white border border-[#DDE4EE] rounded-xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#DDE4EE]">
          <div>
            <h3 className="text-sm font-semibold text-[#0F1B2D]">
              Ringkasan WhatsApp Siap Kirim
            </h3>
            <p className="text-xs text-[#64748B] mt-0.5">
              Edit ringan jika perlu, lalu salin dan kirim ke grup engineering atau PIC.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#64748B] hover:text-[#0F1B2D] rounded-lg hover:bg-[#F1F5F9]"
            aria-label="Tutup dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5">
          <textarea
            rows={14}
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="w-full px-3.5 py-3 text-xs font-mono leading-relaxed bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg focus:outline-none focus:bg-white focus:border-[#1D4ED8]"
          />
        </div>

        <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-[#DDE4EE] bg-[#FAFBFD]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-[#475569] hover:text-[#0F1B2D]"
          >
            Tutup
          </button>
          <button
            type="button"
            onClick={onPrintWhatsapp}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            Cetak PDF
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-gradient-to-r from-[#16A34A] to-[#059669] rounded-lg hover:opacity-95 whitespace-nowrap"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5" />
                Tersalin ke Clipboard
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                Salin Pesan WhatsApp
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
