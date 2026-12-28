import React, { useEffect, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signOut,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  Box,
  Calculator,
  ChevronDown,
  ClipboardList,
  DatabaseBackup,
  FileText,
  Layers,
  LogOut,
  Menu,
  MessageCircle,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import {
  OperationType,
  auth,
  clampStr,
  connectGoogleDrive,
  db,
  formatAuthError,
  getDriveAccessToken,
  handleFirestoreError,
  makeSafeId,
  setDriveAccessToken,
  signInWithGoogle,
  testFirestoreConnection,
} from './lib/firebase';
import { addDaysIso, DEFAULT_COST_ADDONS } from './lib/costEngine';
import { SAMPLE_SPM_BRIEF, SAMPLE_SPM_META } from './lib/sampleProject';
import {
  AssumptionItem,
  CadCostEstimateResult,
  CadPin,
  DEFAULT_WORKSHOP_RATES,
  DfmaItem,
  EngineeringGuides,
  EngineeringProject,
  GateReviewItem,
  GeneratedBriefPayload,
  PrintScope,
  ProjectType,
  ReviewComment,
  SubAssemblyTask,
  WorkshopRates,
} from './types/engineering';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GembaBriefModal } from './components/GembaBriefModal';
import { BriefOverviewTab } from './components/BriefOverviewTab';
import { DfmaMatrixTab } from './components/DfmaMatrixTab';
import { TaskBoardTab } from './components/TaskBoardTab';
import { CostAnalysisTab } from './components/CostAnalysisTab';
import { CadReviewTab } from './components/CadReviewTab';
import {
  EditableGuidesPayload,
  EngineeringGuidesTab,
} from './components/EngineeringGuidesTab';
import { PrintBriefSheet } from './components/PrintBriefSheet';
import { WhatsAppModal } from './components/WhatsAppModal';
import { BackupRestoreModal } from './components/BackupRestoreModal';
import { EditableText } from './components/EditableText';
import {
  LandingCopy,
  loadLandingCopy,
  resetLandingCopy,
  saveLandingCopy,
} from './lib/landingCopy';

type TabKey = 'brief' | 'tasks' | 'dfma' | 'guides' | 'cost' | 'cad';

const HERO_IMAGE = '/src/assets/images/hero_spm_blueprint_1798225966296.jpg';

function MainApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [companyProjects, setCompanyProjects] = useState<EngineeringProject[]>([]);
  const [ownProjects, setOwnProjects] = useState<EngineeringProject[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);

  const [tasks, setTasks] = useState<SubAssemblyTask[]>([]);
  const [comments, setComments] = useState<ReviewComment[]>([]);
  const [cadPins, setCadPins] = useState<CadPin[]>([]);
  const [guides, setGuides] = useState<EngineeringGuides | null>(null);
  const [rates, setRates] = useState<WorkshopRates>(DEFAULT_WORKSHOP_RATES);

  const [activeTab, setActiveTab] = useState<TabKey>('brief');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [gembaModalOpen, setGembaModalOpen] = useState(false);
  const [waModalOpen, setWaModalOpen] = useState(false);
  const [confirmDeleteProject, setConfirmDeleteProject] = useState(false);
  const [sidebarConfirmDeleteId, setSidebarConfirmDeleteId] = useState<string | null>(null);
  const [loadingSample, setLoadingSample] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [landingCopy, setLandingCopy] = useState<LandingCopy>(() => loadLandingCopy());
  const [editingCopy, setEditingCopy] = useState(false);

  const [printScope, setPrintScope] = useState<PrintScope>('full');
  const [printTask, setPrintTask] = useState<SubAssemblyTask | null>(null);
  const [printMenuOpen, setPrintMenuOpen] = useState(false);
  const [cadSnapshotUrl, setCadSnapshotUrl] = useState<string | null>(null);
  const [cadModelLabel, setCadModelLabel] = useState<string>('');
  const [driveConnected, setDriveConnected] = useState(false);
  const [backupModalOpen, setBackupModalOpen] = useState(false);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3200);
  };

  const triggerPrint = (
    scope: PrintScope,
    opts?: { task?: SubAssemblyTask | null; cadUrl?: string | null; cadLabel?: string },
  ) => {
    setPrintMenuOpen(false);
    setPrintScope(scope);
    setPrintTask(opts?.task || null);
    setCadSnapshotUrl(opts?.cadUrl || null);
    setCadModelLabel(opts?.cadLabel || '');

    const prevTitle = document.title;
    const scopeSlug: Record<PrintScope, string> = {
      full: 'Paket-Lengkap',
      brief: 'Engineering-Brief',
      tasks: 'Daftar-Tugas-SubAssy',
      'task-single': opts?.task ? `SPK-${opts.task.code}` : 'SPK-SubAssy',
      dfma: 'Matriks-DFMA',
      guides: 'Panduan-8-Modul',
      cost: 'Analisis-Biaya',
      cad: 'Review-CAD',
      whatsapp: 'Ringkasan-Kickoff',
    };
    const codePrefix = (activeProject?.code || 'DFMA').replace(/[^a-zA-Z0-9_-]/g, '-');
    document.title = `${codePrefix}_${scopeSlug[scope]}`;

    requestAnimationFrame(() => {
      window.setTimeout(() => {
        window.print();
        window.setTimeout(() => {
          document.title = prevTitle;
        }, 400);
      }, 90);
    });
  };

  const updateCopyField = (key: keyof LandingCopy, value: string) => {
    setLandingCopy((prev) => {
      const next = { ...prev, [key]: value };
      saveLandingCopy(next);
      return next;
    });
  };

  const handleResetCopy = () => {
    const next = resetLandingCopy();
    setLandingCopy(next);
    notify('Teks tampilan awal dikembalikan ke default.');
  };

  // Merge deduplicated projects
  const projects = React.useMemo(() => {
    const map = new Map<string, EngineeringProject>();
    for (const p of companyProjects) map.set(p.id, p);
    for (const p of ownProjects) map.set(p.id, p);
    return Array.from(map.values()).sort((a, b) =>
      String(b.code || '').localeCompare(String(a.code || '')),
    );
  }, [companyProjects, ownProjects]);

  const activeProject =
    projects.find((p) => p.id === selectedProjectId) || projects[0] || null;

  // Startup connectivity check + Auth subscription
  useEffect(() => {
    testFirestoreConnection();
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      setDriveConnected(Boolean(u && getDriveAccessToken()));
      setAuthReady(true);
      if (u && u.emailVerified) {
        try {
          const userRef = doc(db, 'users', u.uid);
          const snap = await getDoc(userRef);
          if (!snap.exists()) {
            await setDoc(userRef, {
              ownerId: u.uid,
              displayName: clampStr(u.displayName || u.email?.split('@')[0] || 'Engineer', 100),
              department: 'Engineering PT KMIL',
              role: 'engineer',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
          const ratesRef = doc(db, 'users', u.uid, 'settings', 'workshopRates');
          const ratesSnap = await getDoc(ratesRef);
          if (ratesSnap.exists()) {
            const d = ratesSnap.data();
            setRates({
              cncMillingRate: Number(d.cncMillingRate) || DEFAULT_WORKSHOP_RATES.cncMillingRate,
              cncTurningRate: Number(d.cncTurningRate) || DEFAULT_WORKSHOP_RATES.cncTurningRate,
              wirecutEdmRate: Number(d.wirecutEdmRate) || DEFAULT_WORKSHOP_RATES.wirecutEdmRate,
              weldingFabRate: Number(d.weldingFabRate) || DEFAULT_WORKSHOP_RATES.weldingFabRate,
              surfaceGrindRate: Number(d.surfaceGrindRate) || DEFAULT_WORKSHOP_RATES.surfaceGrindRate,
              assemblyRate: Number(d.assemblyRate) || DEFAULT_WORKSHOP_RATES.assemblyRate,
              designEngRate: Number(d.designEngRate) || DEFAULT_WORKSHOP_RATES.designEngRate,
              overheadPct: Number(d.overheadPct) ?? DEFAULT_WORKSHOP_RATES.overheadPct,
            });
          }
        } catch (err) {
          console.error('Bootstrap profile warning:', err);
        }
      }
    });
    return unsub;
  }, []);

  // Subscribe to company & own projects
  useEffect(() => {
    if (!authReady || !user) {
      setCompanyProjects([]);
      setOwnProjects([]);
      return;
    }

    const qCompany = query(
      collection(db, 'projects'),
      where('visibility', '==', 'company'),
      limit(30),
    );
    const qOwn = query(
      collection(db, 'projects'),
      where('ownerId', '==', user.uid),
      limit(30),
    );

    const unsub1 = onSnapshot(
      qCompany,
      (snap) => {
        setCompanyProjects(
          snap.docs.map((d) => ({ id: d.id, ...d.data() } as EngineeringProject)),
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'projects'),
    );

    const unsub2 = onSnapshot(
      qOwn,
      (snap) => {
        setOwnProjects(
          snap.docs.map((d) => ({ id: d.id, ...d.data() } as EngineeringProject)),
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'projects'),
    );

    return () => {
      unsub1();
      unsub2();
    };
  }, [authReady, user]);

  // Keep selected project aligned
  useEffect(() => {
    if (!selectedProjectId && projects.length > 0) {
      setSelectedProjectId(projects[0].id);
    }
  }, [projects, selectedProjectId]);

  // Subscribe to active project's tasks, comments, and CAD pins
  const activeId = activeProject?.id;
  useEffect(() => {
    if (!authReady || !user || !activeId) {
      setTasks([]);
      setComments([]);
      setCadPins([]);
      setGuides(null);
      return;
    }

    const tasksPath = `projects/${activeId}/tasks`;
    const commentsPath = `projects/${activeId}/comments`;
    const pinsPath = `projects/${activeId}/cadPins`;
    const guidePath = `projects/${activeId}/guides/default`;

    const unsubTasks = onSnapshot(
      query(collection(db, tasksPath), limit(40)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...d.data() } as SubAssemblyTask))
          .sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
        setTasks(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, tasksPath),
    );

    const unsubComments = onSnapshot(
      query(collection(db, commentsPath), limit(80)),
      (snap) => {
        setComments(
          snap.docs.map((d) => ({ id: d.id, ...d.data() } as ReviewComment)),
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, commentsPath),
    );

    const unsubPins = onSnapshot(
      query(collection(db, pinsPath), limit(60)),
      (snap) => {
        setCadPins(snap.docs.map((d) => ({ id: d.id, ...d.data() } as CadPin)));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, pinsPath),
    );

    const unsubGuides = onSnapshot(
      doc(db, guidePath),
      (snap) => {
        if (!snap.exists()) {
          setGuides(null);
          return;
        }
        setGuides(snap.data() as EngineeringGuides);
      },
      (err) => handleFirestoreError(err, OperationType.GET, guidePath),
    );

    return () => {
      unsubTasks();
      unsubComments();
      unsubPins();
      unsubGuides();
    };
  }, [authReady, user, activeId]);

  const handleSignIn = async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signInWithGoogle();
      setDriveConnected(Boolean(getDriveAccessToken()));
    } catch (err) {
      console.error('Login failed:', err);
      const readable = formatAuthError(err);
      setAuthError(readable);
      notify(readable);
    } finally {
      setAuthBusy(false);
    }
  };

  const handleConnectDrive = async (): Promise<string | null> => {
    try {
      const { accessToken } = await connectGoogleDrive();
      setDriveConnected(true);
      return accessToken;
    } catch (err) {
      console.error('Connect Drive failed:', err);
      setDriveAccessToken(null);
      setDriveConnected(false);
      notify(formatAuthError(err));
      return null;
    }
  };

  const handleCreateProjectFromBrief = async (
    meta: {
      customerName: string;
      projectTitle: string;
      projectType: ProjectType;
      leadTimeWeeks: number;
      targetBudgetIdr: number;
      cadSoftware: string;
      camSoftware: string;
      rawGembaNotes: string;
      visibility: 'company' | 'private';
    },
    brief: GeneratedBriefPayload,
  ) => {
    if (!user) return;
    const projectId = makeSafeId('proj');
    const code = `KMIL-${new Date().getFullYear()}-${String(projects.length + 1).padStart(3, '0')}`;
    const displayName = clampStr(user.displayName || user.email?.split('@')[0] || 'Manager', 100);

    try {
      const projRef = doc(db, 'projects', projectId);

      await setDoc(projRef, {
        code,
        customerName: clampStr(meta.customerName, 120),
        projectTitle: clampStr(meta.projectTitle, 160),
        projectType: meta.projectType,
        leadTimeWeeks: Math.max(0.5, Math.min(520, Number(meta.leadTimeWeeks) || 4)),
        targetBudgetIdr: Math.max(0, Math.min(100_000_000_000, Number(meta.targetBudgetIdr) || 0)),
        cadSoftware: clampStr(meta.cadSoftware || 'SolidWorks', 80),
        camSoftware: clampStr(meta.camSoftware || 'Mastercam', 80),
        rawGembaNotes: clampStr(meta.rawGembaNotes, 8000),
        executiveSummary: clampStr(brief.executiveSummary || 'Brief berhasil dibuat.', 2000),
        status: 'Manager Review',
        visibility: meta.visibility,
        ownerId: user.uid,
        ownerName: displayName,
        memberIds: [user.uid],
        constraints: (brief.constraints || []).slice(0, 20),
        assumptions: (brief.assumptions || []).slice(0, 30).map((a) => ({
          ...a,
          confirmed: false,
          confirmedValue: '',
        })),
        dfmaItems: (brief.dfmaItems || []).slice(0, 25).map((d) => ({
          ...d,
          status: 'Open',
        })),
        redFlags: (brief.redFlags || []).slice(0, 20),
        gateReviews: (brief.gateReviews || []).slice(0, 10).map((g) => ({
          ...g,
          approved: false,
          approvedBy: '',
        })),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const batch = writeBatch(db);
      const taskList = (brief.tasks || []).slice(0, 12);
      for (const t of taskList) {
        const taskId = makeSafeId('task');
        batch.set(doc(db, `projects/${projectId}/tasks`, taskId), {
          code: clampStr(t.code || '1.0', 20),
          subAssemblyName: clampStr(t.subAssemblyName || 'Sub Assembly', 120),
          title: clampStr(t.title || 'Tugas Engineering', 160),
          description: clampStr(t.description || '', 1200),
          fourMPillar: ['Man', 'Machine', 'Method', 'Material'].includes(t.fourMPillar)
            ? t.fourMPillar
            : 'Method',
          priority: ['Critical', 'High', 'Medium'].includes(t.priority) ? t.priority : 'High',
          cadTool: clampStr(t.cadTool || meta.cadSoftware, 60),
          gdtNote: clampStr(t.gdtNote || '[ASSUMPTION / PERLU KONFIRMASI]', 400),
          picPrimary: clampStr(t.picPrimary || '', 80),
          picBackup: clampStr(t.picBackup || '', 80),
          deadline: addDaysIso(Number(t.deadlineOffsetDays) || 7),
          status: 'To Do',
          progressPct: 0,
          checklist: (t.checklist || [])
            .slice(0, 15)
            .map((text) => ({ text: clampStr(String(text), 240), done: false })),
          estMaterialIdr: Math.max(0, Number(t.estMaterialIdr) || 0),
          estMachiningHours: Math.max(0, Number(t.estMachiningHours) || 0),
          estProcessType: [
            'CNC Milling',
            'CNC Turning',
            'Wirecut / EDM',
            'Welding & Fab',
            'Surface Grinding',
            'Buy / Standard',
          ].includes(t.estProcessType)
            ? t.estProcessType
            : 'CNC Milling',
          estStandardPartIdr: Math.max(0, Number(t.estStandardPartIdr) || 0),
          estAssemblyHours: Math.max(0, Number(t.estAssemblyHours) || 0),
          hasAssumption: Boolean(t.hasAssumption),
          ownerId: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      const sg = brief.supportingGuides;
      if (sg) {
        batch.set(doc(db, `projects/${projectId}/guides`, 'default'), {
          ownerId: user.uid,
          targetCycleTimeSec: Math.max(0, Math.min(36000, Number(sg.targetCycleTimeSec) || 0)),
          fmeaItems: (sg.fmeaItems || []).slice(0, 25).map((f) => ({
            ...f,
            severity: Math.max(1, Math.min(10, Math.round(Number(f.severity) || 5))),
            occurrence: Math.max(1, Math.min(10, Math.round(Number(f.occurrence) || 4))),
            detection: Math.max(1, Math.min(10, Math.round(Number(f.detection) || 4))),
            status: f.status === 'Mitigated' ? 'Mitigated' : 'Open',
          })),
          pokaYokeItems: (sg.pokaYokeItems || []).slice(0, 20).map((p) => ({
            ...p,
            verified: Boolean(p.verified),
          })),
          toleranceFeaItems: (sg.toleranceFeaItems || []).slice(0, 20).map((t) => ({
            ...t,
            minFos: Math.max(0, Number(t.minFos) || 1.5),
            verified: Boolean(t.verified),
          })),
          safetyItems: (sg.safetyItems || []).slice(0, 25).map((s) => ({
            ...s,
            verified: Boolean(s.verified),
          })),
          maintainabilityItems: (sg.maintainabilityItems || []).slice(0, 25).map((m) => ({
            ...m,
            stocked: Boolean(m.stocked),
          })),
          cycleTimeSteps: (sg.cycleTimeSteps || []).slice(0, 25).map((c, idx) => ({
            ...c,
            stepNo: Number(c.stepNo) || idx + 1,
            durationSec: Math.max(0, Number(c.durationSec) || 0),
          })),
          ctqItems: (sg.ctqItems || []).slice(0, 25).map((c) => ({
            ...c,
            checked: Boolean(c.checked),
          })),
          siteReadinessItems: (sg.siteReadinessItems || []).slice(0, 25).map((s) => ({
            ...s,
            confirmed: Boolean(s.confirmed),
          })),
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();
      setSelectedProjectId(projectId);
      setActiveTab('brief');
      notify(`Brief ${code} berhasil dibuat dan disinkronkan ke tim.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `projects/${projectId}`);
    }
  };

  const handleLoadSampleProject = async () => {
    setLoadingSample(true);
    try {
      await handleCreateProjectFromBrief(SAMPLE_SPM_META, SAMPLE_SPM_BRIEF);
    } finally {
      setLoadingSample(false);
    }
  };

  const handleUpdateProjectFields = async (patch: Partial<EngineeringProject>) => {
    if (!activeProject) return;
    const path = `projects/${activeProject.id}`;
    try {
      await updateDoc(doc(db, 'projects', activeProject.id), {
        ...patch,
        updatedAt: serverTimestamp(),
      });
      notify('Perubahan tersimpan real-time.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleDeleteProjectById = async (projectId: string) => {
    const path = `projects/${projectId}`;
    try {
      await deleteDoc(doc(db, 'projects', projectId));
      if (selectedProjectId === projectId) setSelectedProjectId(null);
      setConfirmDeleteProject(false);
      setSidebarConfirmDeleteId(null);
      notify('Proyek berhasil dihapus.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  };

  const handleDeleteActiveProject = async () => {
    if (!activeProject) return;
    await handleDeleteProjectById(activeProject.id);
  };

  const handleUpdateTask = async (taskId: string, patch: Partial<SubAssemblyTask>) => {
    if (!activeProject) return;
    const path = `projects/${activeProject.id}/tasks/${taskId}`;
    try {
      await updateDoc(doc(db, `projects/${activeProject.id}/tasks`, taskId), {
        ...patch,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleCreateTask = async (
    task: Omit<SubAssemblyTask, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
  ) => {
    if (!activeProject || !user) return;
    const taskId = makeSafeId('task');
    const path = `projects/${activeProject.id}/tasks/${taskId}`;
    try {
      await setDoc(doc(db, `projects/${activeProject.id}/tasks`, taskId), {
        ...task,
        ownerId: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      notify('Sub-assembly ditambahkan.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    if (!activeProject) return;
    const path = `projects/${activeProject.id}/tasks/${taskId}`;
    try {
      await deleteDoc(doc(db, `projects/${activeProject.id}/tasks`, taskId));
      notify('Task dihapus.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  };

  const handleAddComment = async (
    targetType: 'task' | 'brief' | 'cad',
    targetId: string,
    text: string,
  ) => {
    if (!activeProject || !user) return;
    const cid = makeSafeId('cmt');
    const path = `projects/${activeProject.id}/comments/${cid}`;
    try {
      await setDoc(doc(db, `projects/${activeProject.id}/comments`, cid), {
        authorId: user.uid,
        authorName: clampStr(user.displayName || user.email?.split('@')[0] || 'Engineer', 100),
        targetType,
        targetId,
        text: clampStr(text, 1500),
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    if (!activeProject) return;
    const path = `projects/${activeProject.id}/comments/${commentId}`;
    try {
      await deleteDoc(doc(db, `projects/${activeProject.id}/comments`, commentId));
      notify('Komentar dihapus.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  };

  const handleAddCadPin = async (
    pin: Omit<CadPin, 'id' | 'authorId' | 'authorName' | 'createdAt' | 'updatedAt'>,
  ) => {
    if (!activeProject || !user) return;
    const pinId = makeSafeId('pin');
    const path = `projects/${activeProject.id}/cadPins/${pinId}`;
    try {
      await setDoc(doc(db, `projects/${activeProject.id}/cadPins`, pinId), {
        ...pin,
        authorId: user.uid,
        authorName: clampStr(user.displayName || user.email?.split('@')[0] || 'Engineer', 100),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      notify('Pin revisi CAD disimpan.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  const handleTogglePinResolved = async (pinId: string, resolved: boolean) => {
    if (!activeProject) return;
    const path = `projects/${activeProject.id}/cadPins/${pinId}`;
    try {
      await updateDoc(doc(db, `projects/${activeProject.id}/cadPins`, pinId), {
        resolved,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleUpdatePin = async (
    pinId: string,
    patch: Pick<CadPin, 'label' | 'category' | 'severity' | 'note'>,
  ) => {
    if (!activeProject) return;
    const path = `projects/${activeProject.id}/cadPins/${pinId}`;
    try {
      await updateDoc(doc(db, `projects/${activeProject.id}/cadPins`, pinId), {
        ...patch,
        updatedAt: serverTimestamp(),
      });
      notify('Pin revisi CAD diperbarui.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleDeletePin = async (pinId: string) => {
    if (!activeProject) return;
    const path = `projects/${activeProject.id}/cadPins/${pinId}`;
    try {
      await deleteDoc(doc(db, `projects/${activeProject.id}/cadPins`, pinId));
      notify('Pin revisi dihapus.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  };

  const handleUpdateRates = async (next: WorkshopRates) => {
    setRates(next);
    if (!user) return;
    const path = `users/${user.uid}/settings/workshopRates`;
    try {
      await setDoc(doc(db, 'users', user.uid, 'settings', 'workshopRates'), {
        ownerId: user.uid,
        ...next,
        updatedAt: serverTimestamp(),
      });
      notify('Tarif workshop PT KMIL diperbarui.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  };

  const handleApplyCadCostEstimate = async (
    result: CadCostEstimateResult,
    options: { updateAddons: boolean },
  ) => {
    if (!activeProject || !user) return;
    const validProcesses = new Set([
      'CNC Milling',
      'CNC Turning',
      'Wirecut / EDM',
      'Welding & Fab',
      'Surface Grinding',
      'Buy / Standard',
    ]);

    try {
      const batch = writeBatch(db);
      for (const [idx, item] of result.lineItems.slice(0, 10).entries()) {
        const taskId = makeSafeId('task');
        const safeProc = validProcesses.has(item.processType)
          ? item.processType
          : 'CNC Milling';
        batch.set(doc(db, `projects/${activeProject.id}/tasks`, taskId), {
          code: clampStr(item.code || 'CAD', 20) || `CAD-${idx + 1}`,
          subAssemblyName: clampStr(item.partName || 'Komponen CAD', 120) || `Komponen ${idx + 1}`,
          title: clampStr(`Manufaktur ${item.partName || 'Komponen CAD'} (${item.materialSpec || 'Auto'})`, 160) || `Manufaktur Komponen ${idx + 1}`,
          description: clampStr(
            item.costDriverNote || `Hasil analisa otomatis CAD: ${result.partSummary}`,
            1200,
          ),
          fourMPillar: safeProc === 'Buy / Standard' ? 'Material' : 'Machine',
          priority: item.hasAssumption ? 'High' : 'Medium',
          cadTool: clampStr(activeProject.cadSoftware || 'CAD', 60),
          gdtNote: clampStr(item.gdtNote || '[ASSUMPTION / PERLU KONFIRMASI]', 400),
          picPrimary: clampStr(displayName, 80),
          picBackup: '',
          deadline: addDaysIso(10),
          status: 'To Do',
          progressPct: 0,
          checklist: [
            { text: clampStr(`Verifikasi material: ${item.materialSpec}`, 240), done: false },
            { text: clampStr(`Cek toleransi & GD&T: ${item.gdtNote || 'Sesuai drawing'}`, 240), done: false },
          ],
          estMaterialIdr: Math.max(0, Math.min(50_000_000_000, Math.round(item.estMaterialIdr || 0))),
          estMachiningHours: Math.max(0, Math.min(10_000, Number(item.estMachiningHours) || 0)),
          estProcessType: safeProc,
          estStandardPartIdr: Math.max(0, Math.min(50_000_000_000, Math.round(item.estStandardPartIdr || 0))),
          estAssemblyHours: Math.max(0, Math.min(10_000, Number(item.estAssemblyHours) || 0)),
          hasAssumption: Boolean(item.hasAssumption),
          ownerId: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();

      const canEditAddons =
        activeProject.ownerId === user.uid ||
        user.email?.toLowerCase() === 'an.tr1p13xxx@gmail.com';

      if (options.updateAddons && canEditAddons) {
        const cur = { ...DEFAULT_COST_ADDONS, ...(activeProject.costAddons || {}) };
        await handleUpdateProjectFields({
          costAddons: {
            ...cur,
            surfaceHeatTreatmentIdr:
              result.surfaceTreatmentIdr > 0
                ? cur.surfaceHeatTreatmentIdr + result.surfaceTreatmentIdr
                : cur.surfaceHeatTreatmentIdr,
            riggingCommissioningIdr:
              result.riggingCommissioningIdr > 0
                ? cur.riggingCommissioningIdr + result.riggingCommissioningIdr
                : cur.riggingCommissioningIdr,
            designHoursOverride:
              result.estDesignHours > 0
                ? (cur.designHoursOverride > 0 ? cur.designHoursOverride : 0) +
                  result.estDesignHours
                : cur.designHoursOverride,
          },
        });
      }

      setActiveTab('cost');
      notify(
        options.updateAddons && !canEditAddons
          ? `${result.lineItems.length} item analisa CAD ditambahkan (biaya tambahan hanya bisa diubah pemilik proyek).`
          : `${result.lineItems.length} item analisa harga CAD berhasil ditambahkan ke Estimasi Biaya.`,
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `projects/${activeProject.id}/tasks`);
      throw err;
    }
  };

  const handleSaveGuides = async (next: EditableGuidesPayload) => {
    if (!activeProject || !user) return;
    const path = `projects/${activeProject.id}/guides/default`;
    const bounded = {
      guideMode: next.guideMode === 'full' ? 'full' : 'core',
      targetCycleTimeSec: Math.max(0, Math.min(36000, Number(next.targetCycleTimeSec) || 0)),
      fmeaItems: (next.fmeaItems || []).slice(0, 25),
      pokaYokeItems: (next.pokaYokeItems || []).slice(0, 20),
      toleranceFeaItems: (next.toleranceFeaItems || []).slice(0, 20),
      safetyItems: (next.safetyItems || []).slice(0, 25),
      maintainabilityItems: (next.maintainabilityItems || []).slice(0, 25),
      cycleTimeSteps: (next.cycleTimeSteps || []).slice(0, 25),
      ctqItems: (next.ctqItems || []).slice(0, 25),
      siteReadinessItems: (next.siteReadinessItems || []).slice(0, 25),
      updatedAt: serverTimestamp(),
    };
    try {
      if (guides) {
        await updateDoc(doc(db, path), bounded);
      } else {
        await setDoc(doc(db, path), { ownerId: user.uid, ...bounded });
      }
      notify('Panduan & QC tersimpan real-time.');
    } catch (err) {
      handleFirestoreError(err, guides ? OperationType.UPDATE : OperationType.CREATE, path);
    }
  };

  const handleDeleteGuides = async () => {
    if (!activeProject) return;
    const path = `projects/${activeProject.id}/guides/default`;
    try {
      await deleteDoc(doc(db, path));
      setGuides(null);
      notify('Panduan & QC direset.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  };

  // --- Loading Gate ---
  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-[#EEF2FF] via-[#ECFEFF] to-[#FFF7ED]">
        <div className="text-xs font-mono font-semibold text-indigo-700">Memuat Design DFMA Studio...</div>
      </div>
    );
  }

  // --- Sign-In View (Blueprint Landing Split) ---
  if (!user) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#EEF2FF] via-[#ECFEFF] to-[#FDF2F8] flex flex-col">
        <header className="w-full max-w-6xl mx-auto px-6 py-5 flex items-center justify-between gap-8">
          <div className="text-base font-extrabold tracking-tight bg-gradient-to-r from-[#2563EB] via-[#7C3AED] to-[#EC4899] bg-clip-text text-transparent whitespace-nowrap shrink-0">
            <EditableText
              value={landingCopy.brandTitle}
              editing={editingCopy}
              onChange={(v) => updateCopyField('brandTitle', v)}
              inputClassName="w-48 !text-[#0F172A]"
              ariaLabel="Edit nama aplikasi"
            />
          </div>
          <div className="hidden sm:flex items-center gap-6 text-xs font-medium text-indigo-900/75">
            <EditableText
              value={landingCopy.navItem1}
              editing={editingCopy}
              onChange={(v) => updateCopyField('navItem1', v)}
              className="whitespace-nowrap"
              inputClassName="w-28"
              ariaLabel="Edit menu 1"
            />
            <EditableText
              value={landingCopy.navItem2}
              editing={editingCopy}
              onChange={(v) => updateCopyField('navItem2', v)}
              className="whitespace-nowrap"
              inputClassName="w-32"
              ariaLabel="Edit menu 2"
            />
            <EditableText
              value={landingCopy.navItem3}
              editing={editingCopy}
              onChange={(v) => updateCopyField('navItem3', v)}
              className="whitespace-nowrap"
              inputClassName="w-24"
              ariaLabel="Edit menu 3"
            />
            <EditableText
              value={landingCopy.navItem4}
              editing={editingCopy}
              onChange={(v) => updateCopyField('navItem4', v)}
              className="whitespace-nowrap"
              inputClassName="w-24"
              ariaLabel="Edit menu 4"
            />
          </div>
          {editingCopy ? (
            <div className="px-3 py-1.5 bg-gradient-to-r from-[#2563EB] to-[#7C3AED] rounded-xl text-xs font-semibold text-white shrink-0">
              <EditableText
                value={landingCopy.headerCta}
                editing
                onChange={(v) => updateCopyField('headerCta', v)}
                inputClassName="w-40 !bg-white/15 !text-white !border-white/60 focus:!bg-white/25"
                ariaLabel="Edit tombol header"
              />
            </div>
          ) : (
            <button
              type="button"
              onClick={handleSignIn}
              disabled={authBusy}
              className="px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#2563EB] via-[#7C3AED] to-[#EC4899] rounded-xl hover:opacity-95 shadow-sm transition-opacity whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              {authBusy ? 'Menghubungkan...' : landingCopy.headerCta}
            </button>
          )}
        </header>

        <main className="flex-1 w-full max-w-6xl mx-auto px-6 py-8 lg:py-14 flex items-center">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch w-full">
            <div className="lg:col-span-5 flex flex-col justify-center">
              <div className="text-xs font-mono font-bold text-indigo-600 mb-3">
                <EditableText
                  value={landingCopy.heroKicker}
                  editing={editingCopy}
                  onChange={(v) => updateCopyField('heroKicker', v)}
                  inputClassName="w-full"
                  ariaLabel="Edit teks pembuka"
                />
              </div>
              <h1
                className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#0F172A] leading-[1.15]"
                style={{ textWrap: 'balance' }}
              >
                <EditableText
                  value={landingCopy.heroTitle}
                  editing={editingCopy}
                  onChange={(v) => updateCopyField('heroTitle', v)}
                  multiline
                  rows={3}
                  ariaLabel="Edit judul utama"
                />
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed mt-4 max-w-md">
                <EditableText
                  value={landingCopy.heroDescription}
                  editing={editingCopy}
                  onChange={(v) => updateCopyField('heroDescription', v)}
                  multiline
                  rows={4}
                  ariaLabel="Edit deskripsi utama"
                />
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                {editingCopy ? (
                  <div className="px-4 py-2 bg-gradient-to-r from-[#2563EB] to-[#7C3AED] rounded-xl text-sm font-semibold text-white">
                    <EditableText
                      value={landingCopy.heroCta}
                      editing
                      onChange={(v) => updateCopyField('heroCta', v)}
                      inputClassName="w-56 !bg-white/15 !text-white !border-white/60 focus:!bg-white/25"
                      ariaLabel="Edit tombol utama"
                    />
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={handleSignIn}
                    disabled={authBusy}
                    className="px-6 py-3 text-sm font-bold text-white bg-gradient-to-r from-[#2563EB] via-[#7C3AED] to-[#EC4899] rounded-xl hover:opacity-95 shadow-md transition-opacity whitespace-nowrap disabled:opacity-60"
                  >
                    {authBusy ? 'Menghubungkan...' : landingCopy.heroCta}
                  </button>
                )}
              </div>

              {authError && !editingCopy && (
                <div className="mt-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 leading-relaxed flex items-start justify-between gap-2">
                  <span>{authError}</span>
                  <button
                    type="button"
                    onClick={() => setAuthError(null)}
                    className="text-rose-500 hover:text-rose-700 shrink-0"
                    aria-label="Tutup pesan error"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <div className="mt-8 pt-6 border-t border-indigo-200/70 grid grid-cols-3 gap-3 text-xs">
                <div className="rounded-xl p-2.5 bg-white/80 border border-blue-200/70">
                  <div className="font-mono font-bold text-blue-700">
                    <EditableText
                      value={landingCopy.feature1Title}
                      editing={editingCopy}
                      onChange={(v) => updateCopyField('feature1Title', v)}
                      inputClassName="w-full"
                      ariaLabel="Edit judul fitur 1"
                    />
                  </div>
                  <div className="text-slate-600 mt-0.5">
                    <EditableText
                      value={landingCopy.feature1Desc}
                      editing={editingCopy}
                      onChange={(v) => updateCopyField('feature1Desc', v)}
                      inputClassName="w-full"
                      ariaLabel="Edit keterangan fitur 1"
                    />
                  </div>
                </div>
                <div className="rounded-xl p-2.5 bg-white/80 border border-violet-200/70">
                  <div className="font-mono font-bold text-violet-700">
                    <EditableText
                      value={landingCopy.feature2Title}
                      editing={editingCopy}
                      onChange={(v) => updateCopyField('feature2Title', v)}
                      inputClassName="w-full"
                      ariaLabel="Edit judul fitur 2"
                    />
                  </div>
                  <div className="text-slate-600 mt-0.5">
                    <EditableText
                      value={landingCopy.feature2Desc}
                      editing={editingCopy}
                      onChange={(v) => updateCopyField('feature2Desc', v)}
                      inputClassName="w-full"
                      ariaLabel="Edit keterangan fitur 2"
                    />
                  </div>
                </div>
                <div className="rounded-xl p-2.5 bg-white/80 border border-emerald-200/70">
                  <div className="font-mono font-bold text-emerald-700">
                    <EditableText
                      value={landingCopy.feature3Title}
                      editing={editingCopy}
                      onChange={(v) => updateCopyField('feature3Title', v)}
                      inputClassName="w-full"
                      ariaLabel="Edit judul fitur 3"
                    />
                  </div>
                  <div className="text-slate-600 mt-0.5">
                    <EditableText
                      value={landingCopy.feature3Desc}
                      editing={editingCopy}
                      onChange={(v) => updateCopyField('feature3Desc', v)}
                      inputClassName="w-full"
                      ariaLabel="Edit keterangan fitur 3"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7">
              <div className="h-full min-h-[300px] lg:min-h-[420px] rounded-2xl overflow-hidden border-2 border-white shadow-lg blueprint-grid flex items-center justify-center">
                <img
                  src={HERO_IMAGE}
                  alt="Isometrik teknis mesin Special Purpose Machine PT KMIL"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>
        </main>

        {/* Discreet bottom inline copy editor bar */}
        <footer className="w-full max-w-6xl mx-auto px-6 py-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#E6ECF3]">
          <span className="text-xs text-[#64748B]">
            {editingCopy
              ? 'Mode edit aktif — klik dan ubah semua teks bertanda garis putus-putus, perubahan tersimpan otomatis.'
              : 'Seluruh kata pada tampilan awal dapat disesuaikan langsung.'}
          </span>
          <div className="flex items-center gap-2 shrink-0">
            {editingCopy && (
              <button
                type="button"
                onClick={handleResetCopy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#475569] bg-white border border-[#CBD5E1] rounded-lg hover:bg-[#F8FAFC] whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Default
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setEditingCopy((v) => !v);
                if (editingCopy) notify('Perubahan teks tampilan awal tersimpan.');
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                editingCopy
                  ? 'bg-[#15803D] text-white hover:bg-[#166534]'
                  : 'bg-white text-[#334155] border border-[#CBD5E1] hover:bg-[#F8FAFC]'
              }`}
            >
              <Pencil className="w-3.5 h-3.5" />
              {editingCopy ? 'Selesai Edit' : 'Edit Teks'}
            </button>
          </div>
        </footer>

        {toast && (
          <div className="fixed bottom-5 right-5 z-50 px-4 py-2.5 bg-[#0F1B2D] text-white text-xs font-medium rounded-lg shadow-lg">
            {toast}
          </div>
        )}
      </div>
    );
  }

  const displayName = user.displayName || user.email?.split('@')[0] || 'Engineer';
  const navTabs: { key: TabKey; label: string; activeClass: string; icon: React.ReactNode }[] = [
    { key: 'brief', label: 'Work Brief', activeClass: 'bg-gradient-to-r from-[#2563EB] to-[#4F46E5] text-white shadow-sm', icon: <FileText className="w-3.5 h-3.5" /> },
    { key: 'tasks', label: `Sub-Assy (${tasks.length})`, activeClass: 'bg-gradient-to-r from-[#059669] to-[#0D9488] text-white shadow-sm', icon: <ClipboardList className="w-3.5 h-3.5" /> },
    { key: 'dfma', label: 'DFM / DFA / DFMA', activeClass: 'bg-gradient-to-r from-[#7C3AED] to-[#A855F7] text-white shadow-sm', icon: <Layers className="w-3.5 h-3.5" /> },
    { key: 'guides', label: 'Panduan & QC', activeClass: 'bg-gradient-to-r from-[#E11D48] to-[#EC4899] text-white shadow-sm', icon: <ShieldCheck className="w-3.5 h-3.5" /> },
    { key: 'cost', label: 'Biaya Manufaktur', activeClass: 'bg-gradient-to-r from-[#D97706] to-[#EA580C] text-white shadow-sm', icon: <Calculator className="w-3.5 h-3.5" /> },
    { key: 'cad', label: 'Review CAD', activeClass: 'bg-gradient-to-r from-[#0284C7] to-[#2563EB] text-white shadow-sm', icon: <Box className="w-3.5 h-3.5" /> },
  ];

  const isAdmin = user.email?.toLowerCase() === 'an.tr1p13xxx@gmail.com';
  const isProjectOwner = activeProject && (activeProject.ownerId === user.uid || isAdmin);

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#EEF2FF] via-[#ECFEFF] to-[#FFF7ED] flex">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-indigo-950/40 lg:hidden no-print"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Left Workspace Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-40 h-screen w-[272px] shrink-0 bg-white/95 backdrop-blur border-r border-indigo-100 flex flex-col transition-transform duration-200 shadow-sm no-print ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="px-5 py-4 bg-gradient-to-r from-[#1E3A8A] via-[#4F46E5] to-[#7C3AED] text-white flex items-center justify-between">
          <div>
            <div className="text-sm font-extrabold tracking-tight">
              {landingCopy.brandTitle}
            </div>
            <div className="text-[11px] text-indigo-100">Engineering Workspace</div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1 text-white/80"
            aria-label="Tutup menu"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4">
          <button
            type="button"
            onClick={() => {
              setGembaModalOpen(true);
              setSidebarOpen(false);
            }}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold text-white bg-gradient-to-r from-[#2563EB] via-[#7C3AED] to-[#EC4899] rounded-xl hover:opacity-95 shadow-sm transition-opacity whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Brief Data Baru
          </button>
        </div>

        <div className="px-4 pb-2 text-[11px] font-bold text-indigo-700/80 uppercase tracking-wider">
          Daftar Proyek ({projects.length})
        </div>

        <nav className="flex-1 overflow-y-auto px-3 space-y-1.5">
          {projects.map((p) => {
            const active = activeProject?.id === p.id;
            const canDeleteThis = p.ownerId === user.uid || isAdmin;
            const confirmingThis = sidebarConfirmDeleteId === p.id;
            return (
              <div
                key={p.id}
                className={`group rounded-xl transition-all border ${
                  active
                    ? 'bg-gradient-to-r from-indigo-50 via-violet-50 to-sky-50 border-indigo-200 text-[#0F172A] shadow-xs'
                    : 'border-transparent text-slate-600 hover:bg-indigo-50/40'
                }`}
              >
                <div className="flex items-start justify-between gap-1 p-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedProjectId(p.id);
                      setConfirmDeleteProject(false);
                      setSidebarOpen(false);
                    }}
                    className="flex-1 min-w-0 text-left"
                  >
                    <div className="text-[11px] font-mono font-bold text-indigo-600 truncate">
                      {p.code} · {p.projectType}
                    </div>
                    <div className="text-xs font-bold truncate mt-0.5 text-[#0F172A]">
                      {p.projectTitle}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {p.customerName}
                    </div>
                  </button>
                  {canDeleteThis && !confirmingThis && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSidebarConfirmDeleteId(p.id);
                      }}
                      className="p-1 text-rose-400 hover:text-rose-600 hover:bg-rose-50 rounded-md shrink-0"
                      aria-label={`Hapus ${p.projectTitle}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                {confirmingThis && (
                  <div className="px-2.5 pb-2.5 flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleDeleteProjectById(p.id)}
                      className="px-2 py-1 text-[11px] font-semibold text-white bg-rose-600 rounded-md"
                    >
                      Hapus
                    </button>
                    <button
                      type="button"
                      onClick={() => setSidebarConfirmDeleteId(null)}
                      className="px-2 py-1 text-[11px] text-slate-500"
                    >
                      Batal
                    </button>
                  </div>
                )}
              </div>
            );
          })}

          {projects.length === 0 && (
            <div className="px-3 py-6 text-center text-xs text-slate-500">
              Belum ada brief proyek tersimpan.
            </div>
          )}
        </nav>

        {/* User Footer */}
        <div className="p-4 border-t border-indigo-100 bg-indigo-50/40 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs font-bold text-[#0F172A] truncate">
              {displayName}
            </div>
            <div className="text-[11px] text-slate-500 truncate">
              {user.email}
            </div>
          </div>
          <button
            type="button"
            onClick={() => signOut(auth)}
            className="p-2 text-rose-600 hover:bg-rose-100 rounded-lg transition-colors shrink-0"
            aria-label="Keluar"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 bg-white/90 backdrop-blur border-b border-indigo-100 px-4 sm:px-6 h-14 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-1.5 text-indigo-700 rounded-lg hover:bg-indigo-50"
              aria-label="Buka menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-xs text-slate-500 truncate">
              <span>Proyek</span>
              <span className="mx-2">/</span>
              <span className="font-bold text-[#0F172A]">
                {activeProject ? activeProject.projectTitle : 'Workspace Kosong'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setBackupModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-indigo-800 bg-indigo-50 border border-indigo-200 rounded-lg hover:bg-indigo-100 whitespace-nowrap shadow-xs"
              title="Backup & Restore semua data"
            >
              <DatabaseBackup className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Backup / Restore</span>
            </button>
            {activeProject && (
              <>
              <button
                type="button"
                onClick={() => setWaModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-gradient-to-r from-[#16A34A] to-[#059669] rounded-lg hover:opacity-95 whitespace-nowrap shadow-xs"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">WhatsApp</span>
              </button>
              <div className="relative flex items-center">
                <button
                  type="button"
                  onClick={() => triggerPrint('full')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-gradient-to-r from-[#1E293B] to-[#4338CA] rounded-l-lg hover:opacity-95 whitespace-nowrap shadow-xs"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Cetak A4 / PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPrintMenuOpen((v) => !v)}
                  className="inline-flex items-center px-1.5 py-1.5 text-white bg-[#312E81] hover:bg-[#3730A3] border-l border-white/25 rounded-r-lg shadow-xs"
                  aria-label="Pilih bagian untuk dicetak PDF"
                  title="Pilih bagian cetak PDF"
                >
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>
                {printMenuOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-30"
                      onClick={() => setPrintMenuOpen(false)}
                    />
                    <div className="absolute right-0 top-full mt-1.5 z-40 w-56 bg-white border border-indigo-200 rounded-xl shadow-lg py-1.5 text-xs">
                      <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-indigo-600">
                        Pilih Dokumen PDF
                      </div>
                      {(
                        [
                          { scope: 'full', label: 'Paket Lengkap (Semua)' },
                          { scope: 'brief', label: 'Engineering Brief & 4M' },
                          { scope: 'tasks', label: 'Daftar Tugas & Checklist' },
                          { scope: 'dfma', label: 'Matriks DFM / DFA / DFMA' },
                          { scope: 'guides', label: '8 Panduan Pendukung' },
                          { scope: 'cost', label: 'Analisis Biaya Manufaktur' },
                          { scope: 'cad', label: 'Review Desain CAD & Pin' },
                          { scope: 'whatsapp', label: 'Ringkasan Kick-off / WA' },
                        ] as { scope: PrintScope; label: string }[]
                      ).map((opt) => (
                        <button
                          key={opt.scope}
                          type="button"
                          onClick={() => triggerPrint(opt.scope)}
                          className="w-full px-3 py-2 text-left flex items-center gap-2 text-slate-700 hover:bg-indigo-50 hover:text-indigo-900 font-medium"
                        >
                          <Printer className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                          <span>{opt.label}</span>
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
              {isProjectOwner && !confirmDeleteProject && (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteProject(true)}
                  className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg"
                  aria-label="Hapus proyek"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
              {isProjectOwner && confirmDeleteProject && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleDeleteActiveProject}
                    className="px-2.5 py-1.5 text-xs font-semibold text-white bg-rose-600 rounded-md whitespace-nowrap"
                  >
                    Hapus
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteProject(false)}
                    className="px-2 py-1.5 text-xs text-slate-500 whitespace-nowrap"
                  >
                    Batal
                  </button>
                </div>
              )}
              </>
            )}
          </div>
        </header>

        {/* Vibrant Sub-nav Tabs */}
        {activeProject && (
          <div className="bg-white/90 backdrop-blur border-b border-indigo-100 px-4 sm:px-6 py-2 overflow-x-auto no-print">
            <div className="flex items-center gap-1.5 min-w-max">
              {navTabs.map((tab) => {
                const isActive = activeTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setActiveTab(tab.key)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl transition-all whitespace-nowrap shrink-0 ${
                      isActive
                        ? tab.activeClass
                        : 'text-slate-600 hover:bg-indigo-50/70 hover:text-indigo-900'
                    }`}
                  >
                    {tab.icon}
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto no-print">
          {!activeProject ? (
            <div className="bg-white border border-[#DDE4EE] rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12">
              <div className="lg:col-span-6 p-8 sm:p-10 flex flex-col justify-center">
                <div className="text-xs font-mono text-[#1D4ED8] mb-2">
                  <EditableText
                    value={landingCopy.welcomeKicker}
                    editing={editingCopy}
                    onChange={(v) => updateCopyField('welcomeKicker', v)}
                    inputClassName="w-full"
                    ariaLabel="Edit kicker beranda"
                  />
                </div>
                <h1 className="text-2xl font-bold tracking-tight text-[#0F1B2D]">
                  <EditableText
                    value={landingCopy.welcomeTitle}
                    editing={editingCopy}
                    onChange={(v) => updateCopyField('welcomeTitle', v)}
                    multiline
                    rows={2}
                    ariaLabel="Edit judul beranda"
                  />
                </h1>
                <p className="text-sm text-[#475569] leading-relaxed mt-3">
                  <EditableText
                    value={landingCopy.welcomeDescription}
                    editing={editingCopy}
                    onChange={(v) => updateCopyField('welcomeDescription', v)}
                    multiline
                    rows={3}
                    ariaLabel="Edit deskripsi beranda"
                  />
                </p>
                <div className="flex flex-wrap items-center gap-3 mt-6">
                  {editingCopy ? (
                    <>
                      <div className="px-4 py-2 bg-[#1D4ED8] rounded-lg text-sm font-medium text-white">
                        <EditableText
                          value={landingCopy.welcomePrimaryBtn}
                          editing
                          onChange={(v) => updateCopyField('welcomePrimaryBtn', v)}
                          inputClassName="w-48 !bg-white/15 !text-white !border-white/60 focus:!bg-white/25"
                          ariaLabel="Edit tombol buat brief"
                        />
                      </div>
                      <div className="px-3 py-2 bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg text-sm font-medium text-[#334155]">
                        <EditableText
                          value={landingCopy.welcomeSampleBtn}
                          editing
                          onChange={(v) => updateCopyField('welcomeSampleBtn', v)}
                          inputClassName="w-56"
                          ariaLabel="Edit tombol contoh"
                        />
                      </div>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => setGembaModalOpen(true)}
                        className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#1D4ED8] rounded-lg hover:bg-[#1E40AF] whitespace-nowrap"
                      >
                        <Plus className="w-4 h-4" />
                        {landingCopy.welcomePrimaryBtn}
                      </button>
                      <button
                        type="button"
                        disabled={loadingSample}
                        onClick={handleLoadSampleProject}
                        className="px-4 py-2.5 text-sm font-medium text-[#334155] bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg hover:bg-[#F1F5F9] whitespace-nowrap disabled:opacity-60"
                      >
                        {loadingSample
                          ? 'Memuat contoh...'
                          : landingCopy.welcomeSampleBtn}
                      </button>
                    </>
                  )}
                </div>

                <div className="mt-8 pt-4 border-t border-[#EEF2F7] flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingCopy((v) => !v);
                      if (editingCopy) notify('Perubahan teks beranda tersimpan.');
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                      editingCopy
                        ? 'bg-[#15803D] text-white hover:bg-[#166534]'
                        : 'text-[#475569] bg-[#F8FAFC] border border-[#CBD5E1] hover:bg-[#F1F5F9]'
                    }`}
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    {editingCopy ? 'Selesai Edit' : 'Edit Teks'}
                  </button>
                  {editingCopy && (
                    <button
                      type="button"
                      onClick={handleResetCopy}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#475569] bg-white border border-[#CBD5E1] rounded-lg hover:bg-[#F8FAFC] whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Reset Default
                    </button>
                  )}
                </div>
              </div>
              <div className="lg:col-span-6 blueprint-grid min-h-[260px]">
                <img
                  src={HERO_IMAGE}
                  alt="Preview isometrik SPM Auto-Press Bushing PT KMIL"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          ) : (
            <>
              {activeTab === 'brief' && (
                <BriefOverviewTab
                  project={activeProject}
                  currentUserName={displayName}
                  canEditMeta={Boolean(isProjectOwner)}
                  onUpdateProject={handleUpdateProjectFields}
                  onUpdateAssumptions={(items: AssumptionItem[]) =>
                    handleUpdateProjectFields({ assumptions: items })
                  }
                  onUpdateGates={(items: GateReviewItem[]) =>
                    handleUpdateProjectFields({ gateReviews: items })
                  }
                  onUpdateStatus={(status) => handleUpdateProjectFields({ status })}
                  onPrintBrief={() => triggerPrint('brief')}
                />
              )}
              {activeTab === 'tasks' && (
                <TaskBoardTab
                  project={activeProject}
                  tasks={tasks}
                  comments={comments}
                  canDelete={(t) =>
                    t.ownerId === user.uid ||
                    activeProject.ownerId === user.uid ||
                    isAdmin
                  }
                  canDeleteComment={(c) =>
                    c.authorId === user.uid ||
                    activeProject.ownerId === user.uid ||
                    isAdmin
                  }
                  onUpdateTask={handleUpdateTask}
                  onCreateTask={handleCreateTask}
                  onDeleteTask={handleDeleteTask}
                  onAddComment={handleAddComment}
                  onDeleteComment={handleDeleteComment}
                  onPrintTasks={() => triggerPrint('tasks')}
                  onPrintTask={(t) => triggerPrint('task-single', { task: t })}
                />
              )}
              {activeTab === 'dfma' && (
                <DfmaMatrixTab
                  project={activeProject}
                  onUpdateDfmaItems={(items: DfmaItem[]) =>
                    handleUpdateProjectFields({ dfmaItems: items })
                  }
                  onPrintDfma={() => triggerPrint('dfma')}
                />
              )}
              {activeTab === 'guides' && (
                <EngineeringGuidesTab
                  project={activeProject}
                  guides={guides}
                  canDeleteGuides={Boolean(
                    guides && (guides.ownerId === user.uid || activeProject.ownerId === user.uid || isAdmin),
                  )}
                  onSaveGuides={handleSaveGuides}
                  onDeleteGuides={handleDeleteGuides}
                  onPrintGuides={() => triggerPrint('guides')}
                />
              )}
              {activeTab === 'cost' && (
                <CostAnalysisTab
                  project={activeProject}
                  tasks={tasks}
                  rates={rates}
                  canEditBudget={Boolean(isProjectOwner)}
                  canDeleteTask={(t) =>
                    t.ownerId === user.uid ||
                    activeProject.ownerId === user.uid ||
                    isAdmin
                  }
                  onUpdateBudget={(budget) =>
                    handleUpdateProjectFields({ targetBudgetIdr: budget })
                  }
                  onUpdateCostAddons={(costAddons) =>
                    handleUpdateProjectFields({ costAddons })
                  }
                  onUpdateRates={handleUpdateRates}
                  onUpdateTaskCost={handleUpdateTask}
                  onDeleteTask={handleDeleteTask}
                  onPrintCost={() => triggerPrint('cost')}
                  onOpenCadTab={() => setActiveTab('cad')}
                />
              )}
              {activeTab === 'cad' && (
                <CadReviewTab
                  projectCode={activeProject.code}
                  projectType={activeProject.projectType}
                  rates={rates}
                  costAddons={activeProject.costAddons}
                  currentUserName={displayName}
                  cadFiles={activeProject.cadFiles || []}
                  driveConnected={driveConnected}
                  onConnectDrive={handleConnectDrive}
                  onSaveCadFiles={(cadFiles) =>
                    handleUpdateProjectFields({ cadFiles })
                  }
                  pins={cadPins}
                  canDeletePin={(pin) =>
                    pin.authorId === user.uid ||
                    activeProject.ownerId === user.uid ||
                    isAdmin
                  }
                  onAddPin={handleAddCadPin}
                  onUpdatePin={handleUpdatePin}
                  onTogglePinResolved={handleTogglePinResolved}
                  onDeletePin={handleDeletePin}
                  onApplyCadCostEstimate={handleApplyCadCostEstimate}
                  onPrintCad={(cadUrl, cadLabel) =>
                    triggerPrint('cad', { cadUrl, cadLabel })
                  }
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Print-Only Official PT KMIL A4 Brief / Multi-Module Reports */}
      {activeProject && (
        <PrintBriefSheet
          project={activeProject}
          tasks={tasks}
          comments={comments}
          rates={rates}
          guides={guides}
          pins={cadPins}
          scope={printScope}
          selectedTask={printTask}
          cadSnapshotUrl={cadSnapshotUrl}
          cadModelLabel={cadModelLabel}
        />
      )}

      {/* Modals */}
      <GembaBriefModal
        open={gembaModalOpen}
        onClose={() => setGembaModalOpen(false)}
        onCreateFromBrief={handleCreateProjectFromBrief}
      />

      {activeProject && (
        <WhatsAppModal
          open={waModalOpen}
          onClose={() => setWaModalOpen(false)}
          project={activeProject}
          tasks={tasks}
          rates={rates}
          onPrintWhatsapp={() => triggerPrint('whatsapp')}
        />
      )}

      <BackupRestoreModal
        open={backupModalOpen}
        onClose={() => setBackupModalOpen(false)}
        user={user}
        displayName={displayName}
        projects={projects}
        rates={rates}
        onRestored={(res) => {
          notify(
            `Restore selesai: ${res.restoredProjects} proyek, ${res.restoredTasks} tugas dipulihkan.`,
          );
        }}
      />

      {/* Toast Feedback */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-2.5 bg-[#0F1B2D] text-white text-xs font-medium rounded-lg shadow-lg no-print">
          {toast}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MainApp />
    </ErrorBoundary>
  );
}
