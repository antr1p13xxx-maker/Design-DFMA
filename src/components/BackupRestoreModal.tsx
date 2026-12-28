import React, { useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertTriangle,
  CheckCircle2,
  DatabaseBackup,
  Download,
  FileJson,
  Loader2,
  RotateCcw,
  Upload,
  X,
} from 'lucide-react';
import { EngineeringProject, WorkshopRates } from '../types/engineering';
import {
  BackupSummary,
  DfmaBackupFile,
  RestoreResult,
  downloadBackupJson,
  exportAllDataBackup,
  parseAndValidateBackupFile,
  readBackupFileText,
  restoreBackupData,
  supportsGzipStream,
} from '../lib/backupEngine';

interface Props {
  open: boolean;
  onClose: () => void;
  user: User;
  displayName: string;
  projects: EngineeringProject[];
  rates: WorkshopRates;
  onRestored: (result: RestoreResult) => void;
}

export function BackupRestoreModal({
  open,
  onClose,
  user,
  displayName,
  projects,
  rates,
  onRestored,
}: Props) {
  const [exporting, setExporting] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [exportSuccess, setExportSuccess] = useState('');

  const [parsedBackup, setParsedBackup] = useState<DfmaBackupFile | null>(null);
  const [parsedSummary, setParsedSummary] = useState<BackupSummary | null>(null);
  const [selectedFileName, setSelectedFileName] = useState('');
  const [restoreRates, setRestoreRates] = useState(true);
  const [markSuffix, setMarkSuffix] = useState(true);
  const [compressBackup, setCompressBackup] = useState(() => supportsGzipStream());
  const [restoreReport, setRestoreReport] = useState<RestoreResult | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!open) return null;

  const handleExport = async () => {
    setErrorMsg('');
    setExportSuccess('');
    setExporting(true);
    setProgressText('Menyiapkan backup seluruh data...');
    try {
      const { backup, fileName, summary } = await exportAllDataBackup(
        user,
        projects,
        rates,
        (msg) => setProgressText(msg),
      );
      const finalName = await downloadBackupJson(backup, fileName, compressBackup);
      setExportSuccess(
        `Backup tersimpan: ${finalName} (${summary.projectCount} proyek, ${summary.taskCount} tugas, ${summary.guideCount} panduan, ${summary.pinCount} pin CAD, ${summary.commentCount} catatan).`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal membuat file backup.');
    } finally {
      setExporting(false);
      setProgressText('');
    }
  };

  const handlePickFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    setRestoreReport(null);

    try {
      const text = await readBackupFileText(file);
      const { backup, summary } = parseAndValidateBackupFile(text);
      setParsedBackup(backup);
      setParsedSummary(summary);
      setSelectedFileName(file.name);
      setRestoreRates(summary.hasWorkshopRates);
    } catch (err) {
      setParsedBackup(null);
      setParsedSummary(null);
      setSelectedFileName('');
      setErrorMsg(err instanceof Error ? err.message : 'File backup tidak valid.');
    }
  };

  const handleRestore = async () => {
    if (!parsedBackup) return;
    setErrorMsg('');
    setRestoreReport(null);
    setRestoring(true);
    setProgressText('Memulai pemulihan data...');
    try {
      const res = await restoreBackupData(
        parsedBackup,
        user,
        displayName,
        { restoreRates, markAsRestoredSuffix: markSuffix },
        (msg) => setProgressText(msg),
      );
      setRestoreReport(res);
      onRestored(res);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Proses restore gagal.');
    } finally {
      setRestoring(false);
      setProgressText('');
    }
  };

  const resetFileSelection = () => {
    setParsedBackup(null);
    setParsedSummary(null);
    setSelectedFileName('');
    setRestoreReport(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F1B2D]/50 p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-label="Backup dan Restore Semua Data"
    >
      <div className="w-full max-w-2xl max-h-[92vh] flex flex-col bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-indigo-50 via-sky-50 to-emerald-50 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
              <DatabaseBackup className="w-4.5 h-4.5" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-[#0F172A]">
                Backup &amp; Restore Semua Data
              </h2>
              <p className="text-[11px] text-slate-600">
                Ekspor atau pulihkan proyek, sub-assembly, DFMA, panduan QC, pin CAD, catatan &amp; tarif workshop.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={exporting || restoring}
            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-white rounded-lg"
            aria-label="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="overflow-y-auto flex-1 p-6 space-y-5 text-xs">
          {/* Backup Section */}
          <section className="p-4 rounded-xl border border-indigo-200 bg-indigo-50/40 space-y-3">
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <div>
                <h3 className="text-xs font-bold text-indigo-950 flex items-center gap-1.5">
                  <Download className="w-3.5 h-3.5 text-indigo-600" />
                  1. Backup (Unduh File JSON)
                </h3>
                <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                  Mengunduh <strong>{projects.length} proyek</strong> yang dapat Anda akses beserta seluruh tugas, DFMA, panduan 8 modul, pin CAD, komentar, dan tarif workshop ke satu file <code>.json</code>.
                </p>
              </div>
              <button
                type="button"
                onClick={handleExport}
                disabled={exporting || restoring}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl disabled:opacity-60 shadow-sm whitespace-nowrap"
              >
                {exporting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Mengunduh...
                  </>
                ) : (
                  <>
                    <Download className="w-3.5 h-3.5" />
                    Download Backup
                  </>
                )}
              </button>
            </div>

            {supportsGzipStream() && (
              <label className="flex items-center gap-2 text-[11px] text-indigo-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={compressBackup}
                  onChange={(e) => setCompressBackup(e.target.checked)}
                  className="rounded border-indigo-300 text-indigo-600"
                />
                <span>
                  Kompresi otomatis (<code>.json.gz</code>) — hemat ukuran file jauh lebih besar untuk banyak proyek
                </span>
              </label>
            )}

            {exportSuccess && (
              <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-[11px] flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>{exportSuccess}</span>
              </div>
            )}
          </section>

          {/* Restore Section */}
          <section className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/35 space-y-3">
            <div>
              <h3 className="text-xs font-bold text-emerald-950 flex items-center gap-1.5">
                <Upload className="w-3.5 h-3.5 text-emerald-600" />
                2. Restore (Pulihkan dari File Backup)
              </h3>
              <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                Aman untuk migrasi antar akun/database (mis. dari preview AI Studio ke Vercel <code>design-dfma</code>). Data lama Anda <strong>tidak akan ditimpa</strong> — proyek dipulihkan sebagai salinan baru milik akun aktif.
              </p>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json,application/gzip,.gz"
              onChange={handlePickFile}
              className="hidden"
            />

            {!parsedSummary ? (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={exporting || restoring}
                className="w-full py-5 px-4 border-2 border-dashed border-emerald-300 hover:border-emerald-500 bg-white/80 hover:bg-emerald-50/50 rounded-xl flex flex-col items-center justify-center gap-1.5 text-emerald-900 transition-colors"
              >
                <FileJson className="w-6 h-6 text-emerald-600" />
                <span className="font-semibold">Pilih file backup (.json atau .json.gz)</span>
                <span className="text-[10px] text-slate-500">Maksimal 100 MB (atau 50 MB terkompresi .gz)</span>
              </button>
            ) : (
              <div className="p-3.5 rounded-xl bg-white border border-emerald-200 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-[#0F172A] truncate flex items-center gap-1.5">
                      <FileJson className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      {selectedFileName}
                    </div>
                    <div className="text-[10px] text-slate-500 mt-0.5">
                      Dibuat: {new Date(parsedSummary.exportedAtIso).toLocaleString('id-ID')}
                      {parsedSummary.exportedByEmail ? ` · oleh ${parsedSummary.exportedByEmail}` : ''}
                      {parsedSummary.sourceProjectId ? ` · DB: ${parsedSummary.sourceProjectId}` : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={resetFileSelection}
                    disabled={restoring}
                    className="text-[11px] font-medium text-slate-500 hover:text-rose-600 shrink-0"
                  >
                    Ganti File
                  </button>
                </div>

                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 text-center">
                  {[
                    { label: 'Proyek', val: parsedSummary.projectCount },
                    { label: 'Sub-Assy', val: parsedSummary.taskCount },
                    { label: 'Panduan', val: parsedSummary.guideCount },
                    { label: 'Pin CAD', val: parsedSummary.pinCount },
                    { label: 'Catatan', val: parsedSummary.commentCount },
                  ].map((item) => (
                    <div key={item.label} className="p-2 rounded-lg bg-slate-50 border border-slate-200">
                      <div className="text-[10px] text-slate-500">{item.label}</div>
                      <div className="text-sm font-mono font-bold text-[#0F172A]">{item.val}</div>
                    </div>
                  ))}
                </div>

                <div className="space-y-1.5 pt-1 text-[11px] text-slate-700">
                  {parsedSummary.hasWorkshopRates && (
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={restoreRates}
                        onChange={(e) => setRestoreRates(e.target.checked)}
                        className="rounded border-slate-300 text-emerald-600"
                      />
                      <span>Pulihkan juga Tarif Workshop PT KMIL ke akun ini</span>
                    </label>
                  )}
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={markSuffix}
                      onChange={(e) => setMarkSuffix(e.target.checked)}
                      className="rounded border-slate-300 text-emerald-600"
                    />
                    <span>Tambahkan label <code>(Restore)</code> pada judul proyek agar mudah dibedakan</span>
                  </label>
                </div>

                <button
                  type="button"
                  onClick={handleRestore}
                  disabled={restoring || (parsedSummary.projectCount === 0 && !restoreRates)}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl disabled:opacity-60 shadow-sm"
                >
                  {restoring ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Memulihkan Data...
                    </>
                  ) : (
                    <>
                      <RotateCcw className="w-3.5 h-3.5" />
                      Pulihkan Sekarang ({parsedSummary.projectCount} proyek)
                    </>
                  )}
                </button>
              </div>
            )}

            {restoreReport && (
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-300 text-emerald-950 text-[11px] space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  Restore selesai!
                </div>
                <div>
                  Berhasil memulihkan <strong>{restoreReport.restoredProjects}</strong> proyek,{' '}
                  <strong>{restoreReport.restoredTasks}</strong> sub-assembly,{' '}
                  <strong>{restoreReport.restoredGuides}</strong> panduan,{' '}
                  <strong>{restoreReport.restoredPins}</strong> pin CAD,{' '}
                  <strong>{restoreReport.restoredComments}</strong> catatan
                  {restoreReport.ratesRestored ? ', dan Tarif Workshop' : ''}.
                </div>
                {restoreReport.warnings.length > 0 && (
                  <ul className="list-disc pl-4 text-amber-800 pt-1">
                    {restoreReport.warnings.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </section>

          {progressText && (
            <div className="p-2.5 rounded-lg bg-sky-50 border border-sky-200 text-sky-900 text-[11px] flex items-center gap-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-600 shrink-0" />
              <span>{progressText}</span>
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-[11px] flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <p className="text-[10px] text-slate-500 leading-relaxed">
            Catatan: File backup tidak menyimpan token login/Google Drive. File model CAD 3D/2D yang disimpan di Google Drive tetap tersimpan sebagai tautan referensi.
          </p>
        </div>

        {/* Footer */}
        <div className="px-6 py-3 bg-slate-50 border-t border-slate-200 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={exporting || restoring}
            className="px-4 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-200/70 rounded-xl"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
