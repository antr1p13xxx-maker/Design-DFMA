import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Clock,
  Pencil,
  Plus,
  Printer,
  Ruler,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { AiSectionAssistModal, GuideAssistCategory } from './AiSectionAssistModal';
import {
  CtqInspectionItem,
  CycleTimeStep,
  EngineeringGuides,
  EngineeringProject,
  FmeaItem,
  MaintainabilityItem,
  PokaYokeItem,
  SafetyErgonomicsItem,
  SiteReadinessItem,
  ToleranceFeaItem,
} from '../types/engineering';

type GuideSubTab = 'fmea' | 'pokaFea' | 'safetyService' | 'cycleTime' | 'ctqSite';

export type EditableGuidesPayload = Omit<EngineeringGuides, 'ownerId' | 'updatedAt'>;

interface Props {
  project: EngineeringProject;
  guides: EngineeringGuides | null;
  canDeleteGuides: boolean;
  onSaveGuides: (next: EditableGuidesPayload) => Promise<void> | void;
  onDeleteGuides: () => Promise<void>;
  onPrintGuides: () => void;
}

function clampRating(val: number): number {
  return Math.max(1, Math.min(10, Math.round(Number(val) || 1)));
}

function rpnColorClass(rpn: number): string {
  if (rpn >= 120) return 'text-rose-700 font-bold';
  if (rpn >= 60) return 'text-amber-600 font-bold';
  return 'text-emerald-700 font-bold';
}

function buildStarterGuides(project: EngineeringProject): EditableGuidesPayload {
  return {
    targetCycleTimeSec: 0,
    fmeaItems: [
      {
        type: 'DFMEA',
        component: '1.0_Main Structure / Frame',
        failureMode: '[ASSUMPTION / PERLU KONFIRMASI] Defleksi berlebih saat beban kerja',
        effect: 'Alignment mekanisme bergeser, kualitas proses menurun',
        cause: 'Profil atau tebal pelat belum terverifikasi beban aktual',
        severity: 7,
        occurrence: 4,
        detection: 4,
        mitigation: 'Verifikasi gaya kerja aktual dan lakukan cek FEA sebelum release 2D',
        status: 'Open',
      },
      {
        type: 'PFMEA',
        component: '2.0_Mekanisme / Proses Utama',
        failureMode: '[ASSUMPTION / PERLU KONFIRMASI] Ketidakstabilan utilitas atau setting',
        effect: 'Cycle tidak konsisten / potensi part NG',
        cause: 'Fluktuasi suplai udara/listrik atau variasi toleransi part masuk',
        severity: 7,
        occurrence: 4,
        detection: 5,
        mitigation: 'Tambahkan sensor konfirmasi akhir langkah & buffer utilitas lokal',
        status: 'Open',
      },
    ],
    pokaYokeItems: [
      {
        station: 'Loading / Nest',
        potentialError: 'Posisi part terbalik atau tidak duduk sempurna',
        pokaYokeDevice: 'Pin locating asimetris + sensor konfirmasi part-present',
        category: 'Pencegahan',
        verified: false,
      },
    ],
    toleranceFeaItems: [
      {
        area: 'Datum Utama Assembly',
        datumAndStackUp: '[ASSUMPTION / PERLU KONFIRMASI] Tetapkan Datum A-B dan cek akumulasi toleransi RSS',
        feaCheckTarget: 'Defleksi kerja aman pada beban 1.5× nominal',
        minFos: 2.0,
        verified: false,
      },
    ],
    safetyItems: [
      {
        category: 'Safety ISO 12100',
        hazard: 'Titik jepit / area gerak mekanisme pada zona operator',
        controlMeasure: 'Guarding interlock / safety sensor sesuai risk assessment mesin',
        standardRef: 'ISO 12100',
        verified: false,
      },
      {
        category: 'Ergonomi',
        hazard: 'Postur kerja membungkuk atau beban angkat berlebih',
        controlMeasure: 'Sesuaikan tinggi area kerja operator ±900 mm (konfirmasi kondisi lapangan)',
        standardRef: 'Standar Ergonomi Lantai',
        verified: false,
      },
      {
        category: 'LOTO',
        hazard: 'Aktivasi tak disengaja saat maintenance / ganti insert',
        controlMeasure: 'Sediakan katup buang udara / isolator utama yang dapat digembok',
        standardRef: 'Prosedur LOTO PT KMIL',
        verified: false,
      },
    ],
    maintainabilityItems: [
      {
        wearPart: '[ASSUMPTION / PERLU KONFIRMASI] Komponen aus utama (insert / bushing / seal)',
        replaceInterval: 'Tetapkan berdasarkan volume produksi / shift',
        accessAndTooling: 'Pastikan akses kunci standar tanpa bongkar frame utama',
        spareCriticality: 'Critical',
        stocked: false,
      },
    ],
    cycleTimeSteps: [
      { stepNo: 1, operation: 'Loading part ke fixture / station', durationSec: 2.0, actor: 'Operator', note: '[ASSUMPTION]' },
      { stepNo: 2, operation: 'Proses utama mesin', durationSec: 3.0, actor: 'Mesin', note: '[ASSUMPTION]' },
      { stepNo: 3, operation: 'Unloading part selesai', durationSec: 1.5, actor: 'Operator', note: '[ASSUMPTION]' },
    ],
    ctqItems: [
      {
        feature: 'Datum flatness dudukan utama',
        specAndGdt: '[ASSUMPTION / PERLU KONFIRMASI] Flatness ≤ 0.10 mm',
        measuringTool: 'Dial Indicator + Straightedge',
        stage: 'Welding',
        checked: false,
      },
      {
        feature: 'Dimensi kritis sub-assembly kerja',
        specAndGdt: `Sesuai drawing final ${project.code}`,
        measuringTool: 'CMM / Micrometer',
        stage: 'CNC',
        checked: false,
      },
    ],
    siteReadinessItems: [
      {
        category: 'Akses & Rigging',
        requirement: 'Konfirmasi lebar pintu masuk, kapasitas forklift/hoist, dan titik angkat M16',
        owner: 'Customer',
        confirmed: false,
      },
      {
        category: 'Listrik',
        requirement: '[ASSUMPTION / PERLU KONFIRMASI] Tegangan, kapasitas MCB, dan grounding area instalasi',
        owner: 'Customer',
        confirmed: false,
      },
      {
        category: 'Leveling Lantai',
        requirement: 'Pengecekan kerataan lantai dan pemasangan leveling pad',
        owner: 'PT KMIL',
        confirmed: false,
      },
    ],
  };
}

