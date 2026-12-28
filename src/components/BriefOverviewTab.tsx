import React, { useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Loader2,
  Lock,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  AssumptionItem,
  ConstraintItem,
  EngineeringProject,
  GateReviewItem,
  ImpactArea,
  PriorityLevel,
  ProjectType,
  RedFlagItem,
  FourMPillar,
} from '../types/engineering';

interface Props {
  project: EngineeringProject;
  currentUserName: string;
  canEditMeta: boolean;
  onUpdateProject: (patch: Partial<EngineeringProject>) => Promise<void>;
  onUpdateAssumptions: (items: AssumptionItem[]) => Promise<void>;
  onUpdateGates: (items: GateReviewItem[]) => Promise<void>;
  onUpdateStatus: (status: EngineeringProject['status']) => Promise<void>;
  onPrintBrief: () => void;
}

const PROJECT_STATUSES: EngineeringProject['status'][] = [
  'Draft Brief',
  'Manager Review',
  'Active Execution',
  'Gate Release',
];
const PROJECT_TYPES: ProjectType[] = [
  'SPM',
  'Jig & Fixture',
  'Dies',
  'Precision Machining',
  'Conveyor & Automation',
];
const IMPACT_AREAS: ImpactArea[] = ['Biaya', 'Safety', 'Lead Time', 'Fungsi', 'GD&T'];
const FOUR_M: FourMPillar[] = ['Man', 'Machine', 'Method', 'Material'];
const PRIORITIES: PriorityLevel[] = ['Critical', 'High', 'Medium'];

