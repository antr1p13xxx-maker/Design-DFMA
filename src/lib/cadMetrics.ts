import * as THREE from 'three';
import { CadGeometryMetrics } from '../types/engineering';

export interface MaterialOption {
  value: string;
  label: string;
  densityKgPerCm3: number;
}

export const MATERIAL_OPTIONS: MaterialOption[] = [
  { value: 'Otomatis / Belum Pasti', label: 'Otomatis / Belum Pasti (ref. Baja)', densityKgPerCm3: 0.00785 },
  { value: 'SS400 (Mild Steel)', label: 'SS400 (Mild Steel · 7.85 g/cm³)', densityKgPerCm3: 0.00785 },
  { value: 'S45C (Medium Carbon)', label: 'S45C (Carbon Steel · 7.85 g/cm³)', densityKgPerCm3: 0.00785 },
  { value: 'AL6061-T6 (Aluminium)', label: 'AL6061-T6 (Aluminium · 2.70 g/cm³)', densityKgPerCm3: 0.0027 },
  { value: 'SUS304 (Stainless)', label: 'SUS304 (Stainless · 7.93 g/cm³)', densityKgPerCm3: 0.00793 },
  { value: 'SKD11 (Tool Steel)', label: 'SKD11 (Tool Steel · 7.75 g/cm³)', densityKgPerCm3: 0.00775 },
  { value: 'SCM440 (Alloy Steel)', label: 'SCM440 (Alloy Steel · 7.85 g/cm³)', densityKgPerCm3: 0.00785 },
  { value: 'Kuningan / Bronze', label: 'Kuningan / Bronze (8.50 g/cm³)', densityKgPerCm3: 0.0085 },
  { value: 'Nylon / POM / Akrilik', label: 'Engineering Plastic (POM/Nylon · 1.41 g/cm³)', densityKgPerCm3: 0.00141 },
];

export function getMaterialDensity(materialValue: string): number {
  const found = MATERIAL_OPTIONS.find((m) => m.value === materialValue);
  return found ? found.densityKgPerCm3 : 0.00785;
}

/**
 * Extracts raw bounding box, surface area, signed volume, mesh & triangle count
 * BEFORE preview scaling is applied to a loaded Three.js object.
 */
