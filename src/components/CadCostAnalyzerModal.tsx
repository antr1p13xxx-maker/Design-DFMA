import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Box,
  CheckCircle2,
  Image as ImageIcon,
  Lightbulb,
  Loader2,
  Sparkles,
  X,
} from 'lucide-react';
import {
  CadCostEstimateResult,
  CadGeometryMetrics,
  ProjectCostAddons,
  ProjectType,
  WorkshopRates,
} from '../types/engineering';
import {
  DEFAULT_COST_ADDONS,
  formatCompactIdr,
  formatIdr,
  getHourlyRateForProcess,
} from '../lib/costEngine';
import { MATERIAL_OPTIONS, captureImageAsBase64, recalcMetricsMass } from '../lib/cadMetrics';

interface Props {
  open: boolean;
  onClose: () => void;
  projectCode: string;
  projectType: ProjectType;
  viewMode: '3d' | '2d';
  fileName: string;
  previewImageUrl: string | null;
  previewImageMime?: 'image/jpeg' | 'image/png';
  rawMetrics: CadGeometryMetrics | null;
  onRecompute3DMetrics: (unitMode: 'auto' | 'mm' | 'm', material: string) => CadGeometryMetrics | null;
  rates: WorkshopRates;
  costAddons?: Partial<ProjectCostAddons>;
  onApplyEstimate: (
    result: CadCostEstimateResult,
    options: { updateAddons: boolean },
  ) => Promise<void>;
}

const FINISHING_PRESETS = [
  'Standar / Belum ditentukan',
  'Hardened + Surface Grinding',
  'Black Oxide / Phosphate',
  'Hard Anodize (Aluminium)',
  'Nickel / Chrome Plating',
  'Sandblast + Powder Coating / Cat',
  'Passivation (Stainless)',
];

