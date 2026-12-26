import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  Box,
  Check,
  CheckCircle2,
  Circle,
  Cloud,
  CloudDownload,
  ExternalLink,
  Grid2x2,
  Image as ImageIcon,
  Loader2,
  MapPin,
  Pencil,
  Printer,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  CadCostEstimateResult,
  CadGeometryMetrics,
  CadPin,
  DriveCadFile,
  ProjectCostAddons,
  ProjectType,
  WorkshopRates,
} from '../types/engineering';
import {
  DriveApiError,
  deleteCadFileFromDrive,
  downloadCadFileFromDrive,
  uploadCadFileToDrive,
} from '../lib/googleDrive';
import { getDriveAccessToken } from '../lib/firebase';
import { extractRawGeometryMetrics } from '../lib/cadMetrics';
import { CadCostAnalyzerModal } from './CadCostAnalyzerModal';

interface Props {
  projectCode: string;
  projectType: ProjectType;
  rates: WorkshopRates;
  costAddons?: Partial<ProjectCostAddons>;
  currentUserName: string;
  cadFiles: DriveCadFile[];
  driveConnected: boolean;
  onConnectDrive: () => Promise<string | null>;
  onSaveCadFiles: (files: DriveCadFile[]) => Promise<void>;
  pins: CadPin[];
  canDeletePin: (pin: CadPin) => boolean;
  onAddPin: (pin: Omit<CadPin, 'id' | 'authorId' | 'authorName' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onUpdatePin: (pinId: string, patch: Pick<CadPin, 'label' | 'category' | 'severity' | 'note'>) => Promise<void>;
  onTogglePinResolved: (pinId: string, resolved: boolean) => Promise<void>;
  onDeletePin: (pinId: string) => Promise<void>;
  onApplyCadCostEstimate: (
    result: CadCostEstimateResult,
    options: { updateAddons: boolean },
  ) => Promise<void>;
  onPrintCad: (snapshotUrl: string | null, modelLabel: string) => void;
}

const DEFAULT_2D_DRAFT = '/src/assets/images/sample_cad_draft_1798225966303.jpg';

const _box = new THREE.Box3();
const _size = new THREE.Vector3();
const _center = new THREE.Vector3();

function buildDefaultSpmFixture(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'SPM_AutoPress_Fixture_Sample';

  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x9aa5b4,
    metalness: 0.78,
    roughness: 0.3,
  });
  const darkBaseMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    metalness: 0.45,
    roughness: 0.58,
  });
  const cobaltMat = new THREE.MeshStandardMaterial({
    color: 0x1d4ed8,
    metalness: 0.65,
    roughness: 0.25,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.94,
    roughness: 0.14,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xc29346,
    metalness: 0.85,
    roughness: 0.24,
  });

  // 1. Machined baseplate
  const basePlate = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.18, 1.8), darkBaseMat);
  basePlate.position.y = 0.09;
  basePlate.castShadow = true;
  basePlate.receiveShadow = true;
  root.add(basePlate);

  // 2. Corner guide pillars (4x)
  const pillarGeo = new THREE.CylinderGeometry(0.065, 0.065, 1.65, 24);
  const pillarOffsets = [
    [-0.98, -0.62],
    [0.98, -0.62],
    [-0.98, 0.62],
    [0.98, 0.62],
  ];
  for (const [px, pz] of pillarOffsets) {
    const pillar = new THREE.Mesh(pillarGeo, chromeMat);
    pillar.position.set(px, 0.18 + 0.825, pz);
    pillar.castShadow = true;
    root.add(pillar);

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 24), steelMat);
    collar.position.set(px, 0.22, pz);
    root.add(collar);
  }

  // 3. Upper bridge plate
  const topPlate = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.16, 1.55), steelMat);
  topPlate.position.y = 1.83;
  topPlate.castShadow = true;
  topPlate.receiveShadow = true;
  root.add(topPlate);

  // 4. Pneumatic press cylinder housing
  const cylBody = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.85, 32), cobaltMat);
  cylBody.position.y = 2.33;
  cylBody.castShadow = true;
  root.add(cylBody);

  const cylCapTop = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.08, 0.56), darkBaseMat);
  cylCapTop.position.y = 2.78;
  root.add(cylCapTop);

  const cylCapBot = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.08, 0.56), darkBaseMat);
  cylCapBot.position.y = 1.94;
  root.add(cylCapBot);

  // 5. Moving ram shaft + press punch
  const ramShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.72, 24), chromeMat);
  ramShaft.position.y = 1.38;
  ramShaft.castShadow = true;
  root.add(ramShaft);

  const pressHead = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.18, 0.46), steelMat);
  pressHead.position.y = 1.02;
  pressHead.castShadow = true;
  root.add(pressHead);

  const punchTip = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.08, 0.24, 24), chromeMat);
  punchTip.position.y = 0.81;
  root.add(punchTip);

  // 6. Jig nest plate + bushing + self-centering tapered locating pin
  const nestPlate = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.18, 0.78), steelMat);
  nestPlate.position.y = 0.27;
  nestPlate.castShadow = true;
  nestPlate.receiveShadow = true;
  root.add(nestPlate);

  const bushing = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.18, 32), brassMat);
  bushing.position.y = 0.45;
  bushing.castShadow = true;
  root.add(bushing);

  const locatingPin = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.065, 0.26, 20), chromeMat);
  locatingPin.position.y = 0.49;
  root.add(locatingPin);

  // 7. Side toggle clamp blocks
  const clampGeo = new THREE.BoxGeometry(0.18, 0.22, 0.28);
  const clampL = new THREE.Mesh(clampGeo, cobaltMat);
  clampL.position.set(-0.56, 0.36, 0);
  root.add(clampL);
  const clampR = new THREE.Mesh(clampGeo, cobaltMat);
  clampR.position.set(0.56, 0.36, 0);
  root.add(clampR);

  return root;
}

