import React, { useState } from 'react';
import { CheckCircle2, Loader2, Sparkles, Trash2, X } from 'lucide-react';
import {
  DfmaItem,
  EngineeringProject,
  FourMPillar,
  MakeOrBuy,
  PriorityLevel,
  ProcessType,
} from '../types/engineering';

export type AssistSectionType = 'dfma' | 'tasks' | 'guides';
export type GuideAssistCategory =
  | 'fmea'
  | 'pokaYoke'
  | 'toleranceFea'
  | 'safety'
  | 'maintainability'
  | 'cycleTime'
  | 'ctq'
  | 'siteReadiness';

export interface DraftTaskItem {
  code: string;
  subAssemblyName: string;
  title: string;
  description: string;
  fourMPillar: FourMPillar;
  priority: PriorityLevel;
  cadTool: string;
  gdtNote: string;
  picPrimary: string;
  picBackup: string;
  deadlineOffsetDays: number;
  checklist: string[];
  estMaterialIdr: number;
  estMachiningHours: number;
  estProcessType: ProcessType;
  estStandardPartIdr: number;
  estAssemblyHours: number;
  hasAssumption: boolean;
}

const GUIDE_OPTIONS: { value: GuideAssistCategory; label: string }[] = [
  { value: 'fmea', label: 'DFMEA / PFMEA' },
  { value: 'pokaYoke', label: 'Poka-Yoke' },
  { value: 'toleranceFea', label: 'Tolerance Stack-Up & FEA' },
  { value: 'safety', label: 'Safety ISO 12100 / Ergonomi / LOTO' },
  { value: 'maintainability', label: 'Maintainability / Wear Parts' },
  { value: 'cycleTime', label: 'Cycle Time Breakdown' },
  { value: 'ctq', label: 'CTQ & QC Inspection' },
  { value: 'siteReadiness', label: 'Site Readiness & Utility' },
];

const MAKE_OR_BUY_OPTIONS: MakeOrBuy[] = ['Make', 'Buy', 'Hybrid'];
const FOUR_M_OPTIONS: FourMPillar[] = ['Man', 'Machine', 'Method', 'Material'];
const PRIORITY_OPTIONS: PriorityLevel[] = ['Critical', 'High', 'Medium'];
const PROCESS_OPTIONS: ProcessType[] = [
  'CNC Milling',
  'CNC Turning',
  'Wirecut / EDM',
  'Welding & Fab',
  'Surface Grinding',
  'Buy / Standard',
];

interface Props {
  open: boolean;
  onClose: () => void;
  section: AssistSectionType;
  project: EngineeringProject;
  existingSummary: string[];
  nextCodeHint?: string;
  defaultGuideCategory?: GuideAssistCategory;
  onApplyDfma?: (items: DfmaItem[]) => Promise<void>;
  onApplyTasks?: (items: DraftTaskItem[]) => Promise<void>;
  onApplyGuideItems?: (
    category: GuideAssistCategory,
    items: Record<string, unknown>[],
  ) => Promise<void>;
}

