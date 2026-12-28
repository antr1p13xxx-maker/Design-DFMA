import {
  collection,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import {
  DEFAULT_WORKSHOP_RATES,
  EngineeringProject,
  WorkshopRates,
} from '../types/engineering';
import { clampStr, db, firebaseConfig, makeSafeId } from './firebase';

export const BACKUP_APP_ID = 'Design DFMA Studio';
export const BACKUP_SCHEMA_VERSION = 1;
export const MAX_BACKUP_FILE_BYTES = 100 * 1024 * 1024; // 100 MB (uncompressed JSON limit)
export const MAX_COMPRESSED_FILE_BYTES = 50 * 1024 * 1024; // 50 MB (.json.gz limit)

export function supportsGzipStream(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof CompressionStream !== 'undefined' &&
    typeof DecompressionStream !== 'undefined'
  );
}

export interface BackupRecord {
  originalId: string;
  data: Record<string, unknown>;
}

export interface BackupProjectBundle {
  originalId: string;
  data: Record<string, unknown>;
  tasks: BackupRecord[];
  comments: BackupRecord[];
  cadPins: BackupRecord[];
  guides: Record<string, unknown> | null;
}

export interface DfmaBackupFile {
  app: string;
  schemaVersion: number;
  exportedAtIso: string;
  exportedByEmail: string;
  sourceProjectId: string;
  workshopRates: WorkshopRates | null;
  projects: BackupProjectBundle[];
}

export interface BackupSummary {
  exportedAtIso: string;
  exportedByEmail: string;
  sourceProjectId: string;
  projectCount: number;
  taskCount: number;
  commentCount: number;
  pinCount: number;
  guideCount: number;
  hasWorkshopRates: boolean;
}

export interface RestoreResult {
  restoredProjects: number;
  restoredTasks: number;
  restoredComments: number;
  restoredPins: number;
  restoredGuides: number;
  ratesRestored: boolean;
  warnings: string[];
}

const VALID_PROJECT_TYPES = new Set([
  'SPM',
  'Jig & Fixture',
  'Dies',
  'Precision Machining',
  'Conveyor & Automation',
]);
const VALID_PROJECT_STATUSES = new Set([
  'Draft Brief',
  'Manager Review',
  'Active Execution',
  'Gate Release',
]);
const VALID_FOUR_M = new Set(['Man', 'Machine', 'Method', 'Material']);
const VALID_PRIORITIES = new Set(['Critical', 'High', 'Medium']);
const VALID_TASK_STATUSES = new Set(['To Do', 'In Progress', 'Gate Review', 'Released']);
const VALID_PROCESS_TYPES = new Set([
  'CNC Milling',
  'CNC Turning',
  'Wirecut / EDM',
  'Welding & Fab',
  'Surface Grinding',
  'Buy / Standard',
]);
const VALID_COMMENT_TARGETS = new Set(['brief', 'task', 'cad']);
const VALID_PIN_CATEGORIES = new Set(['DFM', 'DFA', 'DFMA', 'GD&T', 'Safety']);
const VALID_PIN_SEVERITIES = new Set(['Red Flag', 'Warning', 'Info']);

function stripTimestamps(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(stripTimestamps);
  const obj = value as Record<string, unknown>;
  // Drop Firestore Timestamp instances cleanly
  if (typeof obj.toDate === 'function' || ('seconds' in obj && 'nanoseconds' in obj && Object.keys(obj).length <= 3)) {
    return undefined;
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (k === 'createdAt' || k === 'updatedAt') continue;
    const cleaned = stripTimestamps(v);
    if (cleaned !== undefined) out[k] = cleaned;
  }
  return out;
}

