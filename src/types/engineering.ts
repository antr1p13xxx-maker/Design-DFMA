export type ProjectType =
  | 'SPM'
  | 'Jig & Fixture'
  | 'Dies'
  | 'Precision Machining'
  | 'Conveyor & Automation';

export type ProjectStatus =
  | 'Draft Brief'
  | 'Manager Review'
  | 'Active Execution'
  | 'Gate Release';

export type TaskStatus = 'To Do' | 'In Progress' | 'Gate Review' | 'Released';

export type FourMPillar = 'Man' | 'Machine' | 'Method' | 'Material';

export type PriorityLevel = 'Critical' | 'High' | 'Medium';

export type ProcessType =
  | 'CNC Milling'
  | 'CNC Turning'
  | 'Wirecut / EDM'
  | 'Welding & Fab'
  | 'Surface Grinding'
  | 'Buy / Standard';

export type ImpactArea = 'Biaya' | 'Safety' | 'Lead Time' | 'Fungsi' | 'GD&T';

export type MakeOrBuy = 'Make' | 'Buy' | 'Hybrid';

export interface ConstraintItem {
  parameter: string;
  value: string;
  source: 'Data Input' | 'Gemba Input' | 'ASSUMPTION';
  criticality: 'Lock' | 'Flexible';
}

export interface AssumptionItem {
  topic: string;
  detail: string;
  impactArea: ImpactArea;
  followUpQuestion: string;
  confirmed?: boolean;
  confirmedValue?: string;
}

export interface DfmaItem {
  area: string;
  dfmNote: string;
  dfaNote: string;
  dfmaTradeOff: string;
  makeOrBuy: MakeOrBuy;
  estimatedSavingNote: string;
  status?: 'Open' | 'Applied';
}

export interface RedFlagItem {
  fourMPillar: FourMPillar;
  risk: string;
  mitigation: string;
  severity: PriorityLevel;
}

export interface GateReviewItem {
  gateName: string;
  definitionOfDone: string;
  requiredDeliverable: string;
  targetDay: number;
  approved?: boolean;
  approvedBy?: string;
}

export interface ChecklistItem {
  text: string;
  done: boolean;
}

