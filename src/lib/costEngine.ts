import {
  EngineeringProject,
  ProcessType,
  ProjectCostAddons,
  SubAssemblyTask,
  WorkshopRates,
} from '../types/engineering';

export const DEFAULT_COST_ADDONS: ProjectCostAddons = {
  surfaceHeatTreatmentIdr: 0,
  riggingCommissioningIdr: 0,
  designHoursOverride: 0,
  trialScrapBufferPct: 5,
  targetMarginPct: 20,
  actualTotalIdr: 0,
};

export function formatIdr(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(Math.round(amount || 0));
}

export function formatCompactIdr(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  if (abs >= 1_000_000_000) return `${sign}Rp ${(abs / 1_000_000_000).toFixed(2)} M`;
  if (abs >= 1_000_000) return `${sign}Rp ${(abs / 1_000_000).toFixed(1)} Jt`;
  if (abs >= 1_000) return `${sign}Rp ${Math.round(abs / 1_000)} Rb`;
  return `${sign}Rp ${Math.round(abs)}`;
}

export function getHourlyRateForProcess(processType: ProcessType, rates: WorkshopRates): number {
  switch (processType) {
    case 'CNC Milling':
      return rates.cncMillingRate;
    case 'CNC Turning':
      return rates.cncTurningRate;
    case 'Wirecut / EDM':
      return rates.wirecutEdmRate;
    case 'Welding & Fab':
      return rates.weldingFabRate;
    case 'Surface Grinding':
      return rates.surfaceGrindRate;
    case 'Buy / Standard':
    default:
      return 0;
  }
}

export interface TaskCostBreakdown {
  taskId: string;
  code: string;
  subAssemblyName: string;
  processType: ProcessType;
  materialCost: number;
  machiningCost: number;
  standardPartCost: number;
  assemblyCost: number;
  directSubtotal: number;
  actualCost: number;
  hasAssumption: boolean;
}

export interface ProjectCostSummary {
  rows: TaskCostBreakdown[];
  totalMaterial: number;
  totalMachining: number;
  totalStandardParts: number;
  totalAssembly: number;
  designEngineeringHours: number;
  designEngineeringCost: number;
  surfaceHeatTreatmentCost: number;
  riggingCommissioningCost: number;
  subtotalDirect: number;
  overheadAmount: number;
  trialScrapBufferPct: number;
  trialScrapBufferAmount: number;
  grandTotal: number;
  targetMarginPct: number;
  targetMarginAmount: number;
  recommendedQuotePrice: number;
  totalActualCost: number;
  actualVariance: number;
  isActualOverEstimate: boolean;
  targetBudget: number;
  variance: number;
  isOverBudget: boolean;
  assumptionItemCount: number;
}

