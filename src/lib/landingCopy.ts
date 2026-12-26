export interface LandingCopy {
  brandTitle: string;
  navItem1: string;
  navItem2: string;
  navItem3: string;
  navItem4: string;
  headerCta: string;
  heroKicker: string;
  heroTitle: string;
  heroDescription: string;
  heroCta: string;
  feature1Title: string;
  feature1Desc: string;
  feature2Title: string;
  feature2Desc: string;
  feature3Title: string;
  feature3Desc: string;
  welcomeKicker: string;
  welcomeTitle: string;
  welcomeDescription: string;
  welcomePrimaryBtn: string;
  welcomeSampleBtn: string;
}

export const DEFAULT_LANDING_COPY: LandingCopy = {
  brandTitle: 'Design DFMA Studio',
  navItem1: 'Data Brief',
  navItem2: 'DFM · DFA · DFMA',
  navItem3: 'Cost Engine',
  navItem4: 'CAD Review',
  headerCta: 'Masuk dengan Google',
  heroKicker: 'PT Kurnia Mustika Indah Lestari',
  heroTitle: 'Ubah catatan data menjadi panduan engineering siap workshop.',
  heroDescription:
    'Workspace terpadu untuk merangkai Constraint Lock, deteksi [ASSUMPTION], matriks DFM/DFA/DFMA, delegasi 4M & PIC, analisis biaya manufaktur, hingga review CAD 3D/2D bersama tim secara real-time.',
  heroCta: 'Mulai dengan Akun Google',
  feature1Title: 'DFMA + 4M',
  feature1Desc: 'Terstruktur JSON',
  feature2Title: 'Real-Time',
  feature2Desc: 'PIC & Backup PIC',
  feature3Title: '3D & 2D',
  feature3Desc: 'STL / OBJ / GLB',
  welcomeKicker: 'PT KMIL · Engineering Briefing System',
  welcomeTitle: 'Mulai proyek engineering pertama Anda',
  welcomeDescription:
    'Masukkan catatan mentah hasil data untuk menghasilkan panduan DFM, DFA, DFMA, pemetaan risiko 4M, estimasi biaya otomatis, dan daftar sub-assembly siap delegasi.',
  welcomePrimaryBtn: 'Buat Brief dari Data',
  welcomeSampleBtn: 'Muat Contoh SPM Press Bushing',
};

const STORAGE_KEY = 'design_dfma_studio_copy_v3';

export function loadLandingCopy(): LandingCopy {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_LANDING_COPY;
    const parsed = JSON.parse(raw) as Partial<Record<keyof LandingCopy, unknown>>;
    const next: LandingCopy = { ...DEFAULT_LANDING_COPY };
    (Object.keys(DEFAULT_LANDING_COPY) as (keyof LandingCopy)[]).forEach((key) => {
      if (typeof parsed[key] === 'string' && parsed[key]!.trim().length > 0) {
        next[key] = parsed[key]!.slice(0, 500);
      }
    });
    return next;
  } catch {
    return DEFAULT_LANDING_COPY;
  }
}

export function saveLandingCopy(copy: LandingCopy): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(copy));
  } catch {
    // ignore storage quota / privacy mode errors
  }
}

export function resetLandingCopy(): LandingCopy {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
  return { ...DEFAULT_LANDING_COPY };
}