export interface EngineeringProject {
  id: string;
  code: string;
  customerName: string;
  projectTitle: string;
  projectType: ProjectType;
  leadTimeWeeks: number;
  targetBudgetIdr: number;
  cadSoftware: string;
  camSoftware: string;
  rawGembaNotes: string;
  executiveSummary: string;
  status: ProjectStatus;
  visibility: 'company' | 'private';
  ownerId: string;
  ownerName: string;
  memberIds: string[];
  constraints: ConstraintItem[];
  assumptions: AssumptionItem[];
  dfmaItems: DfmaItem[];
  redFlags: RedFlagItem[];
  gateReviews: GateReviewItem[];
  cadFiles?: DriveCadFile[];
  costAddons?: ProjectCostAddons;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SubAssemblyTask {
  id: string;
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
  deadline: string;
  status: TaskStatus;
  progressPct: number;
  checklist: ChecklistItem[];
  estMaterialIdr: number;
  estMachiningHours: number;
  estProcessType: ProcessType;
  estStandardPartIdr: number;
  estAssemblyHours: number;
  actualCostIdr?: number;
  hasAssumption: boolean;
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ReviewComment {
  id: string;
  authorId: string;
  authorName: string;
  targetType: 'brief' | 'task' | 'cad';
  targetId: string;
  text: string;
  createdAt?: unknown;
}

export interface CadPin {
  id: string;
  authorId: string;
  authorName: string;
  viewMode: '3d' | '2d';
  label: string;
  category: 'DFM' | 'DFA' | 'DFMA' | 'GD&T' | 'Safety';
  severity: 'Red Flag' | 'Warning' | 'Info';
  note: string;
  posX: number;
  posY: number;
  posZ: number;
  resolved: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WorkshopRates {
  cncMillingRate: number;
  cncTurningRate: number;
  wirecutEdmRate: number;
  weldingFabRate: number;
  surfaceGrindRate: number;
  assemblyRate: number;
  designEngRate: number;
  overheadPct: number;
}

export const DEFAULT_WORKSHOP_RATES: WorkshopRates = {
  cncMillingRate: 285000,
  cncTurningRate: 225000,
  wirecutEdmRate: 340000,
  weldingFabRate: 165000,
  surfaceGrindRate: 210000,
  assemblyRate: 145000,
  designEngRate: 175000,
  overheadPct: 18,
};

export interface GeneratedBriefPayload {
  executiveSummary: string;
  constraints: ConstraintItem[];
  assumptions: AssumptionItem[];
  dfmaItems: DfmaItem[];
  redFlags: RedFlagItem[];
  tasks: Array<{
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
  }>;
  gateReviews: GateReviewItem[];
  supportingGuides?: Omit<EngineeringGuides, 'ownerId' | 'updatedAt'>;
}

export interface FmeaItem {
  type: 'DFMEA' | 'PFMEA';
  component: string;
  failureMode: string;
  effect: string;
  cause: string;
  severity: number;
  occurrence: number;
  detection: number;
  mitigation: string;
  status?: 'Open' | 'Mitigated';
}

export interface PokaYokeItem {
  station: string;
  potentialError: string;
  pokaYokeDevice: string;
  category: 'Pencegahan' | 'Deteksi';
  verified?: boolean;
}

export interface ToleranceFeaItem {
  area: string;
  datumAndStackUp: string;
  feaCheckTarget: string;
  minFos: number;
  verified?: boolean;
}

export interface SafetyErgonomicsItem {
  category: 'Safety ISO 12100' | 'Ergonomi' | 'LOTO';
  hazard: string;
  controlMeasure: string;
  standardRef: string;
  verified?: boolean;
}

export interface MaintainabilityItem {
  wearPart: string;
  replaceInterval: string;
  accessAndTooling: string;
  spareCriticality: 'Critical' | 'Normal';
  stocked?: boolean;
}

export interface CycleTimeStep {
  stepNo: number;
  operation: string;
  durationSec: number;
  actor: 'Operator' | 'Mesin' | 'Paralel';
  note: string;
}

export interface CtqInspectionItem {
  feature: string;
  specAndGdt: string;
  measuringTool: string;
  stage: 'CNC' | 'EDM / Wirecut' | 'Welding' | 'Assembly';
  checked?: boolean;
}

export interface SiteReadinessItem {
  category: 'Akses & Rigging' | 'Listrik' | 'Udara / Pneumatik' | 'Coolant / Drain' | 'Leveling Lantai';
  requirement: string;
  owner: 'PT KMIL' | 'Customer';
  confirmed?: boolean;
}

export interface EngineeringGuides {
  ownerId: string;
  guideMode?: 'core' | 'full';
  targetCycleTimeSec: number;
  fmeaItems: FmeaItem[];
  pokaYokeItems: PokaYokeItem[];
  toleranceFeaItems: ToleranceFeaItem[];
  safetyItems: SafetyErgonomicsItem[];
  maintainabilityItems: MaintainabilityItem[];
  cycleTimeSteps: CycleTimeStep[];
  ctqItems: CtqInspectionItem[];
  siteReadinessItems: SiteReadinessItem[];
  updatedAt?: unknown;
}

export interface DriveCadFile {
  fileId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  webViewLink: string;
  viewMode: '3d' | '2d';
  uploadedBy: string;
  uploadedAtIso: string;
}

export interface ProjectCostAddons {
  surfaceHeatTreatmentIdr: number;
  riggingCommissioningIdr: number;
  designHoursOverride: number;
  trialScrapBufferPct: number;
  targetMarginPct: number;
  actualTotalIdr: number;
}

export type PrintScope =
  | 'full'
  | 'brief'
  | 'tasks'
  | 'task-single'
  | 'dfma'
  | 'guides'
  | 'cost'
  | 'cad'
  | 'whatsapp';

export interface CadGeometryMetrics {
  bboxX: number;
  bboxY: number;
  bboxZ: number;
  rawUnitLabel: 'mm' | 'm' | 'unit';
  unitAssumedMm: boolean;
  volumeCm3: number;
  bboxVolumeCm3: number;
  surfaceAreaCm2: number;
  triangleCount: number;
  meshCount: number;
  isClosedEstimate: boolean;
  selectedMaterial: string;
  estimatedMassKg: number;
}

export interface CadCostLineItem {
  code: string;
  partName: string;
  processType: ProcessType;
  materialSpec: string;
  estMaterialIdr: number;
  estMachiningHours: number;
  estStandardPartIdr: number;
  estAssemblyHours: number;
  gdtNote: string;
  costDriverNote: string;
  hasAssumption: boolean;
}

export interface CadCostEstimateResult {
  partSummary: string;
  confidenceLevel: 'Tinggi' | 'Sedang' | 'Rendah';
  detectedFeatures: string[];
  materialRecommendation: string;
  processRoute: string;
  surfaceTreatmentIdr: number;
  surfaceTreatmentNote: string;
  riggingCommissioningIdr: number;
  estDesignHours: number;
  lineItems: CadCostLineItem[];
  dfmSavingTips: string[];
  assumptions: string[];
}
