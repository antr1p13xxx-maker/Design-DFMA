import {
  CadPin,
  EngineeringGuides,
  EngineeringProject,
  PrintScope,
  ReviewComment,
  SubAssemblyTask,
  WorkshopRates,
} from '../types/engineering';
import {
  buildWhatsAppSummary,
  calculateProjectCost,
  formatIdr,
} from '../lib/costEngine';

interface Props {
  project: EngineeringProject;
  tasks: SubAssemblyTask[];
  comments?: ReviewComment[];
  rates: WorkshopRates;
  guides?: EngineeringGuides | null;
  pins?: CadPin[];
  scope: PrintScope;
  selectedTask?: SubAssemblyTask | null;
  cadSnapshotUrl?: string | null;
  cadModelLabel?: string;
}

const SCOPE_META: Record<PrintScope, { title: string; accent: string; sub: string }> = {
  full: {
    title: 'PAKET LENGKAP ENGINEERING BRIEF & RELEASE',
    accent: '#4F46E5',
    sub: 'Brief, Tugas & Checklist, DFMA, 8 Panduan Rekayasa, Biaya Manufaktur & Review CAD',
  },
  brief: {
    title: 'ENGINEERING WORK BRIEF',
    accent: '#2563EB',
    sub: 'Ringkasan Scope, Constraint Lock, Asumsi, Risiko 4M, Gate Review & Catatan Data',
  },
  tasks: {
    title: 'DAFTAR TUGAS SUB-ASSEMBLY & CHECKLIST',
    accent: '#059669',
    sub: 'Pembagian Modul 4M, PIC / Backup PIC, Target Deadline & Output Wajib Staf',
  },
  'task-single': {
    title: 'SURAT PERINTAH KERJA (SPK) ENGINEERING',
    accent: '#0D9488',
    sub: 'Lembar Kerja Delegasi Sub-Assembly untuk Eksekusi Staf',
  },
  dfma: {
    title: 'MATRIKS ANALISIS DFM / DFA / DFMA',
    accent: '#7C3AED',
    sub: 'Manufacturability, Assemblability, Trade-off Biaya & Strategi Make vs Buy',
  },
  guides: {
    title: 'PANDUAN REKAYASA PENDUKUNG (8 MODUL)',
    accent: '#E11D48',
    sub: 'DFMEA/PFMEA, Poka-Yoke, Tolerance & FEA, Safety/LOTO, Maintainability, Cycle Time, CTQ & Site Readiness',
  },
  cost: {
    title: 'LAPORAN ANALISIS BIAYA MANUFAKTUR',
    accent: '#D97706',
    sub: 'Estimasi Parametrik Material, Proses Workshop, Standard Part, Assembly & Overhead',
  },
  cad: {
    title: 'LAPORAN REVIEW DESAIN CAD & PIN REVISI',
    accent: '#0284C7',
    sub: 'Tangkapan Review Model / Drawing 2D dan Daftar Anotasi Kolaborasi Tim',
  },
  whatsapp: {
    title: 'RINGKASAN KICK-OFF & HANDOVER TIM',
    accent: '#16A34A',
    sub: 'Lembar Ringkas Delegasi Cepat Siap Cetak / Kirim',
  },
};

function SectionHeading({
  number,
  title,
  color,
}: {
  number?: string;
  title: string;
  color: string;
}) {
  return (
    <div
      className="flex items-center gap-2 pb-1 mb-2 border-b-2"
      style={{ borderColor: color }}
    >
      {number && (
        <span
          className="inline-flex items-center justify-center w-4 h-4 rounded text-[9px] font-mono font-bold text-white shrink-0"
          style={{ backgroundColor: color }}
        >
          {number}
        </span>
      )}
      <h2 className="text-[11px] font-bold uppercase tracking-wider text-[#0F172A]">
        {title}
      </h2>
    </div>
  );
}

function SignatureBlock({
  left = 'Disiapkan Oleh (Lead Engineer)',
  middle = 'Diperiksa Oleh (Engineering Manager)',
  right = 'Release ke Workshop (PPC / Produksi)',
}: {
  left?: string;
  middle?: string;
  right?: string;
}) {
  return (
    <section className="grid grid-cols-3 gap-6 pt-5 mt-6 text-center text-[10px] print-break-inside-avoid border-t border-dashed border-[#CBD5E1]">
      <div>
        <div className="h-12 border-b border-[#64748B]" />
        <div className="mt-1 font-semibold text-[#0F172A]">{left}</div>
        <div className="text-[9px] text-[#64748B]">Tanda tangan &amp; tanggal</div>
      </div>
      <div>
        <div className="h-12 border-b border-[#64748B]" />
        <div className="mt-1 font-semibold text-[#0F172A]">{middle}</div>
        <div className="text-[9px] text-[#64748B]">Tanda tangan &amp; tanggal</div>
      </div>
      <div>
        <div className="h-12 border-b border-[#64748B]" />
        <div className="mt-1 font-semibold text-[#0F172A]">{right}</div>
        <div className="text-[9px] text-[#64748B]">Tanda tangan &amp; tanggal</div>
      </div>
    </section>
  );
}

