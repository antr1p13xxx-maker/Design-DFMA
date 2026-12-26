import React, { useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Pencil,
  Printer,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  EngineeringProject,
  ProcessType,
  ProjectCostAddons,
  SubAssemblyTask,
  WorkshopRates,
} from '../types/engineering';
import {
  DEFAULT_COST_ADDONS,
  calculateProjectCost,
  formatCompactIdr,
  formatIdr,
} from '../lib/costEngine';

interface Props {
  project: EngineeringProject;
  tasks: SubAssemblyTask[];
  rates: WorkshopRates;
  canEditBudget: boolean;
  canDeleteTask: (task: SubAssemblyTask) => boolean;
  onUpdateBudget: (budget: number) => Promise<void>;
  onUpdateCostAddons: (addons: ProjectCostAddons) => Promise<void>;
  onUpdateRates: (next: WorkshopRates) => Promise<void>;
  onUpdateTaskCost: (taskId: string, patch: Partial<SubAssemblyTask>) => Promise<void>;
  onDeleteTask: (taskId: string) => Promise<void>;
  onPrintCost: () => void;
  onOpenCadTab?: () => void;
}

const PROCESSES: ProcessType[] = [
  'CNC Milling',
  'CNC Turning',
  'Wirecut / EDM',
  'Welding & Fab',
  'Surface Grinding',
  'Buy / Standard',
];