export function CadCostAnalyzerModal({
  open,
  onClose,
  projectCode,
  projectType,
  viewMode,
  fileName,
  previewImageUrl,
  previewImageMime = 'image/jpeg',
  rawMetrics,
  onRecompute3DMetrics,
  rates,
  costAddons,
  onApplyEstimate,
}: Props) {
  const [material, setMaterial] = useState('Otomatis / Belum Pasti');
  const [unitMode, setUnitMode] = useState<'auto' | 'mm' | 'm'>('auto');
  const [quantity, setQuantity] = useState(1);
  const [finishing, setFinishing] = useState('Standar / Belum ditentukan');
  const [userNotes, setUserNotes] = useState('');
  const [updateAddons, setUpdateAddons] = useState(true);

  const [analyzing, setAnalyzing] = useState(false);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<CadCostEstimateResult | null>(null);

  const effectiveMetrics = useMemo<CadGeometryMetrics | null>(() => {
    if (viewMode !== '3d' || !rawMetrics) return null;
    return recalcMetricsMass(rawMetrics, material);
  }, [viewMode, rawMetrics, material]);

  const computedSummary = useMemo(() => {
    if (!result) return null;
    const mergedAddons = { ...DEFAULT_COST_ADDONS, ...(costAddons || {}) };

    const rows = result.lineItems.map((item) => {
      const rate = getHourlyRateForProcess(item.processType, rates);
      const machiningCost = Math.max(0, item.estMachiningHours) * rate;
      const assemblyCost = Math.max(0, item.estAssemblyHours) * rates.assemblyRate;
      const directSubtotal =
        Math.max(0, item.estMaterialIdr) +
        machiningCost +
        Math.max(0, item.estStandardPartIdr) +
        assemblyCost;
      return {
        ...item,
        rate,
        machiningCost,
        assemblyCost,
        directSubtotal,
      };
    });

    const totalMaterial = rows.reduce((s, r) => s + r.estMaterialIdr, 0);
    const totalMachining = rows.reduce((s, r) => s + r.machiningCost, 0);
    const totalStandardParts = rows.reduce((s, r) => s + r.estStandardPartIdr, 0);
    const totalAssembly = rows.reduce((s, r) => s + r.assemblyCost, 0);
    const designCost = Math.max(0, result.estDesignHours) * rates.designEngRate;
    const surfaceCost = Math.max(0, result.surfaceTreatmentIdr);
    const riggingCost = Math.max(0, result.riggingCommissioningIdr);

    const subtotalDirect =
      totalMaterial +
      totalMachining +
      totalStandardParts +
      totalAssembly +
      designCost +
      surfaceCost +
      riggingCost;

    const overheadAmount = subtotalDirect * (Math.max(0, rates.overheadPct) / 100);
    const bufferPct = Math.max(0, mergedAddons.trialScrapBufferPct);
    const bufferAmount = (subtotalDirect + overheadAmount) * (bufferPct / 100);
    const hppTotal = subtotalDirect + overheadAmount + bufferAmount;
    const marginPct = Math.max(0, mergedAddons.targetMarginPct);
    const quotePrice = hppTotal * (1 + marginPct / 100);

    return {
      rows,
      totalMaterial,
      totalMachining,
      totalStandardParts,
      totalAssembly,
      designCost,
      surfaceCost,
      riggingCost,
      subtotalDirect,
      overheadAmount,
      bufferPct,
      bufferAmount,
      hppTotal,
      marginPct,
      quotePrice,
    };
  }, [result, rates, costAddons]);

  if (!open) return null;

  const handleUnitChange = (nextUnit: 'auto' | 'mm' | 'm') => {
    setUnitMode(nextUnit);
    if (viewMode === '3d') {
      onRecompute3DMetrics(nextUnit, material);
    }
  };

  const handleMaterialChange = (nextMat: string) => {
    setMaterial(nextMat);
    if (viewMode === '3d') {
      onRecompute3DMetrics(unitMode, nextMat);
    }
  };

  const handleAnalyze = async () => {
    setError('');
    setAnalyzing(true);
    try {
      let imageBase64 = '';
      let imageMimeType: 'image/jpeg' | 'image/png' = previewImageMime;

      if (previewImageUrl) {
        if (previewImageUrl.startsWith('data:image/') && previewImageUrl.length < 1_800_000) {
          const [header, body] = previewImageUrl.split(',');
          imageBase64 = body || '';
          imageMimeType = header.includes('png') ? 'image/png' : 'image/jpeg';
        } else {
          const converted = await captureImageAsBase64(previewImageUrl, 1280, 0.82);
          imageBase64 = converted.base64;
          imageMimeType = converted.mimeType;
        }
      }

      const activeMetrics =
        viewMode === '3d'
          ? onRecompute3DMetrics(unitMode, material) || effectiveMetrics
          : null;

      const resp = await fetch('/api/analyze-cad-cost', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectCode,
          projectType,
          viewMode,
          fileName,
          material,
          finishing,
          quantity: Math.max(1, Number(quantity) || 1),
          userNotes: userNotes.trim(),
          rates,
          geometryMetrics: activeMetrics,
          imageBase64,
          imageMimeType,
        }),
      });

      const rawText = await resp.text();
      let data: { error?: string; estimate?: CadCostEstimateResult } = {};
      try {
        data = JSON.parse(rawText);
      } catch {
        throw new Error(
          resp.ok
            ? 'Respons server tidak valid. Silakan coba lagi.'
            : `Server gagal merespons (${resp.status}). Silakan coba lagi beberapa saat.`,
        );
      }
      if (!resp.ok || !data?.estimate) {
        throw new Error(data?.error || 'Analisa harga gagal diproses server.');
      }
      setResult(data.estimate);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal menganalisa gambar CAD.',
      );
    } finally {
      setAnalyzing(false);
    }
  };

  const handleApply = async () => {
    if (!result) return;
    setApplying(true);
    setError('');
    try {
      await onApplyEstimate(result, { updateAddons });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal menerapkan hasil ke estimasi biaya.',
      );
    } finally {
      setApplying(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-3 sm:p-5 no-print">
      <div className="bg-white border border-emerald-200 rounded-2xl shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-[#059669] via-[#0D9488] to-[#0284C7] text-white flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 bg-white/20 rounded-xl shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold truncate">
                Analisa Harga Otomatis dari Gambar {viewMode === '3d' ? '3D CAD' : '2D Drawing'}
              </h2>
              <p className="text-xs text-emerald-50 truncate">
                {fileName} · Terhubung langsung ke tarif workshop PT KMIL
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-white/85 hover:bg-white/20 rounded-lg shrink-0"
            aria-label="Tutup analisa harga"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {/* Input Configuration Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Preview & Extracted Metrics */}
            <div className="lg:col-span-5 space-y-3">
              <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-50 aspect-[16/10] flex items-center justify-center relative">
                {previewImageUrl ? (
                  <img
                    src={previewImageUrl}
                    alt={`Preview ${fileName}`}
                    className="w-full h-full object-contain bg-white"
                  />
                ) : (
                  <div className="text-xs text-slate-400 flex flex-col items-center gap-1.5">
                    {viewMode === '3d' ? <Box className="w-6 h-6" /> : <ImageIcon className="w-6 h-6" />}
                    <span>Snapshot preview tidak tersedia</span>
                  </div>
                )}
                <span className="absolute top-2 left-2 px-2 py-0.5 text-[10px] font-mono font-bold rounded bg-slate-900/75 text-white uppercase">
                  {viewMode === '3d' ? '3D Snapshot + Geometri' : '2D Drawing Scan'}
                </span>
              </div>

              {effectiveMetrics ? (
                <div className="grid grid-cols-2 gap-2 text-[11px] font-mono">
                  <div className="p-2.5 bg-sky-50 border border-sky-200/80 rounded-xl">
                    <div className="text-sky-700 font-sans font-medium">Bounding Box</div>
                    <div className="font-bold text-[#0F172A] mt-0.5">
                      {effectiveMetrics.bboxX} × {effectiveMetrics.bboxY} × {effectiveMetrics.bboxZ} mm
                    </div>
                  </div>
                  <div className="p-2.5 bg-indigo-50 border border-indigo-200/80 rounded-xl">
                    <div className="text-indigo-700 font-sans font-medium">Volume &amp; Massa Est.</div>
                    <div className="font-bold text-[#0F172A] mt-0.5">
                      {effectiveMetrics.volumeCm3.toLocaleString('id-ID')} cm³ · ~{effectiveMetrics.estimatedMassKg} kg
                    </div>
                  </div>
                  <div className="p-2.5 bg-teal-50 border border-teal-200/80 rounded-xl">
                    <div className="text-teal-700 font-sans font-medium">Luas Permukaan</div>
                    <div className="font-bold text-[#0F172A] mt-0.5">
                      {effectiveMetrics.surfaceAreaCm2.toLocaleString('id-ID')} cm²
                    </div>
                  </div>
                  <div className="p-2.5 bg-violet-50 border border-violet-200/80 rounded-xl">
                    <div className="text-violet-700 font-sans font-medium">Kompleksitas Mesh</div>
                    <div className="font-bold text-[#0F172A] mt-0.5">
                      {effectiveMetrics.meshCount} mesh · {effectiveMetrics.triangleCount.toLocaleString('id-ID')} tri
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                  Mode <strong>2D Drawing</strong>: AI membaca dimensi, anotasi GD&amp;T, dan bentuk part langsung dari gambar. Pastikan resolusi gambar jelas atau tulis ukuran utama pada catatan tambahan.
                </div>
              )}
            </div>

            {/* Parameters */}
            <div className="lg:col-span-7 bg-slate-50/80 border border-slate-200 rounded-xl p-4 space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="font-semibold text-slate-700">Material Utama</span>
                  <select
                    value={material}
                    onChange={(e) => handleMaterialChange(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-500"
                  >
                    {MATERIAL_OPTIONS.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="font-semibold text-slate-700">Jumlah Produksi (Qty)</span>
                  <input
                    type="number"
                    min={1}
                    max={10000}
                    value={quantity}
                    onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full px-3 py-2 font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-500"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-semibold text-slate-700">Finishing / Heat Treatment</span>
                  <select
                    value={finishing}
                    onChange={(e) => setFinishing(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-500"
                  >
                    {FINISHING_PRESETS.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                </label>

                {viewMode === '3d' && (
                  <label className="space-y-1">
                    <span className="font-semibold text-slate-700">Skala Unit File 3D</span>
                    <select
                      value={unitMode}
                      onChange={(e) => handleUnitChange(e.target.value as 'auto' | 'mm' | 'm')}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-500"
                    >
                      <option value="auto">Otomatis (deteksi mm / m)</option>
                      <option value="mm">Milimeter (mm · STL SolidWorks/NX)</option>
                      <option value="m">Meter (m · GLB/Blender/Preview)</option>
                    </select>
                  </label>
                )}
              </div>

              <label className="block space-y-1">
                <span className="font-semibold text-slate-700">
                  Catatan Tambahan (Opsional: toleransi ketat, ketebalan plat, aktuator, dll.)
                </span>
                <textarea
                  rows={2}
                  value={userNotes}
                  onChange={(e) => setUserNotes(e.target.value)}
                  placeholder="Contoh: Lubang locating Ø12 H7, datum bawah flatness 0.02, termasuk silinder SMC Ø50..."
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-500"
                />
              </label>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <span className="text-[11px] text-slate-500">
                  Tarif aktif: CNC Mill {formatCompactIdr(rates.cncMillingRate)}/j · Turning {formatCompactIdr(rates.cncTurningRate)}/j · OH {rates.overheadPct}%
                </span>
                <button
                  type="button"
                  disabled={analyzing}
                  onClick={handleAnalyze}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold text-white bg-gradient-to-r from-[#059669] to-[#0284C7] rounded-xl hover:opacity-95 shadow-sm disabled:opacity-60 whitespace-nowrap"
                >
                  {analyzing ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Menganalisa Geometri &amp; Biaya...
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      {result ? 'Analisa Ulang' : 'Analisa Harga Otomatis'}
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          {error && (
            <div className="p-3.5 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Results Breakdown */}
          {result && computedSummary && (
            <div className="space-y-5 pt-2 border-t border-slate-200">
              {/* Summary Banner */}
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 bg-gradient-to-r from-emerald-50 via-teal-50 to-sky-50 border border-emerald-200 rounded-xl p-4">
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-bold text-[#0F172A]">Hasil Analisa Estimasi Detail</h3>
                    <span
                      className={`px-2 py-0.5 text-[10px] font-bold rounded-full border ${
                        result.confidenceLevel === 'Tinggi'
                          ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                          : result.confidenceLevel === 'Rendah'
                            ? 'bg-rose-100 text-rose-800 border-rose-300'
                            : 'bg-amber-100 text-amber-800 border-amber-300'
                      }`}
                    >
                      Akurasi: {result.confidenceLevel}
                    </span>
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed">{result.partSummary}</p>
                  <div className="text-[11px] text-slate-600 pt-0.5">
                    <strong>Material:</strong> {result.materialRecommendation} · <strong>Rute Proses:</strong> {result.processRoute}
                  </div>
                </div>
              </div>

              {/* KPI Totals */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200">
                  <div className="text-[11px] font-medium text-blue-700">Material + Std Parts</div>
                  <div className="text-base font-mono font-bold text-[#0F172A] mt-1">
                    {formatIdr(computedSummary.totalMaterial + computedSummary.totalStandardParts)}
                  </div>
                  <div className="text-[10px] text-blue-700/80 font-mono mt-0.5">
                    Mat: {formatCompactIdr(computedSummary.totalMaterial)} · Std: {formatCompactIdr(computedSummary.totalStandardParts)}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-violet-50 border border-violet-200">
                  <div className="text-[11px] font-medium text-violet-700">Workshop + Assembly</div>
                  <div className="text-base font-mono font-bold text-[#0F172A] mt-1">
                    {formatIdr(computedSummary.totalMachining + computedSummary.totalAssembly)}
                  </div>
                  <div className="text-[10px] text-violet-700/80 font-mono mt-0.5">
                    Mesin: {formatCompactIdr(computedSummary.totalMachining)} · Assy: {formatCompactIdr(computedSummary.totalAssembly)}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200">
                  <div className="text-[11px] font-medium text-amber-800">
                    HPP (+OH {rates.overheadPct}% &amp; Buf {computedSummary.bufferPct}%)
                  </div>
                  <div className="text-base font-mono font-bold text-[#0F172A] mt-1">
                    {formatIdr(computedSummary.hppTotal)}
                  </div>
                  <div className="text-[10px] text-amber-800/80 font-mono mt-0.5">
                    +Des/HT/Rig: {formatCompactIdr(computedSummary.designCost + computedSummary.surfaceCost + computedSummary.riggingCost)}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-gradient-to-br from-emerald-600 to-teal-600 text-white shadow-sm">
                  <div className="text-[11px] font-medium text-emerald-100">
                    Rekomendasi Quote (+{computedSummary.marginPct}%)
                  </div>
                  <div className="text-base font-mono font-bold mt-1">
                    {formatIdr(computedSummary.quotePrice)}
                  </div>
                  <div className="text-[10px] text-emerald-100 font-mono mt-0.5">
                    Total Qty: {quantity} unit/set
                  </div>
                </div>
              </div>

              {/* Hidden Costs Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                <div className="px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
                  <span className="text-slate-600">CAD/CAM Eng ({result.estDesignHours} jam)</span>
                  <span className="font-mono font-bold text-[#0F172A]">{formatIdr(computedSummary.designCost)}</span>
                </div>
                <div className="px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
                  <span className="text-slate-600 truncate" title={result.surfaceTreatmentNote}>
                    Heat Treat / Finishing
                  </span>
                  <span className="font-mono font-bold text-[#0F172A] shrink-0">{formatIdr(computedSummary.surfaceCost)}</span>
                </div>
                <div className="px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
                  <span className="text-slate-600">Rigging / Kirim / Comm.</span>
                  <span className="font-mono font-bold text-[#0F172A]">{formatIdr(computedSummary.riggingCost)}</span>
                </div>
              </div>

              {/* Detected Features */}
              {result.detectedFeatures.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="font-semibold text-slate-600 mr-1">Fitur terdeteksi:</span>
                  {result.detectedFeatures.map((feat, idx) => (
                    <span
                      key={idx}
                      className="px-2 py-0.5 rounded-md bg-sky-50 border border-sky-200 text-sky-900"
                    >
                      {feat}
                    </span>
                  ))}
                </div>
              )}

              {/* Detailed Component Table */}
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[780px] text-xs">
                    <thead>
                      <tr className="bg-slate-100 border-b border-slate-200 text-slate-700 font-semibold">
                        <th className="py-2.5 px-3">Komponen</th>
                        <th className="py-2.5 px-2.5">Proses</th>
                        <th className="py-2.5 px-2.5 text-right">Material</th>
                        <th className="py-2.5 px-2.5 text-right">Jam Mesin</th>
                        <th className="py-2.5 px-2.5 text-right">Std Part</th>
                        <th className="py-2.5 px-2.5 text-right">Assy</th>
                        <th className="py-2.5 px-3 text-right">Subtotal</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {computedSummary.rows.map((row, idx) => (
                        <tr key={`${row.code}-${idx}`} className="hover:bg-slate-50/70 align-top">
                          <td className="py-2.5 px-3">
                            <div className="font-bold text-[#0F172A]">
                              <span className="font-mono text-indigo-700 mr-1">{row.code}</span>
                              {row.partName}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              {row.materialSpec} · GD&amp;T: {row.gdtNote}
                            </div>
                            {row.costDriverNote && (
                              <div className="text-[11px] text-slate-600 mt-0.5">
                                {row.costDriverNote}
                              </div>
                            )}
                            {row.hasAssumption && (
                              <span className="inline-block mt-1 px-1.5 py-0.5 text-[10px] font-mono bg-amber-100 text-amber-800 rounded">
                                [ASSUMPTION]
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-2.5 whitespace-nowrap">
                            <span className="font-medium text-slate-800">{row.processType}</span>
                            <div className="text-[10px] font-mono text-slate-500">
                              {formatCompactIdr(row.rate)}/j
                            </div>
                          </td>
                          <td className="py-2.5 px-2.5 text-right font-mono tabular-nums">
                            {formatIdr(row.estMaterialIdr)}
                          </td>
                          <td className="py-2.5 px-2.5 text-right font-mono tabular-nums">
                            <div>{row.estMachiningHours} j</div>
                            <div className="text-[10px] text-slate-500">
                              {formatCompactIdr(row.machiningCost)}
                            </div>
                          </td>
                          <td className="py-2.5 px-2.5 text-right font-mono tabular-nums">
                            {formatIdr(row.estStandardPartIdr)}
                          </td>
                          <td className="py-2.5 px-2.5 text-right font-mono tabular-nums">
                            <div>{row.estAssemblyHours} j</div>
                            <div className="text-[10px] text-slate-500">
                              {formatCompactIdr(row.assemblyCost)}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums text-[#0F172A]">
                            {formatIdr(row.directSubtotal)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* DFM Tips + Assumptions */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {result.dfmSavingTips.length > 0 && (
                  <div className="p-4 rounded-xl bg-indigo-50/70 border border-indigo-200 space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-900">
                      <Lightbulb className="w-4 h-4 text-indigo-600" />
                      Tips Penghematan Biaya (DFM / DFMA)
                    </div>
                    <ul className="space-y-1.5 text-xs text-indigo-950 list-disc pl-4">
                      {result.dfmSavingTips.map((tip, i) => (
                        <li key={i}>{tip}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {result.assumptions.length > 0 && (
                  <div className="p-4 rounded-xl bg-amber-50/80 border border-amber-200 space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                      <AlertTriangle className="w-4 h-4 text-amber-600" />
                      Asumsi &amp; Data Perlu Konfirmasi
                    </div>
                    <ul className="space-y-1.5 text-xs text-amber-950 list-disc pl-4">
                      {result.assumptions.map((a, i) => (
                        <li key={i}>{a}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer Apply Bar */}
        <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
          {result ? (
            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={updateAddons}
                onChange={(e) => setUpdateAddons(e.target.checked)}
                className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
              />
              <span>
                Perbarui juga Biaya Tersembunyi proyek (Heat Treat, Rigging &amp; Jam Design Eng.)
              </span>
            </label>
          ) : (
            <span className="text-xs text-slate-500">
              Hasil analisa dapat langsung diterapkan ke tab <strong>Biaya Manufaktur</strong> &amp; <strong>Sub-Assy</strong>.
            </span>
          )}

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-200/70 rounded-xl"
            >
              Tutup
            </button>
            {result && (
              <button
                type="button"
                disabled={applying}
                onClick={handleApply}
                className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-bold text-white bg-gradient-to-r from-[#D97706] via-[#EA580C] to-[#E11D48] rounded-xl hover:opacity-95 shadow-sm disabled:opacity-60 whitespace-nowrap"
              >
                {applying ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Menerapkan...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Terapkan ke Estimasi Biaya ({result.lineItems.length} item)
                    <ArrowRight className="w-3.5 h-3.5" />
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