export function CadReviewTab({
  projectCode,
  projectType,
  rates,
  costAddons,
  currentUserName,
  cadFiles,
  driveConnected,
  onConnectDrive,
  onSaveCadFiles,
  pins,
  canDeletePin,
  onAddPin,
  onUpdatePin,
  onTogglePinResolved,
  onDeletePin,
  onApplyCadCostEstimate,
  onPrintCad,
}: Props) {
  const [viewMode, setViewMode] = useState<'3d' | '2d'>('3d');
  const [wireframe, setWireframe] = useState(false);
  const [modelName, setModelName] = useState('SPM_AutoPress_Fixture_Sample (Built-in Preview)');
  const [modelDims, setModelDims] = useState('2600 × 2820 × 1800 mm (skala preview)');
  const [rawMetrics, setRawMetrics] = useState<CadGeometryMetrics | null>(null);
  const [isBuiltInModel, setIsBuiltInModel] = useState(true);
  const [costModalOpen, setCostModalOpen] = useState(false);
  const [analysisSnapshotUrl, setAnalysisSnapshotUrl] = useState<string | null>(null);
  const [loadError, setLoadError] = useState('');
  const [driveStatus, setDriveStatus] = useState('');
  const [driveBusy, setDriveBusy] = useState(false);
  const [confirmDeleteFileId, setConfirmDeleteFileId] = useState<string | null>(null);

  const [draftImage, setDraftImage] = useState<string>(DEFAULT_2D_DRAFT);
  const [draftFileName, setDraftFileName] = useState<string>('Sample_2D_Engineering_Drawing.jpg');
  const [pinDraftMode, setPinDraftMode] = useState(false);
  const [pendingPinCoords, setPendingPinCoords] = useState<{ x: number; y: number; z: number } | null>(null);
  const [pinForm, setPinForm] = useState({
    label: '',
    category: 'DFM' as CadPin['category'],
    severity: 'Warning' as CadPin['severity'],
    note: '',
  });
  const [editingPinId, setEditingPinId] = useState<string | null>(null);
  const [editPinForm, setEditPinForm] = useState({
    label: '',
    category: 'DFM' as CadPin['category'],
    severity: 'Warning' as CadPin['severity'],
    note: '',
  });

  const canvasMountRef = useRef<HTMLDivElement>(null);
  const modelGroupRef = useRef<THREE.Group | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const requestRenderRef = useRef<() => void>(() => {});
  const cadInputRef = useRef<HTMLInputElement>(null);
  const draftInputRef = useRef<HTMLInputElement>(null);
  const rawLoadedObjRef = useRef<THREE.Object3D | null>(null);

  const recompute3DMetrics = (
    unitMode: 'auto' | 'mm' | 'm',
    materialValue: string,
  ): CadGeometryMetrics | null => {
    const targetObj = rawLoadedObjRef.current || modelGroupRef.current?.children[0] || null;
    if (!targetObj) return null;
    const prevScale = targetObj.scale.clone();
    const prevPos = targetObj.position.clone();
    const isUnscaledPreview = isBuiltInModel;
    if (!isUnscaledPreview && targetObj.userData?.origScale instanceof THREE.Vector3) {
      targetObj.scale.copy(targetObj.userData.origScale);
      if (targetObj.userData?.origPos instanceof THREE.Vector3) {
        targetObj.position.copy(targetObj.userData.origPos);
      } else {
        targetObj.position.set(0, 0, 0);
      }
      targetObj.updateMatrixWorld(true);
    }
    const computed = extractRawGeometryMetrics(targetObj, {
      unitMode,
      materialValue,
      isBuiltInPreview: isUnscaledPreview,
    });
    if (!isUnscaledPreview && targetObj.userData?.origScale instanceof THREE.Vector3) {
      targetObj.scale.copy(prevScale);
      targetObj.position.copy(prevPos);
      targetObj.updateMatrixWorld(true);
    }
    setRawMetrics(computed);
    setModelDims(`${computed.bboxX} × ${computed.bboxY} × ${computed.bboxZ} ${computed.rawUnitLabel}`);
    return computed;
  };

  const handleOpenCostAnalyzer = () => {
    if (viewMode === '2d') {
      setAnalysisSnapshotUrl(draftImage);
      setCostModalOpen(true);
      return;
    }
    let snapshot: string | null = null;
    try {
      if (rendererRef.current && sceneRef.current && cameraRef.current) {
        rendererRef.current.render(sceneRef.current, cameraRef.current);
        snapshot = rendererRef.current.domElement.toDataURL('image/jpeg', 0.84);
      }
    } catch {
      snapshot = null;
    }
    setAnalysisSnapshotUrl(snapshot);
    recompute3DMetrics('auto', rawMetrics?.selectedMaterial || 'Otomatis / Belum Pasti');
    setCostModalOpen(true);
  };

  const handlePrintClick = () => {
    if (viewMode === '2d') {
      onPrintCad(draftImage, '2D Drawing / Anotasi');
      return;
    }
    let snapshot: string | null = null;
    try {
      if (rendererRef.current && sceneRef.current && cameraRef.current) {
        rendererRef.current.render(sceneRef.current, cameraRef.current);
        snapshot = rendererRef.current.domElement.toDataURL('image/png');
      }
    } catch {
      snapshot = null;
    }
    onPrintCad(snapshot, modelName);
  };

  // Initialize Three.js scene once
  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container || viewMode !== '3d') return;

    const isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const width = container.clientWidth || 720;
    const height = container.clientHeight || 460;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf1f5fa);
    scene.fog = new THREE.Fog(0xf1f5fa, 12, 30);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 100);
    camera.position.set(3.8, 3.1, 4.4);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    rendererRef.current = renderer;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Lighting rig: warm key + cool hemi + rim
    const hemi = new THREE.HemisphereLight(0xeef4ff, 0xcbd5e1, 0.9);
    scene.add(hemi);
    const key = new THREE.DirectionalLight(0xfff7ed, 1.8);
    key.position.set(5, 8, 5);
    key.castShadow = !isSoftwareGl;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = 0.02;
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xbfdbfe, 0.7);
    rim.position.set(-5, 4, -5);
    scene.add(rim);

    // Subtle engineering grid floor
    const grid = new THREE.GridHelper(10, 20, 0x94a3b8, 0xdce4ef);
    grid.position.y = 0;
    scene.add(grid);

    const modelGroup = new THREE.Group();
    const defaultFixture = buildDefaultSpmFixture();
    modelGroup.add(defaultFixture);
    scene.add(modelGroup);
    modelGroupRef.current = modelGroup;
    rawLoadedObjRef.current = defaultFixture;
    setIsBuiltInModel(true);
    setRawMetrics(
      extractRawGeometryMetrics(defaultFixture, {
        unitMode: 'm',
        materialValue: 'Otomatis / Belum Pasti',
        isBuiltInPreview: true,
      }),
    );

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 1.15, 0);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI / 2.02;
    controls.minDistance = 1.5;
    controls.maxDistance = 18;
    controlsRef.current = controls;

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const requestRender = () => {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;
        controls.update();
        renderer.render(scene, camera);
        const done = () => {
          renderBusy = false;
          if (renderDirty) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    };

    requestRenderRef.current = requestRender;
    controls.addEventListener('change', requestRender);

    const handleResize = () => {
      const w = container.clientWidth || 720;
      const h = container.clientHeight || 460;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };
    window.addEventListener('resize', handleResize);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }
    requestRender();

    return () => {
      disposed = true;
      window.removeEventListener('resize', handleResize);
      controls.removeEventListener('change', requestRender);
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      controls.dispose();
      modelGroup.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
          else m.material.dispose();
        }
      });
      renderer.dispose();
    };
  }, [viewMode]);

  // Toggle wireframe without rebuilding scene
  useEffect(() => {
    const group = modelGroupRef.current;
    if (!group) return;
    group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mat = (obj as THREE.Mesh).material;
        if (Array.isArray(mat)) {
          mat.forEach((m) => {
            if ('wireframe' in m) (m as THREE.MeshStandardMaterial).wireframe = wireframe;
          });
        } else if (mat && 'wireframe' in mat) {
          (mat as THREE.MeshStandardMaterial).wireframe = wireframe;
        }
      }
    });
    requestRenderRef.current();
  }, [wireframe]);

  const setCameraPreset = (preset: 'iso' | 'front' | 'top' | 'side') => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    ctrl.target.set(0, 1.1, 0);
    if (preset === 'iso') cam.position.set(3.8, 3.1, 4.4);
    if (preset === 'front') cam.position.set(0, 1.2, 5.4);
    if (preset === 'top') cam.position.set(0, 6.2, 0.01);
    if (preset === 'side') cam.position.set(5.4, 1.2, 0);
    ctrl.update();
    requestRenderRef.current();
  };

  const replaceLoadedObject = (obj: THREE.Object3D, fileName: string) => {
    const group = modelGroupRef.current;
    if (!group) return;
    while (group.children.length > 0) {
      group.remove(group.children[0]);
    }
    // Extract true geometry metrics BEFORE preview scaling
    const computed = extractRawGeometryMetrics(obj, {
      unitMode: 'auto',
      materialValue: rawMetrics?.selectedMaterial || 'Otomatis / Belum Pasti',
      isBuiltInPreview: false,
    });
    _box.setFromObject(obj);
    _box.getSize(_size);
    _box.getCenter(_center);
    const maxDim = Math.max(_size.x, _size.y, _size.z, 0.001);
    const scale = 3.0 / maxDim;

    obj.userData.origScale = obj.scale.clone();
    obj.userData.origPos = obj.position.clone();
    obj.position.sub(_center);
    obj.position.y += _size.y / 2;
    obj.scale.multiplyScalar(scale);

    // Recompute grounded position after scaling
    _box.setFromObject(obj);
    obj.position.y -= _box.min.y;

    group.add(obj);
    rawLoadedObjRef.current = obj;
    setIsBuiltInModel(false);
    setRawMetrics(computed);
    setModelName(fileName);
    setModelDims(
      `${computed.bboxX} × ${computed.bboxY} × ${computed.bboxZ} ${computed.rawUnitLabel}`,
    );
    setLoadError('');
    setCameraPreset('iso');
  };

  const load3DFromUrl = (url: string, fileName: string, revokeOnDone = true) => {
    const ext = fileName.split('.').pop()?.toLowerCase();
    const cleanup = () => {
      if (revokeOnDone) URL.revokeObjectURL(url);
    };

    if (ext === 'stl') {
      new STLLoader().load(
        url,
        (geometry) => {
          geometry.computeVertexNormals();
          const mesh = new THREE.Mesh(
            geometry,
            new THREE.MeshStandardMaterial({
              color: 0x64748b,
              metalness: 0.7,
              roughness: 0.35,
              wireframe,
            }),
          );
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          replaceLoadedObject(mesh, fileName);
          cleanup();
        },
        undefined,
        () => {
          setLoadError('Gagal memuat file STL. Pastikan file tidak rusak.');
          cleanup();
        },
      );
    } else if (ext === 'obj') {
      new OBJLoader().load(
        url,
        (obj) => {
          obj.traverse((child) => {
            if ((child as THREE.Mesh).isMesh) {
              (child as THREE.Mesh).material = new THREE.MeshStandardMaterial({
                color: 0x64748b,
                metalness: 0.65,
                roughness: 0.38,
                wireframe,
              });
            }
          });
          replaceLoadedObject(obj, fileName);
          cleanup();
        },
        undefined,
        () => {
          setLoadError('Gagal memuat file OBJ.');
          cleanup();
        },
      );
    } else if (ext === 'glb' || ext === 'gltf') {
      new GLTFLoader().load(
        url,
        (gltf) => {
          replaceLoadedObject(gltf.scene, fileName);
          cleanup();
        },
        undefined,
        () => {
          setLoadError('Gagal memuat file GLTF/GLB.');
          cleanup();
        },
      );
    } else {
      setLoadError(
        'Format file tidak didukung. Ekspor dari SolidWorks/Inventor/NX ke .STL, .OBJ, atau .GLB/.GLTF.',
      );
      cleanup();
    }
  };

  const ensureDriveToken = async (): Promise<string | null> => {
    const existing = getDriveAccessToken();
    if (existing) return existing;
    return await onConnectDrive();
  };

  const handleUpload3D = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    // Preview locally immediately
    const previewUrl = URL.createObjectURL(file);
    load3DFromUrl(previewUrl, file.name, true);

    // Also save to Google Drive so teammates can load the same file
    setDriveBusy(true);
    setDriveStatus('Mengunggah file 3D ke Google Drive...');
    setLoadError('');
    try {
      const token = await ensureDriveToken();
      if (!token) {
        setDriveStatus('Preview lokal aktif. Hubungkan Google Drive untuk menyimpan bersama tim.');
        return;
      }
      const saved = await uploadCadFileToDrive(token, file, projectCode, '3d', currentUserName);
      const nextFiles = [saved, ...cadFiles].slice(0, 10);
      await onSaveCadFiles(nextFiles);
      setDriveStatus(`Tersimpan di Google Drive: ${saved.fileName}`);
    } catch (err) {
      const msg =
        err instanceof DriveApiError
          ? err.message
          : 'Gagal mengunggah ke Google Drive. Preview lokal tetap aktif.';
      setLoadError(msg);
      setDriveStatus('');
    } finally {
      setDriveBusy(false);
    }
  };

  const handleUpload2D = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setLoadError('Untuk anotasi langsung, unggah screenshot/export PNG, JPG, atau WebP.');
      return;
    }

    const url = URL.createObjectURL(file);
    setDraftImage(url);
    setDraftFileName(file.name);
    setLoadError('');

    setDriveBusy(true);
    setDriveStatus('Mengunggah drawing 2D ke Google Drive...');
    try {
      const token = await ensureDriveToken();
      if (!token) {
        setDriveStatus('Preview lokal aktif. Hubungkan Google Drive untuk menyimpan bersama tim.');
        return;
      }
      const saved = await uploadCadFileToDrive(token, file, projectCode, '2d', currentUserName);
      const nextFiles = [saved, ...cadFiles].slice(0, 10);
      await onSaveCadFiles(nextFiles);
      setDriveStatus(`Tersimpan di Google Drive: ${saved.fileName}`);
    } catch (err) {
      const msg =
        err instanceof DriveApiError
          ? err.message
          : 'Gagal mengunggah ke Google Drive. Preview lokal tetap aktif.';
      setLoadError(msg);
      setDriveStatus('');
    } finally {
      setDriveBusy(false);
    }
  };

  const handleLoadFromDrive = async (fileMeta: DriveCadFile) => {
    setDriveBusy(true);
    setLoadError('');
    setDriveStatus(`Memuat ${fileMeta.fileName} dari Google Drive...`);
    try {
      const token = await ensureDriveToken();
      if (!token) {
        setDriveStatus('');
        return;
      }
      const buf = await downloadCadFileFromDrive(token, fileMeta.fileId);
      const blob = new Blob([buf], { type: fileMeta.mimeType || 'application/octet-stream' });
      const blobUrl = URL.createObjectURL(blob);
      if (fileMeta.viewMode === '2d') {
        setViewMode('2d');
        setDraftImage(blobUrl);
        setDraftFileName(fileMeta.fileName);
      } else {
        setViewMode('3d');
        window.setTimeout(() => {
          load3DFromUrl(blobUrl, fileMeta.fileName, true);
        }, 120);
      }
      setDriveStatus(`Dimuat dari Google Drive: ${fileMeta.fileName}`);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Gagal memuat file dari Google Drive.',
      );
      setDriveStatus('');
    } finally {
      setDriveBusy(false);
    }
  };

  const handleConfirmDeleteDriveFile = async (fileMeta: DriveCadFile) => {
    setDriveBusy(true);
    setLoadError('');
    try {
      const token = await ensureDriveToken();
      if (token) {
        try {
          await deleteCadFileFromDrive(token, fileMeta.fileId);
        } catch (err) {
          // Allow removing broken link from project even if already trashed in Drive
          if (!(err instanceof DriveApiError && err.status === 404)) {
            throw err;
          }
        }
      }
      await onSaveCadFiles(cadFiles.filter((f) => f.fileId !== fileMeta.fileId));
      setConfirmDeleteFileId(null);
      setDriveStatus(`File "${fileMeta.fileName}" dihapus dari Google Drive & proyek.`);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Gagal menghapus file dari Google Drive.',
      );
    } finally {
      setDriveBusy(false);
    }
  };

  const handle2DClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!pinDraftMode) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.round(((e.clientX - rect.left) / rect.width) * 1000) / 10;
    const y = Math.round(((e.clientY - rect.top) / rect.height) * 1000) / 10;
    setPendingPinCoords({ x, y, z: 0 });
  };

  const handleCreatePin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pinForm.label.trim() || !pinForm.note.trim()) return;
    const coords = pendingPinCoords || { x: 50, y: 50, z: 0 };
    await onAddPin({
      viewMode,
      label: pinForm.label.trim(),
      category: pinForm.category,
      severity: pinForm.severity,
      note: pinForm.note.trim(),
      posX: coords.x,
      posY: coords.y,
      posZ: coords.z,
      resolved: false,
    });
    setPinForm({ label: '', category: 'DFM', severity: 'Warning', note: '' });
    setPendingPinCoords(null);
    setPinDraftMode(false);
  };

  const pins2D = pins.filter((p) => p.viewMode === '2d');

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="bg-white border border-sky-200/80 rounded-2xl p-4 shadow-sm flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center gap-1 p-1 bg-sky-50 border border-sky-100 rounded-xl">
            <button
              type="button"
              onClick={() => setViewMode('3d')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                viewMode === '3d'
                  ? 'bg-gradient-to-r from-[#0284C7] to-[#2563EB] text-white shadow-sm'
                  : 'text-sky-900 hover:bg-white/80'
              }`}
            >
              <Box className="w-3.5 h-3.5" />
              3D Viewer (.STL / .OBJ / .GLB)
            </button>
            <button
              type="button"
              onClick={() => setViewMode('2d')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                viewMode === '2d'
                  ? 'bg-gradient-to-r from-[#0284C7] to-[#2563EB] text-white shadow-sm'
                  : 'text-sky-900 hover:bg-white/80'
              }`}
            >
              <ImageIcon className="w-3.5 h-3.5" />
              2D Drawing &amp; Anotasi
            </button>
          </div>

          <span className="text-xs text-slate-600">
            File 3D/2D tersimpan di folder <strong>Google Drive</strong> proyek agar seluruh tim melihat model yang sama.
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleOpenCostAnalyzer}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-gradient-to-r from-[#059669] via-[#0D9488] to-[#0284C7] rounded-xl hover:opacity-95 whitespace-nowrap shadow-sm"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Analisa Harga AI
          </button>
          <button
            type="button"
            onClick={handlePrintClick}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-sky-800 bg-sky-50 border border-sky-200 rounded-xl hover:bg-sky-100 whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            Cetak PDF
          </button>
          {viewMode === '3d' ? (
            <>
              <input
                ref={cadInputRef}
                type="file"
                accept=".stl,.obj,.glb,.gltf"
                onChange={handleUpload3D}
                className="hidden"
              />
              <button
                type="button"
                disabled={driveBusy}
                onClick={() => cadInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#0284C7] to-[#4F46E5] rounded-xl hover:opacity-95 whitespace-nowrap shadow-sm disabled:opacity-60"
              >
                {driveBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                Upload 3D ke Drive
              </button>
            </>
          ) : (
            <>
              <input
                ref={draftInputRef}
                type="file"
                accept="image/*"
                onChange={handleUpload2D}
                className="hidden"
              />
              {draftImage !== DEFAULT_2D_DRAFT && (
                <button
                  type="button"
                  onClick={() => {
                    setDraftImage(DEFAULT_2D_DRAFT);
                    setDraftFileName('Sample_2D_Engineering_Drawing.jpg');
                  }}
                  className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-slate-600 bg-slate-50 border border-slate-200 rounded-xl hover:bg-slate-100 whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset Gambar
                </button>
              )}
              <button
                type="button"
                onClick={() => setPinDraftMode((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl border whitespace-nowrap transition-colors ${
                  pinDraftMode
                    ? 'bg-rose-600 text-white border-rose-600'
                    : 'bg-sky-50 text-sky-900 border-sky-200 hover:bg-sky-100'
                }`}
              >
                <MapPin className="w-3.5 h-3.5" />
                {pinDraftMode ? 'Klik Area Gambar...' : 'Tambah Pin Revisi'}
              </button>
              <button
                type="button"
                disabled={driveBusy}
                onClick={() => draftInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#0284C7] to-[#4F46E5] rounded-xl hover:opacity-95 whitespace-nowrap shadow-sm disabled:opacity-60"
              >
                {driveBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                Upload 2D ke Drive
              </button>
            </>
          )}
        </div>
      </div>

      {/* Google Drive Shared Files Panel */}
      <div className="bg-white border border-sky-200/80 rounded-2xl p-4 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Cloud className="w-4 h-4 text-sky-600" />
            <h3 className="text-xs font-bold text-[#0F172A]">
              Penyimpanan Google Drive Tim ({cadFiles.length}/10 file)
            </h3>
          </div>
          {!driveConnected && (
            <button
              type="button"
              disabled={driveBusy}
              onClick={async () => {
                setDriveBusy(true);
                try {
                  await onConnectDrive();
                  setDriveStatus('Google Drive terhubung. Siap mengunggah & memuat file CAD.');
                } catch (err) {
                  setLoadError(
                    err instanceof Error ? err.message : 'Gagal menghubungkan Google Drive.',
                  );
                } finally {
                  setDriveBusy(false);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-sky-800 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100 whitespace-nowrap"
            >
              <Cloud className="w-3.5 h-3.5" />
              Hubungkan Google Drive
            </button>
          )}
        </div>

        {driveStatus && (
          <div className="px-3 py-2 text-xs text-sky-800 bg-sky-50 border border-sky-200 rounded-lg">
            {driveStatus}
          </div>
        )}

        {cadFiles.length === 0 ? (
          <p className="text-xs text-slate-500">
            Belum ada file 3D/2D tersimpan di Google Drive untuk proyek ini. Unggah model `.STL`/`.OBJ`/`.GLB` atau gambar 2D di atas agar seluruh tim meninjau file yang sama.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {cadFiles.map((f) => (
              <div
                key={f.fileId}
                className="flex items-center justify-between gap-3 px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-1.5 py-0.5 text-[10px] font-mono font-bold rounded text-white uppercase ${
                        f.viewMode === '3d' ? 'bg-indigo-600' : 'bg-sky-600'
                      }`}
                    >
                      {f.viewMode}
                    </span>
                    <span className="font-semibold text-[#0F172A] truncate">
                      {f.fileName}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5 font-mono">
                    {Math.max(1, Math.round((f.sizeBytes || 0) / 1024))} KB · {f.uploadedBy}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {confirmDeleteFileId === f.fileId ? (
                    <>
                      <button
                        type="button"
                        disabled={driveBusy}
                        onClick={() => handleConfirmDeleteDriveFile(f)}
                        className="px-2 py-1 text-[11px] font-semibold text-white bg-rose-600 rounded-lg"
                      >
                        Hapus Permanen
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteFileId(null)}
                        className="px-1.5 py-1 text-[11px] text-slate-500"
                      >
                        Batal
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={driveBusy}
                        onClick={() => handleLoadFromDrive(f)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-sky-800 bg-white border border-sky-200 rounded-lg hover:bg-sky-50"
                        title="Muat ke viewer"
                      >
                        <CloudDownload className="w-3 h-3" />
                        Muat
                      </button>
                      <a
                        href={f.webViewLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-1.5 text-slate-500 hover:text-sky-700 hover:bg-white rounded-lg"
                        title="Buka di Google Drive"
                        aria-label={`Buka ${f.fileName} di Google Drive`}
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                      <button
                        type="button"
                        disabled={driveBusy}
                        onClick={() => setConfirmDeleteFileId(f.fileId)}
                        className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg"
                        title="Hapus dari Google Drive"
                        aria-label={`Hapus ${f.fileName} dari Google Drive`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {loadError && (
        <div className="p-3 text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg">
          {loadError}
        </div>
      )}

      {/* Main CAD Viewport + Real-Time Pin Review Panel */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
        <div className="xl:col-span-2 bg-white border border-[#DDE4EE] rounded-xl overflow-hidden">
          {viewMode === '3d' ? (
            <div className="relative">
              <div
                ref={canvasMountRef}
                className="w-full h-[460px] bg-[#F1F5FA]"
              />
              {/* Compact top-left spec readout */}
              <div className="pointer-events-none absolute top-3 left-3 bg-white/95 border border-[#DDE4EE] rounded-lg px-3 py-1.5 shadow-xs">
                <div className="text-[11px] font-mono font-semibold text-[#0F1B2D] truncate max-w-[300px]">
                  {modelName}
                </div>
                <div className="text-[11px] font-mono tabular-nums text-[#64748B]">
                  Bounding box: {modelDims}
                </div>
                {rawMetrics && (
                  <div className="text-[10px] font-mono tabular-nums text-emerald-700 mt-0.5">
                    Vol: {rawMetrics.volumeCm3.toLocaleString('id-ID')} cm³ · ~{rawMetrics.estimatedMassKg} kg · {rawMetrics.triangleCount.toLocaleString('id-ID')} tri
                  </div>
                )}
              </div>

              {/* Clean bottom control dock */}
              <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1 p-1 bg-white/95 border border-[#DDE4EE] rounded-lg shadow-sm">
                <button
                  type="button"
                  onClick={() => setCameraPreset('iso')}
                  className="px-2.5 py-1.5 text-xs font-medium text-[#334155] hover:bg-[#F1F5F9] rounded-md whitespace-nowrap"
                >
                  Iso
                </button>
                <button
                  type="button"
                  onClick={() => setCameraPreset('front')}
                  className="px-2.5 py-1.5 text-xs font-medium text-[#334155] hover:bg-[#F1F5F9] rounded-md whitespace-nowrap"
                >
                  Front
                </button>
                <button
                  type="button"
                  onClick={() => setCameraPreset('top')}
                  className="px-2.5 py-1.5 text-xs font-medium text-[#334155] hover:bg-[#F1F5F9] rounded-md whitespace-nowrap"
                >
                  Top
                </button>
                <button
                  type="button"
                  onClick={() => setCameraPreset('side')}
                  className="px-2.5 py-1.5 text-xs font-medium text-[#334155] hover:bg-[#F1F5F9] rounded-md whitespace-nowrap"
                >
                  Side
                </button>
                <div className="w-px h-4 bg-[#DDE4EE] mx-1" />
                <button
                  type="button"
                  onClick={() => setWireframe((w) => !w)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap transition-colors ${
                    wireframe
                      ? 'bg-[#1D4ED8] text-white'
                      : 'text-[#334155] hover:bg-[#F1F5F9]'
                  }`}
                >
                  <Grid2x2 className="w-3.5 h-3.5" />
                  Wireframe
                </button>
                <button
                  type="button"
                  onClick={() => setCameraPreset('iso')}
                  className="p-1.5 text-[#64748B] hover:text-[#0F1B2D] rounded-md hover:bg-[#F1F5F9]"
                  aria-label="Reset kamera"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ) : (
            <div
              onClick={handle2DClick}
              className={`relative bg-[#F8FAFC] overflow-hidden select-none ${
                pinDraftMode ? 'cursor-crosshair' : 'cursor-default'
              }`}
            >
              <img
                src={draftImage}
                alt="2D CAD engineering drawing preview"
                referrerPolicy="no-referrer"
                className="w-full h-[460px] object-contain bg-white"
              />
              {pins2D.map((pin, idx) => (
                <div
                  key={pin.id}
                  style={{ left: `${pin.posX}%`, top: `${pin.posY}%` }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none"
                >
                  <div
                    className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-mono font-semibold text-white border-2 border-white shadow ${
                      pin.resolved
                        ? 'bg-[#15803D]'
                        : pin.severity === 'Red Flag'
                          ? 'bg-[#B91C1C]'
                          : 'bg-[#1D4ED8]'
                    }`}
                  >
                    {idx + 1}
                  </div>
                </div>
              ))}
              {pendingPinCoords && (
                <div
                  style={{
                    left: `${pendingPinCoords.x}%`,
                    top: `${pendingPinCoords.y}%`,
                  }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-[#B45309] border-2 border-white shadow pointer-events-none"
                />
              )}
            </div>
          )}
          <div className="px-5 py-3 border-t border-[#EEF2F7] text-xs text-[#64748B] flex flex-wrap items-center justify-between gap-2">
            <span>
              Format native SolidWorks (.SLDPRT), Inventor (.IPT), NX (.PRT) perlu diekspor ke{' '}
              <span className="font-mono text-[#334155]">.STL / .OBJ / .GLB</span> atau screenshot 2D.
            </span>
          </div>
        </div>

        {/* Annotation Pins List & Add Form */}
        <aside className="bg-white border border-sky-200/80 rounded-2xl overflow-hidden flex flex-col shadow-sm">
          <div className="px-5 py-3.5 bg-gradient-to-r from-[#0284C7] via-[#0EA5E9] to-[#4F46E5] text-white flex items-center justify-between">
            <h3 className="text-sm font-bold">
              Catatan Review CAD ({pins.length})
            </h3>
            <span className="text-xs font-mono tabular-nums text-sky-100">
              {pins.filter((p) => !p.resolved).length} terbuka
            </span>
          </div>

          {/* Add Pin Form */}
          <form onSubmit={handleCreatePin} className="p-4 border-b border-sky-100 space-y-3 bg-sky-50/40">
            <input
              type="text"
              required
              value={pinForm.label}
              onChange={(e) => setPinForm({ ...pinForm, label: e.target.value })}
              placeholder="Area / fitur (mis. Pin Locating Ø12 H7)"
              className="w-full px-3 py-1.5 text-xs bg-white border border-sky-200 rounded-lg focus:outline-none focus:border-sky-500"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={pinForm.category}
                onChange={(e) =>
                  setPinForm({ ...pinForm, category: e.target.value as CadPin['category'] })
                }
                className="px-2.5 py-1.5 text-xs bg-white border border-sky-200 rounded-lg"
              >
                <option value="DFM">DFM</option>
                <option value="DFA">DFA</option>
                <option value="DFMA">DFMA</option>
                <option value="GD&T">GD&amp;T</option>
                <option value="Safety">Safety</option>
              </select>
              <select
                value={pinForm.severity}
                onChange={(e) =>
                  setPinForm({ ...pinForm, severity: e.target.value as CadPin['severity'] })
                }
                className="px-2.5 py-1.5 text-xs bg-white border border-sky-200 rounded-lg"
              >
                <option value="Red Flag">Red Flag</option>
                <option value="Warning">Warning</option>
                <option value="Info">Info</option>
              </select>
            </div>
            <textarea
              required
              rows={2}
              value={pinForm.note}
              onChange={(e) => setPinForm({ ...pinForm, note: e.target.value })}
              placeholder="Instruksi revisi teknis untuk tim CAD..."
              className="w-full px-3 py-1.5 text-xs bg-white border border-sky-200 rounded-lg focus:outline-none focus:border-sky-500"
            />
            <button
              type="submit"
              className="w-full py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#0284C7] to-[#4F46E5] rounded-lg hover:opacity-95 whitespace-nowrap"
            >
              {pendingPinCoords
                ? `Simpan Pin (${pendingPinCoords.x}%, ${pendingPinCoords.y}%)`
                : 'Simpan Catatan Review'}
            </button>
          </form>

          {/* Pin Items */}
          <div className="divide-y divide-slate-100 max-h-[380px] overflow-y-auto">
            {pins.map((pin, idx) => {
              const isEditing = editingPinId === pin.id;
              return (
                <div key={pin.id} className="px-4 py-3 hover:bg-sky-50/30">
                  {isEditing ? (
                    <div className="space-y-2 text-xs">
                      <input
                        value={editPinForm.label}
                        onChange={(e) => setEditPinForm({ ...editPinForm, label: e.target.value })}
                        className="w-full px-2.5 py-1.5 border border-sky-300 rounded-lg"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <select
                          value={editPinForm.category}
                          onChange={(e) =>
                            setEditPinForm({
                              ...editPinForm,
                              category: e.target.value as CadPin['category'],
                            })
                          }
                          className="px-2 py-1 bg-white border border-sky-300 rounded-lg"
                        >
                          <option value="DFM">DFM</option>
                          <option value="DFA">DFA</option>
                          <option value="DFMA">DFMA</option>
                          <option value="GD&T">GD&amp;T</option>
                          <option value="Safety">Safety</option>
                        </select>
                        <select
                          value={editPinForm.severity}
                          onChange={(e) =>
                            setEditPinForm({
                              ...editPinForm,
                              severity: e.target.value as CadPin['severity'],
                            })
                          }
                          className="px-2 py-1 bg-white border border-sky-300 rounded-lg"
                        >
                          <option value="Red Flag">Red Flag</option>
                          <option value="Warning">Warning</option>
                          <option value="Info">Info</option>
                        </select>
                      </div>
                      <textarea
                        rows={2}
                        value={editPinForm.note}
                        onChange={(e) => setEditPinForm({ ...editPinForm, note: e.target.value })}
                        className="w-full px-2.5 py-1.5 border border-sky-300 rounded-lg"
                      />
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditingPinId(null)}
                          className="p-1 text-slate-500"
                          aria-label="Batal"
                        >
                          <X className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            if (!editPinForm.label.trim() || !editPinForm.note.trim()) return;
                            await onUpdatePin(pin.id, {
                              label: editPinForm.label.trim(),
                              category: editPinForm.category,
                              severity: editPinForm.severity,
                              note: editPinForm.note.trim(),
                            });
                            setEditingPinId(null);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-white bg-emerald-600 rounded-lg font-semibold"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Simpan
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onTogglePinResolved(pin.id, !pin.resolved)}
                        className="flex items-start gap-2 text-left min-w-0 flex-1"
                      >
                        {pin.resolved ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                        ) : (
                          <Circle className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
                        )}
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#0F172A] truncate">
                            {pin.viewMode === '2d' ? `#${idx + 1} · ` : ''}
                            {pin.label}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            <span className="font-mono text-indigo-700 font-semibold">{pin.category}</span>
                            <span> · </span>
                            <span
                              className={
                                pin.severity === 'Red Flag'
                                  ? 'text-rose-600 font-semibold'
                                  : pin.severity === 'Warning'
                                    ? 'text-amber-600 font-medium'
                                    : 'text-slate-600'
                              }
                            >
                              {pin.severity}
                            </span>
                            <span> · </span>
                            <span>{pin.authorName}</span>
                          </div>
                          <p className="text-xs text-slate-700 mt-1 leading-relaxed">
                            {pin.note}
                          </p>
                        </div>
                      </button>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingPinId(pin.id);
                            setEditPinForm({
                              label: pin.label,
                              category: pin.category,
                              severity: pin.severity,
                              note: pin.note,
                            });
                          }}
                          className="p-1 text-indigo-500 hover:bg-indigo-50 rounded"
                          aria-label="Edit pin"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        {canDeletePin(pin) && (
                          <button
                            type="button"
                            onClick={() => onDeletePin(pin.id)}
                            className="p-1 text-rose-500 hover:bg-rose-50 rounded"
                            aria-label="Hapus pin"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
            {pins.length === 0 && (
              <div className="py-8 px-4 text-center text-xs text-slate-500">
                Belum ada catatan review CAD. Gunakan form di atas atau klik area gambar 2D untuk memberi pin revisi.
              </div>
            )}
          </div>
        </aside>
      </div>

      <CadCostAnalyzerModal
        open={costModalOpen}
        onClose={() => setCostModalOpen(false)}
        projectCode={projectCode}
        projectType={projectType}
        viewMode={viewMode}
        fileName={viewMode === '3d' ? modelName : draftFileName}
        previewImageUrl={analysisSnapshotUrl}
        previewImageMime={viewMode === '3d' ? 'image/jpeg' : 'image/jpeg'}
        rawMetrics={rawMetrics}
        onRecompute3DMetrics={recompute3DMetrics}
        rates={rates}
        costAddons={costAddons}
        onApplyEstimate={onApplyCadCostEstimate}
      />
    </div>
  );
}