function asNum(val: unknown, fallback: number, min: number, max: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function sanitizeRatesForWrite(raw: Partial<WorkshopRates> | null | undefined, uid: string) {
  const r = raw || {};
  return {
    ownerId: uid,
    cncMillingRate: Math.round(asNum(r.cncMillingRate, DEFAULT_WORKSHOP_RATES.cncMillingRate, 0, 10_000_000)),
    cncTurningRate: Math.round(asNum(r.cncTurningRate, DEFAULT_WORKSHOP_RATES.cncTurningRate, 0, 10_000_000)),
    wirecutEdmRate: Math.round(asNum(r.wirecutEdmRate, DEFAULT_WORKSHOP_RATES.wirecutEdmRate, 0, 10_000_000)),
    weldingFabRate: Math.round(asNum(r.weldingFabRate, DEFAULT_WORKSHOP_RATES.weldingFabRate, 0, 10_000_000)),
    surfaceGrindRate: Math.round(asNum(r.surfaceGrindRate, DEFAULT_WORKSHOP_RATES.surfaceGrindRate, 0, 10_000_000)),
    assemblyRate: Math.round(asNum(r.assemblyRate, DEFAULT_WORKSHOP_RATES.assemblyRate, 0, 10_000_000)),
    designEngRate: Math.round(asNum(r.designEngRate, DEFAULT_WORKSHOP_RATES.designEngRate, 0, 10_000_000)),
    overheadPct: asNum(r.overheadPct, DEFAULT_WORKSHOP_RATES.overheadPct, 0, 200),
    updatedAt: serverTimestamp(),
  };
}

export async function exportAllDataBackup(
  user: User,
  projects: EngineeringProject[],
  currentRates: WorkshopRates,
  onProgress?: (msg: string) => void,
): Promise<{ backup: DfmaBackupFile; fileName: string; summary: BackupSummary }> {
  const bundles: BackupProjectBundle[] = [];

  for (let i = 0; i < projects.length; i++) {
    const p = projects[i];
    onProgress?.(`Membaca proyek ${i + 1}/${projects.length}: ${p.code}...`);

    const [tasksSnap, commentsSnap, pinsSnap, guideSnap] = await Promise.all([
      getDocs(collection(db, `projects/${p.id}/tasks`)),
      getDocs(collection(db, `projects/${p.id}/comments`)),
      getDocs(collection(db, `projects/${p.id}/cadPins`)),
      getDoc(doc(db, `projects/${p.id}/guides`, 'default')),
    ]);

    const { id: _ignoredId, ...projFields } = p;
    bundles.push({
      originalId: p.id,
      data: (stripTimestamps(projFields) as Record<string, unknown>) || {},
      tasks: tasksSnap.docs.map((d) => ({
        originalId: d.id,
        data: (stripTimestamps(d.data()) as Record<string, unknown>) || {},
      })),
      comments: commentsSnap.docs.map((d) => ({
        originalId: d.id,
        data: (stripTimestamps(d.data()) as Record<string, unknown>) || {},
      })),
      cadPins: pinsSnap.docs.map((d) => ({
        originalId: d.id,
        data: (stripTimestamps(d.data()) as Record<string, unknown>) || {},
      })),
      guides: guideSnap.exists()
        ? ((stripTimestamps(guideSnap.data()) as Record<string, unknown>) || null)
        : null,
    });
  }

  const now = new Date();
  const backup: DfmaBackupFile = {
    app: BACKUP_APP_ID,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAtIso: now.toISOString(),
    exportedByEmail: user.email || '',
    sourceProjectId: firebaseConfig.projectId,
    workshopRates: {
      cncMillingRate: currentRates.cncMillingRate,
      cncTurningRate: currentRates.cncTurningRate,
      wirecutEdmRate: currentRates.wirecutEdmRate,
      weldingFabRate: currentRates.weldingFabRate,
      surfaceGrindRate: currentRates.surfaceGrindRate,
      assemblyRate: currentRates.assemblyRate,
      designEngRate: currentRates.designEngRate,
      overheadPct: currentRates.overheadPct,
    },
    projects: bundles,
  };

  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}`;
  const fileName = `backup-design-dfma-${stamp}.json`;

  return { backup, fileName, summary: summarizeBackup(backup) };
}

export async function downloadBackupJson(
  backup: DfmaBackupFile,
  fileName: string,
  compress = false,
): Promise<string> {
  // Compact JSON cuts file size ~35-45% compared to pretty-printed JSON for large backups
  const json = JSON.stringify(backup);
  let blob: Blob;
  let finalName = fileName;

  if (compress && supportsGzipStream()) {
    const inputStream = new Blob([json], { type: 'application/json;charset=utf-8' }).stream();
    const compressedStream = inputStream.pipeThrough(new CompressionStream('gzip'));
    blob = await new Response(compressedStream).blob();
    finalName = fileName.endsWith('.gz') ? fileName : `${fileName}.gz`;
  } else {
    blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = finalName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return finalName;
}

export async function readBackupFileText(file: File): Promise<string> {
  const isGzip =
    file.name.toLowerCase().endsWith('.gz') ||
    file.type === 'application/gzip' ||
    file.type === 'application/x-gzip';

  if (isGzip) {
    if (file.size > MAX_COMPRESSED_FILE_BYTES) {
      throw new Error('Ukuran file backup terkompresi melebihi batas 50 MB.');
    }
    if (!supportsGzipStream()) {
      throw new Error('Browser ini belum mendukung ekstraksi file .gz. Gunakan file backup .json.');
    }
    const decompressedStream = file.stream().pipeThrough(new DecompressionStream('gzip'));
    const text = await new Response(decompressedStream).text();
    if (text.length > MAX_BACKUP_FILE_BYTES) {
      throw new Error('Isi file backup setelah diekstrak melebihi batas 100 MB.');
    }
    return text;
  }

  if (file.size > MAX_BACKUP_FILE_BYTES) {
    throw new Error('Ukuran file backup melebihi batas 100 MB.');
  }
  return file.text();
}

export function summarizeBackup(backup: DfmaBackupFile): BackupSummary {
  return {
    exportedAtIso: backup.exportedAtIso,
    exportedByEmail: backup.exportedByEmail,
    sourceProjectId: backup.sourceProjectId,
    projectCount: backup.projects.length,
    taskCount: backup.projects.reduce((s, p) => s + p.tasks.length, 0),
    commentCount: backup.projects.reduce((s, p) => s + p.comments.length, 0),
    pinCount: backup.projects.reduce((s, p) => s + p.cadPins.length, 0),
    guideCount: backup.projects.reduce((s, p) => s + (p.guides ? 1 : 0), 0),
    hasWorkshopRates: Boolean(backup.workshopRates),
  };
}

export function parseAndValidateBackupFile(rawText: string): {
  backup: DfmaBackupFile;
  summary: BackupSummary;
} {
  if (rawText.length > MAX_BACKUP_FILE_BYTES) {
    throw new Error('Ukuran file backup melebihi batas 100 MB.');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('File bukan format JSON yang valid.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Isi file backup tidak valid.');
  }

  const obj = parsed as Record<string, unknown>;
  if (obj.app !== BACKUP_APP_ID) {
    throw new Error('File backup ini bukan berasal dari Design DFMA Studio.');
  }
  if (obj.schemaVersion !== BACKUP_SCHEMA_VERSION) {
    throw new Error(`Versi schema backup (${String(obj.schemaVersion)}) belum didukung.`);
  }
  if (!Array.isArray(obj.projects)) {
    throw new Error('Daftar proyek di dalam file backup tidak ditemukan.');
  }

  const projects: BackupProjectBundle[] = obj.projects.map((rawProj, idx) => {
    const p = (rawProj && typeof rawProj === 'object' ? rawProj : {}) as Record<string, unknown>;
    const data = p.data && typeof p.data === 'object' ? (p.data as Record<string, unknown>) : null;
    if (!data) {
      throw new Error(`Data proyek ke-${idx + 1} rusak atau kosong.`);
    }
    const normalizeRecords = (arr: unknown): BackupRecord[] =>
      Array.isArray(arr)
        ? arr
            .filter((r) => r && typeof r === 'object')
            .map((r) => {
              const rec = r as Record<string, unknown>;
              return {
                originalId: String(rec.originalId || ''),
                data: rec.data && typeof rec.data === 'object' ? (rec.data as Record<string, unknown>) : {},
              };
            })
        : [];

    return {
      originalId: String(p.originalId || `proj_${idx}`),
      data,
      tasks: normalizeRecords(p.tasks),
      comments: normalizeRecords(p.comments),
      cadPins: normalizeRecords(p.cadPins),
      guides: p.guides && typeof p.guides === 'object' ? (p.guides as Record<string, unknown>) : null,
    };
  });

  const backup: DfmaBackupFile = {
    app: BACKUP_APP_ID,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAtIso: typeof obj.exportedAtIso === 'string' ? obj.exportedAtIso : new Date().toISOString(),
    exportedByEmail: typeof obj.exportedByEmail === 'string' ? obj.exportedByEmail : '',
    sourceProjectId: typeof obj.sourceProjectId === 'string' ? obj.sourceProjectId : '',
    workshopRates:
      obj.workshopRates && typeof obj.workshopRates === 'object'
        ? (obj.workshopRates as WorkshopRates)
        : null,
    projects,
  };

  return { backup, summary: summarizeBackup(backup) };
}

export async function restoreBackupData(
  backup: DfmaBackupFile,
  user: User,
  displayName: string,
  options: { restoreRates: boolean; markAsRestoredSuffix: boolean },
  onProgress?: (msg: string) => void,
): Promise<RestoreResult> {
  const result: RestoreResult = {
    restoredProjects: 0,
    restoredTasks: 0,
    restoredComments: 0,
    restoredPins: 0,
    restoredGuides: 0,
    ratesRestored: false,
    warnings: [],
  };

  // 1. Optional Workshop Rates restore
  if (options.restoreRates && backup.workshopRates) {
    try {
      onProgress?.('Memulihkan Tarif Workshop PT KMIL...');
      await setDoc(
        doc(db, 'users', user.uid, 'settings', 'workshopRates'),
        sanitizeRatesForWrite(backup.workshopRates, user.uid),
      );
      result.ratesRestored = true;
    } catch (err) {
      result.warnings.push(
        `Tarif workshop gagal dipulihkan: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  // 2. Restore each project as a new safe copy owned by current user
  for (let i = 0; i < backup.projects.length; i++) {
    const bundle = backup.projects[i];
    const p = bundle.data;
    const newProjId = makeSafeId('proj');
    const rawCode = clampStr(String(p.code || `RESTORE-${i + 1}`), 40);
    const code = rawCode.length >= 2 ? rawCode : `PRJ-${i + 1}`;
    const rawTitle = clampStr(String(p.projectTitle || 'Proyek Dipulihkan'), options.markAsRestoredSuffix ? 148 : 160);
    const projectTitle = options.markAsRestoredSuffix && !rawTitle.endsWith('(Restore)')
      ? `${rawTitle} (Restore)`
      : rawTitle;

    onProgress?.(`Memulihkan proyek ${i + 1}/${backup.projects.length}: ${code}...`);

    try {
      const projectPayload: Record<string, unknown> = {
        code,
        customerName: clampStr(String(p.customerName || 'Customer'), 120) || 'Customer',
        projectTitle,
        projectType: VALID_PROJECT_TYPES.has(String(p.projectType)) ? String(p.projectType) : 'SPM',
        leadTimeWeeks: asNum(p.leadTimeWeeks, 4, 0, 520),
        targetBudgetIdr: Math.round(asNum(p.targetBudgetIdr, 0, 0, 100_000_000_000)),
        cadSoftware: clampStr(String(p.cadSoftware || 'SolidWorks'), 80),
        camSoftware: clampStr(String(p.camSoftware || 'Mastercam'), 80),
        rawGembaNotes: clampStr(String(p.rawGembaNotes || ''), 8000),
        executiveSummary: clampStr(String(p.executiveSummary || ''), 2000),
        status: VALID_PROJECT_STATUSES.has(String(p.status)) ? String(p.status) : 'Draft Brief',
        visibility: p.visibility === 'private' ? 'private' : 'company',
        ownerId: user.uid,
        ownerName: clampStr(displayName || user.email || 'Engineer', 100) || 'Engineer',
        memberIds: [user.uid],
        constraints: Array.isArray(p.constraints) ? p.constraints.slice(0, 20) : [],
        assumptions: Array.isArray(p.assumptions) ? p.assumptions.slice(0, 30) : [],
        dfmaItems: Array.isArray(p.dfmaItems) ? p.dfmaItems.slice(0, 25) : [],
        redFlags: Array.isArray(p.redFlags) ? p.redFlags.slice(0, 20) : [],
        gateReviews: Array.isArray(p.gateReviews) ? p.gateReviews.slice(0, 10) : [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (Array.isArray(p.cadFiles)) {
        projectPayload.cadFiles = p.cadFiles.slice(0, 10);
      }
      if (p.costAddons && typeof p.costAddons === 'object') {
        projectPayload.costAddons = p.costAddons;
      }

      await setDoc(doc(db, 'projects', newProjId), projectPayload);
      result.restoredProjects++;

      // Map old task IDs -> new task IDs so comments targeting tasks stay linked
      const taskIdMap = new Map<string, string>();
      let batch = writeBatch(db);
      let ops = 0;

      const commitIfLarge = async () => {
        if (ops >= 400) {
          await batch.commit();
          batch = writeBatch(db);
          ops = 0;
        }
      };

      for (const taskRec of bundle.tasks) {
        const t = taskRec.data;
        const newTaskId = makeSafeId('tsk');
        if (taskRec.originalId) taskIdMap.set(taskRec.originalId, newTaskId);

        const taskPayload: Record<string, unknown> = {
          code: clampStr(String(t.code || '1.0'), 20) || '1.0',
          subAssemblyName: clampStr(String(t.subAssemblyName || 'Sub-Assembly'), 120) || 'Sub-Assembly',
          title: clampStr(String(t.title || 'Tugas'), 160) || 'Tugas',
          description: clampStr(String(t.description || ''), 1200),
          fourMPillar: VALID_FOUR_M.has(String(t.fourMPillar)) ? String(t.fourMPillar) : 'Method',
          priority: VALID_PRIORITIES.has(String(t.priority)) ? String(t.priority) : 'High',
          cadTool: clampStr(String(t.cadTool || 'SolidWorks'), 60),
          gdtNote: clampStr(String(t.gdtNote || ''), 400),
          picPrimary: clampStr(String(t.picPrimary || ''), 80),
          picBackup: clampStr(String(t.picBackup || ''), 80),
          deadline: clampStr(String(t.deadline || ''), 30),
          status: VALID_TASK_STATUSES.has(String(t.status)) ? String(t.status) : 'To Do',
          progressPct: asNum(t.progressPct, 0, 0, 100),
          checklist: Array.isArray(t.checklist) ? t.checklist.slice(0, 15) : [],
          estMaterialIdr: Math.round(asNum(t.estMaterialIdr, 0, 0, 50_000_000_000)),
          estMachiningHours: asNum(t.estMachiningHours, 0, 0, 10_000),
          estProcessType: VALID_PROCESS_TYPES.has(String(t.estProcessType)) ? String(t.estProcessType) : 'CNC Milling',
          estStandardPartIdr: Math.round(asNum(t.estStandardPartIdr, 0, 0, 50_000_000_000)),
          estAssemblyHours: asNum(t.estAssemblyHours, 0, 0, 10_000),
          hasAssumption: Boolean(t.hasAssumption),
          ownerId: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (typeof t.actualCostIdr === 'number' && Number.isFinite(t.actualCostIdr)) {
          taskPayload.actualCostIdr = Math.round(asNum(t.actualCostIdr, 0, 0, 50_000_000_000));
        }

        batch.set(doc(db, `projects/${newProjId}/tasks`, newTaskId), taskPayload);
        result.restoredTasks++;
        ops++;
        await commitIfLarge();
      }

      for (const pinRec of bundle.cadPins) {
        const pin = pinRec.data;
        const newPinId = makeSafeId('pin');
        const label = clampStr(String(pin.label || 'Pin'), 80) || 'Pin';
        const note = clampStr(String(pin.note || '-'), 1000) || '-';

        batch.set(doc(db, `projects/${newProjId}/cadPins`, newPinId), {
          authorId: user.uid,
          authorName: clampStr(String(pin.authorName || displayName || 'Engineer'), 100) || 'Engineer',
          viewMode: pin.viewMode === '2d' ? '2d' : '3d',
          label,
          category: VALID_PIN_CATEGORIES.has(String(pin.category)) ? String(pin.category) : 'DFM',
          severity: VALID_PIN_SEVERITIES.has(String(pin.severity)) ? String(pin.severity) : 'Info',
          note,
          posX: Number.isFinite(Number(pin.posX)) ? Number(pin.posX) : 0,
          posY: Number.isFinite(Number(pin.posY)) ? Number(pin.posY) : 0,
          posZ: Number.isFinite(Number(pin.posZ)) ? Number(pin.posZ) : 0,
          resolved: Boolean(pin.resolved),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        result.restoredPins++;
        ops++;
        await commitIfLarge();
      }

      for (const cRec of bundle.comments) {
        const c = cRec.data;
        const newCid = makeSafeId('cmt');
        const targetType = VALID_COMMENT_TARGETS.has(String(c.targetType)) ? String(c.targetType) : 'brief';
        const oldTarget = String(c.targetId || '');
        const mappedTarget = targetType === 'task' ? (taskIdMap.get(oldTarget) || oldTarget || 'brief') : (oldTarget || 'brief');
        const text = clampStr(String(c.text || ''), 1500);
        if (!text) continue;

        batch.set(doc(db, `projects/${newProjId}/comments`, newCid), {
          authorId: user.uid,
          authorName: clampStr(String(c.authorName || displayName || 'Engineer'), 100) || 'Engineer',
          targetType,
          targetId: clampStr(mappedTarget, 128) || 'brief',
          text,
          createdAt: serverTimestamp(),
        });
        result.restoredComments++;
        ops++;
        await commitIfLarge();
      }

      if (bundle.guides) {
        const g = bundle.guides;
        const guidePayload: Record<string, unknown> = {
          ownerId: user.uid,
          guideMode: g.guideMode === 'full' ? 'full' : 'core',
          targetCycleTimeSec: asNum(g.targetCycleTimeSec, 0, 0, 36_000),
          fmeaItems: Array.isArray(g.fmeaItems) ? g.fmeaItems.slice(0, 25) : [],
          pokaYokeItems: Array.isArray(g.pokaYokeItems) ? g.pokaYokeItems.slice(0, 20) : [],
          toleranceFeaItems: Array.isArray(g.toleranceFeaItems) ? g.toleranceFeaItems.slice(0, 20) : [],
          safetyItems: Array.isArray(g.safetyItems) ? g.safetyItems.slice(0, 25) : [],
          maintainabilityItems: Array.isArray(g.maintainabilityItems) ? g.maintainabilityItems.slice(0, 25) : [],
          cycleTimeSteps: Array.isArray(g.cycleTimeSteps) ? g.cycleTimeSteps.slice(0, 25) : [],
          ctqItems: Array.isArray(g.ctqItems) ? g.ctqItems.slice(0, 25) : [],
          siteReadinessItems: Array.isArray(g.siteReadinessItems) ? g.siteReadinessItems.slice(0, 25) : [],
          updatedAt: serverTimestamp(),
        };
        batch.set(doc(db, `projects/${newProjId}/guides`, 'default'), guidePayload);
        result.restoredGuides++;
        ops++;
      }

      if (ops > 0) {
        await batch.commit();
      }
    } catch (err) {
      result.warnings.push(
        `Proyek "${code}" gagal dipulihkan: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  return result;
}