export function AiSectionAssistModal({
  open,
  onClose,
  section,
  project,
  existingSummary,
  nextCodeHint,
  defaultGuideCategory = 'fmea',
  onApplyDfma,
  onApplyTasks,
  onApplyGuideItems,
}: Props) {
  const [userInstruction, setUserInstruction] = useState('');
  const [guideCategory, setGuideCategory] =
    useState<GuideAssistCategory>(defaultGuideCategory);
  const [generating, setGenerating] = useState(false);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState('');
  const [draftDfma, setDraftDfma] = useState<DfmaItem[] | null>(null);
  const [draftTasks, setDraftTasks] = useState<DraftTaskItem[] | null>(null);
  const [draftGuides, setDraftGuides] = useState<Record<string, unknown>[] | null>(null);

  if (!open) return null;

  const title =
    section === 'dfma'
      ? 'Bantu Isi DFMA dengan AI'
      : section === 'tasks'
        ? 'Bantu Tambah Sub-Assembly dengan AI'
        : 'Bantu Isi Panduan Rekayasa dengan AI';

  const handleGenerate = async () => {
    setError('');
    setGenerating(true);
    try {
      const resp = await fetch('/api/assist-section', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          section,
          guideCategory,
          nextCodeHint,
          userInstruction: userInstruction.trim(),
          existingSummary,
          projectContext: {
            code: project.code,
            customerName: project.customerName,
            projectTitle: project.projectTitle,
            projectType: project.projectType,
            leadTimeWeeks: project.leadTimeWeeks,
            targetBudgetIdr: project.targetBudgetIdr,
            cadSoftware: project.cadSoftware,
            camSoftware: project.camSoftware,
            executiveSummary: project.executiveSummary,
            rawGembaNotes: project.rawGembaNotes,
          },
        }),
      });
      const rawText = await resp.text();
      let data: { error?: string; items?: unknown[] } = {};
      try {
        data = JSON.parse(rawText);
      } catch {
        throw new Error(`Respons server tidak valid (${resp.status}).`);
      }
      if (!resp.ok || !Array.isArray(data.items)) {
        throw new Error(data.error || 'Gagal menghasilkan usulan AI.');
      }
      if (data.items.length === 0) {
        throw new Error('AI tidak mengembalikan item baru. Coba perjelas instruksi tambahan.');
      }

      if (section === 'dfma') {
        setDraftDfma(data.items as DfmaItem[]);
      } else if (section === 'tasks') {
        setDraftTasks(data.items as DraftTaskItem[]);
      } else {
        setDraftGuides(data.items as Record<string, unknown>[]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghubungi AI.');
    } finally {
      setGenerating(false);
    }
  };

  const activeCount =
    section === 'dfma'
      ? draftDfma?.length || 0
      : section === 'tasks'
        ? draftTasks?.length || 0
        : draftGuides?.length || 0;

  const handleApply = async () => {
    setError('');
    setApplying(true);
    try {
      if (section === 'dfma' && draftDfma && onApplyDfma) {
        await onApplyDfma(draftDfma);
        setDraftDfma(null);
      } else if (section === 'tasks' && draftTasks && onApplyTasks) {
        await onApplyTasks(draftTasks);
        setDraftTasks(null);
      } else if (section === 'guides' && draftGuides && onApplyGuideItems) {
        await onApplyGuideItems(guideCategory, draftGuides);
        setDraftGuides(null);
      }
      setUserInstruction('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menambahkan data ke proyek.');
    } finally {
      setApplying(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F1B2D]/50 p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="w-full max-w-4xl max-h-[92vh] flex flex-col bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-gradient-to-r from-indigo-50 via-violet-50 to-emerald-50 border-b border-slate-200 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-[#0F172A] flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-violet-600" />
              {title}
            </h2>
            <p className="text-[11px] text-slate-600 mt-0.5">
              AI hanya mengusulkan item <strong>baru</strong> (tidak menimpa data yang sudah ada). Semua hasil bisa diedit sebelum ditambahkan.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-white/80 rounded-lg"
            aria-label="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto flex-1 p-5 space-y-4 text-xs">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
            {section === 'guides' && (
              <label className="space-y-1">
                <span className="font-semibold text-slate-700">Modul Panduan</span>
                <select
                  value={guideCategory}
                  onChange={(e) => {
                    setGuideCategory(e.target.value as GuideAssistCategory);
                    setDraftGuides(null);
                  }}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-400"
                >
                  {GUIDE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className={`space-y-1 ${section === 'guides' ? 'md:col-span-2' : 'md:col-span-3'}`}>
              <span className="font-semibold text-slate-700">
                Fokus / Instruksi Tambahan (Opsional)
              </span>
              <input
                type="text"
                value={userInstruction}
                onChange={(e) => setUserInstruction(e.target.value)}
                placeholder={
                  section === 'dfma'
                    ? 'Mis. fokus kurangi biaya machining CNC dan percepat proses assembly...'
                    : section === 'tasks'
                      ? 'Mis. tambahkan unit guarding interlock dan conveyor outfeed...'
                      : 'Mis. tambahkan risiko kebocoran pneumatik & maintenance cepat...'
                }
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-400"
              />
            </label>
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="text-[11px] text-slate-500">
              Proyek: <strong>{project.code}</strong> · {project.projectTitle} ({existingSummary.length} item eksisting dikirim agar tidak duplikat)
            </span>
            <button
              type="button"
              onClick={handleGenerate}
              disabled={generating}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#7C3AED] to-[#2563EB] rounded-xl hover:opacity-95 disabled:opacity-60 shadow-sm whitespace-nowrap"
            >
              {generating ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Menyusun Usulan...
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  {activeCount > 0 ? 'Buat Ulang Usulan' : 'Analisa & Buat Draft AI'}
                </>
              )}
            </button>
          </div>

          {error && (
            <div className="p-3 text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-lg">
              {error}
            </div>
          )}

          {/* Editable Draft Preview: DFMA */}
          {section === 'dfma' && draftDfma && (
            <div className="space-y-3 pt-2 border-t border-slate-200">
              <div className="font-semibold text-slate-700">
                Draft DFMA ({draftDfma.length} item) — silakan edit sebelum ditambahkan:
              </div>
              {draftDfma.map((item, idx) => (
                <div key={idx} className="p-3.5 rounded-xl bg-violet-50/50 border border-violet-200 space-y-2">
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={item.area}
                      onChange={(e) =>
                        setDraftDfma((prev) =>
                          prev ? prev.map((x, i) => (i === idx ? { ...x, area: e.target.value } : x)) : prev,
                        )
                      }
                      className="flex-1 px-2.5 py-1.5 text-xs font-semibold bg-white border border-violet-200 rounded-lg"
                      placeholder="Area / Sub-assembly"
                    />
                    <select
                      value={item.makeOrBuy}
                      onChange={(e) =>
                        setDraftDfma((prev) =>
                          prev
                            ? prev.map((x, i) => (i === idx ? { ...x, makeOrBuy: e.target.value as MakeOrBuy } : x))
                            : prev,
                        )
                      }
                      className="px-2.5 py-1.5 text-xs bg-white border border-violet-200 rounded-lg"
                    >
                      {MAKE_OR_BUY_OPTIONS.map((o) => (
                        <option key={o} value={o}>
                          {o}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() =>
                        setDraftDfma((prev) => (prev ? prev.filter((_, i) => i !== idx) : prev))
                      }
                      className="p-1.5 text-slate-400 hover:text-rose-600"
                      title="Hapus draft"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    <textarea
                      rows={2}
                      value={item.dfmNote}
                      onChange={(e) =>
                        setDraftDfma((prev) =>
                          prev ? prev.map((x, i) => (i === idx ? { ...x, dfmNote: e.target.value } : x)) : prev,
                        )
                      }
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                      placeholder="Catatan DFM"
                    />
                    <textarea
                      rows={2}
                      value={item.dfaNote}
                      onChange={(e) =>
                        setDraftDfma((prev) =>
                          prev ? prev.map((x, i) => (i === idx ? { ...x, dfaNote: e.target.value } : x)) : prev,
                        )
                      }
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                      placeholder="Catatan DFA"
                    />
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={item.dfmaTradeOff}
                      onChange={(e) =>
                        setDraftDfma((prev) =>
                          prev ? prev.map((x, i) => (i === idx ? { ...x, dfmaTradeOff: e.target.value } : x)) : prev,
                        )
                      }
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                      placeholder="Trade-off DFMA"
                    />
                    <input
                      type="text"
                      value={item.estimatedSavingNote}
                      onChange={(e) =>
                        setDraftDfma((prev) =>
                          prev
                            ? prev.map((x, i) => (i === idx ? { ...x, estimatedSavingNote: e.target.value } : x))
                            : prev,
                        )
                      }
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                      placeholder="Estimasi penghematan"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Editable Draft Preview: Tasks */}
          {section === 'tasks' && draftTasks && (
            <div className="space-y-3 pt-2 border-t border-slate-200">
              <div className="font-semibold text-slate-700">
                Draft Sub-Assembly ({draftTasks.length} item) — silakan edit sebelum ditambahkan:
              </div>
              {draftTasks.map((t, idx) => (
                <div key={idx} className="p-3.5 rounded-xl bg-emerald-50/50 border border-emerald-200 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={t.code}
                      onChange={(e) =>
                        setDraftTasks((prev) =>
                          prev ? prev.map((x, i) => (i === idx ? { ...x, code: e.target.value } : x)) : prev,
                        )
                      }
                      className="w-16 px-2 py-1 text-xs font-mono font-bold bg-white border border-emerald-200 rounded-lg"
                    />
                    <input
                      type="text"
                      value={t.subAssemblyName}
                      onChange={(e) =>
                        setDraftTasks((prev) =>
                          prev ? prev.map((x, i) => (i === idx ? { ...x, subAssemblyName: e.target.value } : x)) : prev,
                        )
                      }
                      className="flex-1 min-w-[140px] px-2.5 py-1 text-xs font-semibold bg-white border border-emerald-200 rounded-lg"
                    />
                    <select
                      value={t.fourMPillar}
                      onChange={(e) =>
                        setDraftTasks((prev) =>
                          prev
                            ? prev.map((x, i) => (i === idx ? { ...x, fourMPillar: e.target.value as FourMPillar } : x))
                            : prev,
                        )
                      }
                      className="px-2 py-1 text-xs bg-white border border-emerald-200 rounded-lg"
                    >
                      {FOUR_M_OPTIONS.map((o) => (
                        <option key={o} value={o}>
                          {o}
                        </option>
                      ))}
                    </select>
                    <select
                      value={t.priority}
                      onChange={(e) =>
                        setDraftTasks((prev) =>
                          prev
                            ? prev.map((x, i) => (i === idx ? { ...x, priority: e.target.value as PriorityLevel } : x))
                            : prev,
                        )
                      }
                      className="px-2 py-1 text-xs bg-white border border-emerald-200 rounded-lg"
                    >
                      {PRIORITY_OPTIONS.map((o) => (
                        <option key={o} value={o}>
                          {o}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() =>
                        setDraftTasks((prev) => (prev ? prev.filter((_, i) => i !== idx) : prev))
                      }
                      className="p-1.5 text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <input
                    type="text"
                    value={t.title}
                    onChange={(e) =>
                      setDraftTasks((prev) =>
                        prev ? prev.map((x, i) => (i === idx ? { ...x, title: e.target.value } : x)) : prev,
                      )
                    }
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                    placeholder="Judul tugas"
                  />
                  <textarea
                    rows={2}
                    value={t.description}
                    onChange={(e) =>
                      setDraftTasks((prev) =>
                        prev ? prev.map((x, i) => (i === idx ? { ...x, description: e.target.value } : x)) : prev,
                      )
                    }
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                    placeholder="Deskripsi teknis"
                  />
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    <select
                      value={t.estProcessType}
                      onChange={(e) =>
                        setDraftTasks((prev) =>
                          prev
                            ? prev.map((x, i) => (i === idx ? { ...x, estProcessType: e.target.value as ProcessType } : x))
                            : prev,
                        )
                      }
                      className="px-2 py-1 text-[11px] bg-white border border-slate-200 rounded-lg"
                    >
                      {PROCESS_OPTIONS.map((o) => (
                        <option key={o} value={o}>
                          {o}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={0}
                      step={100000}
                      value={t.estMaterialIdr}
                      onChange={(e) =>
                        setDraftTasks((prev) =>
                          prev ? prev.map((x, i) => (i === idx ? { ...x, estMaterialIdr: Math.max(0, Number(e.target.value) || 0) } : x)) : prev,
                        )
                      }
                      className="px-2 py-1 text-[11px] font-mono bg-white border border-slate-200 rounded-lg"
                      placeholder="Material IDR"
                    />
                    <input
                      type="number"
                      min={0}
                      step={0.5}
                      value={t.estMachiningHours}
                      onChange={(e) =>
                        setDraftTasks((prev) =>
                          prev ? prev.map((x, i) => (i === idx ? { ...x, estMachiningHours: Math.max(0, Number(e.target.value) || 0) } : x)) : prev,
                        )
                      }
                      className="px-2 py-1 text-[11px] font-mono bg-white border border-slate-200 rounded-lg"
                      placeholder="Jam Mesin"
                    />
                    <input
                      type="number"
                      min={0}
                      step={100000}
                      value={t.estStandardPartIdr}
                      onChange={(e) =>
                        setDraftTasks((prev) =>
                          prev ? prev.map((x, i) => (i === idx ? { ...x, estStandardPartIdr: Math.max(0, Number(e.target.value) || 0) } : x)) : prev,
                        )
                      }
                      className="px-2 py-1 text-[11px] font-mono bg-white border border-slate-200 rounded-lg"
                      placeholder="Std Part IDR"
                    />
                    <input
                      type="number"
                      min={0}
                      step={0.5}
                      value={t.estAssemblyHours}
                      onChange={(e) =>
                        setDraftTasks((prev) =>
                          prev ? prev.map((x, i) => (i === idx ? { ...x, estAssemblyHours: Math.max(0, Number(e.target.value) || 0) } : x)) : prev,
                        )
                      }
                      className="px-2 py-1 text-[11px] font-mono bg-white border border-slate-200 rounded-lg"
                      placeholder="Jam Assy"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Editable Draft Preview: Guides (generic key-value editor so all 8 modules stay editable) */}
          {section === 'guides' && draftGuides && (
            <div className="space-y-3 pt-2 border-t border-slate-200">
              <div className="font-semibold text-slate-700">
                Draft Panduan ({draftGuides.length} item) — silakan edit sebelum ditambahkan:
              </div>
              {draftGuides.map((row, idx) => (
                <div key={idx} className="p-3.5 rounded-xl bg-amber-50/40 border border-amber-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-amber-900">Item #{idx + 1}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setDraftGuides((prev) => (prev ? prev.filter((_, i) => i !== idx) : prev))
                      }
                      className="p-1 text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {Object.entries(row).map(([key, val]) => (
                      <label key={key} className="space-y-0.5">
                        <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                          {key}
                        </span>
                        <input
                          type={typeof val === 'number' ? 'number' : 'text'}
                          value={String(val ?? '')}
                          onChange={(e) => {
                            const nextVal =
                              typeof val === 'number' ? Number(e.target.value) || 0 : e.target.value;
                            setDraftGuides((prev) =>
                              prev
                                ? prev.map((r, i) => (i === idx ? { ...r, [key]: nextVal } : r))
                                : prev,
                            );
                          }}
                          className="w-full px-2.5 py-1 text-xs bg-white border border-slate-200 rounded-lg"
                        />
                      </label>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-200/70 rounded-xl"
          >
            Tutup
          </button>
          {activeCount > 0 && (
            <button
              type="button"
              onClick={handleApply}
              disabled={applying}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl disabled:opacity-60"
            >
              {applying ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Menyimpan...
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Tambahkan ke Proyek ({activeCount} item)
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