export function calculateProjectCost(
  tasks: SubAssemblyTask[],
  rates: WorkshopRates,
  targetBudgetIdr: number,
  addons?: Partial<ProjectCostAddons> | null,
): ProjectCostSummary {
  const merged: ProjectCostAddons = {
    ...DEFAULT_COST_ADDONS,
    ...(addons || {}),
  };

  const rows: TaskCostBreakdown[] = tasks.map((task) => {
    const rate = getHourlyRateForProcess(task.estProcessType, rates);
    const materialCost = Math.max(0, Number(task.estMaterialIdr) || 0);
    const machiningCost = Math.max(0, Number(task.estMachiningHours) || 0) * rate;
    const standardPartCost = Math.max(0, Number(task.estStandardPartIdr) || 0);
    const assemblyCost = Math.max(0, Number(task.estAssemblyHours) || 0) * rates.assemblyRate;
    const actualCost = Math.max(0, Number(task.actualCostIdr) || 0);
    return {
      taskId: task.id,
      code: task.code,
      subAssemblyName: task.subAssemblyName,
      processType: task.estProcessType,
      materialCost,
      machiningCost,
      standardPartCost,
      assemblyCost,
      directSubtotal: materialCost + machiningCost + standardPartCost + assemblyCost,
      actualCost,
      hasAssumption: Boolean(task.hasAssumption),
    };
  });

  const totalMaterial = rows.reduce((s, r) => s + r.materialCost, 0);
  const totalMachining = rows.reduce((s, r) => s + r.machiningCost, 0);
  const totalStandardParts = rows.reduce((s, r) => s + r.standardPartCost, 0);
  const totalAssembly = rows.reduce((s, r) => s + r.assemblyCost, 0);
  const designEngineeringHours =
    merged.designHoursOverride > 0
      ? merged.designHoursOverride
      : Math.max(8, tasks.length * 6);
  const designEngineeringCost = designEngineeringHours * rates.designEngRate;
  const surfaceHeatTreatmentCost = Math.max(0, Number(merged.surfaceHeatTreatmentIdr) || 0);
  const riggingCommissioningCost = Math.max(0, Number(merged.riggingCommissioningIdr) || 0);

  const subtotalDirect =
    totalMaterial +
    totalMachining +
    totalStandardParts +
    totalAssembly +
    designEngineeringCost +
    surfaceHeatTreatmentCost +
    riggingCommissioningCost;

  const overheadAmount = subtotalDirect * (Math.max(0, Number(rates.overheadPct) || 0) / 100);
  const trialScrapBufferPct = Math.max(0, Number(merged.trialScrapBufferPct) || 0);
  const trialScrapBufferAmount = (subtotalDirect + overheadAmount) * (trialScrapBufferPct / 100);
  const grandTotal = subtotalDirect + overheadAmount + trialScrapBufferAmount;

  const targetMarginPct = Math.max(0, Number(merged.targetMarginPct) || 0);
  const targetMarginAmount = grandTotal * (targetMarginPct / 100);
  const recommendedQuotePrice = grandTotal + targetMarginAmount;

  const sumTaskActuals = rows.reduce((s, r) => s + r.actualCost, 0);
  const totalActualCost =
    sumTaskActuals > 0 ? sumTaskActuals : Math.max(0, Number(merged.actualTotalIdr) || 0);
  const actualVariance = totalActualCost > 0 ? grandTotal - totalActualCost : 0;

  const variance = targetBudgetIdr > 0 ? targetBudgetIdr - grandTotal : 0;

  return {
    rows,
    totalMaterial,
    totalMachining,
    totalStandardParts,
    totalAssembly,
    designEngineeringHours,
    designEngineeringCost,
    surfaceHeatTreatmentCost,
    riggingCommissioningCost,
    subtotalDirect,
    overheadAmount,
    trialScrapBufferPct,
    trialScrapBufferAmount,
    grandTotal,
    targetMarginPct,
    targetMarginAmount,
    recommendedQuotePrice,
    totalActualCost,
    actualVariance,
    isActualOverEstimate: totalActualCost > 0 && totalActualCost > grandTotal,
    targetBudget: targetBudgetIdr,
    variance,
    isOverBudget: targetBudgetIdr > 0 && grandTotal > targetBudgetIdr,
    assumptionItemCount: rows.filter((r) => r.hasAssumption).length,
  };
}

export function buildWhatsAppSummary(
  project: EngineeringProject,
  tasks: SubAssemblyTask[],
  cost: ProjectCostSummary,
): string {
  const locked = project.constraints
    .filter((c) => c.criticality === 'Lock')
    .slice(0, 5)
    .map((c) => `- ${c.parameter}: ${c.value}`)
    .join('\n');

  const unconfirmed = project.assumptions
    .filter((a) => !a.confirmed)
    .slice(0, 5)
    .map((a) => `- [PERLU KONFIRMASI] ${a.topic}: ${a.followUpQuestion}`)
    .join('\n');

  const taskLines = tasks
    .map(
      (t) =>
        `${t.code} ${t.subAssemblyName} [${t.fourMPillar}]\n  PIC: ${t.picPrimary || '-'} (Backup: ${t.picBackup || '-'}) | Due: ${t.deadline || '-'} | Status: ${t.status}`,
    )
    .join('\n');

  const firstGate = project.gateReviews[0];

  return [
    `*ENGINEERING WORK BRIEF — PT KMIL*`,
    `Kode: ${project.code} | Tipe: ${project.projectType}`,
    `Proyek: ${project.projectTitle}`,
    `Customer: ${project.customerName}`,
    `Lead Time: ${project.leadTimeWeeks} minggu | CAD/CAM: ${project.cadSoftware} / ${project.camSoftware}`,
    `HPP Estimasi: ${formatIdr(cost.grandTotal)} | Rekomendasi Penawaran: ${formatIdr(cost.recommendedQuotePrice)}`,
    project.targetBudgetIdr > 0
      ? `Target Budget: ${formatIdr(project.targetBudgetIdr)}${cost.isOverBudget ? ' - OVER BUDGET' : ' - AMAN'}`
      : '',
    ``,
    `*CONSTRAINT LOCK:*`,
    locked || '- Belum ada data terkunci',
    ``,
    `*PEMBAGIAN SUB-ASSEMBLY & PIC:*`,
    taskLines || '- Belum ada task',
    ``,
    unconfirmed ? `*DATA PERLU KONFIRMASI CUSTOMER:*\n${unconfirmed}\n` : '',
    firstGate
      ? `*GATE REVIEW AWAL:*\n${firstGate.gateName} (Hari ke-${firstGate.targetDay}): ${firstGate.requiredDeliverable}`
      : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export function addDaysIso(daysFromNow: number): string {
  const d = new Date();
  d.setDate(d.getDate() + Math.max(1, Math.round(daysFromNow)));
  return d.toISOString().slice(0, 10);
}
