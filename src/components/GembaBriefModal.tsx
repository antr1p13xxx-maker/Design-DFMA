import React, { useRef, useState } from 'react';
import {
  FileImage,
  Loader2,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  GeneratedBriefPayload,
  ProjectType,
} from '../types/engineering';

interface Props {
  open: boolean;
  onClose: () => void;
  onCreateFromBrief: (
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
  ) => Promise<void>;
}

const PROJECT_TYPES: ProjectType[] = [
  'SPM',
  'Jig & Fixture',
  'Dies',
  'Precision Machining',
  'Conveyor & Automation',
];

const SAMPLE_GEMBA_NOTE = `Proyek SPM auto-press bushing untuk line sub-assembly steering bracket.
- Cycle time maks 8 detik per part.
- Area lantai produksi terbatas 1.8m x 1.2m.
- Operator wanita berdiri, tidak boleh angkat beban berat, loading di ketinggian pinggang.
- Keluhan eksisting: part bushing sering miring saat proses press sehingga scrap tinggi.
- Listrik 3 phase 380V tersedia, angin pabrik 6 bar.
- Budget frame seminim mungkin, perawatan/ganti wearing part harus gampang tanpa bongkar frame utama.`;

export function GembaBriefModal({ open, onClose, onCreateFromBrief }: Props) {
  const [customerName, setCustomerName] = useState('');
  const [projectTitle, setProjectTitle] = useState('');
  const [projectType, setProjectType] = useState<ProjectType>('SPM');
  const [leadTimeWeeks, setLeadTimeWeeks] = useState('6');
  const [targetBudgetIdr, setTargetBudgetIdr] = useState('185000000');
  const [cadSoftware, setCadSoftware] = useState('SolidWorks');
  const [camSoftware, setCamSoftware] = useState('Mastercam');
  const [visibility, setVisibility] = useState<'company' | 'private'>('company');
  const [rawGembaNotes, setRawGembaNotes] = useState('');

  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState('');
  const [imageMimeType, setImageMimeType] = useState('');

  const [generating, setGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  if (!open) return null;

  const handleLoadSample = () => {
    setCustomerName('PT Nusantara Otomotif Presisi');
    setProjectTitle('SPM Auto-Press Bushing Line B2');
    setProjectType('SPM');
    setLeadTimeWeeks('6');
    setTargetBudgetIdr('185000000');
    setCadSoftware('SolidWorks');
    setCamSoftware('Mastercam');
    setRawGembaNotes(SAMPLE_GEMBA_NOTE);
    setErrorMsg('');
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setErrorMsg('Format foto harus PNG, JPG, atau WebP.');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setErrorMsg('Ukuran foto maksimal 4 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      setImagePreview(result);
      const commaIdx = result.indexOf(',');
      setImageBase64(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
      setImageMimeType(file.type);
      setErrorMsg('');
    };
    reader.readAsDataURL(file);
  };

  const clearImage = () => {
    setImagePreview(null);
    setImageBase64('');
    setImageMimeType('');
    if (fileRef.current) fileRef.current.value = '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!customerName.trim() || !projectTitle.trim()) {
      setErrorMsg('Nama customer dan judul proyek wajib diisi.');
      return;
    }
    if (rawGembaNotes.trim().length < 10) {
      setErrorMsg('Masukkan catatan hasil data minimal 10 karakter.');
      return;
    }

    setGenerating(true);
    try {
      const res = await fetch('/api/generate-brief', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: customerName.trim(),
          projectTitle: projectTitle.trim(),
          projectType,
          leadTimeWeeks: Number(leadTimeWeeks) || 4,
          targetBudgetIdr: Number(targetBudgetIdr.replace(/[^\d]/g, '')) || 0,
          cadSoftware: cadSoftware.trim() || 'SolidWorks',
          camSoftware: camSoftware.trim() || 'Mastercam',
          rawGembaNotes: rawGembaNotes.trim(),
          imageBase64,
          imageMimeType,
        }),
      });

      const rawText = await res.text();
      let data: { error?: string; brief?: GeneratedBriefPayload } = {};
      try {
        data = JSON.parse(rawText);
      } catch {
        setErrorMsg(
          res.ok
            ? 'Respons server tidak valid. Silakan coba lagi.'
            : `Server gagal merespons (${res.status}). Silakan coba lagi.`,
        );
        return;
      }
      if (!res.ok || !data?.brief) {
        setErrorMsg(data?.error || 'Gagal menyusun Engineering Work Brief.');
        return;
      }

      await onCreateFromBrief(
        {
          customerName: customerName.trim(),
          projectTitle: projectTitle.trim(),
          projectType,
          leadTimeWeeks: Number(leadTimeWeeks) || 4,
          targetBudgetIdr: Number(targetBudgetIdr.replace(/[^\d]/g, '')) || 0,
          cadSoftware: cadSoftware.trim() || 'SolidWorks',
          camSoftware: camSoftware.trim() || 'Mastercam',
          rawGembaNotes: rawGembaNotes.trim(),
          visibility,
        },
        data.brief as GeneratedBriefPayload,
      );

      setCustomerName('');
      setProjectTitle('');
      setRawGembaNotes('');
      clearImage();
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Koneksi gagal.');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F1B2D]/45 p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-label="Buat Engineering Work Brief dari Catatan Data"
    >
      <div className="w-full max-w-3xl max-h-[92vh] flex flex-col bg-white border border-[#DDE4EE] rounded-xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#DDE4EE]">
          <div>
            <h2 className="text-base font-semibold text-[#0F1B2D]">
              Input Hasil Data Baru
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Catatan mentah otomatis dikonversi ke panduan DFM, DFA, DFMA, risiko 4M, sub-assembly, dan estimasi biaya awal.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={generating}
            className="p-2 text-[#64748B] hover:text-[#0F1B2D] rounded-lg hover:bg-[#F1F5F9] transition-colors"
            aria-label="Tutup dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="overflow-y-auto flex-1 p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#EEF2F7]">
            <span className="text-xs text-[#475569]">
              Standar persona: Senior Mechanical Engineering Manager · PT KMIL
            </span>
            <button
              type="button"
              onClick={handleLoadSample}
              disabled={generating}
              className="text-xs font-medium text-[#1D4ED8] hover:text-[#1E40AF] underline underline-offset-4 whitespace-nowrap"
            >
              Isi contoh kasus SPM auto-press bushing
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#334155] mb-1.5">
                Nama Customer *
              </label>
              <input
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Mis. PT Astra Komponen"
                className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/25 focus:border-[#1D4ED8]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#334155] mb-1.5">
                Judul Proyek *
              </label>
              <input
                type="text"
                required
                value={projectTitle}
                onChange={(e) => setProjectTitle(e.target.value)}
                placeholder="Mis. Jig Welding Sub-Frame Front"
                className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/25 focus:border-[#1D4ED8]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#334155] mb-1.5">
                Jenis Pekerjaan
              </label>
              <select
                value={projectType}
                onChange={(e) => setProjectType(e.target.value as ProjectType)}
                className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/25 focus:border-[#1D4ED8]"
              >
                {PROJECT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1.5">
                  Lead Time (Minggu)
                </label>
                <input
                  type="number"
                  min={0.5}
                  step={0.5}
                  value={leadTimeWeeks}
                  onChange={(e) => setLeadTimeWeeks(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/25 focus:border-[#1D4ED8]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1.5">
                  Target Budget (IDR)
                </label>
                <input
                  type="number"
                  min={0}
                  step={1000000}
                  value={targetBudgetIdr}
                  onChange={(e) => setTargetBudgetIdr(e.target.value)}
                  placeholder="0 = belum pasti"
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/25 focus:border-[#1D4ED8]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#334155] mb-1.5">
                Standar CAD / CAE
              </label>
              <select
                value={cadSoftware}
                onChange={(e) => setCadSoftware(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/25 focus:border-[#1D4ED8]"
              >
                <option value="SolidWorks">SolidWorks</option>
                <option value="Autodesk Inventor">Autodesk Inventor</option>
                <option value="Siemens NX">Siemens NX</option>
                <option value="SolidWorks + ANSYS">SolidWorks + ANSYS</option>
                <option value="Siemens NX + ANSYS">Siemens NX + ANSYS</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1.5">
                  Standar CAM
                </label>
                <select
                  value={camSoftware}
                  onChange={(e) => setCamSoftware(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/25 focus:border-[#1D4ED8]"
                >
                  <option value="Mastercam">Mastercam</option>
                  <option value="PowerMill">PowerMill</option>
                  <option value="Mastercam / PowerMill">Mastercam / PowerMill</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1.5">
                  Akses Tim
                </label>
                <select
                  value={visibility}
                  onChange={(e) => setVisibility(e.target.value as 'company' | 'private')}
                  className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/25 focus:border-[#1D4ED8]"
                >
                  <option value="company">Tim PT KMIL</option>
                  <option value="private">Pribadi</option>
                </select>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#334155] mb-1.5">
              Catatan Mentah Data / Transkrip WA / Diskusi Customer *
            </label>
            <textarea
              required
              rows={5}
              value={rawGembaNotes}
              onChange={(e) => setRawGembaNotes(e.target.value)}
              placeholder="Contoh: cycle time maks 12 detik, operator 1 orang berdiri, area terbatas 2x1.5m, part rawan baret, listrik 3 phase tersedia, budget frame seminim mungkin, maintenance gampang..."
              className="w-full px-3 py-2.5 text-sm leading-relaxed bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/25 focus:border-[#1D4ED8]"
            />
            <p className="text-xs text-[#64748B] mt-1">
              Data yang belum lengkap tidak akan dikarang — sistem menandainya sebagai{' '}
              <span className="font-mono text-[#B45309]">[ASSUMPTION / PERLU KONFIRMASI]</span>.
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#334155] mb-1.5">
              Foto Area / Sketsa Part Eksisting (Opsional)
            </label>
            {!imagePreview ? (
              <div className="flex items-center gap-3">
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#334155] bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg hover:bg-[#F1F5F9] transition-colors whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Lampirkan Foto / Sketsa
                </button>
                <span className="text-xs text-[#64748B]">PNG, JPG, WebP maks 4 MB (dianalisis saat generate)</span>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-4 p-2.5 border border-[#DDE4EE] rounded-lg bg-[#F8FAFC]">
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={imagePreview}
                    alt="Pratinjau foto data"
                    className="w-16 h-12 object-cover rounded border border-[#DDE4EE] shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-medium text-[#0F1B2D]">
                      <FileImage className="w-3.5 h-3.5 text-[#1D4ED8] shrink-0" />
                      <span className="truncate">Lampiran visual siap dianalisis AI</span>
                    </div>
                    <p className="text-xs text-[#64748B]">Tidak disimpan ke cloud, hanya dipakai untuk membuat brief.</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={clearImage}
                  className="p-1.5 text-[#64748B] hover:text-[#B91C1C] rounded-md hover:bg-white transition-colors"
                  aria-label="Hapus lampiran"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>

          {errorMsg && (
            <div className="p-3 text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg">
              {errorMsg}
            </div>
          )}

          {/* Footer actions */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#DDE4EE]">
            <button
              type="button"
              onClick={onClose}
              disabled={generating}
              className="px-4 py-2 text-sm font-medium text-[#475569] hover:text-[#0F1B2D] rounded-lg hover:bg-[#F1F5F9] transition-colors whitespace-nowrap"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={generating}
              className="inline-flex items-center gap-2 px-5 py-2 text-sm font-medium text-white bg-[#1D4ED8] rounded-lg hover:bg-[#1E40AF] disabled:opacity-60 transition-colors whitespace-nowrap"
            >
              {generating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Menyusun Engineering Brief...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  Generate Work Brief
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
