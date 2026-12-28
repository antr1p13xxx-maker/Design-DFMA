import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  User,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import aiStudioConfig from '../../firebase-applet-config.json';

// ============================================================
// KONFIGURASI FIREBASE (EDIT MANUAL ATAU VIA ENV VARS VERCEL)
// Prioritas:
// 1. Environment Variable VITE_FIREBASE_* (jika diisi)
// 2. Preview AI Studio (ais-dev / ais-pre *.run.app) -> firebase-applet-config.json
//    (supaya login Google langsung berjalan di preview tanpa error unauthorized-domain)
// 3. Vercel / produksi / lokal -> nilai manual proyek `design-dfma` di bawah.
// ============================================================
const env = import.meta.env;

const isAiStudioPreview =
  typeof window !== 'undefined' &&
  /^ais-(dev|pre)-/.test(window.location.hostname) &&
  window.location.hostname.endsWith('.run.app');

const useAiStudioPreviewConfig = !env.VITE_FIREBASE_PROJECT_ID && isAiStudioPreview;

const productionFirebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY || 'AIzaSyCMpe3yfUy-e9dsUb-6GHshXUJGOnqONlQ',
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || 'design-dfma.firebaseapp.com',
  projectId: env.VITE_FIREBASE_PROJECT_ID || 'design-dfma',
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || 'design-dfma.firebasestorage.app',
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID || '75097336405',
  appId: env.VITE_FIREBASE_APP_ID || '1:75097336405:web:751e2385d2dfc4b79a02dc',
  ...(env.VITE_FIREBASE_MEASUREMENT_ID
    ? { measurementId: env.VITE_FIREBASE_MEASUREMENT_ID }
    : {}),
};

export const firebaseConfig = useAiStudioPreviewConfig
  ? {
      apiKey: aiStudioConfig.apiKey,
      authDomain: aiStudioConfig.authDomain,
      projectId: aiStudioConfig.projectId,
      storageBucket: aiStudioConfig.storageBucket,
      messagingSenderId: aiStudioConfig.messagingSenderId,
      appId: aiStudioConfig.appId,
      ...(aiStudioConfig.measurementId
        ? { measurementId: aiStudioConfig.measurementId }
        : {}),
    }
  : productionFirebaseConfig;

// ID Database Firestore:
// - Di preview AI Studio: 'ai-studio-42d07299-333b-4e58-9a81-442dd00ff4e8'
// - Di Vercel / proyek design-dfma: '(default)'
// - Atau override lewat VITE_FIRESTORE_DATABASE_ID di Vercel
export const FIRESTORE_DATABASE_ID: string =
  env.VITE_FIRESTORE_DATABASE_ID ||
  (useAiStudioPreviewConfig
    ? 'ai-studio-42d07299-333b-4e58-9a81-442dd00ff4e8'
    : '(default)');

// Scope Google Drive (set VITE_ENABLE_GOOGLE_DRIVE=false di Vercel jika belum mengaktifkan Drive API)
export const GOOGLE_DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
export const ENABLE_GOOGLE_DRIVE: boolean = env.VITE_ENABLE_GOOGLE_DRIVE !== 'false';
// ============================================================

const app = initializeApp(firebaseConfig);
export const db =
  FIRESTORE_DATABASE_ID && FIRESTORE_DATABASE_ID !== '(default)'
    ? getFirestore(app, FIRESTORE_DATABASE_ID)
    : getFirestore(app);
export const auth = getAuth(app);

export const basicGoogleProvider = new GoogleAuthProvider();
basicGoogleProvider.setCustomParameters({ prompt: 'select_account' });

export const googleProvider = new GoogleAuthProvider();
if (ENABLE_GOOGLE_DRIVE) {
  googleProvider.addScope(GOOGLE_DRIVE_SCOPE);
}
googleProvider.setCustomParameters({ prompt: 'select_account' });

// In-memory only cache for Google Drive access token (never localStorage/sessionStorage)
let cachedDriveAccessToken: string | null = null;

onAuthStateChanged(auth, (u) => {
  if (!u) {
    cachedDriveAccessToken = null;
  }
});

export function setDriveAccessToken(token: string | null): void {
  cachedDriveAccessToken = token;
}

export function getDriveAccessToken(): string | null {
  return cachedDriveAccessToken;
}

export function formatAuthError(err: unknown): string {
  const code =
    err && typeof err === 'object' && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  const msg =
    err instanceof Error ? err.message : typeof err === 'string' ? err : '';

  switch (code) {
    case 'auth/unauthorized-domain': {
      const host = typeof window !== 'undefined' ? window.location.hostname : 'domain ini';
      return `Domain "${host}" belum terdaftar. Tambahkan di Firebase Console → Authentication → Settings → Authorized domains.`;
    }
    case 'auth/popup-blocked':
      return 'Jendela popup login diblokir browser. Izinkan popup untuk situs ini lalu klik Masuk lagi.';
    case 'auth/popup-closed-by-user':
      return 'Jendela login Google ditutup sebelum selesai. Silakan coba lagi.';
    case 'auth/cancelled-popup-request':
      return 'Permintaan popup sebelumnya dibatalkan. Silakan klik Masuk sekali lagi.';
    case 'auth/operation-not-allowed':
      return 'Login Google belum diaktifkan di Firebase Console → Authentication → Sign-in method.';
    case 'auth/configuration-not-found':
      return 'Firebase Authentication belum diaktifkan di proyek ini. Buka Firebase Console → Authentication → Get Started.';
    case 'auth/invalid-api-key':
    case 'auth/api-key-not-valid.-please-pass-a-valid-api-key.':
      return 'API key Firebase tidak valid. Periksa firebaseConfig di src/lib/firebase.ts.';
    case 'auth/network-request-failed':
      return 'Koneksi ke Google gagal. Periksa jaringan internet Anda lalu coba lagi.';
    case 'auth/user-disabled':
      return 'Akun Google ini dinonaktifkan pada Firebase Authentication.';
    case 'auth/web-storage-unsupported':
      return 'Browser memblokir penyimpanan sesi / cookie pihak ketiga. Gunakan mode normal (bukan Incognito ketat).';
    default:
      if (code) return `Login Google gagal (${code}): ${msg}`;
      return msg || 'Login Google gagal. Silakan coba lagi.';
  }
}

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, basicGoogleProvider);
  return result.user;
}

export async function connectGoogleDrive(): Promise<{ user: User; accessToken: string }> {
  const result = await signInWithPopup(auth, googleProvider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (!credential?.accessToken) {
    throw new Error('Token akses Google Drive tidak diterima. Centang izin akses Google Drive lalu coba lagi.');
  }
  cachedDriveAccessToken = credential.accessToken;
  return { user: result.user, accessToken: credential.accessToken };
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testFirestoreConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Periksa konfigurasi Firebase — client sedang offline.');
      return false;
    }
    return true;
  }
}

export function makeSafeId(prefix: string): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16) || 'id';
  const rand = Math.random().toString(36).slice(2, 10);
  return `${cleanPrefix}_${Date.now().toString(36)}_${rand}`;
}

export function clampStr(value: string, maxLen: number): string {
  return (value ?? '').toString().trim().slice(0, maxLen);
}