export function BriefOverviewTab({
  project,
  currentUserName,
  canEditMeta,
  onUpdateProject,
  onUpdateAssumptions,
  onUpdateGates,
  onUpdateStatus,
  onPrintBrief,
}: Props) {
  const [showRawGemba, setShowRawGemba] = useState(false);

  // Project metadata editing
  const [editingMeta, setEditingMeta] = useState(false);
  const [metaDraft, setMetaDraft] = useState({
    code: project.code,
    customerName: project.customerName,
    projectTitle: project.projectTitle,
    projectType: project.projectType,
    leadTimeWeeks: project.leadTimeWeeks,
    targetBudgetIdr: project.targetBudgetIdr,
    cadSoftware: project.cadSoftware,
    camSoftware: project.camSoftware,
    executiveSummary: project.executiveSummary,
  });

  // Constraints CRUD
  const [showAddConstraint, setShowAddConstraint] = useState(false);
  const [newConstraint, setNewConstraint] = useState<ConstraintItem>({
    parameter: '',
    value: '',
    source: 'Data Input',
    criticality: 'Lock',
  });
  const [editingConstraintIdx, setEditingConstraintIdx] = useState<number | null>(null);
  const [constraintDraft, setConstraintDraft] = useState<ConstraintItem | null>(null);

  // Assumptions CRUD
  const [confirmIdx, setConfirmIdx] = useState<number | null>(null);
  const [confirmText, setConfirmText] = useState('');
  const [showAddAssumption, setShowAddAssumption] = useState(false);
  const [newAssumption, setNewAssumption] = useState<AssumptionItem>({
    topic: '',
    detail: '',
    impactArea: 'Fungsi',
    followUpQuestion: '',
  });
  const [editingAssumptionIdx, setEditingAssumptionIdx] = useState<number | null>(null);
  const [assumptionDraft, setAssumptionDraft] = useState<AssumptionItem | null>(null);

  // Red flags CRUD
  const [showAddRedFlag, setShowAddRedFlag] = useState(false);
  const [newRedFlag, setNewRedFlag] = useState<RedFlagItem>({
    fourMPillar: 'Method',
    risk: '',
    mitigation: '',
    severity: 'High',
  });
  const [editingRfIdx, setEditingRfIdx] = useState<number | null>(null);
  const [rfDraft, setRfDraft] = useState<RedFlagItem | null>(null);

  // Gates CRUD
  const [showAddGate, setShowAddGate] = useState(false);
  const [newGate, setNewGate] = useState<GateReviewItem>({
    gateName: '',
    definitionOfDone: '',
    requiredDeliverable: '',
    targetDay: 5,
  });
  const [editingGateIdx, setEditingGateIdx] = useState<number | null>(null);
  const [gateDraft, setGateDraft] = useState<GateReviewItem | null>(null);

  // Raw Notes CRUD
  const [editingRawNotes, setEditingRawNotes] = useState(false);
  const [rawNotesDraft, setRawNotesDraft] = useState(project.rawGembaNotes || '');

  // AI Summary Suggest & Expand
  const [aiSumBusy, setAiSumBusy] = useState<string | null>(null);
  const [aiSumError, setAiSumError] = useState('');
  const [aiSumFocus, setAiSumFocus] = useState('');
  const [aiSumSuggestions, setAiSumSuggestions] = useState<Array<{ label: string; text: string }>>([]);
  const [prevSummaryBackup, setPrevSummaryBackup] = useState<string | null>(null);

  // Automatic full re-evaluation when executiveSummary changes
  const [autoReevalOnSave, setAutoReevalOnSave] = useState(true);
  const [reevaluating, setReevaluating] = useState(false);
  const [reevalNotice, setReevalNotice] = useState('');
  const [reevalError, setReevalError] = useState('');
  const [preReevalSnapshot, setPreReevalSnapshot] = useState<{
    constraints: ConstraintItem[];
    assumptions: AssumptionItem[];
    dfmaItems: EngineeringProject['dfmaItems'];
    redFlags: RedFlagItem[];
    gateReviews: GateReviewItem[];
  } | null>(null);

  const unconfirmedCount = project.assumptions.filter((a) => !a.confirmed).length;
  const approvedGatesCount = project.gateReviews.filter((g) => g.approved).length;

  const openEditMeta = () => {
    setMetaDraft({
      code: project.code,
      customerName: project.customerName,
      projectTitle: project.projectTitle,
      projectType: project.projectType,
      leadTimeWeeks: project.leadTimeWeeks,
      targetBudgetIdr: project.targetBudgetIdr,
      cadSoftware: project.cadSoftware,
      camSoftware: project.camSoftware,
      executiveSummary: project.executiveSummary,
    });
    setAiSumError('');
    setAiSumSuggestions([]);
    setPrevSummaryBackup(null);
    setEditingMeta(true);
  };

  const handleEnhanceSummary = async (
    mode: 'suggest' | 'expand' | 'concise' | 'cost_risk',
    baseSummary?: string,
  ) => {
    setAiSumError('');
    setAiSumBusy(mode);
    try {
      const resp = await fetch('/api/enhance-summary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          currentSummary: (baseSummary ?? metaDraft.executiveSummary ?? '').trim(),
          userFocus: aiSumFocus.trim(),
          projectContext: {
            code: project.code,
            customerName: metaDraft.customerName || project.customerName,
            projectTitle: metaDraft.projectTitle || project.projectTitle,
            projectType: metaDraft.projectType || project.projectType,
            leadTimeWeeks: metaDraft.leadTimeWeeks || project.leadTimeWeeks,
            targetBudgetIdr: metaDraft.targetBudgetIdr || project.targetBudgetIdr,
            cadSoftware: metaDraft.cadSoftware || project.cadSoftware,
            camSoftware: metaDraft.camSoftware || project.camSoftware,
            rawGembaNotes: project.rawGembaNotes || '',
            constraintsSummary: (project.constraints || [])
              .slice(0, 6)
              .map((c) => `${c.parameter}: ${c.value}`)
              .join('; '),
            assumptionsSummary: (project.assumptions || [])
              .filter((a) => !a.confirmed)
              .slice(0, 5)
              .map((a) => a.topic)
              .join('; '),
            redFlagsSummary: (project.redFlags || [])
              .slice(0, 5)
              .map((r) => `[${r.fourMPillar}] ${r.risk}`)
              .join('; '),
          },
        }),
      });
      const rawText = await resp.text();
      let data: { error?: string; suggestions?: Array<{ label: string; text: string }> } = {};
      try {
        data = JSON.parse(rawText);
      } catch {
        throw new Error(`Server gagal merespons (${resp.status}). Coba lagi beberapa saat.`);
      }
      if (!resp.ok || !Array.isArray(data.suggestions) || data.suggestions.length === 0) {
        throw new Error(data.error || 'AI belum menghasilkan saran ringkasan.');
      }
      setAiSumSuggestions(data.suggestions);
    } catch (err) {
      setAiSumError(err instanceof Error ? err.message : 'Gagal menghubungi AI.');
    } finally {
      setAiSumBusy(null);
    }
  };

  const applySummarySuggestion = (text: string) => {
    if (prevSummaryBackup === null) {
      setPrevSummaryBackup(metaDraft.executiveSummary);
    }
    setMetaDraft((prev) => ({ ...prev, executiveSummary: text }));
  };

  const runReevaluateAll = async (overrideMeta?: Partial<typeof metaDraft>) => {
    const activeSummary = (overrideMeta?.executiveSummary ?? project.executiveSummary ?? '').trim();
    if (activeSummary.length < 10) return;

    setReevalError('');
    setReevalNotice('');
    setReevaluating(true);

    // Save snapshot so user can always revert in 1 click
    const snapshot = {
      constraints: project.constraints || [],
      assumptions: project.assumptions || [],
      dfmaItems: project.dfmaItems || [],
      redFlags: project.redFlags || [],
      gateReviews: project.gateReviews || [],
    };
    setPreReevalSnapshot(snapshot);

    try {
      const resp = await fetch('/api/reevaluate-brief', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectContext: {
            code: overrideMeta?.code ?? project.code,
            customerName: overrideMeta?.customerName ?? project.customerName,
            projectTitle: overrideMeta?.projectTitle ?? project.projectTitle,
            projectType: overrideMeta?.projectType ?? project.projectType,
            leadTimeWeeks: overrideMeta?.leadTimeWeeks ?? project.leadTimeWeeks,
            targetBudgetIdr: overrideMeta?.targetBudgetIdr ?? project.targetBudgetIdr,
            cadSoftware: overrideMeta?.cadSoftware ?? project.cadSoftware,
            camSoftware: overrideMeta?.camSoftware ?? project.camSoftware,
            executiveSummary: activeSummary,
            rawGembaNotes: project.rawGembaNotes || '',
          },
        }),
      });
      const rawText = await resp.text();
      let data: {
        error?: string;
        refreshed?: {
          constraints: ConstraintItem[];
          assumptions: AssumptionItem[];
          dfmaItems: EngineeringProject['dfmaItems'];
          redFlags: RedFlagItem[];
          gateReviews: GateReviewItem[];
        };
      } = {};
      try {
        data = JSON.parse(rawText);
      } catch {
        throw new Error(`Evaluasi ulang gagal (${resp.status}). Data sebelumnya tetap aman.`);
      }
      if (!resp.ok || !data.refreshed) {
        throw new Error(data.error || 'Evaluasi ulang AI gagal.');
      }

      // Preserve user-confirmed assumptions, approved gates, and applied DFMA items
      const confirmedAssumptions = snapshot.assumptions.filter((a) => a.confirmed);
      const mergedAssumptions: AssumptionItem[] = [
        ...confirmedAssumptions,
        ...data.refreshed.assumptions
          .filter(
            (a) =>
              !confirmedAssumptions.some(
                (c) => c.topic.toLowerCase().trim() === a.topic.toLowerCase().trim(),
              ),
          )
          .map((a) => ({ ...a, confirmed: false })),
      ].slice(0, 30);

      const mergedGates: GateReviewItem[] = data.refreshed.gateReviews
        .map((g) => {
          const prev = snapshot.gateReviews.find(
            (pg) =>
              pg.approved &&
              pg.gateName.toLowerCase().trim() === g.gateName.toLowerCase().trim(),
          );
          return prev
            ? { ...g, approved: true, approvedBy: prev.approvedBy }
            : { ...g, approved: false };
        })
        .slice(0, 10);

      const mergedDfma = data.refreshed.dfmaItems
        .map((d) => {
          const prev = snapshot.dfmaItems.find(
            (pd) =>
              pd.status === 'Applied' &&
              pd.area.toLowerCase().trim() === d.area.toLowerCase().trim(),
          );
          return { ...d, status: (prev ? 'Applied' : 'Open') as 'Open' | 'Applied' };
        })
        .slice(0, 25);

      await onUpdateProject({
        constraints: data.refreshed.constraints.slice(0, 20),
        assumptions: mergedAssumptions,
        dfmaItems: mergedDfma,
        redFlags: data.refreshed.redFlags.slice(0, 20),
        gateReviews: mergedGates,
      });

      setReevalNotice(
        'Seluruh data brief (Constraint, Asumsi, DFMA, Risiko 4M & Gate Review) otomatis dievaluasi ulang & disinkronkan sesuai Ringkasan Eksekutif terbaru.',
      );
    } catch (err) {
      setReevalError(err instanceof Error ? err.message : 'Gagal mengevaluasi ulang data brief.');
    } finally {
      setReevaluating(false);
    }
  };

  const handleRevertReeval = async () => {
    if (!preReevalSnapshot) return;
    await onUpdateProject(preReevalSnapshot);
    setPreReevalSnapshot(null);
    setReevalNotice('');
  };

  const handleSaveMeta = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!metaDraft.projectTitle.trim() || !metaDraft.customerName.trim()) return;
    const nextSummary = metaDraft.executiveSummary.trim();
    const summaryChanged = nextSummary !== (project.executiveSummary || '').trim();
    const savedMeta = {
      code: metaDraft.code.trim() || project.code,
      customerName: metaDraft.customerName.trim(),
      projectTitle: metaDraft.projectTitle.trim(),
      projectType: metaDraft.projectType,
      leadTimeWeeks: Math.max(0.5, Number(metaDraft.leadTimeWeeks) || 1),
      targetBudgetIdr: Math.max(0, Number(metaDraft.targetBudgetIdr) || 0),
      cadSoftware: metaDraft.cadSoftware.trim() || 'SolidWorks',
      camSoftware: metaDraft.camSoftware.trim() || 'Mastercam',
      executiveSummary: nextSummary,
    };

    await onUpdateProject(savedMeta);
    setEditingMeta(false);

    if (summaryChanged && autoReevalOnSave && nextSummary.length >= 10) {
      void runReevaluateAll(savedMeta);
    }
  };

  const handleToggleAssumption = async (idx: number) => {
    const target = project.assumptions[idx];
    if (!target) return;
    if (!target.confirmed) {
      setConfirmIdx(idx);
      setConfirmText(target.confirmedValue || '');
      return;
    }
    const next = project.assumptions.map((a, i) =>
      i === idx ? { ...a, confirmed: false } : a,
    );
    await onUpdateAssumptions(next);
  };

  const handleSaveConfirmation = async (idx: number) => {
    const next = project.assumptions.map((a, i) =>
      i === idx
        ? {
            ...a,
            confirmed: true,
            confirmedValue: confirmText.trim() || 'Dikonfirmasi tanpa catatan tambahan',
          }
        : a,
    );
    setConfirmIdx(null);
    setConfirmText('');
    await onUpdateAssumptions(next);
  };

  const handleToggleGate = async (idx: number) => {
    const next = project.gateReviews.map((g, i) =>
      i === idx
        ? {
            ...g,
            approved: !g.approved,
            approvedBy: !g.approved ? currentUserName : '',
          }
        : g,
    );
    await onUpdateGates(next);
  };

  return (
    <div className="space-y-6">
      {/* Executive Summary & Lifecycle Status */}
      <section className="bg-white border border-indigo-200/80 rounded-2xl overflow-hidden shadow-sm">
        <div className="bg-gradient-to-r from-[#2563EB] via-[#4F46E5] to-[#7C3AED] px-6 py-4 text-white flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="min-w-0">
            <div className="text-xs font-mono text-indigo-100">
              {project.code} · {project.projectType} · {project.cadSoftware} / {project.camSoftware}
            </div>
            <h2 className="text-xl font-bold tracking-tight mt-0.5 truncate">
              {project.projectTitle}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <select
              value={project.status}
              onChange={(e) =>
                onUpdateStatus(e.target.value as EngineeringProject['status'])
              }
              aria-label="Status Proyek"
              className="px-3 py-1.5 text-xs font-semibold text-[#1E1B4B] bg-white rounded-lg focus:outline-none focus:ring-2 focus:ring-white/60"
            >
              {PROJECT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            {canEditMeta && !editingMeta && (
              <button
                type="button"
                onClick={openEditMeta}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-white/20 hover:bg-white/30 border border-white/30 rounded-lg transition-colors whitespace-nowrap"
              >
                <Pencil className="w-3.5 h-3.5" />
                Edit Info
              </button>
            )}
            <button
              type="button"
              onClick={onPrintBrief}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-white/20 hover:bg-white/30 border border-white/30 rounded-lg transition-colors whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak PDF
            </button>
          </div>
        </div>

        <div className="p-6">
          {editingMeta ? (
            <form onSubmit={handleSaveMeta} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="space-y-1">
                  <span className="text-[#475569] font-medium">Kode Proyek</span>
                  <input
                    value={metaDraft.code}
                    onChange={(e) => setMetaDraft({ ...metaDraft, code: e.target.value })}
                    className="w-full px-3 py-2 font-mono border border-indigo-200 rounded-lg focus:outline-none focus:border-indigo-500"
                  />
                </label>
                <label className="space-y-1 sm:col-span-2">
                  <span className="text-[#475569] font-medium">Judul Proyek</span>
                  <input
                    required
                    value={metaDraft.projectTitle}
                    onChange={(e) => setMetaDraft({ ...metaDraft, projectTitle: e.target.value })}
                    className="w-full px-3 py-2 border border-indigo-200 rounded-lg focus:outline-none focus:border-indigo-500"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#475569] font-medium">Customer</span>
                  <input
                    required
                    value={metaDraft.customerName}
                    onChange={(e) => setMetaDraft({ ...metaDraft, customerName: e.target.value })}
                    className="w-full px-3 py-2 border border-indigo-200 rounded-lg focus:outline-none focus:border-indigo-500"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#475569] font-medium">Jenis Pekerjaan</span>
                  <select
                    value={metaDraft.projectType}
                    onChange={(e) =>
                      setMetaDraft({ ...metaDraft, projectType: e.target.value as ProjectType })
                    }
                    className="w-full px-3 py-2 bg-white border border-indigo-200 rounded-lg"
                  >
                    {PROJECT_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[#475569] font-medium">Lead Time (Minggu)</span>
                  <input
                    type="number"
                    step={0.5}
                    min={0.5}
                    value={metaDraft.leadTimeWeeks}
                    onChange={(e) =>
                      setMetaDraft({ ...metaDraft, leadTimeWeeks: Number(e.target.value) || 1 })
                    }
                    className="w-full px-3 py-2 font-mono border border-indigo-200 rounded-lg"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#475569] font-medium">Target Budget (IDR)</span>
                  <input
                    type="number"
                    min={0}
                    value={metaDraft.targetBudgetIdr}
                    onChange={(e) =>
                      setMetaDraft({ ...metaDraft, targetBudgetIdr: Number(e.target.value) || 0 })
                    }
                    className="w-full px-3 py-2 font-mono border border-indigo-200 rounded-lg"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#475569] font-medium">Software CAD/CAE</span>
                  <input
                    value={metaDraft.cadSoftware}
                    onChange={(e) => setMetaDraft({ ...metaDraft, cadSoftware: e.target.value })}
                    className="w-full px-3 py-2 border border-indigo-200 rounded-lg"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#475569] font-medium">Software CAM</span>
                  <input
                    value={metaDraft.camSoftware}
                    onChange={(e) => setMetaDraft({ ...metaDraft, camSoftware: e.target.value })}
                    className="w-full px-3 py-2 border border-indigo-200 rounded-lg"
                  />
                </label>
                <div className="space-y-2 sm:col-span-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[#475569] font-medium">
                      Ringkasan Eksekutif
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(
                        [
                          { mode: 'suggest', label: 'Sugest AI' },
                          { mode: 'expand', label: 'Kembangkan AI' },
                          { mode: 'concise', label: 'Persingkat' },
                          { mode: 'cost_risk', label: 'Fokus Biaya & Risiko' },
                        ] as const
                      ).map((btn) => (
                        <button
                          key={btn.mode}
                          type="button"
                          disabled={Boolean(aiSumBusy)}
                          onClick={() => handleEnhanceSummary(btn.mode)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-indigo-800 bg-indigo-50 border border-indigo-200 rounded-lg hover:bg-indigo-100 disabled:opacity-60 whitespace-nowrap"
                        >
                          {aiSumBusy === btn.mode ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Sparkles className="w-3 h-3 text-violet-600" />
                          )}
                          {btn.label}
                        </button>
                      ))}
                      {prevSummaryBackup !== null && (
                        <button
                          type="button"
                          onClick={() => {
                            setMetaDraft((prev) => ({ ...prev, executiveSummary: prevSummaryBackup }));
                            setPrevSummaryBackup(null);
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-600 bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200 whitespace-nowrap"
                        >
                          <RotateCcw className="w-3 h-3" />
                          Kembalikan
                        </button>
                      )}
                    </div>
                  </div>

                  <input
                    type="text"
                    value={aiSumFocus}
                    onChange={(e) => setAiSumFocus(e.target.value)}
                    placeholder="Arahan opsional untuk AI (mis. tonjolkan target cycle time 8 detik & ergonomi operator)..."
                    className="w-full px-3 py-1.5 text-[11px] bg-indigo-50/40 border border-indigo-200/80 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-300"
                  />

                  <textarea
                    rows={4}
                    maxLength={2000}
                    value={metaDraft.executiveSummary}
                    onChange={(e) =>
                      setMetaDraft({ ...metaDraft, executiveSummary: e.target.value })
                    }
                    placeholder="Tulis manual atau klik salah satu tombol AI di atas untuk mendapatkan sugest & pengembangan..."
                    className="w-full px-3 py-2 border border-indigo-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-300"
                  />
                  <div className="flex items-center justify-between text-[10px] text-slate-500">
                    <span>Tetap bisa diedit manual kapan saja sebelum disimpan.</span>
                    <span className="font-mono">{metaDraft.executiveSummary.length}/2000</span>
                  </div>

                  {aiSumError && (
                    <div className="p-2.5 text-[11px] text-rose-800 bg-rose-50 border border-rose-200 rounded-lg">
                      {aiSumError}
                    </div>
                  )}

                  {aiSumSuggestions.length > 0 && (
                    <div className="p-3 rounded-xl bg-gradient-to-br from-indigo-50/80 via-violet-50/60 to-sky-50/60 border border-indigo-200 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-indigo-900 flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 text-violet-600" />
                          Pilih Sugest AI (klik Terapkan lalu bebas diedit)
                        </span>
                        <button
                          type="button"
                          onClick={() => setAiSumSuggestions([])}
                          className="text-[10px] font-medium text-slate-500 hover:text-slate-800"
                        >
                          Tutup Saran
                        </button>
                      </div>
                      <div className="grid grid-cols-1 gap-2">
                        {aiSumSuggestions.map((sug, idx) => (
                          <div
                            key={idx}
                            className="p-2.5 rounded-lg bg-white border border-indigo-200/80 space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-bold text-violet-800">
                                {sug.label}
                              </span>
                              <button
                                type="button"
                                onClick={() => applySummarySuggestion(sug.text)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-[10px] font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-md whitespace-nowrap"
                              >
                                <Check className="w-3 h-3" />
                                Terapkan ke Kolom
                              </button>
                            </div>
                            <p className="text-[11px] text-slate-700 leading-relaxed">
                              {sug.text}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {metaDraft.executiveSummary.trim() !== (project.executiveSummary || '').trim() && (
                    <label className="flex items-start gap-2 p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-950 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={autoReevalOnSave}
                        onChange={(e) => setAutoReevalOnSave(e.target.checked)}
                        className="mt-0.5 rounded border-amber-400 text-indigo-600"
                      />
                      <span>
                        <strong>Evaluasi ulang &amp; refresh otomatis</strong> semua data brief (Constraint, Asumsi, DFMA, Risiko 4M &amp; Gate Review) saat disimpan agar selaras dengan Ringkasan Eksekutif baru.{' '}
                        <span className="text-amber-800">Item yang sudah dikonfirmasi/disetujui tetap dipertahankan.</span>
                      </span>
                    </label>
                  )}
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setEditingMeta(false)}
                  className="px-3.5 py-1.5 text-xs text-[#64748B] hover:text-[#0F172A]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-gradient-to-r from-[#2563EB] to-[#7C3AED] rounded-lg"
                >
                  <Check className="w-3.5 h-3.5" />
                  Simpan Perubahan
                </button>
              </div>
            </form>
          ) : (
            <>
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-slate-100">
                <p className="text-sm text-[#334155] leading-relaxed flex-1">
                  {project.executiveSummary}
                </p>
                {canEditMeta && (
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0 self-start">
                    <button
                      type="button"
                      disabled={reevaluating}
                      onClick={() => {
                        openEditMeta();
                        void handleEnhanceSummary('expand', project.executiveSummary);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold text-indigo-800 bg-indigo-50 border border-indigo-200 rounded-lg hover:bg-indigo-100 disabled:opacity-60 whitespace-nowrap"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-violet-600" />
                      Sugest / Kembangkan AI
                    </button>
                    <button
                      type="button"
                      disabled={reevaluating}
                      onClick={() => void runReevaluateAll()}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 disabled:opacity-60 whitespace-nowrap"
                      title="Evaluasi ulang & sinkronkan seluruh data brief dengan Ringkasan Eksekutif saat ini"
                    >
                      {reevaluating ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <RotateCcw className="w-3.5 h-3.5" />
                      )}
                      Evaluasi Ulang
                    </button>
                  </div>
                )}
              </div>

              {reevaluating && (
                <div className="mt-3 p-3 rounded-xl bg-sky-50 border border-sky-200 text-xs text-sky-900 flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-sky-600 shrink-0" />
                  <span>
                    Mengevaluasi ulang Constraint, Asumsi, DFMA, Risiko 4M &amp; Gate Review sesuai Ringkasan Eksekutif terbaru...
                  </span>
                </div>
              )}

              {reevalNotice && !reevaluating && (
                <div className="mt-3 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-950 flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    {reevalNotice}
                  </span>
                  {preReevalSnapshot && (
                    <button
                      type="button"
                      onClick={handleRevertReeval}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Kembalikan Data Sebelumnya
                    </button>
                  )}
                </div>
              )}

              {reevalError && !reevaluating && (
                <div className="mt-3 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
                  {reevalError}
                </div>
              )}

              {/* Colorful KPI Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-5">
                <div className="rounded-xl p-3.5 bg-gradient-to-br from-blue-50 to-indigo-50 border border-blue-200/70">
                  <div className="text-[11px] font-medium text-blue-700">Customer</div>
                  <div className="text-sm font-bold text-[#0F172A] mt-1 truncate">
                    {project.customerName}
                  </div>
                </div>
                <div className="rounded-xl p-3.5 bg-gradient-to-br from-cyan-50 to-sky-50 border border-cyan-200/70">
                  <div className="text-[11px] font-medium text-cyan-700">Target Lead Time</div>
                  <div className="text-sm font-mono font-bold tabular-nums text-[#0F172A] mt-1">
                    {project.leadTimeWeeks} minggu
                  </div>
                </div>
                <div className="rounded-xl p-3.5 bg-gradient-to-br from-amber-50 to-orange-50 border border-amber-200/70">
                  <div className="text-[11px] font-medium text-amber-700">
                    Asumsi Belum Dikonfirmasi
                  </div>
                  <div
                    className={`text-sm font-mono font-bold tabular-nums mt-1 ${
                      unconfirmedCount > 0 ? 'text-amber-700' : 'text-emerald-700'
                    }`}
                  >
                    {unconfirmedCount} / {project.assumptions.length} item
                  </div>
                </div>
                <div className="rounded-xl p-3.5 bg-gradient-to-br from-emerald-50 to-teal-50 border border-emerald-200/70">
                  <div className="text-[11px] font-medium text-emerald-700">
                    Gate Review Selesai
                  </div>
                  <div className="text-sm font-mono font-bold tabular-nums text-emerald-800 mt-1">
                    {approvedGatesCount} / {project.gateReviews.length} gate
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </section>

      {/* Constraint Lock Table (Full CRUD) */}
      <section className="bg-white border border-blue-200/80 rounded-2xl overflow-hidden shadow-sm">
        <div className="px-6 py-4 bg-gradient-to-r from-blue-50 via-indigo-50 to-sky-50 border-b border-blue-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="w-7 h-7 rounded-lg bg-[#2563EB] text-white flex items-center justify-center">
              <Lock className="w-3.5 h-3.5" />
            </span>
            <div>
              <h3 className="text-sm font-bold text-[#0F172A]">
                Constraint Lock (Spesifikasi Terkunci)
              </h3>
              <span className="text-[11px] font-mono text-blue-700">
                {project.constraints.length} batasan
              </span>
            </div>
          </div>
          {canEditMeta && (
            <button
              type="button"
              onClick={() => setShowAddConstraint((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Tambah Batasan
            </button>
          )}
        </div>

        {showAddConstraint && (
          <div className="p-4 bg-blue-50/40 border-b border-blue-100 grid grid-cols-1 md:grid-cols-5 gap-2 text-xs">
            <input
              placeholder="Parameter"
              value={newConstraint.parameter}
              onChange={(e) => setNewConstraint({ ...newConstraint, parameter: e.target.value })}
              className="px-2.5 py-1.5 bg-white border border-blue-200 rounded-lg"
            />
            <input
              placeholder="Nilai / Batasan"
              value={newConstraint.value}
              onChange={(e) => setNewConstraint({ ...newConstraint, value: e.target.value })}
              className="px-2.5 py-1.5 bg-white border border-blue-200 rounded-lg md:col-span-2"
            />
            <select
              value={newConstraint.source}
              onChange={(e) =>
                setNewConstraint({
                  ...newConstraint,
                  source: e.target.value as ConstraintItem['source'],
                })
              }
              className="px-2.5 py-1.5 bg-white border border-blue-200 rounded-lg"
            >
              <option value="Data Input">Data Input</option>
              <option value="ASSUMPTION">ASSUMPTION</option>
            </select>
            <div className="flex items-center gap-2">
              <select
                value={newConstraint.criticality}
                onChange={(e) =>
                  setNewConstraint({
                    ...newConstraint,
                    criticality: e.target.value as ConstraintItem['criticality'],
                  })
                }
                className="flex-1 px-2 py-1.5 bg-white border border-blue-200 rounded-lg"
              >
                <option value="Lock">Lock</option>
                <option value="Flexible">Flexible</option>
              </select>
              <button
                type="button"
                onClick={async () => {
                  if (!newConstraint.parameter.trim() || !newConstraint.value.trim()) return;
                  await onUpdateProject({
                    constraints: [...project.constraints, newConstraint].slice(0, 20),
                  });
                  setNewConstraint({ parameter: '', value: '', source: 'Data Input', criticality: 'Lock' });
                  setShowAddConstraint(false);
                }}
                className="px-3 py-1.5 text-white bg-[#2563EB] rounded-lg font-semibold"
              >
                Simpan
              </button>
            </div>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 text-xs font-semibold text-slate-600 bg-slate-50/70">
                <th className="py-2.5 px-6">Parameter</th>
                <th className="py-2.5 px-4">Nilai / Batasan</th>
                <th className="py-2.5 px-4">Sumber</th>
                <th className="py-2.5 px-4">Status</th>
                {canEditMeta && <th className="py-2.5 px-6 text-right">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {project.constraints.map((c, idx) => {
                const isEditing = editingConstraintIdx === idx && constraintDraft;
                return (
                  <tr key={idx} className="hover:bg-blue-50/30 transition-colors">
                    {isEditing ? (
                      <>
                        <td className="py-2 px-6">
                          <input
                            value={constraintDraft.parameter}
                            onChange={(e) =>
                              setConstraintDraft({ ...constraintDraft, parameter: e.target.value })
                            }
                            className="w-full px-2 py-1 text-xs border border-blue-300 rounded"
                          />
                        </td>
                        <td className="py-2 px-4">
                          <input
                            value={constraintDraft.value}
                            onChange={(e) =>
                              setConstraintDraft({ ...constraintDraft, value: e.target.value })
                            }
                            className="w-full px-2 py-1 text-xs font-mono border border-blue-300 rounded"
                          />
                        </td>
                        <td className="py-2 px-4">
                          <select
                            value={constraintDraft.source === 'Gemba Input' ? 'Data Input' : constraintDraft.source}
                            onChange={(e) =>
                              setConstraintDraft({
                                ...constraintDraft,
                                source: e.target.value as ConstraintItem['source'],
                              })
                            }
                            className="px-2 py-1 text-xs border border-blue-300 rounded bg-white"
                          >
                            <option value="Data Input">Data Input</option>
                            <option value="ASSUMPTION">ASSUMPTION</option>
                          </select>
                        </td>
                        <td className="py-2 px-4">
                          <select
                            value={constraintDraft.criticality}
                            onChange={(e) =>
                              setConstraintDraft({
                                ...constraintDraft,
                                criticality: e.target.value as ConstraintItem['criticality'],
                              })
                            }
                            className="px-2 py-1 text-xs border border-blue-300 rounded bg-white"
                          >
                            <option value="Lock">Lock</option>
                            <option value="Flexible">Flexible</option>
                          </select>
                        </td>
                        <td className="py-2 px-6 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={async () => {
                              const next = project.constraints.map((it, i) =>
                                i === idx ? constraintDraft : it,
                              );
                              await onUpdateProject({ constraints: next });
                              setEditingConstraintIdx(null);
                              setConstraintDraft(null);
                            }}
                            className="p-1.5 text-emerald-600 hover:bg-emerald-50 rounded"
                            aria-label="Simpan batasan"
                          >
                            <Check className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingConstraintIdx(null);
                              setConstraintDraft(null);
                            }}
                            className="p-1.5 text-slate-500 hover:bg-slate-100 rounded"
                            aria-label="Batal edit batasan"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="py-3 px-6 font-medium text-[#0F172A]">{c.parameter}</td>
                        <td className="py-3 px-4 font-mono text-xs text-[#334155]">{c.value}</td>
                        <td className="py-3 px-4 text-xs">
                          {c.source === 'ASSUMPTION' ? (
                            <span className="font-mono font-semibold text-amber-700">
                              [ASSUMPTION]
                            </span>
                          ) : (
                            <span className="text-slate-600">
                              {c.source === 'Gemba Input' ? 'Data Input' : c.source}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-xs font-semibold">
                          <span
                            className={
                              c.criticality === 'Lock' ? 'text-blue-700' : 'text-slate-500'
                            }
                          >
                            {c.criticality === 'Lock' ? 'Wajib Dikunci' : 'Fleksibel'}
                          </span>
                        </td>
                        {canEditMeta && (
                          <td className="py-3 px-6 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingConstraintIdx(idx);
                                setConstraintDraft({ ...c });
                              }}
                              className="p-1.5 text-indigo-500 hover:bg-indigo-50 rounded-lg"
                              aria-label="Edit batasan"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateProject({
                                  constraints: project.constraints.filter((_, i) => i !== idx),
                                })
                              }
                              className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg"
                              aria-label="Hapus batasan"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        )}
                      </>
                    )}
                  </tr>
                );
              })}
              {project.constraints.length === 0 && (
                <tr>
                  <td colSpan={canEditMeta ? 5 : 4} className="py-6 px-6 text-xs text-slate-500 text-center">
                    Belum ada batasan spesifikasi yang tercatat.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Assumptions / Perlu Konfirmasi (Full CRUD) */}
      <section className="bg-white border border-amber-200/80 rounded-2xl overflow-hidden shadow-sm">
        <div className="px-6 py-4 bg-gradient-to-r from-amber-50 via-yellow-50 to-orange-50 border-b border-amber-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="w-7 h-7 rounded-lg bg-[#D97706] text-white flex items-center justify-center">
              <AlertTriangle className="w-3.5 h-3.5" />
            </span>
            <div>
              <h3 className="text-sm font-bold text-[#0F172A]">
                Daftar [ASSUMPTION / PERLU KONFIRMASI]
              </h3>
              <span className="text-[11px] text-amber-800">
                Klik lingkaran untuk konfirmasi, atau edit/hapus item kapan saja
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowAddAssumption((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#D97706] hover:bg-[#B45309] rounded-lg whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Tambah Asumsi
          </button>
        </div>

        {showAddAssumption && (
          <div className="p-4 bg-amber-50/40 border-b border-amber-100 grid grid-cols-1 md:grid-cols-4 gap-2 text-xs">
            <input
              placeholder="Topik asumsi"
              value={newAssumption.topic}
              onChange={(e) => setNewAssumption({ ...newAssumption, topic: e.target.value })}
              className="px-2.5 py-1.5 bg-white border border-amber-200 rounded-lg md:col-span-2"
            />
            <select
              value={newAssumption.impactArea}
              onChange={(e) =>
                setNewAssumption({
                  ...newAssumption,
                  impactArea: e.target.value as ImpactArea,
                })
              }
              className="px-2.5 py-1.5 bg-white border border-amber-200 rounded-lg"
            >
              {IMPACT_AREAS.map((a) => (
                <option key={a} value={a}>
                  Dampak: {a}
                </option>
              ))}
            </select>
            <input
              placeholder="Pertanyaan ke customer"
              value={newAssumption.followUpQuestion}
              onChange={(e) =>
                setNewAssumption({ ...newAssumption, followUpQuestion: e.target.value })
              }
              className="px-2.5 py-1.5 bg-white border border-amber-200 rounded-lg"
            />
            <input
              placeholder="Detail asumsi..."
              value={newAssumption.detail}
              onChange={(e) => setNewAssumption({ ...newAssumption, detail: e.target.value })}
              className="px-2.5 py-1.5 bg-white border border-amber-200 rounded-lg md:col-span-3"
            />
            <button
              type="button"
              onClick={async () => {
                if (!newAssumption.topic.trim()) return;
                await onUpdateAssumptions([
                  ...project.assumptions,
                  { ...newAssumption, confirmed: false, confirmedValue: '' },
                ].slice(0, 30));
                setNewAssumption({ topic: '', detail: '', impactArea: 'Fungsi', followUpQuestion: '' });
                setShowAddAssumption(false);
              }}
              className="px-3 py-1.5 text-white bg-[#D97706] rounded-lg font-semibold"
            >
              Simpan Asumsi
            </button>
          </div>
        )}

        <div className="divide-y divide-slate-100">
          {project.assumptions.map((item, idx) => {
            const isEditing = editingAssumptionIdx === idx && assumptionDraft;
            return (
              <div key={idx} className="px-6 py-4 hover:bg-amber-50/20 transition-colors">
                {isEditing ? (
                  <div className="space-y-2 text-xs">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                      <input
                        value={assumptionDraft.topic}
                        onChange={(e) =>
                          setAssumptionDraft({ ...assumptionDraft, topic: e.target.value })
                        }
                        placeholder="Topik"
                        className="px-2.5 py-1.5 border border-amber-300 rounded-lg md:col-span-2"
                      />
                      <select
                        value={assumptionDraft.impactArea}
                        onChange={(e) =>
                          setAssumptionDraft({
                            ...assumptionDraft,
                            impactArea: e.target.value as ImpactArea,
                          })
                        }
                        className="px-2.5 py-1.5 bg-white border border-amber-300 rounded-lg"
                      >
                        {IMPACT_AREAS.map((a) => (
                          <option key={a} value={a}>
                            {a}
                          </option>
                        ))}
                      </select>
                    </div>
                    <textarea
                      rows={2}
                      value={assumptionDraft.detail}
                      onChange={(e) =>
                        setAssumptionDraft({ ...assumptionDraft, detail: e.target.value })
                      }
                      className="w-full px-2.5 py-1.5 border border-amber-300 rounded-lg"
                    />
                    <input
                      value={assumptionDraft.followUpQuestion}
                      onChange={(e) =>
                        setAssumptionDraft({
                          ...assumptionDraft,
                          followUpQuestion: e.target.value,
                        })
                      }
                      placeholder="Pertanyaan lanjutan"
                      className="w-full px-2.5 py-1.5 border border-amber-300 rounded-lg"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingAssumptionIdx(null);
                          setAssumptionDraft(null);
                        }}
                        className="px-3 py-1 text-slate-500"
                      >
                        Batal
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const next = project.assumptions.map((a, i) =>
                            i === idx ? assumptionDraft : a,
                          );
                          await onUpdateAssumptions(next);
                          setEditingAssumptionIdx(null);
                          setAssumptionDraft(null);
                        }}
                        className="px-3 py-1 text-white bg-emerald-600 rounded-lg font-semibold"
                      >
                        Simpan
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start gap-3">
                    <button
                      type="button"
                      onClick={() => handleToggleAssumption(idx)}
                      className="mt-0.5 shrink-0"
                      aria-label={item.confirmed ? 'Batalkan konfirmasi' : 'Konfirmasi asumsi'}
                    >
                      {item.confirmed ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      ) : (
                        <Circle className="w-4 h-4 text-amber-600" />
                      )}
                    </button>
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`text-sm font-semibold ${
                              item.confirmed ? 'text-slate-500 line-through' : 'text-[#0F172A]'
                            }`}
                          >
                            {item.topic}
                          </span>
                          <span className="text-xs text-slate-400">·</span>
                          <span className="text-xs font-medium text-amber-700">
                            Dampak: {item.impactArea}
                          </span>
                          {item.confirmed && (
                            <span className="text-xs font-semibold text-emerald-700">
                              · Terkonfirmasi
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingAssumptionIdx(idx);
                              setAssumptionDraft({ ...item });
                            }}
                            className="p-1 text-indigo-500 hover:bg-indigo-50 rounded"
                            aria-label="Edit asumsi"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateAssumptions(
                                project.assumptions.filter((_, i) => i !== idx),
                              )
                            }
                            className="p-1 text-rose-500 hover:bg-rose-50 rounded"
                            aria-label="Hapus asumsi"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <p className="text-xs text-slate-600 mt-1 leading-relaxed">{item.detail}</p>
                      <p className="text-xs text-indigo-600 mt-1">
                        Pertanyaan ke customer: {item.followUpQuestion}
                      </p>
                      {item.confirmed && item.confirmedValue && confirmIdx !== idx && (
                        <p className="text-xs font-mono text-emerald-700 mt-1.5">
                          Nilai final: {item.confirmedValue}
                        </p>
                      )}

                      {confirmIdx === idx && (
                        <div className="mt-3 flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            value={confirmText}
                            onChange={(e) => setConfirmText(e.target.value)}
                            placeholder="Catat hasil konfirmasi final dari customer..."
                            className="flex-1 px-3 py-1.5 text-xs bg-white border border-amber-300 rounded-lg focus:outline-none focus:border-emerald-500"
                          />
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleSaveConfirmation(idx)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 whitespace-nowrap"
                            >
                              <Check className="w-3.5 h-3.5" />
                              Simpan
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmIdx(null)}
                              className="px-3 py-1.5 text-xs text-slate-500"
                            >
                              Batal
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
          {project.assumptions.length === 0 && (
            <div className="py-6 px-6 text-xs text-slate-500 text-center">
              Tidak ada item asumsi yang tercatat.
            </div>
          )}
        </div>
      </section>

      {/* 4M Red Flags + Gate Reviews (Full CRUD) */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-stretch">
        <section className="bg-white border border-rose-200/80 rounded-2xl overflow-hidden flex flex-col shadow-sm">
          <div className="px-6 py-4 bg-gradient-to-r from-rose-50 via-pink-50 to-red-50 border-b border-rose-100 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-[#E11D48] text-white flex items-center justify-center">
                <ShieldAlert className="w-3.5 h-3.5" />
              </span>
              <h3 className="text-sm font-bold text-[#0F172A]">
                Pemetaan Risiko 4M &amp; Red Flags
              </h3>
            </div>
            {canEditMeta && (
              <button
                type="button"
                onClick={() => setShowAddRedFlag((v) => !v)}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-[#E11D48] hover:bg-[#BE123C] rounded-lg"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah
              </button>
            )}
          </div>

          {showAddRedFlag && (
            <div className="p-4 bg-rose-50/40 border-b border-rose-100 space-y-2 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={newRedFlag.fourMPillar}
                  onChange={(e) =>
                    setNewRedFlag({ ...newRedFlag, fourMPillar: e.target.value as FourMPillar })
                  }
                  className="px-2 py-1.5 bg-white border border-rose-200 rounded-lg"
                >
                  {FOUR_M.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
                <select
                  value={newRedFlag.severity}
                  onChange={(e) =>
                    setNewRedFlag({ ...newRedFlag, severity: e.target.value as PriorityLevel })
                  }
                  className="px-2 py-1.5 bg-white border border-rose-200 rounded-lg"
                >
                  {PRIORITIES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
              <input
                placeholder="Risiko teknis..."
                value={newRedFlag.risk}
                onChange={(e) => setNewRedFlag({ ...newRedFlag, risk: e.target.value })}
                className="w-full px-2.5 py-1.5 bg-white border border-rose-200 rounded-lg"
              />
              <div className="flex gap-2">
                <input
                  placeholder="Mitigasi..."
                  value={newRedFlag.mitigation}
                  onChange={(e) => setNewRedFlag({ ...newRedFlag, mitigation: e.target.value })}
                  className="flex-1 px-2.5 py-1.5 bg-white border border-rose-200 rounded-lg"
                />
                <button
                  type="button"
                  onClick={async () => {
                    if (!newRedFlag.risk.trim()) return;
                    await onUpdateProject({
                      redFlags: [...project.redFlags, newRedFlag].slice(0, 20),
                    });
                    setNewRedFlag({ fourMPillar: 'Method', risk: '', mitigation: '', severity: 'High' });
                    setShowAddRedFlag(false);
                  }}
                  className="px-3 py-1.5 text-white bg-[#E11D48] rounded-lg font-semibold"
                >
                  Simpan
                </button>
              </div>
            </div>
          )}

          <div className="divide-y divide-slate-100 flex-1">
            {project.redFlags.map((rf, idx) => {
              const isEditing = editingRfIdx === idx && rfDraft;
              return (
                <div key={idx} className="px-6 py-3.5 hover:bg-rose-50/20">
                  {isEditing ? (
                    <div className="space-y-2 text-xs">
                      <div className="grid grid-cols-2 gap-2">
                        <select
                          value={rfDraft.fourMPillar}
                          onChange={(e) =>
                            setRfDraft({ ...rfDraft, fourMPillar: e.target.value as FourMPillar })
                          }
                          className="px-2 py-1 bg-white border border-rose-300 rounded"
                        >
                          {FOUR_M.map((p) => (
                            <option key={p} value={p}>
                              {p}
                            </option>
                          ))}
                        </select>
                        <select
                          value={rfDraft.severity}
                          onChange={(e) =>
                            setRfDraft({ ...rfDraft, severity: e.target.value as PriorityLevel })
                          }
                          className="px-2 py-1 bg-white border border-rose-300 rounded"
                        >
                          {PRIORITIES.map((p) => (
                            <option key={p} value={p}>
                              {p}
                            </option>
                          ))}
                        </select>
                      </div>
                      <input
                        value={rfDraft.risk}
                        onChange={(e) => setRfDraft({ ...rfDraft, risk: e.target.value })}
                        className="w-full px-2 py-1 border border-rose-300 rounded"
                      />
                      <input
                        value={rfDraft.mitigation}
                        onChange={(e) => setRfDraft({ ...rfDraft, mitigation: e.target.value })}
                        className="w-full px-2 py-1 border border-rose-300 rounded"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingRfIdx(null);
                            setRfDraft(null);
                          }}
                          className="text-slate-500"
                        >
                          Batal
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const next = project.redFlags.map((it, i) =>
                              i === idx ? rfDraft : it,
                            );
                            await onUpdateProject({ redFlags: next });
                            setEditingRfIdx(null);
                            setRfDraft(null);
                          }}
                          className="px-2.5 py-1 text-white bg-emerald-600 rounded font-semibold"
                        >
                          Simpan
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center justify-between gap-2 text-xs mb-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-indigo-700">
                            {rf.fourMPillar}
                          </span>
                          <span className="text-slate-300">·</span>
                          <span
                            className={
                              rf.severity === 'Critical'
                                ? 'font-bold text-rose-600'
                                : rf.severity === 'High'
                                  ? 'font-semibold text-amber-600'
                                  : 'text-slate-600'
                            }
                          >
                            {rf.severity}
                          </span>
                        </div>
                        {canEditMeta && (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingRfIdx(idx);
                                setRfDraft({ ...rf });
                              }}
                              className="p-1 text-indigo-500 hover:bg-indigo-50 rounded"
                              aria-label="Edit red flag"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateProject({
                                  redFlags: project.redFlags.filter((_, i) => i !== idx),
                                })
                              }
                              className="p-1 text-rose-500 hover:bg-rose-50 rounded"
                              aria-label="Hapus red flag"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                      <p className="text-sm text-[#0F172A] font-medium">{rf.risk}</p>
                      <p className="text-xs text-slate-600 mt-1">Mitigasi: {rf.mitigation}</p>
                    </>
                  )}
                </div>
              );
            })}
            {project.redFlags.length === 0 && (
              <div className="py-6 text-center text-xs text-slate-500">
                Belum ada risiko 4M tercatat.
              </div>
            )}
          </div>
        </section>

        <section className="bg-white border border-emerald-200/80 rounded-2xl overflow-hidden flex flex-col shadow-sm">
          <div className="px-6 py-4 bg-gradient-to-r from-emerald-50 via-teal-50 to-cyan-50 border-b border-emerald-100 flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#0F172A]">
              Gate Review &amp; Definition of Done
            </h3>
            <button
              type="button"
              onClick={() => setShowAddGate((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-[#059669] hover:bg-[#047857] rounded-lg"
            >
              <Plus className="w-3.5 h-3.5" />
              Tambah
            </button>
          </div>

          {showAddGate && (
            <div className="p-4 bg-emerald-50/40 border-b border-emerald-100 space-y-2 text-xs">
              <div className="grid grid-cols-3 gap-2">
                <input
                  placeholder="Nama Gate (mis. Gate 5: Trial)"
                  value={newGate.gateName}
                  onChange={(e) => setNewGate({ ...newGate, gateName: e.target.value })}
                  className="col-span-2 px-2.5 py-1.5 bg-white border border-emerald-200 rounded-lg"
                />
                <input
                  type="number"
                  min={1}
                  placeholder="Hari ke-"
                  value={newGate.targetDay}
                  onChange={(e) =>
                    setNewGate({ ...newGate, targetDay: Math.max(1, Number(e.target.value) || 1) })
                  }
                  className="px-2.5 py-1.5 font-mono bg-white border border-emerald-200 rounded-lg"
                />
              </div>
              <input
                placeholder="Deliverable wajib..."
                value={newGate.requiredDeliverable}
                onChange={(e) =>
                  setNewGate({ ...newGate, requiredDeliverable: e.target.value })
                }
                className="w-full px-2.5 py-1.5 bg-white border border-emerald-200 rounded-lg"
              />
              <div className="flex gap-2">
                <input
                  placeholder="Definition of Done..."
                  value={newGate.definitionOfDone}
                  onChange={(e) =>
                    setNewGate({ ...newGate, definitionOfDone: e.target.value })
                  }
                  className="flex-1 px-2.5 py-1.5 bg-white border border-emerald-200 rounded-lg"
                />
                <button
                  type="button"
                  onClick={async () => {
                    if (!newGate.gateName.trim()) return;
                    await onUpdateGates([
                      ...project.gateReviews,
                      { ...newGate, approved: false, approvedBy: '' },
                    ].slice(0, 10));
                    setNewGate({ gateName: '', definitionOfDone: '', requiredDeliverable: '', targetDay: 5 });
                    setShowAddGate(false);
                  }}
                  className="px-3 py-1.5 text-white bg-[#059669] rounded-lg font-semibold"
                >
                  Simpan
                </button>
              </div>
            </div>
          )}

          <div className="divide-y divide-slate-100 flex-1">
            {project.gateReviews.map((gate, idx) => {
              const isEditing = editingGateIdx === idx && gateDraft;
              return (
                <div key={idx} className="px-6 py-3.5 hover:bg-emerald-50/20">
                  {isEditing ? (
                    <div className="space-y-2 text-xs">
                      <div className="grid grid-cols-3 gap-2">
                        <input
                          value={gateDraft.gateName}
                          onChange={(e) =>
                            setGateDraft({ ...gateDraft, gateName: e.target.value })
                          }
                          className="col-span-2 px-2 py-1 border border-emerald-300 rounded"
                        />
                        <input
                          type="number"
                          min={1}
                          value={gateDraft.targetDay}
                          onChange={(e) =>
                            setGateDraft({
                              ...gateDraft,
                              targetDay: Math.max(1, Number(e.target.value) || 1),
                            })
                          }
                          className="px-2 py-1 font-mono border border-emerald-300 rounded"
                        />
                      </div>
                      <input
                        value={gateDraft.requiredDeliverable}
                        onChange={(e) =>
                          setGateDraft({ ...gateDraft, requiredDeliverable: e.target.value })
                        }
                        placeholder="Deliverable"
                        className="w-full px-2 py-1 border border-emerald-300 rounded"
                      />
                      <input
                        value={gateDraft.definitionOfDone}
                        onChange={(e) =>
                          setGateDraft({ ...gateDraft, definitionOfDone: e.target.value })
                        }
                        placeholder="DoD"
                        className="w-full px-2 py-1 border border-emerald-300 rounded"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingGateIdx(null);
                            setGateDraft(null);
                          }}
                          className="text-slate-500"
                        >
                          Batal
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const next = project.gateReviews.map((it, i) =>
                              i === idx ? gateDraft : it,
                            );
                            await onUpdateGates(next);
                            setEditingGateIdx(null);
                            setGateDraft(null);
                          }}
                          className="px-2.5 py-1 text-white bg-emerald-600 rounded font-semibold"
                        >
                          Simpan
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-start gap-3">
                      <button
                        type="button"
                        onClick={() => handleToggleGate(idx)}
                        className="mt-0.5 shrink-0"
                        aria-label={gate.approved ? 'Batalkan persetujuan gate' : 'Setujui gate'}
                      >
                        {gate.approved ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        ) : (
                          <Circle className="w-4 h-4 text-slate-400 hover:text-emerald-600" />
                        )}
                      </button>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`text-sm font-semibold ${
                              gate.approved ? 'text-emerald-700' : 'text-[#0F172A]'
                            }`}
                          >
                            {gate.gateName}
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="text-xs font-mono tabular-nums text-teal-700 whitespace-nowrap">
                              H-{gate.targetDay}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingGateIdx(idx);
                                setGateDraft({ ...gate });
                              }}
                              className="p-1 text-indigo-500 hover:bg-indigo-50 rounded"
                              aria-label="Edit gate"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateGates(
                                  project.gateReviews.filter((_, i) => i !== idx),
                                )
                              }
                              className="p-1 text-rose-500 hover:bg-rose-50 rounded"
                              aria-label="Hapus gate"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                        <p className="text-xs text-slate-600 mt-1">
                          Output wajib: {gate.requiredDeliverable}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          DoD: {gate.definitionOfDone}
                        </p>
                        {gate.approved && gate.approvedBy && (
                          <p className="text-xs font-mono text-emerald-700 mt-1">
                            Disetujui oleh: {gate.approvedBy}
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
            {project.gateReviews.length === 0 && (
              <div className="py-6 text-center text-xs text-slate-500">
                Belum ada tahapan gate review.
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Collapsible Raw Data Reference (Editable & Clearable) */}
      <section className="bg-white border border-violet-200/80 rounded-2xl overflow-hidden shadow-sm">
        <button
          type="button"
          onClick={() => setShowRawGemba((v) => !v)}
          className="w-full px-6 py-3.5 bg-gradient-to-r from-violet-50 to-fuchsia-50 flex items-center justify-between text-left hover:from-violet-100/70 transition-colors"
        >
          <span className="text-xs font-bold text-violet-900">
            Arsip Catatan Mentah Data Customer
          </span>
          {showRawGemba ? (
            <ChevronUp className="w-4 h-4 text-violet-600" />
          ) : (
            <ChevronDown className="w-4 h-4 text-violet-600" />
          )}
        </button>
        {showRawGemba && (
          <div className="px-6 py-4 border-t border-violet-100 bg-violet-50/20 space-y-3">
            {editingRawNotes ? (
              <>
                <textarea
                  rows={6}
                  value={rawNotesDraft}
                  onChange={(e) => setRawNotesDraft(e.target.value)}
                  className="w-full p-3 text-xs font-mono bg-white border border-violet-300 rounded-xl focus:outline-none focus:border-violet-500"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingRawNotes(false)}
                    className="px-3 py-1.5 text-xs text-slate-500"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await onUpdateProject({ rawGembaNotes: rawNotesDraft });
                      setEditingRawNotes(false);
                    }}
                    className="px-3.5 py-1.5 text-xs font-semibold text-white bg-violet-600 rounded-lg"
                  >
                    Simpan Catatan
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="text-xs font-mono text-slate-700 whitespace-pre-wrap leading-relaxed">
                  {project.rawGembaNotes || 'Catatan kosong.'}
                </div>
                {canEditMeta && (
                  <div className="flex justify-end gap-2 pt-2 border-t border-violet-100">
                    <button
                      type="button"
                      onClick={() => {
                        setRawNotesDraft(project.rawGembaNotes || '');
                        setEditingRawNotes(true);
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1 text-xs font-medium text-violet-700 bg-white border border-violet-200 rounded-lg hover:bg-violet-50"
                    >
                      <Pencil className="w-3 h-3" />
                      Edit Catatan
                    </button>
                    {project.rawGembaNotes && (
                      <button
                        type="button"
                        onClick={() => onUpdateProject({ rawGembaNotes: '' })}
                        className="inline-flex items-center gap-1 px-3 py-1 text-xs font-medium text-rose-600 bg-white border border-rose-200 rounded-lg hover:bg-rose-50"
                      >
                        <Trash2 className="w-3 h-3" />
                        Hapus Isi
                      </button>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
