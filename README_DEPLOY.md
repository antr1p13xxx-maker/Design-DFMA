# Panduan Konfigurasi & Deploy — Design DFMA Studio

Dokumen ini merangkum seluruh file konfigurasi dan langkah pengaturan untuk menjalankan **Design DFMA Studio** di **Vercel**, **Firebase Console**, dan **Google Cloud OAuth (Google Drive)**.

## 1. File Konfigurasi di Repository

| File | Fungsi |
| --- | --- |
| `src/lib/firebase.ts` | Konfigurasi Firebase SDK (bisa diedit manual **atau** otomatis dioverride lewat `VITE_FIREBASE_*` di Vercel). |
| `.firebaserc` | Menghubungkan Firebase CLI ke proyek default (`design-dfma`). |
| `firebase.json` | Konfigurasi Firestore (`database`, `rules`, `indexes`) dan Firebase Hosting (`dist`). |
| `firestore.rules` | Aturan keamanan Firestore (wajib ditinjau & disesuaikan sebelum rilis luas). |
| `firestore.indexes.json` | Definisi indeks Firestore. |
| `firebase-blueprint.json` | Skema referensi koleksi dan field Firestore. |
| `vercel.json` | Konfigurasi build Vite, SPA rewrite, header popup Google Auth (`COOP`), dan `maxDuration: 60` detik untuk fungsi AI. |
| `api/generate-brief.ts` | Endpoint serverless Vercel `POST /api/generate-brief`. |
| `api/analyze-cad-cost.ts` | Endpoint serverless Vercel `POST /api/analyze-cad-cost`. |
| `server/aiHandlers.ts` | Logika bersama Gemini AI (`gemini-3.5-flash-lite`) untuk server lokal (`server.ts`) maupun Vercel. |
| `.env.example` | Daftar seluruh environment variable yang dibutuhkan. |

## 2. Pengaturan Wajib di Vercel (`https://design-dfma.vercel.app`)

1. Buka **Vercel → Project → Settings → Environment Variables**.
2. Tambahkan minimal:
   - `GEMINI_API_KEY` = API key Gemini Anda (wajib agar Brief AI & Analisa Harga CAD AI berjalan).
3. *(Opsional — jika pindah ke proyek Firebase baru)* Tambahkan semua variabel `VITE_FIREBASE_*` dan `VITE_FIRESTORE_DATABASE_ID` sesuai `.env.example`.
4. Klik **Deployments → Redeploy** setelah menambah/mengubah Environment Variables.

## 3. Pengaturan Wajib di Firebase Console

1. Buka **Authentication → Sign-in method** → pastikan **Google** aktif (**Enabled**).
2. Buka **Authentication → Settings → Authorized domains** → klik **Add domain** → tambahkan:
   ```
   design-dfma.vercel.app
   ```
3. Buka **Firestore Database** → buat database `(default)` (sudah cocok dengan `FIRESTORE_DATABASE_ID` di `src/lib/firebase.ts` dan `firebase.json`).
4. Deploy aturan keamanan dari `firestore.rules` ke proyek `design-dfma`:
   ```bash
   npx firebase-tools login
   npx firebase-tools deploy --only firestore:rules,firestore:indexes
   ```

## 4. Pengaturan Google Drive OAuth (Agar Upload/Buka CAD 3D/2D Aktif di Vercel)

- Di **Google Cloud Console** (pilih proyek `design-dfma`):
  1. Aktifkan **Google Drive API** di **APIs & Services → Library**.
  2. Buka **Google Auth Platform → Clients** → edit OAuth Client ID bertipe **Web application** (atau buat baru) → tambahkan pada **Authorized JavaScript origins**:
     ```
     https://design-dfma.vercel.app
     ```
  3. Di **Google Auth Platform → Data Access**, pastikan scope `https://www.googleapis.com/auth/drive.file` sudah ditambahkan (dan di **Audience**, tambahkan email pengguna jika status aplikasi masih *Testing*).