export function CostAnalysisTab({
  project,
  tasks,
  rates,
  canEditBudget,
  canDeleteTask,
  onUpdateBudget,
  onUpdateCostAddons,
  onUpdateRates,
  onUpdateTaskCost,
  onDeleteTask,
  onPrintCost,
  onOpenCadTab,
}: Props) {
  const [showRates, setShowRates] = useState(false);
  const [draftRates, setDraftRates] = useState<WorkshopRates>(rates);
  const [savingRates, setSavingRates] = useState(false);

  const [editingBudget, setEditingBudget] = useState(false);
  const [budgetDraft, setBudgetDraft] = useState(String(project.targetBudgetIdr || 0));

  const [showAddons, setShowAddons] = useState(false);
  const [addonDraft, setAddonDraft] = useState<ProjectCostAddons>({
    ...DEFAULT_COST_ADDONS,
    ...(project.costAddons || {}),
  });
  const [savingAddons, setSavingAddons] = useState(false);

  const cost = calculateProjectCost(tasks, rates, project.targetBudgetIdr, project.costAddons);

  const chartData = cost.rows.map((r) => ({
    name: r.code,
    Material: Math.round(r.materialCost / 1_000_000),
    Proses: Math.round(r.machiningCost / 1_000_000),
    Standard: Math.round(r.standardPartCost / 1_000_000),
    Assembly: Math.round(r.assemblyCost / 1_000_000),
  }));

  const handleSaveRates = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingRates(true);
    try {
      await onUpdateRates(draftRates);
      setShowRates(false);
    } finally {
      setSavingRates(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Vibrant KPI Strip */}
      <section className="bg-white border border-amber-200/80 rounded-2xl overflow-hidden shadow-sm">
        <div className="bg-gradient-to-r from-[#D97706] via-[#EA580C] to-[#E11D48] px-6 py-4 text-white flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="text-base font-bold">
              Estimasi Biaya Manufaktur Otomatis
            </h2>
            <p className="text-xs text-amber-100 mt-0.5">
              Kalkulasi parametrik berbasis jam mesin workshop PT KMIL, material, standard part, assembly, dan overhead.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            {onOpenCadTab && (
              <button
                type="button"
                onClick={onOpenCadTab}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-emerald-900 bg-white hover:bg-emerald-50 rounded-xl transition-colors whitespace-nowrap shadow-xs"
              >
                <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                Analisa dari CAD 3D/2D
              </button>
            )}
            {canEditBudget && (
              <button
                type="button"
                onClick={() => {
                  setAddonDraft({ ...DEFAULT_COST_ADDONS, ...(project.costAddons || {}) });
                  setShowAddons((v) => !v);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-white/20 hover:bg-white/30 border border-white/30 rounded-xl transition-colors whitespace-nowrap"
              >
                <Pencil className="w-3.5 h-3.5" />
                Biaya Tersembunyi &amp; Margin
              </button>
            )}
            <button
              type="button"
              onClick={onPrintCost}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-white/20 hover:bg-white/30 border border-white/30 rounded-xl transition-colors whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak PDF
            </button>
            <button
              type="button"
              onClick={() => {
                setDraftRates(rates);
                setShowRates((v) => !v);
              }}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-white/20 hover:bg-white/30 border border-white/30 rounded-xl transition-colors whitespace-nowrap"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Tarif Workshop
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 p-5">
          <div className="rounded-xl p-3.5 bg-gradient-to-br from-blue-50 to-indigo-50 border border-blue-200/70">
            <div className="text-[11px] font-medium text-blue-700">
              Total Estimasi (+OH {rates.overheadPct}%)
            </div>
            <div className="text-lg font-mono font-bold tabular-nums text-[#0F172A] mt-1">
              {formatIdr(cost.grandTotal)}
            </div>
          </div>

          <div className="rounded-xl p-3.5 bg-gradient-to-br from-violet-50 to-purple-50 border border-violet-200/70">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] font-medium text-violet-700">Target Budget</span>
              {canEditBudget && !editingBudget && (
                <button
                  type="button"
                  onClick={() => {
                    setBudgetDraft(String(project.targetBudgetIdr || 0));
                    setEditingBudget(true);
                  }}
                  className="p-0.5 text-violet-600 hover:bg-violet-100 rounded"
                  aria-label="Edit target budget"
                >
                  <Pencil className="w-3 h-3" />
                </button>
              )}
            </div>
            {editingBudget ? (
              <div className="flex items-center gap-1 mt-1">
                <input
                  type="number"
                  min={0}
                  value={budgetDraft}
                  onChange={(e) => setBudgetDraft(e.target.value)}
                  className="w-full px-2 py-1 text-xs font-mono bg-white border border-violet-300 rounded"
                />
                <button
                  type="button"
                  onClick={async () => {
                    await onUpdateBudget(Math.max(0, Number(budgetDraft) || 0));
                    setEditingBudget(false);
                  }}
                  className="p-1 text-white bg-emerald-600 rounded"
                  aria-label="Simpan budget"
                >
                  <Check className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => setEditingBudget(false)}
                  className="p-1 text-slate-500"
                  aria-label="Batal"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ) : (
              <div className="text-lg font-mono font-bold tabular-nums text-violet-900 mt-1">
                {project.targetBudgetIdr > 0
                  ? formatIdr(project.targetBudgetIdr)
                  : 'Belum Dikunci'}
              </div>
            )}
          </div>

          <div
            className={`rounded-xl p-3.5 border ${
              project.targetBudgetIdr <= 0
                ? 'bg-gradient-to-br from-amber-50 to-yellow-50 border-amber-200/70'
                : cost.isOverBudget
                  ? 'bg-gradient-to-br from-rose-50 to-red-50 border-rose-200/70'
                  : 'bg-gradient-to-br from-emerald-50 to-teal-50 border-emerald-200/70'
            }`}
          >
            <div className="text-[11px] font-medium text-slate-600">Status Budget</div>
            {project.targetBudgetIdr > 0 ? (
              <div
                className={`flex items-center gap-1.5 text-sm font-bold mt-1.5 ${
                  cost.isOverBudget ? 'text-rose-700' : 'text-emerald-700'
                }`}
              >
                {cost.isOverBudget ? (
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                )}
                <span className="font-mono tabular-nums">
                  {cost.isOverBudget ? 'Over' : 'Sisa'} {formatCompactIdr(Math.abs(cost.variance))}
                </span>
              </div>
            ) : (
              <div className="text-xs font-mono text-amber-700 mt-2">
                [ASSUMPTION / PERLU KONFIRMASI]
              </div>
            )}
          </div>

          <div className="rounded-xl p-3.5 bg-gradient-to-br from-emerald-50 to-teal-50 border border-emerald-200/80">
            <div className="text-[11px] font-medium text-emerald-800">
              Rekomendasi Penawaran (+Margin {cost.targetMarginPct}%)
            </div>
            <div className="text-lg font-mono font-bold tabular-nums text-emerald-900 mt-1">
              {formatIdr(cost.recommendedQuotePrice)}
            </div>
            <div className="text-[10px] font-mono text-emerald-700 mt-0.5">
              Profit est.: {formatCompactIdr(cost.targetMarginAmount)}
            </div>
          </div>
        </div>

        {/* Actual vs Estimate Strip */}
        <div className="px-5 pb-5">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
            <div className="flex flex-wrap items-center gap-4">
              <div>
                <span className="text-slate-500">HPP Estimasi:</span>{' '}
                <span className="font-mono font-bold text-[#0F172A]">{formatIdr(cost.grandTotal)}</span>
              </div>
              <div>
                <span className="text-slate-500">Biaya Aktual:</span>{' '}
                <span className="font-mono font-bold text-indigo-700">
                  {cost.totalActualCost > 0 ? formatIdr(cost.totalActualCost) : 'Belum dicatat'}
                </span>
              </div>
              <div>
                <span className="text-slate-500">Asumsi Terbuka:</span>{' '}
                <span className="font-mono font-bold text-amber-700">
                  {cost.assumptionItemCount}/{cost.rows.length} modul
                </span>
              </div>
            </div>
            {cost.totalActualCost > 0 && (
              <span
                className={`font-mono font-bold ${
                  cost.isActualOverEstimate ? 'text-rose-700' : 'text-emerald-700'
                }`}
              >
                {cost.isActualOverEstimate
                  ? `Aktual Over +${formatCompactIdr(Math.abs(cost.actualVariance))}`
                  : `Aktual Hemat ${formatCompactIdr(Math.abs(cost.actualVariance))}`}
              </span>
            )}
          </div>
        </div>
      </section>

      {/* Hidden PT KMIL Costs & Margin Editor */}
      {showAddons && canEditBudget && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setSavingAddons(true);
            try {
              await onUpdateCostAddons(addonDraft);
              setShowAddons(false);
            } finally {
              setSavingAddons(false);
            }
          }}
          className="bg-white border border-emerald-200 rounded-2xl p-6 shadow-sm space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#0F172A]">
              Biaya Tersembunyi PT KMIL, Buffer Trial/Scrap &amp; Target Margin
            </h3>
            <span className="text-[11px] text-slate-500">Mencegah under-quote penawaran</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-slate-600 font-medium">Heat Treat / Plating / Cat (Rp)</span>
              <input
                type="number"
                min={0}
                value={addonDraft.surfaceHeatTreatmentIdr}
                onChange={(e) =>
                  setAddonDraft({
                    ...addonDraft,
                    surfaceHeatTreatmentIdr: Math.max(0, Number(e.target.value) || 0),
                  })
                }
                className="w-full px-3 py-1.5 font-mono tabular-nums border border-emerald-200 rounded-lg"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-600 font-medium">Rigging / Kirim / Comm. (Rp)</span>
              <input
                type="number"
                min={0}
                value={addonDraft.riggingCommissioningIdr}
                onChange={(e) =>
                  setAddonDraft({
                    ...addonDraft,
                    riggingCommissioningIdr: Math.max(0, Number(e.target.value) || 0),
                  })
                }
                className="w-full px-3 py-1.5 font-mono tabular-nums border border-emerald-200 rounded-lg"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-600 font-medium">Jam Design Eng (0=auto)</span>
              <input
                type="number"
                min={0}
                step={1}
                value={addonDraft.designHoursOverride}
                onChange={(e) =>
                  setAddonDraft({
                    ...addonDraft,
                    designHoursOverride: Math.max(0, Number(e.target.value) || 0),
                  })
                }
                className="w-full px-3 py-1.5 font-mono tabular-nums border border-emerald-200 rounded-lg"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-600 font-medium">Buffer Trial / Scrap (%)</span>
              <input
                type="number"
                min={0}
                max={100}
                step={0.5}
                value={addonDraft.trialScrapBufferPct}
                onChange={(e) =>
                  setAddonDraft({
                    ...addonDraft,
                    trialScrapBufferPct: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                  })
                }
                className="w-full px-3 py-1.5 font-mono tabular-nums border border-emerald-200 rounded-lg"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-600 font-medium">Target Margin / Profit (%)</span>
              <input
                type="number"
                min={0}
                max={200}
                step={0.5}
                value={addonDraft.targetMarginPct}
                onChange={(e) =>
                  setAddonDraft({
                    ...addonDraft,
                    targetMarginPct: Math.max(0, Math.min(200, Number(e.target.value) || 0)),
                  })
                }
                className="w-full px-3 py-1.5 font-mono tabular-nums border border-emerald-200 rounded-lg"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-600 font-medium">Total Aktual Manual (Rp)</span>
              <input
                type="number"
                min={0}
                value={addonDraft.actualTotalIdr}
                onChange={(e) =>
                  setAddonDraft({
                    ...addonDraft,
                    actualTotalIdr: Math.max(0, Number(e.target.value) || 0),
                  })
                }
                className="w-full px-3 py-1.5 font-mono tabular-nums border border-emerald-200 rounded-lg"
              />
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddons(false)}
              className="px-3.5 py-2 text-xs text-slate-500"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={savingAddons}
              className="px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-emerald-600 to-teal-600 rounded-lg disabled:opacity-50"
            >
              {savingAddons ? 'Menyimpan...' : 'Simpan Biaya Tambahan'}
            </button>
          </div>
        </form>
      )}

      {/* Editable Workshop Hourly Rates */}
      {showRates && (
        <form
          onSubmit={handleSaveRates}
          className="bg-white border border-amber-200 rounded-2xl p-6 shadow-sm space-y-4"
        >
          <h3 className="text-sm font-bold text-[#0F172A]">
            Konfigurasi Tarif Workshop PT KMIL (IDR / Jam)
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {[
              { key: 'cncMillingRate', label: 'CNC Milling' },
              { key: 'cncTurningRate', label: 'CNC Turning' },
              { key: 'wirecutEdmRate', label: 'Wirecut / EDM' },
              { key: 'weldingFabRate', label: 'Welding & Fab' },
              { key: 'surfaceGrindRate', label: 'Surface Grinding' },
              { key: 'assemblyRate', label: 'Assembly' },
              { key: 'designEngRate', label: 'Design Engineering' },
              { key: 'overheadPct', label: 'Overhead (%)' },
            ].map((field) => (
              <div key={field.key}>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  {field.label}
                </label>
                <input
                  type="number"
                  min={0}
                  value={draftRates[field.key as keyof WorkshopRates]}
                  onChange={(e) =>
                    setDraftRates({
                      ...draftRates,
                      [field.key]: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="w-full px-3 py-1.5 text-xs font-mono tabular-nums border border-amber-200 rounded-lg focus:outline-none focus:border-amber-500"
                />
              </div>
            ))}
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowRates(false)}
              className="px-3.5 py-2 text-xs text-slate-500"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={savingRates}
              className="px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#D97706] to-[#EA580C] rounded-lg disabled:opacity-50 whitespace-nowrap"
            >
              {savingRates ? 'Menyimpan...' : 'Simpan Tarif'}
            </button>
          </div>
        </form>
      )}

      {/* Breakdown Chart + Composition Totals */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-stretch">
        <section className="xl:col-span-2 bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h3 className="text-sm font-bold text-[#0F172A]">
              Distribusi Biaya per Sub-Assembly (Juta IDR)
            </h3>
            <div className="flex items-center gap-3 text-[11px] font-medium">
              <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-[#2563EB]" />Material</span>
              <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-[#7C3AED]" />Proses</span>
              <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-[#10B981]" />Standard</span>
              <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-[#F59E0B]" />Assy</span>
            </div>
          </div>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fill: '#334155', fontSize: 12 }}
                  axisLine={{ stroke: '#CBD5E1' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: '#64748B', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(value: unknown) => `Rp ${Number(value).toLocaleString('id-ID')} Jt`}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#CBD5E1',
                    borderRadius: 10,
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="Material" stackId="a" fill="#2563EB" />
                <Bar dataKey="Proses" stackId="a" fill="#7C3AED" />
                <Bar dataKey="Standard" stackId="a" fill="#10B981" />
                <Bar dataKey="Assembly" stackId="a" fill="#F59E0B" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-bold text-[#0F172A] mb-4">
              Ringkasan Komponen Biaya
            </h3>
            <dl className="space-y-3 text-xs">
              <div className="flex justify-between gap-2">
                <dt className="text-blue-700 font-medium">Raw Material</dt>
                <dd className="font-mono tabular-nums font-semibold text-[#0F172A]">
                  {formatIdr(cost.totalMaterial)}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-violet-700 font-medium">Proses Workshop</dt>
                <dd className="font-mono tabular-nums font-semibold text-[#0F172A]">
                  {formatIdr(cost.totalMachining)}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-emerald-700 font-medium">Standard Parts (Buy)</dt>
                <dd className="font-mono tabular-nums font-semibold text-[#0F172A]">
                  {formatIdr(cost.totalStandardParts)}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-amber-700 font-medium">Assembly &amp; Trial</dt>
                <dd className="font-mono tabular-nums font-semibold text-[#0F172A]">
                  {formatIdr(cost.totalAssembly)}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-cyan-700 font-medium">
                  Design Eng. ({cost.designEngineeringHours} jam)
                </dt>
                <dd className="font-mono tabular-nums font-semibold text-[#0F172A]">
                  {formatIdr(cost.designEngineeringCost)}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-fuchsia-700 font-medium">Heat Treat / Plating / Cat</dt>
                <dd className="font-mono tabular-nums font-semibold text-[#0F172A]">
                  {formatIdr(cost.surfaceHeatTreatmentCost)}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-sky-700 font-medium">Rigging / Kirim / Comm.</dt>
                <dd className="font-mono tabular-nums font-semibold text-[#0F172A]">
                  {formatIdr(cost.riggingCommissioningCost)}
                </dd>
              </div>
              <div className="flex justify-between gap-2 pt-3 border-t border-slate-100">
                <dt className="text-slate-600">Subtotal Langsung</dt>
                <dd className="font-mono tabular-nums font-semibold text-[#0F172A]">
                  {formatIdr(cost.subtotalDirect)}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-600">Overhead ({rates.overheadPct}%)</dt>
                <dd className="font-mono tabular-nums font-semibold text-[#0F172A]">
                  {formatIdr(cost.overheadAmount)}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-rose-700 font-medium">
                  Buffer Trial / Scrap ({cost.trialScrapBufferPct}%)
                </dt>
                <dd className="font-mono tabular-nums font-semibold text-[#0F172A]">
                  {formatIdr(cost.trialScrapBufferAmount)}
                </dd>
              </div>
            </dl>
          </div>

          <div className="space-y-1.5 pt-4 mt-4 border-t border-amber-200">
            <div className="flex justify-between gap-2 text-sm font-bold">
              <span className="text-[#0F172A]">HPP Total</span>
              <span className="font-mono tabular-nums text-[#EA580C]">
                {formatIdr(cost.grandTotal)}
              </span>
            </div>
            <div className="flex justify-between gap-2 text-xs font-bold text-emerald-700">
              <span>Rekomendasi Quote (+{cost.targetMarginPct}%)</span>
              <span className="font-mono tabular-nums">
                {formatIdr(cost.recommendedQuotePrice)}
              </span>
            </div>
          </div>
        </section>
      </div>

      {/* Editable Parametric Cost Matrix */}
      <section className="bg-white border border-amber-200/80 rounded-2xl overflow-hidden shadow-sm">
        <div className="px-6 py-4 bg-gradient-to-r from-amber-50 via-orange-50 to-rose-50 border-b border-amber-100 flex flex-wrap items-center justify-between gap-4">
          <h3 className="text-sm font-bold text-[#0F172A]">
            Parameter Biaya per Sub-Assembly (Edit &amp; Hapus Langsung)
          </h3>
          <span className="text-xs text-amber-800">
            Ubah angka &amp; tekan Tab/Enter untuk menyimpan ke cloud
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[960px]">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-2.5 px-5">Sub-Assembly</th>
                <th className="py-2.5 px-3">Proses Utama</th>
                <th className="py-2.5 px-3 text-right">Material (IDR)</th>
                <th className="py-2.5 px-3 text-right">Jam Mesin</th>
                <th className="py-2.5 px-3 text-right">Std Part (IDR)</th>
                <th className="py-2.5 px-3 text-right">Jam Assy</th>
                <th className="py-2.5 px-3 text-right">Est. Subtotal</th>
                <th className="py-2.5 px-3 text-right">Aktual (IDR)</th>
                <th className="py-2.5 px-5 text-right w-14">Hapus</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {tasks.map((task) => {
                const row = cost.rows.find((r) => r.taskId === task.id);
                return (
                  <tr key={task.id} className="hover:bg-amber-50/25">
                    <td className="py-3 px-5">
                      <div className="font-mono font-bold text-[#0F172A]">
                        {task.code}_{task.subAssemblyName}
                      </div>
                      {task.hasAssumption && (
                        <div className="text-[11px] font-mono text-amber-700 mt-0.5">
                          [ASSUMPTION]
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <select
                        value={task.estProcessType}
                        onChange={(e) =>
                          onUpdateTaskCost(task.id, {
                            estProcessType: e.target.value as ProcessType,
                          })
                        }
                        className="px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                      >
                        {PROCESSES.map((p) => (
                          <option key={p} value={p}>
                            {p}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3 px-3 text-right">
                      <input
                        type="number"
                        min={0}
                        defaultValue={task.estMaterialIdr}
                        onBlur={(e) => {
                          const v = Math.max(0, Number(e.target.value) || 0);
                          if (v !== task.estMaterialIdr) {
                            onUpdateTaskCost(task.id, { estMaterialIdr: v });
                          }
                        }}
                        className="w-28 px-2 py-1.5 text-right font-mono tabular-nums border border-slate-200 rounded-lg bg-slate-50 focus:bg-white focus:border-amber-500 focus:outline-none"
                      />
                    </td>
                    <td className="py-3 px-3 text-right">
                      <input
                        type="number"
                        min={0}
                        step={0.5}
                        defaultValue={task.estMachiningHours}
                        onBlur={(e) => {
                          const v = Math.max(0, Number(e.target.value) || 0);
                          if (v !== task.estMachiningHours) {
                            onUpdateTaskCost(task.id, { estMachiningHours: v });
                          }
                        }}
                        className="w-16 px-2 py-1.5 text-right font-mono tabular-nums border border-slate-200 rounded-lg bg-slate-50 focus:bg-white focus:border-amber-500 focus:outline-none"
                      />
                    </td>
                    <td className="py-3 px-3 text-right">
                      <input
                        type="number"
                        min={0}
                        defaultValue={task.estStandardPartIdr}
                        onBlur={(e) => {
                          const v = Math.max(0, Number(e.target.value) || 0);
                          if (v !== task.estStandardPartIdr) {
                            onUpdateTaskCost(task.id, { estStandardPartIdr: v });
                          }
                        }}
                        className="w-28 px-2 py-1.5 text-right font-mono tabular-nums border border-slate-200 rounded-lg bg-slate-50 focus:bg-white focus:border-amber-500 focus:outline-none"
                      />
                    </td>
                    <td className="py-3 px-3 text-right">
                      <input
                        type="number"
                        min={0}
                        step={0.5}
                        defaultValue={task.estAssemblyHours}
                        onBlur={(e) => {
                          const v = Math.max(0, Number(e.target.value) || 0);
                          if (v !== task.estAssemblyHours) {
                            onUpdateTaskCost(task.id, { estAssemblyHours: v });
                          }
                        }}
                        className="w-16 px-2 py-1.5 text-right font-mono tabular-nums border border-slate-200 rounded-lg bg-slate-50 focus:bg-white focus:border-amber-500 focus:outline-none"
                      />
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-bold tabular-nums text-[#0F172A]">
                      {formatIdr(row?.directSubtotal || 0)}
                    </td>
                    <td className="py-3 px-3 text-right">
                      <input
                        type="number"
                        min={0}
                        defaultValue={task.actualCostIdr || 0}
                        onBlur={(e) => {
                          const v = Math.max(0, Number(e.target.value) || 0);
                          if (v !== (task.actualCostIdr || 0)) {
                            onUpdateTaskCost(task.id, { actualCostIdr: v });
                          }
                        }}
                        className="w-28 px-2 py-1.5 text-right font-mono tabular-nums border border-indigo-200 rounded-lg bg-indigo-50/40 focus:bg-white focus:border-indigo-500 focus:outline-none"
                      />
                    </td>
                    <td className="py-3 px-5 text-right">
                      {canDeleteTask(task) && (
                        <button
                          type="button"
                          onClick={() => onDeleteTask(task.id)}
                          className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg"
                          aria-label="Hapus baris biaya"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
