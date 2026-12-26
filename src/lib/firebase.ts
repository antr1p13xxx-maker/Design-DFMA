import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  User,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';

// ============================================================
// KONFIGURASI FIREBASE MANUAL (EDIT LANGSUNG DI SINI)
// Salin nilai dari Firebase Console:
// Project Settings > General > Your apps > Web app > Config
// ============================================================
export const firebaseConfig = {
  apiKey: 'AIzaSyDhEkWL_DlBrs5e_ZUbbJZVujUUlbPvgn8',
  authDomain: 'the-fiber-m3rp2.firebaseapp.com',
  projectId: 'the-fiber-m3rp2',
  storageBucket: 'the-fiber-m3rp2.firebasestorage.app',
  messagingSenderId: '631690454902',
  appId: '1:631690454902:web:09d86eab902732ea893c57',
  measurementId: '',
};

// ID Database Firestore:
// - Gunakan 'ai-studio-42d07299-333b-4e58-9a81-442dd00ff4e8' untuk database proyek ini
// - Ganti menjadi '(default)' jika memakai database default baru dari Firebase Console
export const FIRESTORE_DATABASE_ID: string = 'ai-studio-42d07299-333b-4e58-9a81-442dd00ff4e8';

// Scope Google Drive (hapus baris googleProvider.addScope di bawah jika tidak memakai Drive)
export const GOOGLE_DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
// ============================================================

const app = initializeApp(firebaseConfig);
export const db =
  FIRESTORE_DATABASE_ID && FIRESTORE_DATABASE_ID !== '(default)'
    ? getFirestore(app, FIRESTORE_DATABASE_ID)
    : getFirestore(app);
export const auth = getAuth(app);

export const googleProvider = new GoogleAuthProvider();
googleProvider.addScope(GOOGLE_DRIVE_SCOPE);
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

export async function connectGoogleDrive(): Promise<{ user: User; accessToken: string }> {
  const result = await signInWithPopup(auth, googleProvider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (!credential?.accessToken) {
    throw new Error('Token akses Google Drive tidak diterima. Silakan coba masuk ulang.');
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