export function extractRawGeometryMetrics(
  root: THREE.Object3D,
  options?: {
    unitMode?: 'auto' | 'mm' | 'm';
    materialValue?: string;
    isBuiltInPreview?: boolean;
  },
): CadGeometryMetrics {
  const unitMode = options?.unitMode || 'auto';
  const materialValue = options?.materialValue || 'Otomatis / Belum Pasti';

  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  box.getSize(size);

  let triangleCount = 0;
  let meshCount = 0;
  let rawArea = 0;
  let rawSignedVol = 0;

  const v0 = new THREE.Vector3();
  const v1 = new THREE.Vector3();
  const v2 = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const cross = new THREE.Vector3();

  root.traverse((child) => {
    if (!(child as THREE.Mesh).isMesh) return;
    const mesh = child as THREE.Mesh;
    const geo = mesh.geometry as THREE.BufferGeometry | undefined;
    if (!geo) return;
    const pos = geo.getAttribute('position');
    if (!pos || pos.count < 3) return;

    meshCount += 1;
    const index = geo.getIndex();
    const triCount = index ? Math.floor(index.count / 3) : Math.floor(pos.count / 3);
    triangleCount += triCount;

    const sampleStep = triCount > 250_000 ? Math.ceil(triCount / 250_000) : 1;
    const matrix = mesh.matrixWorld;
    for (let i = 0; i < triCount; i += sampleStep) {
      const a = index ? index.getX(i * 3) : i * 3;
      const b = index ? index.getX(i * 3 + 1) : i * 3 + 1;
      const c = index ? index.getX(i * 3 + 2) : i * 3 + 2;

      v0.fromBufferAttribute(pos, a).applyMatrix4(matrix);
      v1.fromBufferAttribute(pos, b).applyMatrix4(matrix);
      v2.fromBufferAttribute(pos, c).applyMatrix4(matrix);

      e1.subVectors(v1, v0);
      e2.subVectors(v2, v0);
      cross.crossVectors(e1, e2);
      const triArea = 0.5 * cross.length() * sampleStep;
      if (Number.isFinite(triArea)) rawArea += triArea;

      // Signed volume of tetrahedron formed with origin
      cross.crossVectors(v1, v2);
      const tetVol = (v0.dot(cross) / 6.0) * sampleStep;
      if (Number.isFinite(tetVol)) rawSignedVol += tetVol;
    }
  });

  // Built-in preview fixture is modeled in meters (1 unit ≈ 1000 mm)
  const maxDim = Math.max(size.x, size.y, size.z, 0.001);
  let toMm = 1;
  let rawUnitLabel: 'mm' | 'm' | 'unit' = 'mm';
  let unitAssumedMm = true;

  if (options?.isBuiltInPreview) {
    toMm = 1000;
    rawUnitLabel = 'mm';
    unitAssumedMm = true;
  } else if (unitMode === 'm') {
    toMm = 1000;
    rawUnitLabel = 'mm';
    unitAssumedMm = false;
  } else if (unitMode === 'mm') {
    toMm = 1;
    rawUnitLabel = 'mm';
    unitAssumedMm = true;
  } else {
    // Auto heuristic: CAD exported from SolidWorks/Inventor/NX in STL is typically mm,
    // while GLB/GLTF is often meters (maxDim < 8).
    if (maxDim < 8) {
      toMm = 1000;
      rawUnitLabel = 'mm';
      unitAssumedMm = false;
    } else {
      toMm = 1;
      rawUnitLabel = 'mm';
      unitAssumedMm = true;
    }
  }

  const bboxX = Math.round(size.x * toMm * 10) / 10;
  const bboxY = Math.round(size.y * toMm * 10) / 10;
  const bboxZ = Math.round(size.z * toMm * 10) / 10;

  // 1 cm = 10 mm => 1 cm² = 100 mm² ; 1 cm³ = 1000 mm³
  const mm2ToCm2 = (toMm * toMm) / 100;
  const mm3ToCm3 = (toMm * toMm * toMm) / 1000;

  const surfaceAreaCm2 = Math.max(0, Math.round(rawArea * mm2ToCm2 * 10) / 10);
  const absVolCm3 = Math.abs(rawSignedVol) * mm3ToCm3;
  const bboxVolumeCm3 = Math.max(0, Math.round(((bboxX * bboxY * bboxZ) / 1000) * 10) / 10);

  // Sanity check: signed volume is reliable only if > 1% and <= 110% of bounding box
  const isClosedEstimate =
    absVolCm3 > 0.05 && bboxVolumeCm3 > 0 && absVolCm3 <= bboxVolumeCm3 * 1.1;
  const volumeCm3 = isClosedEstimate
    ? Math.round(absVolCm3 * 10) / 10
    : Math.round(bboxVolumeCm3 * 0.45 * 10) / 10;

  const density = getMaterialDensity(materialValue);
  const estimatedMassKg = Math.round(volumeCm3 * density * 100) / 100;

  return {
    bboxX,
    bboxY,
    bboxZ,
    rawUnitLabel,
    unitAssumedMm,
    volumeCm3,
    bboxVolumeCm3,
    surfaceAreaCm2,
    triangleCount,
    meshCount,
    isClosedEstimate,
    selectedMaterial: materialValue,
    estimatedMassKg,
  };
}

export function recalcMetricsMass(
  metrics: CadGeometryMetrics,
  materialValue: string,
): CadGeometryMetrics {
  const density = getMaterialDensity(materialValue);
  return {
    ...metrics,
    selectedMaterial: materialValue,
    estimatedMassKg: Math.round(metrics.volumeCm3 * density * 100) / 100,
  };
}

/**
 * Converts an image URL (blob:, data:, or same-origin asset) into a resized JPEG base64 string
 * well under the Express 6MB payload limit.
 */
export function captureImageAsBase64(
  url: string,
  maxDim = 1400,
  quality = 0.84,
): Promise<{ base64: string; mimeType: 'image/jpeg' }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    try {
      if (/^https?:\/\//i.test(url)) {
        const parsed = new URL(url);
        if (parsed.origin !== window.location.origin) {
          img.crossOrigin = 'anonymous';
        }
      }
    } catch {
      // ignore URL parsing errors for blob:/data:/relative paths
    }
    img.onload = () => {
      try {
        const w = img.naturalWidth || img.width || 1;
        const h = img.naturalHeight || img.height || 1;
        const scale = Math.min(1, maxDim / Math.max(w, h));
        const targetW = Math.max(1, Math.round(w * scale));
        const targetH = Math.max(1, Math.round(h * scale));

        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context tidak tersedia.'));
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        const base64 = dataUrl.split(',')[1] || '';
        resolve({ base64, mimeType: 'image/jpeg' });
      } catch (err) {
        reject(err instanceof Error ? err : new Error('Gagal mengonversi gambar.'));
      }
    };
    img.onerror = () => reject(new Error('Gagal memuat gambar untuk dianalisa.'));
    img.src = url;
  });
}