export function PrintBriefSheet({
  project,
  tasks,
  comments = [],
  rates,
  guides,
  pins = [],
  scope,
  selectedTask,
  cadSnapshotUrl,
  cadModelLabel,
}: Props) {
  const meta = SCOPE_META[scope] || SCOPE_META.full;
  const cost = calculateProjectCost(tasks, rates, project.targetBudgetIdr, project.costAddons);
  const totalCycleSec = (guides?.cycleTimeSteps || []).reduce(
    (sum, s) => sum + (s.actor === 'Paralel' ? 0 : Number(s.durationSec) || 0),
    0,
  );
  const parallelCycleSec = (guides?.cycleTimeSteps || []).reduce(
    (sum, s) => sum + (s.actor === 'Paralel' ? Number(s.durationSec) || 0 : 0),
    0,
  );
  const printedAt = new Date().toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  const showBrief = scope === 'full' || scope === 'brief';
  const showTasks = scope === 'full' || scope === 'tasks';
  const showSingleTask = scope === 'task-single' && selectedTask;
  const showDfma = scope === 'full' || scope === 'dfma';
  const showGuides = (scope === 'full' || scope === 'guides') && Boolean(guides);
  const showCost = scope === 'full' || scope === 'cost';
  const showCad = scope === 'full' || scope === 'cad';
  const showWhatsapp = scope === 'whatsapp';

  const dfmaMake = project.dfmaItems.filter((d) => d.makeOrBuy === 'Make').length;
  const dfmaBuy = project.dfmaItems.filter((d) => d.makeOrBuy === 'Buy').length;
  const dfmaHybrid = project.dfmaItems.filter((d) => d.makeOrBuy === 'Hybrid').length;
  const dfmaApplied = project.dfmaItems.filter((d) => d.status === 'Applied').length;

  const taskCostRow = selectedTask
    ? cost.rows.find((r) => r.taskId === selectedTask.id)
    : undefined;
  const singleTaskComments = selectedTask
    ? comments.filter((c) => c.targetType === 'task' && c.targetId === selectedTask.id)
    : [];

  return (
    <div className="print-only bg-white text-[#0F172A] font-sans text-[11px] leading-snug">
      {/* Official Design DFMA Studio / PT KMIL Header */}
      <header
        className="flex items-start justify-between pb-3 mb-4 border-b-4"
        style={{ borderColor: meta.accent }}
      >
        <div className="min-w-0 pr-4">
          <div className="flex items-center gap-2">
            <span
              className="inline-block px-1.5 py-0.5 rounded text-[8px] font-mono font-bold text-white uppercase tracking-wider"
              style={{ backgroundColor: meta.accent }}
            >
              Design DFMA Studio
            </span>
            <span className="text-[10px] font-mono font-semibold text-[#475569]">
              PT KURNIA MUSTIKA INDAH LESTARI (PT KMIL)
            </span>
          </div>
          <h1 className="text-lg font-extrabold tracking-tight mt-1 text-[#0F172A]">
            {meta.title}
          </h1>
          <div className="text-[10px] text-[#475569] mt-0.5">
            {meta.sub}
          </div>
          <div className="text-[11px] font-semibold text-[#0F172A] mt-1">
            {project.projectTitle} — <span className="text-[#475569] font-normal">{project.customerName}</span>
          </div>
        </div>
        <div className="text-right text-[9.5px] font-mono tabular-nums space-y-0.5 shrink-0 bg-[#F8FAFC] border border-[#CBD5E1] rounded px-2.5 py-1.5">
          <div><span className="text-[#64748B]">Kode:</span> <span className="font-bold">{project.code}</span></div>
          <div><span className="text-[#64748B]">Tipe:</span> {project.projectType}</div>
          <div><span className="text-[#64748B]">Lead Time:</span> {project.leadTimeWeeks} minggu</div>
          <div><span className="text-[#64748B]">CAD/CAM:</span> {project.cadSoftware} / {project.camSoftware}</div>
          <div><span className="text-[#64748B]">Status:</span> {project.status}</div>
          <div><span className="text-[#64748B]">Cetak:</span> {printedAt}</div>
        </div>
      </header>

      {/* BRIEF SECTION */}
      {showBrief && (
        <div className="space-y-4 mb-5">
          <div className="bg-[#EFF6FF] border border-[#BFDBFE] rounded p-2.5 text-[10.5px] leading-relaxed text-[#1E293B]">
            <div className="text-[9px] font-bold uppercase tracking-wider text-[#1D4ED8] mb-0.5">
              Ringkasan Eksekutif
            </div>
            {project.executiveSummary}
          </div>

          <section className="print-break-inside-avoid">
            <SectionHeading number="1" title="Constraint Lock (Batasan Kritis)" color="#2563EB" />
            <table className="w-full text-[9.5px] border-collapse">
              <thead>
                <tr className="bg-[#EFF6FF] text-left">
                  <th className="p-1.5 border border-[#CBD5E1] w-44">Parameter</th>
                  <th className="p-1.5 border border-[#CBD5E1]">Nilai / Target</th>
                  <th className="p-1.5 border border-[#CBD5E1] w-28">Sumber</th>
                  <th className="p-1.5 border border-[#CBD5E1] w-24 text-center">Status</th>
                </tr>
              </thead>
              <tbody>
                {project.constraints.map((c, i) => (
                  <tr key={i}>
                    <td className="p-1.5 border border-[#CBD5E1] font-semibold">{c.parameter}</td>
                    <td className="p-1.5 border border-[#CBD5E1] font-mono">{c.value}</td>
                    <td className="p-1.5 border border-[#CBD5E1]">{c.source}</td>
                    <td className="p-1.5 border border-[#CBD5E1] text-center font-semibold">
                      {c.criticality}
                    </td>
                  </tr>
                ))}
                {project.constraints.length === 0 && (
                  <tr>
                    <td colSpan={4} className="p-2 border border-[#CBD5E1] text-center text-[#64748B]">
                      Belum ada constraint tercatat.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </section>

          <section className="print-break-inside-avoid">
            <SectionHeading number="2" title="[ASSUMPTION / PERLU KONFIRMASI]" color="#D97706" />
            <table className="w-full text-[9.5px] border-collapse">
              <thead>
                <tr className="bg-[#FFFBEB] text-left">
                  <th className="p-1.5 border border-[#CBD5E1] w-36">Topik / Dampak</th>
                  <th className="p-1.5 border border-[#CBD5E1]">Detail Asumsi &amp; Pertanyaan Konfirmasi</th>
                  <th className="p-1.5 border border-[#CBD5E1] w-28 text-center">Status</th>
                </tr>
              </thead>
              <tbody>
                {project.assumptions.map((a, i) => (
                  <tr key={i}>
                    <td className="p-1.5 border border-[#CBD5E1]">
                      <div className="font-semibold">{a.topic}</div>
                      <div className="text-[8.5px] text-[#B45309] font-mono">{a.impactArea}</div>
                    </td>
                    <td className="p-1.5 border border-[#CBD5E1]">
                      <div>{a.detail}</div>
                      <div className="text-[8.5px] italic text-[#475569] mt-0.5">
                        Tanya customer: {a.followUpQuestion}
                      </div>
                      {a.confirmedValue && (
                        <div className="text-[8.5px] text-[#15803D] font-semibold mt-0.5">
                          Hasil konfirmasi: {a.confirmedValue}
                        </div>
                      )}
                    </td>
                    <td className="p-1.5 border border-[#CBD5E1] text-center font-semibold">
                      {a.confirmed ? (
                        <span className="text-[#15803D]">TERKONFIRMASI</span>
                      ) : (
                        <span className="text-[#B45309]">OPEN</span>
                      )}
                    </td>
                  </tr>
                ))}
                {project.assumptions.length === 0 && (
                  <tr>
                    <td colSpan={3} className="p-2 border border-[#CBD5E1] text-center text-[#64748B]">
                      Tidak ada asumsi terbuka.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </section>

          <section className="print-break-inside-avoid">
            <SectionHeading number="3" title="Pemetaan Risiko 4M & Red Flags" color="#E11D48" />
            <table className="w-full text-[9.5px] border-collapse">
              <thead>
                <tr className="bg-[#FFF1F2] text-left">
                  <th className="p-1.5 border border-[#CBD5E1] w-20">Pilar 4M</th>
                  <th className="p-1.5 border border-[#CBD5E1] w-20 text-center">Severity</th>
                  <th className="p-1.5 border border-[#CBD5E1]">Risiko / Red Flag</th>
                  <th className="p-1.5 border border-[#CBD5E1]">Mitigasi</th>
                </tr>
              </thead>
              <tbody>
                {(project.redFlags || []).map((rf, i) => (
                  <tr key={i}>
                    <td className="p-1.5 border border-[#CBD5E1] font-mono font-bold">{rf.fourMPillar}</td>
                    <td className="p-1.5 border border-[#CBD5E1] text-center font-semibold">{rf.severity}</td>
                    <td className="p-1.5 border border-[#CBD5E1]">{rf.risk}</td>
                    <td className="p-1.5 border border-[#CBD5E1]">{rf.mitigation}</td>
                  </tr>
                ))}
                {(!project.redFlags || project.redFlags.length === 0) && (
                  <tr>
                    <td colSpan={4} className="p-2 border border-[#CBD5E1] text-center text-[#64748B]">
                      Belum ada risiko 4M tercatat.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </section>

          <section className="print-break-inside-avoid">
            <SectionHeading number="4" title="Gate Review & Definition of Done" color="#059669" />
            <table className="w-full text-[9.5px] border-collapse">
              <thead>
                <tr className="bg-[#ECFDF5] text-left">
                  <th className="p-1.5 border border-[#CBD5E1] w-14 text-center">Hari</th>
                  <th className="p-1.5 border border-[#CBD5E1] w-44">Gate</th>
                  <th className="p-1.5 border border-[#CBD5E1]">Deliverable &amp; Definition of Done</th>
                  <th className="p-1.5 border border-[#CBD5E1] w-24 text-center">Status</th>
                </tr>
              </thead>
              <tbody>
                {(project.gateReviews || []).map((g, i) => (
                  <tr key={i}>
                    <td className="p-1.5 border border-[#CBD5E1] text-center font-mono font-bold">
                      H+{g.targetDay}
                    </td>
                    <td className="p-1.5 border border-[#CBD5E1] font-semibold">{g.gateName}</td>
                    <td className="p-1.5 border border-[#CBD5E1]">
                      <div>{g.requiredDeliverable}</div>
                      <div className="text-[8.5px] text-[#475569] mt-0.5">DoD: {g.definitionOfDone}</div>
                    </td>
                    <td className="p-1.5 border border-[#CBD5E1] text-center font-semibold">
                      {g.approved ? (
                        <span className="text-[#15803D]">OK{g.approvedBy ? ` (${g.approvedBy})` : ''}</span>
                      ) : (
                        <span className="text-[#64748B]">Pending</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          {scope === 'brief' && project.rawGembaNotes && (
            <section className="print-break-inside-avoid">
              <SectionHeading number="5" title="Catatan Mentah Input Data" color="#7C3AED" />
              <div className="p-2.5 bg-[#F5F3FF] border border-[#DDD6FE] rounded text-[9.5px] whitespace-pre-wrap font-mono text-[#334155]">
                {project.rawGembaNotes}
              </div>
            </section>
          )}
        </div>
      )}

      {/* TASKS SECTION (LIST) */}
      {showTasks && (
        <section className={`mb-5 ${scope === 'full' ? 'print-page-break' : ''}`}>
          <SectionHeading
            number={scope === 'full' ? '5' : '1'}
            title={`Pecahan Sub-Assembly, 4M, PIC & Checklist (${tasks.length} Modul)`}
            color="#059669"
          />
          <table className="w-full text-[9px] border-collapse">
            <thead>
              <tr className="bg-[#ECFDF5] text-left">
                <th className="p-1.5 border border-[#CBD5E1] w-28">Sub-Assy</th>
                <th className="p-1.5 border border-[#CBD5E1] w-16">4M / Prio</th>
                <th className="p-1.5 border border-[#CBD5E1]">Tugas, GD&amp;T &amp; Checklist Output</th>
                <th className="p-1.5 border border-[#CBD5E1] w-28">PIC / Backup</th>
                <th className="p-1.5 border border-[#CBD5E1] w-20">Due / Prog</th>
              </tr>
            </thead>
            <tbody>
              {tasks.map((t) => (
                <tr key={t.id}>
                  <td className="p-1.5 border border-[#CBD5E1] align-top">
                    <div className="font-mono font-bold text-[#0F172A]">
                      {t.code}_{t.subAssemblyName}
                    </div>
                    <div className="text-[8px] text-[#64748B] mt-0.5">{t.cadTool}</div>
                    <div className="text-[8px] font-semibold text-[#047857] mt-0.5">{t.status}</div>
                  </td>
                  <td className="p-1.5 border border-[#CBD5E1] align-top">
                    <div className="font-mono font-bold">{t.fourMPillar}</div>
                    <div className="text-[8px] text-[#475569]">{t.priority}</div>
                  </td>
                  <td className="p-1.5 border border-[#CBD5E1] align-top">
                    <div className="font-semibold text-[#0F172A]">{t.title}</div>
                    <div className="text-[#475569] mt-0.5">{t.description}</div>
                    {t.gdtNote && (
                      <div className="font-mono text-[8.5px] text-[#0369A1] mt-0.5">
                        GD&amp;T: {t.gdtNote}
                      </div>
                    )}
                    {t.checklist && t.checklist.length > 0 && (
                      <ul className="mt-1 space-y-0.5 text-[8.5px]">
                        {t.checklist.map((ck, idx) => (
                          <li key={idx}>
                            {ck.done ? '☑' : '☐'} {ck.text}
                          </li>
                        ))}
                      </ul>
                    )}
                  </td>
                  <td className="p-1.5 border border-[#CBD5E1] align-top">
                    <div className="font-semibold">{t.picPrimary || '-'}</div>
                    <div className="text-[8px] text-[#64748B]">Backup: {t.picBackup || '-'}</div>
                  </td>
                  <td className="p-1.5 border border-[#CBD5E1] align-top font-mono tabular-nums">
                    <div>{t.deadline || '-'}</div>
                    <div className="font-bold text-[#059669] mt-0.5">{t.progressPct}%</div>
                  </td>
                </tr>
              ))}
              {tasks.length === 0 && (
                <tr>
                  <td colSpan={5} className="p-2 border border-[#CBD5E1] text-center text-[#64748B]">
                    Belum ada tugas sub-assembly.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </section>
      )}

      {/* SINGLE TASK WORK ORDER */}
      {showSingleTask && (
        <div className="space-y-4">
          <div className="grid grid-cols-4 gap-2 text-[9.5px]">
            <div className="p-2 border border-[#99F6E4] bg-[#F0FDFA] rounded">
              <div className="text-[#0F766E] text-[8.5px]">Sub-Assembly</div>
              <div className="font-mono font-bold mt-0.5">
                {selectedTask.code}_{selectedTask.subAssemblyName}
              </div>
            </div>
            <div className="p-2 border border-[#CBD5E1] bg-[#F8FAFC] rounded">
              <div className="text-[#64748B] text-[8.5px]">Pilar 4M / Prioritas</div>
              <div className="font-bold mt-0.5">
                {selectedTask.fourMPillar} · {selectedTask.priority}
              </div>
            </div>
            <div className="p-2 border border-[#CBD5E1] bg-[#F8FAFC] rounded">
              <div className="text-[#64748B] text-[8.5px]">PIC Utama / Backup</div>
              <div className="font-bold mt-0.5">
                {selectedTask.picPrimary || '-'} / {selectedTask.picBackup || '-'}
              </div>
            </div>
            <div className="p-2 border border-[#CBD5E1] bg-[#F8FAFC] rounded">
              <div className="text-[#64748B] text-[8.5px]">Deadline / Progres</div>
              <div className="font-mono font-bold mt-0.5">
                {selectedTask.deadline || '-'} · {selectedTask.progressPct}%
              </div>
            </div>
          </div>

          <section className="print-break-inside-avoid">
            <SectionHeading number="1" title="Lingkup Kerja & Spesifikasi Teknis" color="#0D9488" />
            <div className="border border-[#CBD5E1] rounded p-3 space-y-2 text-[10px]">
              <div className="text-sm font-bold text-[#0F172A]">{selectedTask.title}</div>
              <p className="text-[#334155] leading-relaxed">{selectedTask.description}</p>
              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#E2E8F0] font-mono text-[9.5px]">
                <div><span className="text-[#64748B]">Tool CAD/CAM:</span> {selectedTask.cadTool}</div>
                <div><span className="text-[#64748B]">Status:</span> {selectedTask.status}</div>
                <div className="col-span-2">
                  <span className="text-[#64748B]">GD&amp;T Kritis:</span> {selectedTask.gdtNote || '[ASSUMPTION / PERLU KONFIRMASI]'}
                </div>
              </div>
            </div>
          </section>

          <section className="print-break-inside-avoid">
            <SectionHeading number="2" title="Checklist Output Wajib Staf" color="#059669" />
            <table className="w-full text-[10px] border-collapse">
              <thead>
                <tr className="bg-[#ECFDF5] text-left">
                  <th className="p-1.5 border border-[#CBD5E1] w-10 text-center">No</th>
                  <th className="p-1.5 border border-[#CBD5E1]">Item Pemeriksaan / Output</th>
                  <th className="p-1.5 border border-[#CBD5E1] w-24 text-center">Cek</th>
                </tr>
              </thead>
              <tbody>
                {selectedTask.checklist.map((ck, i) => (
                  <tr key={i}>
                    <td className="p-1.5 border border-[#CBD5E1] text-center font-mono">{i + 1}</td>
                    <td className="p-1.5 border border-[#CBD5E1]">{ck.text}</td>
                    <td className="p-1.5 border border-[#CBD5E1] text-center font-mono font-bold">
                      {ck.done ? '☑ SELESAI' : '☐ BELUM'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          {taskCostRow && (
            <section className="print-break-inside-avoid">
              <SectionHeading number="3" title="Estimasi Parameter Biaya Modul" color="#D97706" />
              <div className="grid grid-cols-5 gap-2 text-[9px] font-mono tabular-nums">
                <div className="p-2 border border-[#CBD5E1] rounded">
                  <div className="text-[#64748B]">Proses</div>
                  <div className="font-bold">{selectedTask.estProcessType}</div>
                </div>
                <div className="p-2 border border-[#CBD5E1] rounded">
                  <div className="text-[#64748B]">Material</div>
                  <div className="font-bold">{formatIdr(taskCostRow.materialCost)}</div>
                </div>
                <div className="p-2 border border-[#CBD5E1] rounded">
                  <div className="text-[#64748B]">Proses ({selectedTask.estMachiningHours}h)</div>
                  <div className="font-bold">{formatIdr(taskCostRow.machiningCost)}</div>
                </div>
                <div className="p-2 border border-[#CBD5E1] rounded">
                  <div className="text-[#64748B]">Std Part</div>
                  <div className="font-bold">{formatIdr(taskCostRow.standardPartCost)}</div>
                </div>
                <div className="p-2 border border-[#FCD34D] bg-[#FFFBEB] rounded">
                  <div className="text-[#B45309]">Subtotal</div>
                  <div className="font-bold">{formatIdr(taskCostRow.directSubtotal)}</div>
                </div>
              </div>
            </section>
          )}

          {singleTaskComments.length > 0 && (
            <section className="print-break-inside-avoid">
              <SectionHeading number="4" title="Catatan Diskusi Tim" color="#4F46E5" />
              <div className="border border-[#CBD5E1] rounded p-2.5 space-y-1.5 text-[9.5px]">
                {singleTaskComments.map((c) => (
                  <div key={c.id} className="border-b border-[#E2E8F0] last:border-b-0 pb-1">
                    <span className="font-bold text-[#3730A3]">{c.authorName}:</span> {c.text}
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* DFMA SECTION */}
      {showDfma && (
        <section className={`mb-5 print-break-inside-avoid ${scope === 'full' ? 'print-page-break' : ''}`}>
          <SectionHeading
            number={scope === 'full' ? '6' : '1'}
            title="Matriks DFM / DFA / DFMA & Strategi Make vs Buy"
            color="#7C3AED"
          />
          <div className="grid grid-cols-4 gap-2 mb-2.5 text-[9.5px] font-mono tabular-nums">
            <div className="p-2 rounded border border-[#DDD6FE] bg-[#F5F3FF]">
              <div className="text-[#6D28D9] text-[8.5px]">Diterapkan</div>
              <div className="font-bold">{dfmaApplied}/{project.dfmaItems.length}</div>
            </div>
            <div className="p-2 rounded border border-[#BFDBFE] bg-[#EFF6FF]">
              <div className="text-[#1D4ED8] text-[8.5px]">Make</div>
              <div className="font-bold">{dfmaMake}</div>
            </div>
            <div className="p-2 rounded border border-[#A7F3D0] bg-[#ECFDF5]">
              <div className="text-[#047857] text-[8.5px]">Buy</div>
              <div className="font-bold">{dfmaBuy}</div>
            </div>
            <div className="p-2 rounded border border-[#FDE68A] bg-[#FFFBEB]">
              <div className="text-[#B45309] text-[8.5px]">Hybrid</div>
              <div className="font-bold">{dfmaHybrid}</div>
            </div>
          </div>

          <table className="w-full text-[9px] border-collapse">
            <thead>
              <tr className="bg-[#F5F3FF] text-left">
                <th className="p-1.5 border border-[#CBD5E1] w-32">Area / Sub-Assy</th>
                <th className="p-1.5 border border-[#CBD5E1]">DFM (Manufacturability)</th>
                <th className="p-1.5 border border-[#CBD5E1]">DFA (Assemblability)</th>
                <th className="p-1.5 border border-[#CBD5E1]">DFMA (Trade-off &amp; Hemat)</th>
                <th className="p-1.5 border border-[#CBD5E1] w-20 text-center">Strategi</th>
                <th className="p-1.5 border border-[#CBD5E1] w-16 text-center">Status</th>
              </tr>
            </thead>
            <tbody>
              {project.dfmaItems.map((d, i) => (
                <tr key={i}>
                  <td className="p-1.5 border border-[#CBD5E1] font-mono font-bold">{d.area}</td>
                  <td className="p-1.5 border border-[#CBD5E1]">{d.dfmNote}</td>
                  <td className="p-1.5 border border-[#CBD5E1]">{d.dfaNote}</td>
                  <td className="p-1.5 border border-[#CBD5E1]">
                    <div>{d.dfmaTradeOff}</div>
                    {d.estimatedSavingNote && (
                      <div className="text-[8.5px] font-semibold text-[#6D28D9] mt-0.5">
                        Hemat: {d.estimatedSavingNote}
                      </div>
                    )}
                  </td>
                  <td className="p-1.5 border border-[#CBD5E1] text-center font-mono font-bold">
                    {d.makeOrBuy}
                  </td>
                  <td className="p-1.5 border border-[#CBD5E1] text-center font-semibold">
                    {d.status === 'Applied' ? 'Applied' : 'Open'}
                  </td>
                </tr>
              ))}
              {project.dfmaItems.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-2 border border-[#CBD5E1] text-center text-[#64748B]">
                    Belum ada item DFMA.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </section>
      )}

      {/* ALL 8 SUPPORTING GUIDES SECTION */}
      {showGuides && guides && (
        <div className={`space-y-4 mb-5 ${scope === 'full' ? 'print-page-break' : ''}`}>
          <SectionHeading
            number={scope === 'full' ? '7' : '1'}
            title="DFMEA & PFMEA"
            color="#E11D48"
          />
          <table className="w-full text-[8.8px] border-collapse">
            <thead>
              <tr className="bg-[#FFF1F2] text-left">
                <th className="p-1 border border-[#CBD5E1] w-28">Tipe / Area</th>
                <th className="p-1 border border-[#CBD5E1]">Failure Mode / Efek / Sebab</th>
                <th className="p-1 border border-[#CBD5E1] w-16 text-center">S·O·D</th>
                <th className="p-1 border border-[#CBD5E1] w-12 text-center">RPN</th>
                <th className="p-1 border border-[#CBD5E1]">Mitigasi</th>
                <th className="p-1 border border-[#CBD5E1] w-16 text-center">Status</th>
              </tr>
            </thead>
            <tbody>
              {guides.fmeaItems.map((f, i) => {
                const rpn = f.severity * f.occurrence * f.detection;
                return (
                  <tr key={i}>
                    <td className="p-1 border border-[#CBD5E1] font-mono">
                      <div className="font-bold">{f.type}</div>
                      <div className="text-[8px]">{f.component}</div>
                    </td>
                    <td className="p-1 border border-[#CBD5E1]">
                      <div className="font-semibold">{f.failureMode}</div>
                      <div className="text-[8px] text-[#475569]">Efek: {f.effect} · Sebab: {f.cause}</div>
                    </td>
                    <td className="p-1 border border-[#CBD5E1] text-center font-mono">
                      {f.severity}·{f.occurrence}·{f.detection}
                    </td>
                    <td
                      className="p-1 border border-[#CBD5E1] text-center font-mono font-bold"
                      style={{ color: rpn >= 120 ? '#BE123C' : rpn >= 60 ? '#B45309' : '#047857' }}
                    >
                      {rpn}
                    </td>
                    <td className="p-1 border border-[#CBD5E1]">{f.mitigation}</td>
                    <td className="p-1 border border-[#CBD5E1] text-center">{f.status || 'Open'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          <div className="grid grid-cols-2 gap-3 print-break-inside-avoid">
            <div>
              <SectionHeading number="2" title="Poka-Yoke" color="#7C3AED" />
              <table className="w-full text-[8.8px] border-collapse">
                <thead>
                  <tr className="bg-[#F5F3FF] text-left">
                    <th className="p-1 border border-[#CBD5E1]">Station / Error</th>
                    <th className="p-1 border border-[#CBD5E1]">Perangkat</th>
                    <th className="p-1 border border-[#CBD5E1] w-12 text-center">Cek</th>
                  </tr>
                </thead>
                <tbody>
                  {guides.pokaYokeItems.map((p, i) => (
                    <tr key={i}>
                      <td className="p-1 border border-[#CBD5E1]">
                        <div className="font-semibold">{p.station} ({p.category})</div>
                        <div className="text-[8px] text-[#475569]">{p.potentialError}</div>
                      </td>
                      <td className="p-1 border border-[#CBD5E1]">{p.pokaYokeDevice}</td>
                      <td className="p-1 border border-[#CBD5E1] text-center">{p.verified ? '☑' : '☐'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div>
              <SectionHeading number="3" title="Tolerance Stack-Up & FEA / FoS" color="#4F46E5" />
              <table className="w-full text-[8.8px] border-collapse">
                <thead>
                  <tr className="bg-[#EEF2FF] text-left">
                    <th className="p-1 border border-[#CBD5E1]">Area / Datum</th>
                    <th className="p-1 border border-[#CBD5E1]">Target FEA</th>
                    <th className="p-1 border border-[#CBD5E1] w-14 text-center">FoS</th>
                  </tr>
                </thead>
                <tbody>
                  {guides.toleranceFeaItems.map((t, i) => (
                    <tr key={i}>
                      <td className="p-1 border border-[#CBD5E1]">
                        <div className="font-semibold">{t.area}</div>
                        <div className="text-[8px] text-[#475569]">{t.datumAndStackUp}</div>
                      </td>
                      <td className="p-1 border border-[#CBD5E1]">{t.feaCheckTarget}</td>
                      <td className="p-1 border border-[#CBD5E1] text-center font-mono font-bold">
                        ≥{t.minFos} {t.verified ? '☑' : '☐'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 print-break-inside-avoid">
            <div>
              <SectionHeading number="4" title="Safety ISO 12100 / Ergonomi / LOTO" color="#059669" />
              <table className="w-full text-[8.8px] border-collapse">
                <thead>
                  <tr className="bg-[#ECFDF5] text-left">
                    <th className="p-1 border border-[#CBD5E1]">Kategori &amp; Bahaya</th>
                    <th className="p-1 border border-[#CBD5E1]">Pengendalian</th>
                    <th className="p-1 border border-[#CBD5E1] w-10 text-center">Cek</th>
                  </tr>
                </thead>
                <tbody>
                  {guides.safetyItems.map((s, i) => (
                    <tr key={i}>
                      <td className="p-1 border border-[#CBD5E1]">
                        <div className="font-semibold">{s.category}</div>
                        <div className="text-[8px] text-[#475569]">{s.hazard}</div>
                      </td>
                      <td className="p-1 border border-[#CBD5E1]">
                        {s.controlMeasure}{' '}
                        <span className="font-mono text-[7.8px] text-[#64748B]">({s.standardRef})</span>
                      </td>
                      <td className="p-1 border border-[#CBD5E1] text-center">{s.verified ? '☑' : '☐'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div>
              <SectionHeading number="5" title="Maintainability & Wear Parts" color="#0D9488" />
              <table className="w-full text-[8.8px] border-collapse">
                <thead>
                  <tr className="bg-[#F0FDFA] text-left">
                    <th className="p-1 border border-[#CBD5E1]">Wear Part / Interval</th>
                    <th className="p-1 border border-[#CBD5E1]">Akses &amp; Tooling</th>
                    <th className="p-1 border border-[#CBD5E1] w-12 text-center">Stok</th>
                  </tr>
                </thead>
                <tbody>
                  {guides.maintainabilityItems.map((m, i) => (
                    <tr key={i}>
                      <td className="p-1 border border-[#CBD5E1]">
                        <div className="font-semibold">{m.wearPart} ({m.spareCriticality})</div>
                        <div className="text-[8px] text-[#475569]">{m.replaceInterval}</div>
                      </td>
                      <td className="p-1 border border-[#CBD5E1]">{m.accessAndTooling}</td>
                      <td className="p-1 border border-[#CBD5E1] text-center">{m.stocked ? '☑' : '☐'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <section className="print-break-inside-avoid">
            <SectionHeading
              number="6"
              title={`Cycle Time Breakdown — Aktual ${totalCycleSec.toFixed(1)}s${parallelCycleSec > 0 ? ` (Paralel ${parallelCycleSec.toFixed(1)}s)` : ''}${guides.targetCycleTimeSec > 0 ? ` / Target ${guides.targetCycleTimeSec.toFixed(1)}s` : ''}`}
              color="#D97706"
            />
            <table className="w-full text-[8.8px] border-collapse">
              <thead>
                <tr className="bg-[#FFFBEB] text-left">
                  <th className="p-1 border border-[#CBD5E1] w-10 text-center">No</th>
                  <th className="p-1 border border-[#CBD5E1]">Operasi</th>
                  <th className="p-1 border border-[#CBD5E1] w-20">Aktor</th>
                  <th className="p-1 border border-[#CBD5E1] w-16 text-right">Durasi</th>
                  <th className="p-1 border border-[#CBD5E1]">Catatan</th>
                </tr>
              </thead>
              <tbody>
                {guides.cycleTimeSteps.map((st, i) => (
                  <tr key={i}>
                    <td className="p-1 border border-[#CBD5E1] text-center font-mono">{st.stepNo || i + 1}</td>
                    <td className="p-1 border border-[#CBD5E1] font-medium">{st.operation}</td>
                    <td className="p-1 border border-[#CBD5E1]">{st.actor}</td>
                    <td className="p-1 border border-[#CBD5E1] text-right font-mono tabular-nums font-bold">
                      {Number(st.durationSec).toFixed(1)}s
                    </td>
                    <td className="p-1 border border-[#CBD5E1] text-[#475569]">{st.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <div className="grid grid-cols-2 gap-3 print-break-inside-avoid">
            <div>
              <SectionHeading number="7" title="CTQ & QC Inspection Plan" color="#0284C7" />
              <table className="w-full text-[8.8px] border-collapse">
                <thead>
                  <tr className="bg-[#F0F9FF] text-left">
                    <th className="p-1 border border-[#CBD5E1]">Fitur / Tahap</th>
                    <th className="p-1 border border-[#CBD5E1]">Spec / Alat Ukur</th>
                    <th className="p-1 border border-[#CBD5E1] w-10 text-center">QC</th>
                  </tr>
                </thead>
                <tbody>
                  {guides.ctqItems.map((c, i) => (
                    <tr key={i}>
                      <td className="p-1 border border-[#CBD5E1]">
                        <div className="font-semibold">{c.feature}</div>
                        <div className="text-[8px] font-mono text-[#0369A1]">{c.stage}</div>
                      </td>
                      <td className="p-1 border border-[#CBD5E1]">
                        <div className="font-mono">{c.specAndGdt}</div>
                        <div className="text-[8px] text-[#475569]">{c.measuringTool}</div>
                      </td>
                      <td className="p-1 border border-[#CBD5E1] text-center">{c.checked ? '☑' : '☐'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div>
              <SectionHeading number="8" title="Site Readiness, Rigging & Utility" color="#2563EB" />
              <table className="w-full text-[8.8px] border-collapse">
                <thead>
                  <tr className="bg-[#EFF6FF] text-left">
                    <th className="p-1 border border-[#CBD5E1]">Kategori / PIC</th>
                    <th className="p-1 border border-[#CBD5E1]">Kebutuhan</th>
                    <th className="p-1 border border-[#CBD5E1] w-10 text-center">OK</th>
                  </tr>
                </thead>
                <tbody>
                  {guides.siteReadinessItems.map((s, i) => (
                    <tr key={i}>
                      <td className="p-1 border border-[#CBD5E1]">
                        <div className="font-semibold">{s.category}</div>
                        <div className="text-[8px] text-[#1D4ED8]">{s.owner}</div>
                      </td>
                      <td className="p-1 border border-[#CBD5E1]">{s.requirement}</td>
                      <td className="p-1 border border-[#CBD5E1] text-center">{s.confirmed ? '☑' : '☐'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* COST ANALYSIS SECTION */}
      {showCost && (
        <section className={`mb-5 space-y-3 print-break-inside-avoid ${scope === 'full' ? 'print-page-break' : ''}`}>
          <SectionHeading
            number={scope === 'full' ? '8' : '1'}
            title="Analisis Biaya Manufaktur Otomatis (Parametrik)"
            color="#D97706"
          />

          <div className="grid grid-cols-5 gap-2 text-[9px] font-mono tabular-nums">
            <div className="border border-[#BFDBFE] bg-[#EFF6FF] rounded p-2">
              <div className="text-[#1D4ED8]">Material</div>
              <div className="font-bold text-[10px]">{formatIdr(cost.totalMaterial)}</div>
            </div>
            <div className="border border-[#DDD6FE] bg-[#F5F3FF] rounded p-2">
              <div className="text-[#6D28D9]">Proses Workshop</div>
              <div className="font-bold text-[10px]">{formatIdr(cost.totalMachining)}</div>
            </div>
            <div className="border border-[#A7F3D0] bg-[#ECFDF5] rounded p-2">
              <div className="text-[#047857]">Std Part + Assy</div>
              <div className="font-bold text-[10px]">
                {formatIdr(cost.totalStandardParts + cost.totalAssembly)}
              </div>
            </div>
            <div className="border border-[#FDE68A] bg-[#FFFBEB] rounded p-2">
              <div className="text-[#B45309]">Design + Treat + Rig</div>
              <div className="font-bold text-[10px]">
                {formatIdr(
                  cost.designEngineeringCost +
                    cost.surfaceHeatTreatmentCost +
                    cost.riggingCommissioningCost,
                )}
              </div>
            </div>
            <div className="border-2 border-[#EA580C] bg-[#FFF7ED] rounded p-2">
              <div className="text-[#C2410C] font-bold">HPP Total</div>
              <div className="font-extrabold text-[10.5px] text-[#9A3412]">
                {formatIdr(cost.grandTotal)}
              </div>
            </div>
          </div>

          <div className="text-[9px] font-mono tabular-nums flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 bg-[#F8FAFC] border border-[#CBD5E1] rounded">
            <span>OH ({rates.overheadPct}%): <strong>{formatIdr(cost.overheadAmount)}</strong></span>
            <span>Buffer Trial/Scrap ({cost.trialScrapBufferPct}%): <strong>{formatIdr(cost.trialScrapBufferAmount)}</strong></span>
            <span className="text-[#047857]">
              Rekomendasi Quote (+{cost.targetMarginPct}%): <strong>{formatIdr(cost.recommendedQuotePrice)}</strong>
            </span>
          </div>

          <div className="text-[9.5px] font-mono tabular-nums flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 bg-[#F8FAFC] border border-[#CBD5E1] rounded">
            <span>Target Budget: <strong>{formatIdr(project.targetBudgetIdr)}</strong></span>
            <span>
              Biaya Aktual: <strong>{cost.totalActualCost > 0 ? formatIdr(cost.totalActualCost) : 'Belum dicatat'}</strong>
            </span>
            <span>
              Selisih Budget:{' '}
              <strong style={{ color: cost.isOverBudget ? '#BE123C' : '#047857' }}>
                {cost.isOverBudget
                  ? `OVER +${formatIdr(Math.abs(cost.variance))}`
                  : `SISA ${formatIdr(Math.abs(cost.variance))}`}
              </strong>
            </span>
          </div>

          <table className="w-full text-[8.8px] border-collapse">
            <thead>
              <tr className="bg-[#FFFBEB] text-left">
                <th className="p-1.5 border border-[#CBD5E1]">Sub-Assembly</th>
                <th className="p-1.5 border border-[#CBD5E1]">Proses</th>
                <th className="p-1.5 border border-[#CBD5E1] text-right">Material</th>
                <th className="p-1.5 border border-[#CBD5E1] text-right">Proses (Rp)</th>
                <th className="p-1.5 border border-[#CBD5E1] text-right">Std Part</th>
                <th className="p-1.5 border border-[#CBD5E1] text-right">Assembly</th>
                <th className="p-1.5 border border-[#CBD5E1] text-right">Subtotal</th>
              </tr>
            </thead>
            <tbody>
              {cost.rows.map((r) => (
                <tr key={r.taskId}>
                  <td className="p-1.5 border border-[#CBD5E1] font-mono font-semibold">
                    {r.code}_{r.subAssemblyName}
                  </td>
                  <td className="p-1.5 border border-[#CBD5E1]">{r.processType}</td>
                  <td className="p-1.5 border border-[#CBD5E1] text-right font-mono tabular-nums">
                    {formatIdr(r.materialCost)}
                  </td>
                  <td className="p-1.5 border border-[#CBD5E1] text-right font-mono tabular-nums">
                    {formatIdr(r.machiningCost)}
                  </td>
                  <td className="p-1.5 border border-[#CBD5E1] text-right font-mono tabular-nums">
                    {formatIdr(r.standardPartCost)}
                  </td>
                  <td className="p-1.5 border border-[#CBD5E1] text-right font-mono tabular-nums">
                    {formatIdr(r.assemblyCost)}
                  </td>
                  <td className="p-1.5 border border-[#CBD5E1] text-right font-mono tabular-nums font-bold">
                    {formatIdr(r.directSubtotal)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {scope === 'cost' && (
            <div className="border border-[#CBD5E1] rounded p-2.5 bg-[#F8FAFC] text-[8.8px]">
              <div className="font-bold text-[#0F172A] mb-1">Acuan Tarif Workshop PT KMIL (per jam)</div>
              <div className="grid grid-cols-4 gap-x-4 gap-y-1 font-mono tabular-nums">
                <div>CNC Milling: {formatIdr(rates.cncMillingRate)}</div>
                <div>CNC Turning: {formatIdr(rates.cncTurningRate)}</div>
                <div>Wirecut/EDM: {formatIdr(rates.wirecutEdmRate)}</div>
                <div>Welding/Fab: {formatIdr(rates.weldingFabRate)}</div>
                <div>Surface Grind: {formatIdr(rates.surfaceGrindRate)}</div>
                <div>Assembly: {formatIdr(rates.assemblyRate)}</div>
                <div>Design Eng: {formatIdr(rates.designEngRate)}</div>
                <div>Overhead: {rates.overheadPct}%</div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* CAD REVIEW SECTION */}
      {showCad && (scope === 'cad' || pins.length > 0) && (
        <section className={`mb-5 space-y-3 print-break-inside-avoid ${scope === 'full' ? 'print-page-break' : ''}`}>
          <SectionHeading
            number={scope === 'full' ? '9' : '1'}
            title={`Review Desain CAD & Daftar Pin Revisi (${pins.length} Pin)`}
            color="#0284C7"
          />

          {scope === 'cad' && cadSnapshotUrl && (
            <div className="border border-[#BAE6FD] rounded p-2 bg-[#F8FAFC]">
              <div className="text-[9px] font-mono text-[#0369A1] mb-1.5">
                Snapshot Review: {cadModelLabel || `${project.cadSoftware} Model / Drawing`}
              </div>
              <img
                src={cadSnapshotUrl}
                alt="Snapshot CAD Review"
                className="w-full max-h-[290px] object-contain bg-white border border-[#E2E8F0] rounded"
              />
            </div>
          )}

          <table className="w-full text-[9px] border-collapse">
            <thead>
              <tr className="bg-[#F0F9FF] text-left">
                <th className="p-1.5 border border-[#CBD5E1] w-10 text-center">No</th>
                <th className="p-1.5 border border-[#CBD5E1] w-14 text-center">Mode</th>
                <th className="p-1.5 border border-[#CBD5E1] w-28">Label / Kategori</th>
                <th className="p-1.5 border border-[#CBD5E1] w-20 text-center">Severity</th>
                <th className="p-1.5 border border-[#CBD5E1]">Catatan Review / Revisi</th>
                <th className="p-1.5 border border-[#CBD5E1] w-20 text-center">Status</th>
              </tr>
            </thead>
            <tbody>
              {pins.map((p, idx) => (
                <tr key={p.id}>
                  <td className="p-1.5 border border-[#CBD5E1] text-center font-mono font-bold">
                    {idx + 1}
                  </td>
                  <td className="p-1.5 border border-[#CBD5E1] text-center font-mono uppercase">
                    {p.viewMode}
                  </td>
                  <td className="p-1.5 border border-[#CBD5E1]">
                    <div className="font-semibold">{p.label}</div>
                    <div className="text-[8px] text-[#0369A1]">{p.category}</div>
                  </td>
                  <td
                    className="p-1.5 border border-[#CBD5E1] text-center font-semibold"
                    style={{ color: p.severity === 'Red Flag' ? '#BE123C' : '#1D4ED8' }}
                  >
                    {p.severity}
                  </td>
                  <td className="p-1.5 border border-[#CBD5E1]">
                    <div>{p.note}</div>
                    <div className="text-[8px] text-[#64748B] mt-0.5">Oleh: {p.authorName}</div>
                  </td>
                  <td className="p-1.5 border border-[#CBD5E1] text-center font-semibold">
                    {p.resolved ? (
                      <span className="text-[#15803D]">Selesai</span>
                    ) : (
                      <span className="text-[#B45309]">Open</span>
                    )}
                  </td>
                </tr>
              ))}
              {pins.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-2 border border-[#CBD5E1] text-center text-[#64748B]">
                    Belum ada pin revisi CAD tercatat.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </section>
      )}

      {/* WHATSAPP SUMMARY PRINT */}
      {showWhatsapp && (
        <section className="print-break-inside-avoid">
          <SectionHeading number="1" title="Ringkasan Kick-off / Pesan Handover" color="#16A34A" />
          <pre className="whitespace-pre-wrap font-mono text-[10px] leading-relaxed bg-[#F0FDF4] border border-[#BBF7D0] rounded p-4 text-[#14532D]">
            {buildWhatsAppSummary(project, tasks, cost)}
          </pre>
        </section>
      )}

      {/* Signature Blocks */}
      {scope === 'task-single' ? (
        <SignatureBlock
          left="Pemberi Tugas (Engineering Manager)"
          middle={`PIC Utama (${selectedTask?.picPrimary || '________________'})`}
          right={`Backup PIC (${selectedTask?.picBackup || '________________'})`}
        />
      ) : (
        <SignatureBlock />
      )}
    </div>
  );
}