export function EngineeringGuidesTab({
  project,
  guides,
  canDeleteGuides,
  onSaveGuides,
  onDeleteGuides,
  onPrintGuides,
}: Props) {
  const [subTab, setSubTab] = useState<GuideSubTab>('fmea');
  const [targetInput, setTargetInput] = useState<string>('0');
  const [initializing, setInitializing] = useState(false);
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false);
  const [showAiAssist, setShowAiAssist] = useState(false);

  // Add & Edit states for all 8 sub-modules
  const [showAddFmea, setShowAddFmea] = useState(false);
  const [newFmea, setNewFmea] = useState<FmeaItem>({
    type: 'DFMEA', component: '', failureMode: '', effect: '', cause: '',
    severity: 6, occurrence: 4, detection: 4, mitigation: '', status: 'Open',
  });
  const [editFmea, setEditFmea] = useState<{ idx: number; item: FmeaItem } | null>(null);

  const [showAddPoka, setShowAddPoka] = useState(false);
  const [newPoka, setNewPoka] = useState<PokaYokeItem>({
    station: '', potentialError: '', pokaYokeDevice: '', category: 'Pencegahan', verified: false,
  });
  const [editPoka, setEditPoka] = useState<{ idx: number; item: PokaYokeItem } | null>(null);

  const [showAddFea, setShowAddFea] = useState(false);
  const [newFea, setNewFea] = useState<ToleranceFeaItem>({
    area: '', datumAndStackUp: '', feaCheckTarget: '', minFos: 2.0, verified: false,
  });
  const [editFea, setEditFea] = useState<{ idx: number; item: ToleranceFeaItem } | null>(null);

  const [showAddSafety, setShowAddSafety] = useState(false);
  const [newSafety, setNewSafety] = useState<SafetyErgonomicsItem>({
    category: 'Safety ISO 12100', hazard: '', controlMeasure: '', standardRef: 'ISO 12100', verified: false,
  });
  const [editSafety, setEditSafety] = useState<{ idx: number; item: SafetyErgonomicsItem } | null>(null);

  const [showAddMaint, setShowAddMaint] = useState(false);
  const [newMaint, setNewMaint] = useState<MaintainabilityItem>({
    wearPart: '', replaceInterval: '', accessAndTooling: '', spareCriticality: 'Critical', stocked: false,
  });
  const [editMaint, setEditMaint] = useState<{ idx: number; item: MaintainabilityItem } | null>(null);

  const [showAddStep, setShowAddStep] = useState(false);
  const [newStep, setNewStep] = useState<CycleTimeStep>({
    stepNo: 1, operation: '', durationSec: 1.0, actor: 'Mesin', note: '',
  });
  const [editStep, setEditStep] = useState<{ idx: number; item: CycleTimeStep } | null>(null);

  const [showAddCtq, setShowAddCtq] = useState(false);
  const [newCtq, setNewCtq] = useState<CtqInspectionItem>({
    feature: '', specAndGdt: '', measuringTool: '', stage: 'CNC', checked: false,
  });
  const [editCtq, setEditCtq] = useState<{ idx: number; item: CtqInspectionItem } | null>(null);

  const [showAddSite, setShowAddSite] = useState(false);
  const [newSite, setNewSite] = useState<SiteReadinessItem>({
    category: 'Akses & Rigging', requirement: '', owner: 'Customer', confirmed: false,
  });
  const [editSite, setEditSite] = useState<{ idx: number; item: SiteReadinessItem } | null>(null);

  useEffect(() => {
    setTargetInput(String(guides?.targetCycleTimeSec ?? 0));
  }, [guides?.targetCycleTimeSec, project.id]);

  if (!guides) {
    return (
      <div className="bg-white border border-rose-200 rounded-2xl p-8 text-center max-w-2xl mx-auto shadow-sm">
        <span className="w-12 h-12 rounded-2xl bg-gradient-to-br from-rose-500 to-violet-600 text-white flex items-center justify-center mx-auto mb-3">
          <ShieldCheck className="w-6 h-6" />
        </span>
        <h2 className="text-base font-bold text-[#0F172A]">
          Panduan Rekayasa &amp; QC Belum Tersedia
        </h2>
        <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
          Proyek ini belum memiliki dokumen DFMEA/PFMEA, Poka-Yoke, Tolerance &amp; FEA,
          Safety ISO 12100/Ergonomi/LOTO, Maintainability, Cycle Time, CTQ Inspection, dan
          Site Readiness. Buat template awal agar seluruh tim dapat mengeditnya secara real-time.
        </p>
        <button
          type="button"
          disabled={initializing}
          onClick={async () => {
            setInitializing(true);
            try {
              await onSaveGuides(buildStarterGuides(project));
            } finally {
              setInitializing(false);
            }
          }}
          className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-gradient-to-r from-[#E11D48] via-[#7C3AED] to-[#2563EB] rounded-xl hover:opacity-95 disabled:opacity-60 shadow-sm"
        >
          <Plus className="w-4 h-4" />
          {initializing ? 'Membuat template...' : 'Buat Template Panduan Standar'}
        </button>
      </div>
    );
  }

  const toPayload = (patch: Partial<EditableGuidesPayload>): EditableGuidesPayload => ({
    guideMode: patch.guideMode ?? guides.guideMode ?? 'core',
    targetCycleTimeSec: patch.targetCycleTimeSec ?? guides.targetCycleTimeSec ?? 0,
    fmeaItems: (patch.fmeaItems ?? guides.fmeaItems ?? []).slice(0, 25),
    pokaYokeItems: (patch.pokaYokeItems ?? guides.pokaYokeItems ?? []).slice(0, 20),
    toleranceFeaItems: (patch.toleranceFeaItems ?? guides.toleranceFeaItems ?? []).slice(0, 20),
    safetyItems: (patch.safetyItems ?? guides.safetyItems ?? []).slice(0, 25),
    maintainabilityItems: (patch.maintainabilityItems ?? guides.maintainabilityItems ?? []).slice(0, 25),
    cycleTimeSteps: (patch.cycleTimeSteps ?? guides.cycleTimeSteps ?? []).slice(0, 25),
    ctqItems: (patch.ctqItems ?? guides.ctqItems ?? []).slice(0, 25),
    siteReadinessItems: (patch.siteReadinessItems ?? guides.siteReadinessItems ?? []).slice(0, 25),
  });

  const guideMode: 'core' | 'full' = guides.guideMode === 'full' ? 'full' : 'core';
  const hasFmea = guides.fmeaItems.length > 0;
  const hasSafety = guides.safetyItems.length > 0;
  const hasCtq = guides.ctqItems.length > 0;
  const mandatoryReady = [hasFmea, hasSafety, hasCtq].filter(Boolean).length;

  const highRpnCount = guides.fmeaItems.filter(
    (f) => f.severity * f.occurrence * f.detection >= 120 && f.status !== 'Mitigated',
  ).length;
  const totalCycleSec = guides.cycleTimeSteps.reduce(
    (sum, s) => sum + (s.actor === 'Paralel' ? 0 : Number(s.durationSec) || 0),
    0,
  );
  const parallelCycleSec = guides.cycleTimeSteps.reduce(
    (sum, s) => sum + (s.actor === 'Paralel' ? Number(s.durationSec) || 0 : 0),
    0,
  );
  const targetSec = Number(guides.targetCycleTimeSec) || 0;
  const overTarget = targetSec > 0 && totalCycleSec > targetSec;
  const verifiedSafetyCount = guides.safetyItems.filter((s) => s.verified).length;
  const checkedCtqCount = guides.ctqItems.filter((c) => c.checked).length;

  const allSubTabs: {
    key: GuideSubTab;
    label: string;
    mandatory?: boolean;
    activeClass: string;
    icon: React.ReactNode;
  }[] = [
    { key: 'fmea', label: `DFMEA & PFMEA (${guides.fmeaItems.length})`, mandatory: true, activeClass: 'bg-gradient-to-r from-rose-500 to-pink-500 text-white shadow-sm', icon: <AlertTriangle className="w-3.5 h-3.5" /> },
    { key: 'safetyService', label: guideMode === 'core' ? `Safety & LOTO (${guides.safetyItems.length})` : 'Safety & Service', mandatory: true, activeClass: 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-sm', icon: <ShieldAlert className="w-3.5 h-3.5" /> },
    { key: 'ctqSite', label: guideMode === 'core' ? `CTQ & QC (${guides.ctqItems.length})` : 'CTQ & Instalasi', mandatory: true, activeClass: 'bg-gradient-to-r from-sky-600 to-blue-600 text-white shadow-sm', icon: <Wrench className="w-3.5 h-3.5" /> },
    { key: 'pokaFea', label: 'Poka-Yoke & FEA', activeClass: 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-sm', icon: <Ruler className="w-3.5 h-3.5" /> },
    { key: 'cycleTime', label: 'Cycle Time', activeClass: 'bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-sm', icon: <Clock className="w-3.5 h-3.5" /> },
  ];
  const subTabs = guideMode === 'core' ? allSubTabs.filter((t) => t.mandatory) : allSubTabs;
  const effectiveSubTab: GuideSubTab =
    guideMode === 'core' && (subTab === 'pokaFea' || subTab === 'cycleTime') ? 'fmea' : subTab;

  const handleSaveTargetCycle = () => {
    const num = Math.max(0, Math.min(36000, Number(targetInput) || 0));
    if (num !== guides.targetCycleTimeSec) {
      onSaveGuides(toPayload({ targetCycleTimeSec: num }));
    }
  };

  return (
    <div className="space-y-5">
      {/* Colorful KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl px-4 py-3.5 bg-gradient-to-br from-rose-500 to-pink-600 text-white shadow-sm">
          <div className="text-[11px] font-medium text-rose-100">RPN Tinggi Terbuka (≥120)</div>
          <div className="text-2xl font-mono tabular-nums font-bold mt-0.5">{highRpnCount}</div>
        </div>
        <div className={`rounded-2xl px-4 py-3.5 text-white shadow-sm bg-gradient-to-br ${overTarget ? 'from-red-600 to-rose-600' : 'from-amber-500 to-orange-500'}`}>
          <div className="text-[11px] font-medium text-amber-100">Cycle Time Aktual / Target</div>
          <div className="text-2xl font-mono tabular-nums font-bold mt-0.5">
            {totalCycleSec.toFixed(1)}s{' '}
            <span className="text-xs font-normal text-white/80">
              / {targetSec > 0 ? `${targetSec.toFixed(1)}s` : '—'}
            </span>
          </div>
        </div>
        <div className="rounded-2xl px-4 py-3.5 bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-sm">
          <div className="text-[11px] font-medium text-emerald-100">Safety / Ergonomi / LOTO</div>
          <div className="text-2xl font-mono tabular-nums font-bold mt-0.5">
            {verifiedSafetyCount}/{guides.safetyItems.length}
          </div>
        </div>
        <div className="rounded-2xl px-4 py-3.5 bg-gradient-to-br from-sky-500 to-indigo-600 text-white shadow-sm">
          <div className="text-[11px] font-medium text-sky-100">CTQ Inspection Checked</div>
          <div className="text-2xl font-mono tabular-nums font-bold mt-0.5">
            {checkedCtqCount}/{guides.ctqItems.length}
          </div>
        </div>
      </div>

      {/* Anti Feature-Fatigue Mode Switch & 3-Mandatory Readiness */}
      <div className="bg-white border border-indigo-200/80 rounded-2xl px-4 py-3 shadow-sm flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="font-bold text-[#0F172A]">
            Kesiapan 3 Data Wajib:{' '}
            <span className={mandatoryReady === 3 ? 'text-emerald-700 font-mono' : 'text-amber-700 font-mono'}>
              {mandatoryReady}/3
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <span className={hasFmea ? 'text-emerald-700 font-semibold' : 'text-slate-400'}>
              {hasFmea ? '✓' : '○'} DFMEA/PFMEA
            </span>
            <span className={hasSafety ? 'text-emerald-700 font-semibold' : 'text-slate-400'}>
              {hasSafety ? '✓' : '○'} Safety/LOTO
            </span>
            <span className={hasCtq ? 'text-emerald-700 font-semibold' : 'text-slate-400'}>
              {hasCtq ? '✓' : '○'} CTQ/QC
            </span>
          </div>
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-indigo-50 border border-indigo-100 rounded-xl self-start md:self-auto">
          <button
            type="button"
            onClick={() => {
              if (guideMode !== 'core') {
                onSaveGuides(toPayload({ guideMode: 'core' }));
                if (subTab === 'pokaFea' || subTab === 'cycleTime') setSubTab('fmea');
              }
            }}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              guideMode === 'core'
                ? 'bg-gradient-to-r from-[#4F46E5] to-[#2563EB] text-white shadow-sm'
                : 'text-indigo-800 hover:bg-white/70'
            }`}
          >
            Ringkas (3 Wajib)
          </button>
          <button
            type="button"
            onClick={() => {
              if (guideMode !== 'full') {
                onSaveGuides(toPayload({ guideMode: 'full' }));
              }
            }}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              guideMode === 'full'
                ? 'bg-gradient-to-r from-[#7C3AED] to-[#EC4899] text-white shadow-sm'
                : 'text-indigo-800 hover:bg-white/70'
            }`}
          >
            Lengkap (8 Modul SPM)
          </button>
        </div>
      </div>

      {/* Main Container with Colorful Sub-Tab Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
        <div className="border-b border-slate-200 px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 bg-slate-50/80">
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {subTabs.map((t) => {
              const active = effectiveSubTab === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setSubTab(t.key)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap shrink-0 ${
                    active
                      ? t.activeClass
                      : 'text-slate-600 hover:bg-white hover:text-slate-900'
                  }`}
                >
                  {t.icon}
                  <span>{t.label}</span>
                  <span
                    className={`text-[9px] font-mono uppercase tracking-wider px-1 py-0.5 rounded ${
                      active
                        ? 'bg-white/25 text-white'
                        : t.mandatory
                          ? 'bg-rose-100 text-rose-700'
                          : 'bg-slate-200/80 text-slate-600'
                    }`}
                  >
                    {t.mandatory ? 'Wajib' : 'Opsional'}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowAiAssist(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-indigo-800 bg-indigo-50 border border-indigo-200 rounded-lg hover:bg-indigo-100 whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Bantu Isi AI
            </button>
            <button
              type="button"
              onClick={onPrintGuides}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg hover:bg-rose-100 whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak PDF (8 Modul)
            </button>
            {canDeleteGuides && (
              confirmDeleteAll ? (
                <>
                  <button
                    type="button"
                    onClick={async () => {
                      await onDeleteGuides();
                      setConfirmDeleteAll(false);
                    }}
                    className="px-2.5 py-1 text-xs font-semibold text-white bg-rose-600 rounded-lg"
                  >
                    Hapus Semua
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteAll(false)}
                    className="px-2 py-1 text-xs text-slate-500"
                  >
                    Batal
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteAll(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50 rounded-lg"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Reset Panduan
                </button>
              )
            )}
          </div>
        </div>

        <div className="p-4 sm:p-5">
          {/* 1. DFMEA & PFMEA */}
          {effectiveSubTab === 'fmea' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-[#0F172A]">DFMEA &amp; PFMEA (Auto-RPN)</h3>
                  <p className="text-xs text-slate-500">
                    RPN = S × O × D. Klik ikon pensil untuk mengedit semua teks, atau ikon sampah untuk menghapus.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddFmea((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-gradient-to-r from-rose-500 to-pink-600 rounded-lg whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Tambah Risiko
                </button>
              </div>

              {showAddFmea && (
                <div className="p-3.5 bg-rose-50/50 border border-rose-200 rounded-xl grid grid-cols-1 md:grid-cols-6 gap-2.5 text-xs">
                  <select
                    value={newFmea.type}
                    onChange={(e) => setNewFmea({ ...newFmea, type: e.target.value as 'DFMEA' | 'PFMEA' })}
                    className="px-2.5 py-1.5 bg-white border border-rose-200 rounded-lg"
                  >
                    <option value="DFMEA">DFMEA</option>
                    <option value="PFMEA">PFMEA</option>
                  </select>
                  <input placeholder="Komponen" value={newFmea.component} onChange={(e) => setNewFmea({ ...newFmea, component: e.target.value })} className="px-2.5 py-1.5 bg-white border border-rose-200 rounded-lg md:col-span-2" />
                  <input placeholder="Failure Mode" value={newFmea.failureMode} onChange={(e) => setNewFmea({ ...newFmea, failureMode: e.target.value })} className="px-2.5 py-1.5 bg-white border border-rose-200 rounded-lg md:col-span-3" />
                  <input placeholder="Effect / Dampak" value={newFmea.effect} onChange={(e) => setNewFmea({ ...newFmea, effect: e.target.value })} className="px-2.5 py-1.5 bg-white border border-rose-200 rounded-lg md:col-span-3" />
                  <input placeholder="Potential Cause" value={newFmea.cause} onChange={(e) => setNewFmea({ ...newFmea, cause: e.target.value })} className="px-2.5 py-1.5 bg-white border border-rose-200 rounded-lg md:col-span-3" />
                  <label className="flex items-center gap-1.5">S <input type="number" min={1} max={10} value={newFmea.severity} onChange={(e) => setNewFmea({ ...newFmea, severity: clampRating(Number(e.target.value)) })} className="w-14 px-2 py-1 bg-white border border-rose-200 rounded font-mono" /></label>
                  <label className="flex items-center gap-1.5">O <input type="number" min={1} max={10} value={newFmea.occurrence} onChange={(e) => setNewFmea({ ...newFmea, occurrence: clampRating(Number(e.target.value)) })} className="w-14 px-2 py-1 bg-white border border-rose-200 rounded font-mono" /></label>
                  <label className="flex items-center gap-1.5">D <input type="number" min={1} max={10} value={newFmea.detection} onChange={(e) => setNewFmea({ ...newFmea, detection: clampRating(Number(e.target.value)) })} className="w-14 px-2 py-1 bg-white border border-rose-200 rounded font-mono" /></label>
                  <input placeholder="Mitigasi" value={newFmea.mitigation} onChange={(e) => setNewFmea({ ...newFmea, mitigation: e.target.value })} className="px-2.5 py-1.5 bg-white border border-rose-200 rounded-lg md:col-span-3" />
                  <div className="md:col-span-6 flex justify-end gap-2">
                    <button type="button" onClick={() => setShowAddFmea(false)} className="px-3 py-1 text-slate-500">Batal</button>
                    <button
                      type="button"
                      onClick={() => {
                        if (!newFmea.component.trim() || !newFmea.failureMode.trim()) return;
                        onSaveGuides(toPayload({ fmeaItems: [...guides.fmeaItems, { ...newFmea, status: 'Open' }] }));
                        setNewFmea({ type: 'DFMEA', component: '', failureMode: '', effect: '', cause: '', severity: 6, occurrence: 4, detection: 4, mitigation: '', status: 'Open' });
                        setShowAddFmea(false);
                      }}
                      className="px-3.5 py-1.5 text-white bg-rose-600 rounded-lg font-semibold"
                    >
                      Simpan Item
                    </button>
                  </div>
                </div>
              )}

              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-rose-100 bg-rose-50/60 text-left text-rose-900">
                      <th className="py-2 px-3 font-bold">Tipe &amp; Komponen</th>
                      <th className="py-2 px-3 font-bold">Failure Mode / Dampak / Sebab</th>
                      <th className="py-2 px-1.5 font-bold text-center">S</th>
                      <th className="py-2 px-1.5 font-bold text-center">O</th>
                      <th className="py-2 px-1.5 font-bold text-center">D</th>
                      <th className="py-2 px-2 font-bold text-center">RPN</th>
                      <th className="py-2 px-3 font-bold">Mitigasi</th>
                      <th className="py-2 px-3 font-bold text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {guides.fmeaItems.map((item, idx) => {
                      const isEd = editFmea?.idx === idx;
                      const rpn = item.severity * item.occurrence * item.detection;
                      const mitigated = item.status === 'Mitigated';
                      if (isEd && editFmea) {
                        const d = editFmea.item;
                        return (
                          <tr key={idx} className="bg-rose-50/40">
                            <td className="p-2 space-y-1 align-top">
                              <select value={d.type} onChange={(e) => setEditFmea({ idx, item: { ...d, type: e.target.value as 'DFMEA' | 'PFMEA' } })} className="w-full px-2 py-1 bg-white border border-rose-300 rounded">
                                <option value="DFMEA">DFMEA</option>
                                <option value="PFMEA">PFMEA</option>
                              </select>
                              <input value={d.component} onChange={(e) => setEditFmea({ idx, item: { ...d, component: e.target.value } })} className="w-full px-2 py-1 bg-white border border-rose-300 rounded" />
                            </td>
                            <td className="p-2 space-y-1 align-top">
                              <input value={d.failureMode} onChange={(e) => setEditFmea({ idx, item: { ...d, failureMode: e.target.value } })} placeholder="Failure Mode" className="w-full px-2 py-1 bg-white border border-rose-300 rounded" />
                              <input value={d.effect} onChange={(e) => setEditFmea({ idx, item: { ...d, effect: e.target.value } })} placeholder="Effect" className="w-full px-2 py-1 bg-white border border-rose-300 rounded" />
                              <input value={d.cause} onChange={(e) => setEditFmea({ idx, item: { ...d, cause: e.target.value } })} placeholder="Cause" className="w-full px-2 py-1 bg-white border border-rose-300 rounded" />
                            </td>
                            {(['severity', 'occurrence', 'detection'] as const).map((k) => (
                              <td key={k} className="p-1 align-top text-center">
                                <input type="number" min={1} max={10} value={d[k]} onChange={(e) => setEditFmea({ idx, item: { ...d, [k]: clampRating(Number(e.target.value)) } })} className="w-11 px-1 py-1 text-center font-mono bg-white border border-rose-300 rounded" />
                              </td>
                            ))}
                            <td className={`p-2 text-center align-top font-mono ${rpnColorClass(d.severity * d.occurrence * d.detection)}`}>
                              {d.severity * d.occurrence * d.detection}
                            </td>
                            <td className="p-2 align-top">
                              <textarea rows={3} value={d.mitigation} onChange={(e) => setEditFmea({ idx, item: { ...d, mitigation: e.target.value } })} className="w-full px-2 py-1 bg-white border border-rose-300 rounded" />
                            </td>
                            <td className="p-2 align-top text-right whitespace-nowrap">
                              <button type="button" onClick={() => { onSaveGuides(toPayload({ fmeaItems: guides.fmeaItems.map((x, i) => (i === idx ? d : x)) })); setEditFmea(null); }} className="p-1 text-emerald-600 hover:bg-emerald-50 rounded"><Check className="w-4 h-4" /></button>
                              <button type="button" onClick={() => setEditFmea(null)} className="p-1 text-slate-500"><X className="w-4 h-4" /></button>
                            </td>
                          </tr>
                        );
                      }
                      return (
                        <tr key={idx} className={mitigated ? 'bg-slate-50/70 text-slate-500' : 'hover:bg-rose-50/20'}>
                          <td className="py-3 px-3 align-top min-w-[140px]">
                            <div className="font-mono text-[11px] font-bold text-rose-600">{item.type}</div>
                            <div className="font-semibold text-[#0F172A]">{item.component}</div>
                          </td>
                          <td className="py-3 px-3 align-top min-w-[220px] space-y-0.5">
                            <div className="font-medium text-[#0F172A]">{item.failureMode}</div>
                            <div className="text-[11px] text-slate-500">Dampak: {item.effect}</div>
                            <div className="text-[11px] text-slate-500">Sebab: {item.cause}</div>
                          </td>
                          <td className="py-3 px-1.5 align-top text-center font-mono tabular-nums">{item.severity}</td>
                          <td className="py-3 px-1.5 align-top text-center font-mono tabular-nums">{item.occurrence}</td>
                          <td className="py-3 px-1.5 align-top text-center font-mono tabular-nums">{item.detection}</td>
                          <td className={`py-3 px-2 align-top text-center font-mono tabular-nums text-sm ${rpnColorClass(rpn)}`}>{rpn}</td>
                          <td className="py-3 px-3 align-top min-w-[170px] text-slate-700">{item.mitigation}</td>
                          <td className="py-3 px-3 align-top text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => onSaveGuides(toPayload({ fmeaItems: guides.fmeaItems.map((f, i) => i === idx ? { ...f, status: mitigated ? 'Open' : 'Mitigated' } : f) }))}
                                className={`px-2 py-1 text-[11px] font-semibold rounded border ${mitigated ? 'border-emerald-200 text-emerald-700 bg-emerald-50' : 'border-slate-200 text-slate-700 bg-white'}`}
                              >
                                {mitigated ? 'Mitigated' : 'Open'}
                              </button>
                              <button type="button" onClick={() => setEditFmea({ idx, item: { ...item } })} className="p-1 text-indigo-500 hover:bg-indigo-50 rounded" aria-label="Edit FMEA"><Pencil className="w-3.5 h-3.5" /></button>
                              <button type="button" onClick={() => onSaveGuides(toPayload({ fmeaItems: guides.fmeaItems.filter((_, i) => i !== idx) }))} className="p-1 text-rose-500 hover:bg-rose-50 rounded" aria-label="Hapus FMEA"><Trash2 className="w-3.5 h-3.5" /></button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 2. Poka-Yoke & Tolerance/FEA */}
          {effectiveSubTab === 'pokaFea' && (
            <div className="space-y-7">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-violet-900">Poka-Yoke (Mistake-Proofing)</h3>
                  <button type="button" onClick={() => setShowAddPoka((v) => !v)} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-violet-600 rounded-lg">
                    <Plus className="w-3.5 h-3.5" /> Tambah Poka-Yoke
                  </button>
                </div>
                {showAddPoka && (
                  <div className="p-3 bg-violet-50/50 border border-violet-200 rounded-xl grid grid-cols-1 md:grid-cols-4 gap-2 text-xs">
                    <input placeholder="Station / Area" value={newPoka.station} onChange={(e) => setNewPoka({ ...newPoka, station: e.target.value })} className="px-2.5 py-1.5 bg-white border border-violet-200 rounded-lg" />
                    <input placeholder="Potensi Kesalahan" value={newPoka.potentialError} onChange={(e) => setNewPoka({ ...newPoka, potentialError: e.target.value })} className="px-2.5 py-1.5 bg-white border border-violet-200 rounded-lg" />
                    <input placeholder="Solusi Poka-Yoke" value={newPoka.pokaYokeDevice} onChange={(e) => setNewPoka({ ...newPoka, pokaYokeDevice: e.target.value })} className="px-2.5 py-1.5 bg-white border border-violet-200 rounded-lg" />
                    <div className="flex gap-2">
                      <select value={newPoka.category} onChange={(e) => setNewPoka({ ...newPoka, category: e.target.value as 'Pencegahan' | 'Deteksi' })} className="flex-1 px-2 py-1.5 bg-white border border-violet-200 rounded-lg">
                        <option value="Pencegahan">Pencegahan</option>
                        <option value="Deteksi">Deteksi</option>
                      </select>
                      <button type="button" onClick={() => { if (!newPoka.station.trim()) return; onSaveGuides(toPayload({ pokaYokeItems: [...guides.pokaYokeItems, { ...newPoka, verified: false }] })); setNewPoka({ station: '', potentialError: '', pokaYokeDevice: '', category: 'Pencegahan', verified: false }); setShowAddPoka(false); }} className="px-3 py-1.5 text-white bg-violet-600 rounded-lg font-semibold">Simpan</button>
                    </div>
                  </div>
                )}
                <div className="divide-y divide-slate-100 border-t border-b border-violet-100">
                  {guides.pokaYokeItems.map((item, idx) =>
                    editPoka?.idx === idx ? (
                      <div key={idx} className="py-2.5 grid grid-cols-1 md:grid-cols-4 gap-2 text-xs bg-violet-50/40 px-2">
                        <input value={editPoka.item.station} onChange={(e) => setEditPoka({ idx, item: { ...editPoka.item, station: e.target.value } })} className="px-2 py-1 bg-white border border-violet-300 rounded" />
                        <input value={editPoka.item.potentialError} onChange={(e) => setEditPoka({ idx, item: { ...editPoka.item, potentialError: e.target.value } })} className="px-2 py-1 bg-white border border-violet-300 rounded" />
                        <input value={editPoka.item.pokaYokeDevice} onChange={(e) => setEditPoka({ idx, item: { ...editPoka.item, pokaYokeDevice: e.target.value } })} className="px-2 py-1 bg-white border border-violet-300 rounded" />
                        <div className="flex items-center gap-1">
                          <select value={editPoka.item.category} onChange={(e) => setEditPoka({ idx, item: { ...editPoka.item, category: e.target.value as 'Pencegahan' | 'Deteksi' } })} className="flex-1 px-2 py-1 bg-white border border-violet-300 rounded">
                            <option value="Pencegahan">Pencegahan</option>
                            <option value="Deteksi">Deteksi</option>
                          </select>
                          <button type="button" onClick={() => { onSaveGuides(toPayload({ pokaYokeItems: guides.pokaYokeItems.map((x, i) => (i === idx ? editPoka.item : x)) })); setEditPoka(null); }} className="p-1 text-emerald-600"><Check className="w-4 h-4" /></button>
                          <button type="button" onClick={() => setEditPoka(null)} className="p-1 text-slate-500"><X className="w-4 h-4" /></button>
                        </div>
                      </div>
                    ) : (
                      <div key={idx} className="py-3 flex items-start justify-between gap-3 text-xs">
                        <button type="button" onClick={() => onSaveGuides(toPayload({ pokaYokeItems: guides.pokaYokeItems.map((p, i) => i === idx ? { ...p, verified: !p.verified } : p) }))} className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 ${item.verified ? 'bg-emerald-600 border-emerald-600 text-white' : 'border-slate-300 bg-white'}`}>
                          {item.verified && <Check className="w-3 h-3" />}
                        </button>
                        <div className="flex-1 grid grid-cols-1 md:grid-cols-3 gap-2">
                          <div><div className="font-bold text-[#0F172A]">{item.station}</div><div className="text-[11px] font-mono text-violet-700">{item.category}</div></div>
                          <div className="text-slate-600">{item.potentialError}</div>
                          <div className={item.verified ? 'text-slate-400 line-through' : 'text-[#0F172A] font-medium'}>{item.pokaYokeDevice}</div>
                        </div>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button type="button" onClick={() => setEditPoka({ idx, item: { ...item } })} className="p-1 text-indigo-500 hover:bg-indigo-50 rounded"><Pencil className="w-3.5 h-3.5" /></button>
                          <button type="button" onClick={() => onSaveGuides(toPayload({ pokaYokeItems: guides.pokaYokeItems.filter((_, i) => i !== idx) }))} className="p-1 text-rose-500 hover:bg-rose-50 rounded"><Trash2 className="w-3.5 h-3.5" /></button>
                        </div>
                      </div>
                    ),
                  )}
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-indigo-900">Tolerance Stack-Up &amp; FEA / FoS</h3>
                  <button type="button" onClick={() => setShowAddFea((v) => !v)} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-indigo-600 rounded-lg">
                    <Plus className="w-3.5 h-3.5" /> Tambah Target
                  </button>
                </div>
                {showAddFea && (
                  <div className="p-3 bg-indigo-50/50 border border-indigo-200 rounded-xl grid grid-cols-1 md:grid-cols-4 gap-2 text-xs">
                    <input placeholder="Area" value={newFea.area} onChange={(e) => setNewFea({ ...newFea, area: e.target.value })} className="px-2.5 py-1.5 bg-white border border-indigo-200 rounded-lg" />
                    <input placeholder="Datum & Stack-Up" value={newFea.datumAndStackUp} onChange={(e) => setNewFea({ ...newFea, datumAndStackUp: e.target.value })} className="px-2.5 py-1.5 bg-white border border-indigo-200 rounded-lg" />
                    <input placeholder="Target FEA" value={newFea.feaCheckTarget} onChange={(e) => setNewFea({ ...newFea, feaCheckTarget: e.target.value })} className="px-2.5 py-1.5 bg-white border border-indigo-200 rounded-lg" />
                    <div className="flex gap-2">
                      <input type="number" step={0.1} min={1} value={newFea.minFos} onChange={(e) => setNewFea({ ...newFea, minFos: Number(e.target.value) || 1.5 })} className="w-20 px-2 py-1.5 bg-white border border-indigo-200 rounded-lg font-mono" />
                      <button type="button" onClick={() => { if (!newFea.area.trim()) return; onSaveGuides(toPayload({ toleranceFeaItems: [...guides.toleranceFeaItems, { ...newFea, verified: false }] })); setNewFea({ area: '', datumAndStackUp: '', feaCheckTarget: '', minFos: 2.0, verified: false }); setShowAddFea(false); }} className="flex-1 px-3 py-1.5 text-white bg-indigo-600 rounded-lg font-semibold">Simpan</button>
                    </div>
                  </div>
                )}
                <div className="overflow-x-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-indigo-100 bg-indigo-50/60 text-left text-indigo-900">
                        <th className="py-2 px-2 w-8">OK</th>
                        <th className="py-2 px-2">Area</th>
                        <th className="py-2 px-2">Datum &amp; Stack-Up</th>
                        <th className="py-2 px-2">Target FEA</th>
                        <th className="py-2 px-2 text-right">Min FoS</th>
                        <th className="py-2 px-2 text-right w-20">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {guides.toleranceFeaItems.map((item, idx) =>
                        editFea?.idx === idx ? (
                          <tr key={idx} className="bg-indigo-50/40">
                            <td />
                            <td className="p-1.5"><input value={editFea.item.area} onChange={(e) => setEditFea({ idx, item: { ...editFea.item, area: e.target.value } })} className="w-full px-2 py-1 bg-white border border-indigo-300 rounded" /></td>
                            <td className="p-1.5"><input value={editFea.item.datumAndStackUp} onChange={(e) => setEditFea({ idx, item: { ...editFea.item, datumAndStackUp: e.target.value } })} className="w-full px-2 py-1 bg-white border border-indigo-300 rounded" /></td>
                            <td className="p-1.5"><input value={editFea.item.feaCheckTarget} onChange={(e) => setEditFea({ idx, item: { ...editFea.item, feaCheckTarget: e.target.value } })} className="w-full px-2 py-1 bg-white border border-indigo-300 rounded" /></td>
                            <td className="p-1.5"><input type="number" step={0.1} value={editFea.item.minFos} onChange={(e) => setEditFea({ idx, item: { ...editFea.item, minFos: Number(e.target.value) || 1 } })} className="w-16 px-1.5 py-1 text-right font-mono bg-white border border-indigo-300 rounded" /></td>
                            <td className="p-1.5 text-right whitespace-nowrap">
                              <button type="button" onClick={() => { onSaveGuides(toPayload({ toleranceFeaItems: guides.toleranceFeaItems.map((x, i) => (i === idx ? editFea.item : x)) })); setEditFea(null); }} className="p-1 text-emerald-600"><Check className="w-4 h-4" /></button>
                              <button type="button" onClick={() => setEditFea(null)} className="p-1 text-slate-500"><X className="w-4 h-4" /></button>
                            </td>
                          </tr>
                        ) : (
                          <tr key={idx}>
                            <td className="py-3 px-2"><button type="button" onClick={() => onSaveGuides(toPayload({ toleranceFeaItems: guides.toleranceFeaItems.map((t, i) => i === idx ? { ...t, verified: !t.verified } : t) }))} className={`w-4 h-4 rounded border flex items-center justify-center ${item.verified ? 'bg-emerald-600 border-emerald-600 text-white' : 'border-slate-300 bg-white'}`}>{item.verified && <Check className="w-3 h-3" />}</button></td>
                            <td className="py-3 px-2 font-bold text-[#0F172A]">{item.area}</td>
                            <td className="py-3 px-2 text-slate-600">{item.datumAndStackUp}</td>
                            <td className="py-3 px-2 text-slate-700">{item.feaCheckTarget}</td>
                            <td className="py-3 px-2 text-right font-mono font-bold text-indigo-700">{Number(item.minFos).toFixed(1)}×</td>
                            <td className="py-3 px-2 text-right whitespace-nowrap">
                              <button type="button" onClick={() => setEditFea({ idx, item: { ...item } })} className="p-1 text-indigo-500 hover:bg-indigo-50 rounded"><Pencil className="w-3.5 h-3.5" /></button>
                              <button type="button" onClick={() => onSaveGuides(toPayload({ toleranceFeaItems: guides.toleranceFeaItems.filter((_, i) => i !== idx) }))} className="p-1 text-rose-500 hover:bg-rose-50 rounded"><Trash2 className="w-3.5 h-3.5" /></button>
                            </td>
                          </tr>
                        ),
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* 3. Safety & Maintainability */}
          {effectiveSubTab === 'safetyService' && (
            <div className="space-y-7">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-emerald-900">Machine Safety, Ergonomi &amp; LOTO</h3>
                  <button type="button" onClick={() => setShowAddSafety((v) => !v)} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 rounded-lg">
                    <Plus className="w-3.5 h-3.5" /> Tambah Safety
                  </button>
                </div>
                {showAddSafety && (
                  <div className="p-3 bg-emerald-50/50 border border-emerald-200 rounded-xl grid grid-cols-1 md:grid-cols-4 gap-2 text-xs">
                    <select value={newSafety.category} onChange={(e) => setNewSafety({ ...newSafety, category: e.target.value as SafetyErgonomicsItem['category'] })} className="px-2 py-1.5 bg-white border border-emerald-200 rounded-lg">
                      <option value="Safety ISO 12100">Safety ISO 12100</option>
                      <option value="Ergonomi">Ergonomi</option>
                      <option value="LOTO">LOTO</option>
                    </select>
                    <input placeholder="Hazard" value={newSafety.hazard} onChange={(e) => setNewSafety({ ...newSafety, hazard: e.target.value })} className="px-2.5 py-1.5 bg-white border border-emerald-200 rounded-lg" />
                    <input placeholder="Pengendalian" value={newSafety.controlMeasure} onChange={(e) => setNewSafety({ ...newSafety, controlMeasure: e.target.value })} className="px-2.5 py-1.5 bg-white border border-emerald-200 rounded-lg" />
                    <div className="flex gap-2">
                      <input placeholder="Standar" value={newSafety.standardRef} onChange={(e) => setNewSafety({ ...newSafety, standardRef: e.target.value })} className="flex-1 px-2 py-1.5 bg-white border border-emerald-200 rounded-lg" />
                      <button type="button" onClick={() => { if (!newSafety.hazard.trim()) return; onSaveGuides(toPayload({ safetyItems: [...guides.safetyItems, { ...newSafety, verified: false }] })); setNewSafety({ category: 'Safety ISO 12100', hazard: '', controlMeasure: '', standardRef: 'ISO 12100', verified: false }); setShowAddSafety(false); }} className="px-3 py-1.5 text-white bg-emerald-600 rounded-lg font-semibold">Simpan</button>
                    </div>
                  </div>
                )}
                <div className="divide-y divide-slate-100 border-t border-b border-emerald-100">
                  {guides.safetyItems.map((item, idx) =>
                    editSafety?.idx === idx ? (
                      <div key={idx} className="py-2.5 px-2 bg-emerald-50/40 grid grid-cols-1 md:grid-cols-4 gap-2 text-xs">
                        <select value={editSafety.item.category} onChange={(e) => setEditSafety({ idx, item: { ...editSafety.item, category: e.target.value as SafetyErgonomicsItem['category'] } })} className="px-2 py-1 bg-white border border-emerald-300 rounded">
                          <option value="Safety ISO 12100">Safety ISO 12100</option>
                          <option value="Ergonomi">Ergonomi</option>
                          <option value="LOTO">LOTO</option>
                        </select>
                        <input value={editSafety.item.hazard} onChange={(e) => setEditSafety({ idx, item: { ...editSafety.item, hazard: e.target.value } })} className="px-2 py-1 bg-white border border-emerald-300 rounded" />
                        <input value={editSafety.item.controlMeasure} onChange={(e) => setEditSafety({ idx, item: { ...editSafety.item, controlMeasure: e.target.value } })} className="px-2 py-1 bg-white border border-emerald-300 rounded" />
                        <div className="flex items-center gap-1">
                          <input value={editSafety.item.standardRef} onChange={(e) => setEditSafety({ idx, item: { ...editSafety.item, standardRef: e.target.value } })} className="flex-1 px-2 py-1 bg-white border border-emerald-300 rounded" />
                          <button type="button" onClick={() => { onSaveGuides(toPayload({ safetyItems: guides.safetyItems.map((x, i) => (i === idx ? editSafety.item : x)) })); setEditSafety(null); }} className="p-1 text-emerald-600"><Check className="w-4 h-4" /></button>
                          <button type="button" onClick={() => setEditSafety(null)} className="p-1 text-slate-500"><X className="w-4 h-4" /></button>
                        </div>
                      </div>
                    ) : (
                      <div key={idx} className="py-3 flex items-start justify-between gap-3 text-xs">
                        <button type="button" onClick={() => onSaveGuides(toPayload({ safetyItems: guides.safetyItems.map((s, i) => i === idx ? { ...s, verified: !s.verified } : s) }))} className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 ${item.verified ? 'bg-emerald-600 border-emerald-600 text-white' : 'border-slate-300 bg-white'}`}>
                          {item.verified && <Check className="w-3 h-3" />}
                        </button>
                        <div className="flex-1 grid grid-cols-1 md:grid-cols-12 gap-2">
                          <div className="md:col-span-3"><div className="font-bold text-emerald-900">{item.category}</div><div className="text-[11px] font-mono text-slate-500">{item.standardRef}</div></div>
                          <div className="md:col-span-4 text-rose-700 font-medium">{item.hazard}</div>
                          <div className={`md:col-span-5 ${item.verified ? 'text-slate-400 line-through' : 'text-[#0F172A]'}`}>{item.controlMeasure}</div>
                        </div>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button type="button" onClick={() => setEditSafety({ idx, item: { ...item } })} className="p-1 text-indigo-500 hover:bg-indigo-50 rounded"><Pencil className="w-3.5 h-3.5" /></button>
                          <button type="button" onClick={() => onSaveGuides(toPayload({ safetyItems: guides.safetyItems.filter((_, i) => i !== idx) }))} className="p-1 text-rose-500 hover:bg-rose-50 rounded"><Trash2 className="w-3.5 h-3.5" /></button>
                        </div>
                      </div>
                    ),
                  )}
                </div>
              </div>

              {guideMode === 'full' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-teal-900">Maintainability &amp; Wear Parts (DFS)</h3>
                  <button type="button" onClick={() => setShowAddMaint((v) => !v)} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-teal-600 rounded-lg">
                    <Plus className="w-3.5 h-3.5" /> Tambah Wear Part
                  </button>
                </div>
                {showAddMaint && (
                  <div className="p-3 bg-teal-50/50 border border-teal-200 rounded-xl grid grid-cols-1 md:grid-cols-4 gap-2 text-xs">
                    <input placeholder="Wear Part" value={newMaint.wearPart} onChange={(e) => setNewMaint({ ...newMaint, wearPart: e.target.value })} className="px-2.5 py-1.5 bg-white border border-teal-200 rounded-lg" />
                    <input placeholder="Interval" value={newMaint.replaceInterval} onChange={(e) => setNewMaint({ ...newMaint, replaceInterval: e.target.value })} className="px-2.5 py-1.5 bg-white border border-teal-200 rounded-lg" />
                    <input placeholder="Akses & Tooling" value={newMaint.accessAndTooling} onChange={(e) => setNewMaint({ ...newMaint, accessAndTooling: e.target.value })} className="px-2.5 py-1.5 bg-white border border-teal-200 rounded-lg" />
                    <div className="flex gap-2">
                      <select value={newMaint.spareCriticality} onChange={(e) => setNewMaint({ ...newMaint, spareCriticality: e.target.value as 'Critical' | 'Normal' })} className="flex-1 px-2 py-1.5 bg-white border border-teal-200 rounded-lg">
                        <option value="Critical">Critical</option>
                        <option value="Normal">Normal</option>
                      </select>
                      <button type="button" onClick={() => { if (!newMaint.wearPart.trim()) return; onSaveGuides(toPayload({ maintainabilityItems: [...guides.maintainabilityItems, { ...newMaint, stocked: false }] })); setNewMaint({ wearPart: '', replaceInterval: '', accessAndTooling: '', spareCriticality: 'Critical', stocked: false }); setShowAddMaint(false); }} className="px-3 py-1.5 text-white bg-teal-600 rounded-lg font-semibold">Simpan</button>
                    </div>
                  </div>
                )}
                <div className="overflow-x-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-teal-100 bg-teal-50/60 text-left text-teal-900">
                        <th className="py-2 px-2">Wear Part</th>
                        <th className="py-2 px-2">Interval</th>
                        <th className="py-2 px-2">Akses &amp; Tooling</th>
                        <th className="py-2 px-2">Prioritas</th>
                        <th className="py-2 px-2 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {guides.maintainabilityItems.map((item, idx) =>
                        editMaint?.idx === idx ? (
                          <tr key={idx} className="bg-teal-50/40">
                            <td className="p-1.5"><input value={editMaint.item.wearPart} onChange={(e) => setEditMaint({ idx, item: { ...editMaint.item, wearPart: e.target.value } })} className="w-full px-2 py-1 bg-white border border-teal-300 rounded" /></td>
                            <td className="p-1.5"><input value={editMaint.item.replaceInterval} onChange={(e) => setEditMaint({ idx, item: { ...editMaint.item, replaceInterval: e.target.value } })} className="w-full px-2 py-1 bg-white border border-teal-300 rounded" /></td>
                            <td className="p-1.5"><input value={editMaint.item.accessAndTooling} onChange={(e) => setEditMaint({ idx, item: { ...editMaint.item, accessAndTooling: e.target.value } })} className="w-full px-2 py-1 bg-white border border-teal-300 rounded" /></td>
                            <td className="p-1.5">
                              <select value={editMaint.item.spareCriticality} onChange={(e) => setEditMaint({ idx, item: { ...editMaint.item, spareCriticality: e.target.value as 'Critical' | 'Normal' } })} className="px-2 py-1 bg-white border border-teal-300 rounded">
                                <option value="Critical">Critical</option>
                                <option value="Normal">Normal</option>
                              </select>
                            </td>
                            <td className="p-1.5 text-right whitespace-nowrap">
                              <button type="button" onClick={() => { onSaveGuides(toPayload({ maintainabilityItems: guides.maintainabilityItems.map((x, i) => (i === idx ? editMaint.item : x)) })); setEditMaint(null); }} className="p-1 text-emerald-600"><Check className="w-4 h-4" /></button>
                              <button type="button" onClick={() => setEditMaint(null)} className="p-1 text-slate-500"><X className="w-4 h-4" /></button>
                            </td>
                          </tr>
                        ) : (
                          <tr key={idx}>
                            <td className="py-3 px-2 font-bold text-[#0F172A]">{item.wearPart}</td>
                            <td className="py-3 px-2 text-slate-600">{item.replaceInterval}</td>
                            <td className="py-3 px-2 text-slate-700">{item.accessAndTooling}</td>
                            <td className={`py-3 px-2 font-mono font-bold ${item.spareCriticality === 'Critical' ? 'text-rose-600' : 'text-slate-500'}`}>{item.spareCriticality}</td>
                            <td className="py-3 px-2 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                <button type="button" onClick={() => onSaveGuides(toPayload({ maintainabilityItems: guides.maintainabilityItems.map((m, i) => i === idx ? { ...m, stocked: !m.stocked } : m) }))} className={`px-2 py-1 text-[11px] font-semibold rounded border ${item.stocked ? 'border-emerald-200 text-emerald-700 bg-emerald-50' : 'border-slate-200 text-slate-600 bg-white'}`}>
                                  {item.stocked ? 'Stocked' : 'Belum'}
                                </button>
                                <button type="button" onClick={() => setEditMaint({ idx, item: { ...item } })} className="p-1 text-indigo-500 hover:bg-indigo-50 rounded"><Pencil className="w-3.5 h-3.5" /></button>
                                <button type="button" onClick={() => onSaveGuides(toPayload({ maintainabilityItems: guides.maintainabilityItems.filter((_, i) => i !== idx) }))} className="p-1 text-rose-500 hover:bg-rose-50 rounded"><Trash2 className="w-3.5 h-3.5" /></button>
                              </div>
                            </td>
                          </tr>
                        ),
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
              )}
            </div>
          )}

          {/* 4. Cycle Time Breakdown */}
          {effectiveSubTab === 'cycleTime' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h3 className="text-sm font-bold text-amber-900">Cycle Time Breakdown</h3>
                  <p className="text-xs text-slate-500">Langkah Paralel tidak ditambahkan ke total durasi seri.</p>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <label className="text-slate-600" htmlFor="target-ct-input">Target (s):</label>
                  <input
                    id="target-ct-input"
                    type="number" step={0.1} min={0} max={36000}
                    value={targetInput}
                    onChange={(e) => setTargetInput(e.target.value)}
                    onBlur={handleSaveTargetCycle}
                    onKeyDown={(e) => e.key === 'Enter' && handleSaveTargetCycle()}
                    className="w-20 px-2.5 py-1.5 font-mono tabular-nums bg-white border border-amber-300 rounded-lg"
                  />
                  <button type="button" onClick={handleSaveTargetCycle} className="px-2.5 py-1.5 font-semibold text-amber-800 bg-amber-100 rounded-lg hover:bg-amber-200">Set Target</button>
                  <button type="button" onClick={() => { setNewStep({ stepNo: guides.cycleTimeSteps.length + 1, operation: '', durationSec: 1.0, actor: 'Mesin', note: '' }); setShowAddStep((v) => !v); }} className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold text-white bg-gradient-to-r from-amber-500 to-orange-500 rounded-lg">
                    <Plus className="w-3.5 h-3.5" /> Tambah Langkah
                  </button>
                </div>
              </div>

              <div className="p-4 bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-200 rounded-xl space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-[#0F172A]">
                    Total Seri: <span className={`font-mono ${overTarget ? 'text-rose-700' : 'text-emerald-700'}`}>{totalCycleSec.toFixed(1)}s</span>
                    {parallelCycleSec > 0 && <span className="text-slate-500 font-normal ml-2">(+{parallelCycleSec.toFixed(1)}s paralel)</span>}
                  </span>
                  <span className={`font-mono font-bold ${overTarget ? 'text-rose-700' : targetSec > 0 ? 'text-emerald-700' : 'text-slate-500'}`}>
                    {targetSec > 0 ? (overTarget ? `Melewati +${(totalCycleSec - targetSec).toFixed(1)}s` : `Margin aman ${(targetSec - totalCycleSec).toFixed(1)}s`) : 'Target belum diset'}
                  </span>
                </div>
                <div className="h-3 w-full bg-white rounded-full overflow-hidden border border-amber-200">
                  <div className={`h-full transition-all bg-gradient-to-r ${overTarget ? 'from-rose-500 to-red-600' : 'from-amber-500 to-emerald-500'}`} style={{ width: `${targetSec > 0 ? Math.min(100, (totalCycleSec / targetSec) * 100) : Math.min(100, totalCycleSec * 5)}%` }} />
                </div>
                {totalCycleSec > 0 && <div className="text-[11px] font-mono text-amber-900">Output teoretis 100%: {Math.floor(3600 / totalCycleSec)} pcs/jam</div>}
              </div>

              {showAddStep && (
                <div className="p-3 bg-amber-50/50 border border-amber-200 rounded-xl grid grid-cols-1 md:grid-cols-5 gap-2 text-xs">
                  <input placeholder="Operasi" value={newStep.operation} onChange={(e) => setNewStep({ ...newStep, operation: e.target.value })} className="px-2.5 py-1.5 bg-white border border-amber-200 rounded-lg md:col-span-2" />
                  <input type="number" step={0.1} min={0} placeholder="Detik" value={newStep.durationSec} onChange={(e) => setNewStep({ ...newStep, durationSec: Math.max(0, Number(e.target.value) || 0) })} className="px-2.5 py-1.5 bg-white border border-amber-200 rounded-lg font-mono" />
                  <select value={newStep.actor} onChange={(e) => setNewStep({ ...newStep, actor: e.target.value as CycleTimeStep['actor'] })} className="px-2 py-1.5 bg-white border border-amber-200 rounded-lg">
                    <option value="Operator">Operator</option><option value="Mesin">Mesin</option><option value="Paralel">Paralel</option>
                  </select>
                  <button type="button" onClick={() => { if (!newStep.operation.trim()) return; onSaveGuides(toPayload({ cycleTimeSteps: [...guides.cycleTimeSteps, { ...newStep, stepNo: guides.cycleTimeSteps.length + 1 }] })); setShowAddStep(false); }} className="px-3 py-1.5 text-white bg-amber-600 rounded-lg font-semibold">Simpan</button>
                  <input placeholder="Catatan (opsional)" value={newStep.note} onChange={(e) => setNewStep({ ...newStep, note: e.target.value })} className="px-2.5 py-1.5 bg-white border border-amber-200 rounded-lg md:col-span-5" />
                </div>
              )}

              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-amber-100 bg-amber-50/60 text-left text-amber-900">
                      <th className="py-2 px-2 w-10">#</th>
                      <th className="py-2 px-2">Operasi</th>
                      <th className="py-2 px-2">Aktor</th>
                      <th className="py-2 px-2 text-right">Durasi (s)</th>
                      <th className="py-2 px-2">Catatan</th>
                      <th className="py-2 px-2 text-right w-20">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {guides.cycleTimeSteps.map((step, idx) =>
                      editStep?.idx === idx ? (
                        <tr key={idx} className="bg-amber-50/40">
                          <td className="p-2 font-mono">{idx + 1}</td>
                          <td className="p-1.5"><input value={editStep.item.operation} onChange={(e) => setEditStep({ idx, item: { ...editStep.item, operation: e.target.value } })} className="w-full px-2 py-1 bg-white border border-amber-300 rounded" /></td>
                          <td className="p-1.5">
                            <select value={editStep.item.actor} onChange={(e) => setEditStep({ idx, item: { ...editStep.item, actor: e.target.value as CycleTimeStep['actor'] } })} className="px-2 py-1 bg-white border border-amber-300 rounded">
                              <option value="Operator">Operator</option><option value="Mesin">Mesin</option><option value="Paralel">Paralel</option>
                            </select>
                          </td>
                          <td className="p-1.5 text-right"><input type="number" step={0.1} min={0} value={editStep.item.durationSec} onChange={(e) => setEditStep({ idx, item: { ...editStep.item, durationSec: Math.max(0, Number(e.target.value) || 0) } })} className="w-16 px-1.5 py-1 text-right font-mono bg-white border border-amber-300 rounded" /></td>
                          <td className="p-1.5"><input value={editStep.item.note} onChange={(e) => setEditStep({ idx, item: { ...editStep.item, note: e.target.value } })} className="w-full px-2 py-1 bg-white border border-amber-300 rounded" /></td>
                          <td className="p-1.5 text-right whitespace-nowrap">
                            <button type="button" onClick={() => { onSaveGuides(toPayload({ cycleTimeSteps: guides.cycleTimeSteps.map((x, i) => (i === idx ? editStep.item : x)) })); setEditStep(null); }} className="p-1 text-emerald-600"><Check className="w-4 h-4" /></button>
                            <button type="button" onClick={() => setEditStep(null)} className="p-1 text-slate-500"><X className="w-4 h-4" /></button>
                          </td>
                        </tr>
                      ) : (
                        <tr key={idx}>
                          <td className="py-2.5 px-2 font-mono text-slate-500">{idx + 1}</td>
                          <td className="py-2.5 px-2 font-semibold text-[#0F172A]">{step.operation}</td>
                          <td className="py-2.5 px-2 font-mono font-semibold text-amber-700">{step.actor}</td>
                          <td className="py-2.5 px-2 text-right font-mono font-bold tabular-nums">{Number(step.durationSec).toFixed(1)}</td>
                          <td className="py-2.5 px-2 text-slate-600">{step.note}</td>
                          <td className="py-2.5 px-2 text-right whitespace-nowrap">
                            <button type="button" onClick={() => setEditStep({ idx, item: { ...step } })} className="p-1 text-indigo-500 hover:bg-indigo-50 rounded"><Pencil className="w-3.5 h-3.5" /></button>
                            <button type="button" onClick={() => onSaveGuides(toPayload({ cycleTimeSteps: guides.cycleTimeSteps.filter((_, i) => i !== idx).map((s, i) => ({ ...s, stepNo: i + 1 })) }))} className="p-1 text-rose-500 hover:bg-rose-50 rounded"><Trash2 className="w-3.5 h-3.5" /></button>
                          </td>
                        </tr>
                      ),
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 5. CTQ & Site Readiness */}
          {effectiveSubTab === 'ctqSite' && (
            <div className="space-y-7">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-sky-900">CTQ &amp; QC Inspection Plan</h3>
                  <button type="button" onClick={() => setShowAddCtq((v) => !v)} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-sky-600 rounded-lg">
                    <Plus className="w-3.5 h-3.5" /> Tambah CTQ
                  </button>
                </div>
                {showAddCtq && (
                  <div className="p-3 bg-sky-50/50 border border-sky-200 rounded-xl grid grid-cols-1 md:grid-cols-4 gap-2 text-xs">
                    <input placeholder="Fitur / Dimensi" value={newCtq.feature} onChange={(e) => setNewCtq({ ...newCtq, feature: e.target.value })} className="px-2.5 py-1.5 bg-white border border-sky-200 rounded-lg" />
                    <input placeholder="Spek & GD&T" value={newCtq.specAndGdt} onChange={(e) => setNewCtq({ ...newCtq, specAndGdt: e.target.value })} className="px-2.5 py-1.5 bg-white border border-sky-200 rounded-lg" />
                    <input placeholder="Alat Ukur" value={newCtq.measuringTool} onChange={(e) => setNewCtq({ ...newCtq, measuringTool: e.target.value })} className="px-2.5 py-1.5 bg-white border border-sky-200 rounded-lg" />
                    <div className="flex gap-2">
                      <select value={newCtq.stage} onChange={(e) => setNewCtq({ ...newCtq, stage: e.target.value as CtqInspectionItem['stage'] })} className="flex-1 px-2 py-1.5 bg-white border border-sky-200 rounded-lg">
                        <option value="CNC">CNC</option><option value="EDM / Wirecut">EDM / Wirecut</option><option value="Welding">Welding</option><option value="Assembly">Assembly</option>
                      </select>
                      <button type="button" onClick={() => { if (!newCtq.feature.trim()) return; onSaveGuides(toPayload({ ctqItems: [...guides.ctqItems, { ...newCtq, checked: false }] })); setNewCtq({ feature: '', specAndGdt: '', measuringTool: '', stage: 'CNC', checked: false }); setShowAddCtq(false); }} className="px-3 py-1.5 text-white bg-sky-600 rounded-lg font-semibold">Simpan</button>
                    </div>
                  </div>
                )}
                <div className="overflow-x-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-sky-100 bg-sky-50/60 text-left text-sky-900">
                        <th className="py-2 px-2 w-8">QC</th><th className="py-2 px-2">Fitur</th><th className="py-2 px-2">Spek &amp; GD&amp;T</th><th className="py-2 px-2">Alat Ukur</th><th className="py-2 px-2">Tahap</th><th className="py-2 px-2 text-right w-20">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {guides.ctqItems.map((item, idx) =>
                        editCtq?.idx === idx ? (
                          <tr key={idx} className="bg-sky-50/40">
                            <td />
                            <td className="p-1.5"><input value={editCtq.item.feature} onChange={(e) => setEditCtq({ idx, item: { ...editCtq.item, feature: e.target.value } })} className="w-full px-2 py-1 bg-white border border-sky-300 rounded" /></td>
                            <td className="p-1.5"><input value={editCtq.item.specAndGdt} onChange={(e) => setEditCtq({ idx, item: { ...editCtq.item, specAndGdt: e.target.value } })} className="w-full px-2 py-1 font-mono bg-white border border-sky-300 rounded" /></td>
                            <td className="p-1.5"><input value={editCtq.item.measuringTool} onChange={(e) => setEditCtq({ idx, item: { ...editCtq.item, measuringTool: e.target.value } })} className="w-full px-2 py-1 bg-white border border-sky-300 rounded" /></td>
                            <td className="p-1.5">
                              <select value={editCtq.item.stage} onChange={(e) => setEditCtq({ idx, item: { ...editCtq.item, stage: e.target.value as CtqInspectionItem['stage'] } })} className="px-2 py-1 bg-white border border-sky-300 rounded">
                                <option value="CNC">CNC</option><option value="EDM / Wirecut">EDM / Wirecut</option><option value="Welding">Welding</option><option value="Assembly">Assembly</option>
                              </select>
                            </td>
                            <td className="p-1.5 text-right whitespace-nowrap">
                              <button type="button" onClick={() => { onSaveGuides(toPayload({ ctqItems: guides.ctqItems.map((x, i) => (i === idx ? editCtq.item : x)) })); setEditCtq(null); }} className="p-1 text-emerald-600"><Check className="w-4 h-4" /></button>
                              <button type="button" onClick={() => setEditCtq(null)} className="p-1 text-slate-500"><X className="w-4 h-4" /></button>
                            </td>
                          </tr>
                        ) : (
                          <tr key={idx}>
                            <td className="py-3 px-2"><button type="button" onClick={() => onSaveGuides(toPayload({ ctqItems: guides.ctqItems.map((c, i) => i === idx ? { ...c, checked: !c.checked } : c) }))} className={`w-4 h-4 rounded border flex items-center justify-center ${item.checked ? 'bg-emerald-600 border-emerald-600 text-white' : 'border-slate-300 bg-white'}`}>{item.checked && <Check className="w-3 h-3" />}</button></td>
                            <td className="py-3 px-2 font-bold text-[#0F172A]">{item.feature}</td>
                            <td className="py-3 px-2 font-mono text-slate-700">{item.specAndGdt}</td>
                            <td className="py-3 px-2 text-slate-600">{item.measuringTool}</td>
                            <td className="py-3 px-2 font-mono font-bold text-sky-700">{item.stage}</td>
                            <td className="py-3 px-2 text-right whitespace-nowrap">
                              <button type="button" onClick={() => setEditCtq({ idx, item: { ...item } })} className="p-1 text-indigo-500 hover:bg-indigo-50 rounded"><Pencil className="w-3.5 h-3.5" /></button>
                              <button type="button" onClick={() => onSaveGuides(toPayload({ ctqItems: guides.ctqItems.filter((_, i) => i !== idx) }))} className="p-1 text-rose-500 hover:bg-rose-50 rounded"><Trash2 className="w-3.5 h-3.5" /></button>
                            </td>
                          </tr>
                        ),
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {guideMode === 'full' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-blue-900">Site Readiness, Rigging &amp; Utility Hook-up</h3>
                  <button type="button" onClick={() => setShowAddSite((v) => !v)} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 rounded-lg">
                    <Plus className="w-3.5 h-3.5" /> Tambah Kebutuhan
                  </button>
                </div>
                {showAddSite && (
                  <div className="p-3 bg-blue-50/50 border border-blue-200 rounded-xl grid grid-cols-1 md:grid-cols-4 gap-2 text-xs">
                    <select value={newSite.category} onChange={(e) => setNewSite({ ...newSite, category: e.target.value as SiteReadinessItem['category'] })} className="px-2 py-1.5 bg-white border border-blue-200 rounded-lg">
                      <option value="Akses & Rigging">Akses &amp; Rigging</option><option value="Listrik">Listrik</option><option value="Udara / Pneumatik">Udara / Pneumatik</option><option value="Coolant / Drain">Coolant / Drain</option><option value="Leveling Lantai">Leveling Lantai</option>
                    </select>
                    <input placeholder="Persyaratan Teknis" value={newSite.requirement} onChange={(e) => setNewSite({ ...newSite, requirement: e.target.value })} className="px-2.5 py-1.5 bg-white border border-blue-200 rounded-lg md:col-span-2" />
                    <div className="flex gap-2">
                      <select value={newSite.owner} onChange={(e) => setNewSite({ ...newSite, owner: e.target.value as 'PT KMIL' | 'Customer' })} className="flex-1 px-2 py-1.5 bg-white border border-blue-200 rounded-lg">
                        <option value="Customer">Customer</option><option value="PT KMIL">PT KMIL</option>
                      </select>
                      <button type="button" onClick={() => { if (!newSite.requirement.trim()) return; onSaveGuides(toPayload({ siteReadinessItems: [...guides.siteReadinessItems, { ...newSite, confirmed: false }] })); setNewSite({ category: 'Akses & Rigging', requirement: '', owner: 'Customer', confirmed: false }); setShowAddSite(false); }} className="px-3 py-1.5 text-white bg-blue-600 rounded-lg font-semibold">Simpan</button>
                    </div>
                  </div>
                )}
                <div className="divide-y divide-slate-100 border-t border-b border-blue-100">
                  {guides.siteReadinessItems.map((item, idx) =>
                    editSite?.idx === idx ? (
                      <div key={idx} className="py-2.5 px-2 bg-blue-50/40 grid grid-cols-1 md:grid-cols-4 gap-2 text-xs">
                        <select value={editSite.item.category} onChange={(e) => setEditSite({ idx, item: { ...editSite.item, category: e.target.value as SiteReadinessItem['category'] } })} className="px-2 py-1 bg-white border border-blue-300 rounded">
                          <option value="Akses & Rigging">Akses &amp; Rigging</option><option value="Listrik">Listrik</option><option value="Udara / Pneumatik">Udara / Pneumatik</option><option value="Coolant / Drain">Coolant / Drain</option><option value="Leveling Lantai">Leveling Lantai</option>
                        </select>
                        <input value={editSite.item.requirement} onChange={(e) => setEditSite({ idx, item: { ...editSite.item, requirement: e.target.value } })} className="px-2 py-1 bg-white border border-blue-300 rounded md:col-span-2" />
                        <div className="flex items-center gap-1">
                          <select value={editSite.item.owner} onChange={(e) => setEditSite({ idx, item: { ...editSite.item, owner: e.target.value as 'PT KMIL' | 'Customer' } })} className="flex-1 px-2 py-1 bg-white border border-blue-300 rounded">
                            <option value="Customer">Customer</option><option value="PT KMIL">PT KMIL</option>
                          </select>
                          <button type="button" onClick={() => { onSaveGuides(toPayload({ siteReadinessItems: guides.siteReadinessItems.map((x, i) => (i === idx ? editSite.item : x)) })); setEditSite(null); }} className="p-1 text-emerald-600"><Check className="w-4 h-4" /></button>
                          <button type="button" onClick={() => setEditSite(null)} className="p-1 text-slate-500"><X className="w-4 h-4" /></button>
                        </div>
                      </div>
                    ) : (
                      <div key={idx} className="py-3 flex items-start justify-between gap-3 text-xs">
                        <button type="button" onClick={() => onSaveGuides(toPayload({ siteReadinessItems: guides.siteReadinessItems.map((s, i) => i === idx ? { ...s, confirmed: !s.confirmed } : s) }))} className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 ${item.confirmed ? 'bg-emerald-600 border-emerald-600 text-white' : 'border-slate-300 bg-white'}`}>
                          {item.confirmed && <Check className="w-3 h-3" />}
                        </button>
                        <div className="flex-1 grid grid-cols-1 md:grid-cols-12 gap-2">
                          <div className="md:col-span-3 font-bold text-blue-900">{item.category}</div>
                          <div className={`md:col-span-7 ${item.confirmed ? 'text-slate-400 line-through' : 'text-slate-700'}`}>{item.requirement}</div>
                          <div className="md:col-span-2 font-mono font-bold md:text-right text-indigo-700">PIC: {item.owner}</div>
                        </div>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button type="button" onClick={() => setEditSite({ idx, item: { ...item } })} className="p-1 text-indigo-500 hover:bg-indigo-50 rounded"><Pencil className="w-3.5 h-3.5" /></button>
                          <button type="button" onClick={() => onSaveGuides(toPayload({ siteReadinessItems: guides.siteReadinessItems.filter((_, i) => i !== idx) }))} className="p-1 text-rose-500 hover:bg-rose-50 rounded"><Trash2 className="w-3.5 h-3.5" /></button>
                        </div>
                      </div>
                    ),
                  )}
                </div>
              </div>
              )}
            </div>
          )}
        </div>
      </div>

      <AiSectionAssistModal
        open={showAiAssist}
        onClose={() => setShowAiAssist(false)}
        section="guides"
        project={project}
        defaultGuideCategory="fmea"
        existingSummary={[
          ...guides.fmeaItems.map((f) => `FMEA ${f.component}: ${f.failureMode}`),
          ...guides.pokaYokeItems.map((p) => `Poka-Yoke ${p.station}: ${p.potentialError}`),
          ...guides.safetyItems.map((s) => `Safety ${s.category}: ${s.hazard}`),
          ...guides.ctqItems.map((c) => `CTQ ${c.feature}`),
        ]}
        onApplyGuideItems={async (category: GuideAssistCategory, newItems: Record<string, unknown>[]) => {
          if (category === 'fmea') {
            const added = newItems.map((i) => ({
              type: (i.type === 'PFMEA' ? 'PFMEA' : 'DFMEA') as 'DFMEA' | 'PFMEA',
              component: String(i.component || 'Komponen'),
              failureMode: String(i.failureMode || ''),
              effect: String(i.effect || ''),
              cause: String(i.cause || ''),
              severity: clampRating(Number(i.severity) || 6),
              occurrence: clampRating(Number(i.occurrence) || 4),
              detection: clampRating(Number(i.detection) || 4),
              mitigation: String(i.mitigation || ''),
              status: 'Open' as const,
            }));
            await onSaveGuides(toPayload({ fmeaItems: [...guides.fmeaItems, ...added] }));
          } else if (category === 'pokaYoke') {
            const added = newItems.map((i) => ({
              station: String(i.station || ''),
              potentialError: String(i.potentialError || ''),
              pokaYokeDevice: String(i.pokaYokeDevice || ''),
              category: (i.category === 'Deteksi' ? 'Deteksi' : 'Pencegahan') as 'Pencegahan' | 'Deteksi',
              verified: false,
            }));
            await onSaveGuides(toPayload({ pokaYokeItems: [...guides.pokaYokeItems, ...added] }));
          } else if (category === 'toleranceFea') {
            const added = newItems.map((i) => ({
              area: String(i.area || ''),
              datumAndStackUp: String(i.datumAndStackUp || ''),
              feaCheckTarget: String(i.feaCheckTarget || ''),
              minFos: Math.max(0.5, Number(i.minFos) || 2),
              verified: false,
            }));
            await onSaveGuides(toPayload({ toleranceFeaItems: [...guides.toleranceFeaItems, ...added] }));
          } else if (category === 'safety') {
            const added = newItems.map((i) => ({
              category: (i.category === 'Ergonomi' || i.category === 'LOTO'
                ? i.category
                : 'Safety ISO 12100') as SafetyErgonomicsItem['category'],
              hazard: String(i.hazard || ''),
              controlMeasure: String(i.controlMeasure || ''),
              standardRef: String(i.standardRef || 'ISO 12100'),
              verified: false,
            }));
            await onSaveGuides(toPayload({ safetyItems: [...guides.safetyItems, ...added] }));
          } else if (category === 'maintainability') {
            const added = newItems.map((i) => ({
              wearPart: String(i.wearPart || ''),
              replaceInterval: String(i.replaceInterval || ''),
              accessAndTooling: String(i.accessAndTooling || ''),
              spareCriticality: (i.spareCriticality === 'Critical' ? 'Critical' : 'Normal') as 'Critical' | 'Normal',
              stocked: false,
            }));
            await onSaveGuides(toPayload({ maintainabilityItems: [...guides.maintainabilityItems, ...added] }));
          } else if (category === 'cycleTime') {
            const startNo = guides.cycleTimeSteps.length;
            const added = newItems.map((i, idx) => ({
              stepNo: Number(i.stepNo) || startNo + idx + 1,
              operation: String(i.operation || ''),
              durationSec: Math.max(0, Number(i.durationSec) || 0),
              actor: (i.actor === 'Mesin' || i.actor === 'Paralel' ? i.actor : 'Operator') as CycleTimeStep['actor'],
              note: String(i.note || ''),
            }));
            await onSaveGuides(toPayload({ cycleTimeSteps: [...guides.cycleTimeSteps, ...added] }));
          } else if (category === 'ctq') {
            const added = newItems.map((i) => ({
              feature: String(i.feature || ''),
              specAndGdt: String(i.specAndGdt || ''),
              measuringTool: String(i.measuringTool || ''),
              stage: (i.stage === 'EDM / Wirecut' || i.stage === 'Welding' || i.stage === 'Assembly'
                ? i.stage
                : 'CNC') as CtqInspectionItem['stage'],
              checked: false,
            }));
            await onSaveGuides(toPayload({ ctqItems: [...guides.ctqItems, ...added] }));
          } else if (category === 'siteReadiness') {
            const allowedCats: SiteReadinessItem['category'][] = [
              'Akses & Rigging',
              'Listrik',
              'Udara / Pneumatik',
              'Coolant / Drain',
              'Leveling Lantai',
            ];
            const added = newItems.map((i) => ({
              category: allowedCats.includes(i.category as SiteReadinessItem['category'])
                ? (i.category as SiteReadinessItem['category'])
                : 'Listrik',
              requirement: String(i.requirement || ''),
              owner: (i.owner === 'Customer' ? 'Customer' : 'PT KMIL') as 'PT KMIL' | 'Customer',
              confirmed: false,
            }));
            await onSaveGuides(toPayload({ siteReadinessItems: [...guides.siteReadinessItems, ...added] }));
          }
        }}
      />
    </div>
  );
}
