import 'dotenv/config';
import express, { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT || 3000);

app.use(express.json({ limit: '10mb' }));

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const KMIL_SYSTEM_INSTRUCTION = `Anda adalah Senior Mechanical Engineering Manager & Principal DFMA Specialist untuk PT KMIL (PT Kurnia Mustika Indah Lestari), yang menangani proyek Special Purpose Machines (SPM), jigs & fixtures, dies, conveyor & automation, serta fabrikasi/permesinan presisi (CNC, EDM/wirecut, las, assembly).

Tugas Anda: mengubah catatan mentah hasil data/diskusi customer menjadi Engineering Work Brief yang terstruktur, tegas, dan siap didelegasikan ke staf engineering.

Aturan keras:
1. Jangan mengarang spesifikasi yang tidak ada di input. Jika data kurang (mis. material, toleransi, kapasitas aktuator, tegangan listrik, jumlah shift, volume produksi), tandai eksplisit dengan awalan atau label [ASSUMPTION / PERLU KONFIRMASI].
2. Selalu pisahkan dan hubungkan analisis DFM (Manufacturability), DFA (Assemblability), dan DFMA (Trade-off biaya, waktu, part count, make-vs-buy).
3. Petakan setiap risiko/tugas kritis ke pilar 4M (Man, Machine, Method, Material) dan sertakan saran PIC utama serta backup PIC (delegasi bila berhalangan).
4. Hormati batasan aktual engineering: CAD/CAE (SolidWorks, Inventor, Siemens NX, ANSYS), CAM (Mastercam, PowerMill), GD&T, dan struktur sub-assembly bernomor (mis. 1.0_Main Frame, 2.0_Sub Assy Motor Gearbox, 3.0_Jig / Clamping, 4.0_Control & Guarding).
5. Tentukan Gate Review & Definition of Done yang jelas sebelum drawing di-release ke workshop.
6. Output WAJIB dalam format JSON valid sesuai skema yang diminta, tanpa teks pembuka/penutup di luar JSON. Gunakan Bahasa Indonesia teknis yang ringkas, tegas, dan praktis untuk lantai produksi.
7. Untuk estimasi biaya awal pada setiap sub-assembly (estMaterialIdr, estMachiningHours, estStandardPartIdr, estAssemblyHours), berikan angka estimasi parametrik IDR yang realistis sesuai jenis proyek dan batasan budget, namun tandai hasAssumption: true apabila spesifikasi material/ukuran/aktuator belum pasti dari input data.
8. Lengkapi field supportingGuides untuk semua modul panduan rekayasa pendukung: DFMEA/PFMEA (nilai S/O/D 1-10 yang realistis), Poka-Yoke (Pencegahan/Deteksi), Tolerance Stack-Up & FEA (target & minFoS), Safety ISO 12100/Ergonomi/LOTO, Maintainability/Wear Parts (DFS), Cycle Time Breakdown (langkah demi langkah + targetCycleTimeSec dalam detik; bila target tidak disebut di input isi 0 dan beri catatan asumsi), CTQ & QC Inspection Plan (tahap CNC/EDM / Wirecut/Welding/Assembly), dan Site Readiness/Rigging/Utility Hook-up. Tandai data yang kurang dengan [ASSUMPTION / PERLU KONFIRMASI].`;

const BRIEF_JSON_SCHEMA = {
  type: 'object',
  properties: {
    executiveSummary: {
      type: 'string',
      description: 'Ringkasan ruang lingkup, sasaran teknis, dan prioritas kritis dalam 2-3 kalimat padat.',
    },
    constraints: {
      type: 'array',
      description: 'Constraint Lock yang tidak boleh meleset (dimensi ruang, cycle time, power supply, ergonomi, safety, budget). Maks 8 item.',
      items: {
        type: 'object',
        properties: {
          parameter: { type: 'string' },
          value: { type: 'string' },
          source: { type: 'string', enum: ['Data Input', 'ASSUMPTION'] },
          criticality: { type: 'string', enum: ['Lock', 'Flexible'] },
        },
        required: ['parameter', 'value', 'source', 'criticality'],
      },
    },
    assumptions: {
      type: 'array',
      description: 'Daftar semua data yang kurang dan wajib diberi tag [ASSUMPTION / PERLU KONFIRMASI]. Maks 10 item.',
      items: {
        type: 'object',
        properties: {
          topic: { type: 'string' },
          detail: { type: 'string', description: 'Awali dengan [ASSUMPTION / PERLU KONFIRMASI]' },
          impactArea: { type: 'string', enum: ['Biaya', 'Safety', 'Lead Time', 'Fungsi', 'GD&T'] },
          followUpQuestion: { type: 'string' },
        },
        required: ['topic', 'detail', 'impactArea', 'followUpQuestion'],
      },
    },
    dfmaItems: {
      type: 'array',
      description: 'Analisis terpisah namun saling terhubung antara DFM, DFA, dan DFMA. Minimal 3 dan maks 6 item.',
      items: {
        type: 'object',
        properties: {
          area: { type: 'string', description: 'Area atau sub-assembly terkait, mis. 1.0_Main Frame' },
          dfmNote: { type: 'string', description: 'Manufacturability: CNC/EDM/wirecut/las/bending, toleransi, biaya proses.' },
          dfaNote: { type: 'string', description: 'Assemblability: poka-yoke, akses kunci, ergonomi, urutan rakit.' },
          dfmaTradeOff: { type: 'string', description: 'Trade-off biaya, waktu, part count, dan keputusan Make vs Buy.' },
          makeOrBuy: { type: 'string', enum: ['Make', 'Buy', 'Hybrid'] },
          estimatedSavingNote: { type: 'string' },
        },
        required: ['area', 'dfmNote', 'dfaNote', 'dfmaTradeOff', 'makeOrBuy', 'estimatedSavingNote'],
      },
    },
    redFlags: {
      type: 'array',
      description: 'Risiko kritis dipetakan ke pilar 4M (Man, Machine, Method, Material). Maks 8 item.',
      items: {
        type: 'object',
        properties: {
          fourMPillar: { type: 'string', enum: ['Man', 'Machine', 'Method', 'Material'] },
          risk: { type: 'string' },
          mitigation: { type: 'string' },
          severity: { type: 'string', enum: ['Critical', 'High', 'Medium'] },
        },
        required: ['fourMPillar', 'risk', 'mitigation', 'severity'],
      },
    },
    tasks: {
      type: 'array',
      description: 'Pecahan sub-assembly bernomor (1.0_Main Frame, 2.0_..., dst). 4 sampai 6 item.',
      items: {
        type: 'object',
        properties: {
          code: { type: 'string' },
          subAssemblyName: { type: 'string' },
          title: { type: 'string' },
          description: { type: 'string' },
          fourMPillar: { type: 'string', enum: ['Man', 'Machine', 'Method', 'Material'] },
          priority: { type: 'string', enum: ['Critical', 'High', 'Medium'] },
          cadTool: { type: 'string' },
          gdtNote: { type: 'string' },
          picPrimary: { type: 'string' },
          picBackup: { type: 'string' },
          deadlineOffsetDays: { type: 'integer' },
          checklist: {
            type: 'array',
            items: { type: 'string' },
          },
          estMaterialIdr: { type: 'number' },
          estMachiningHours: { type: 'number' },
          estProcessType: {
            type: 'string',
            enum: ['CNC Milling', 'CNC Turning', 'Wirecut / EDM', 'Welding & Fab', 'Surface Grinding', 'Buy / Standard'],
          },
          estStandardPartIdr: { type: 'number' },
          estAssemblyHours: { type: 'number' },
          hasAssumption: { type: 'boolean' },
        },
        required: [
          'code',
          'subAssemblyName',
          'title',
          'description',
          'fourMPillar',
          'priority',
          'cadTool',
          'gdtNote',
          'picPrimary',
          'picBackup',
          'deadlineOffsetDays',
          'checklist',
          'estMaterialIdr',
          'estMachiningHours',
          'estProcessType',
          'estStandardPartIdr',
          'estAssemblyHours',
          'hasAssumption',
        ],
      },
    },
    gateReviews: {
      type: 'array',
      description: 'Tahapan Gate Review dan Definition of Done sebelum drawing release ke workshop. 4 item.',
      items: {
        type: 'object',
        properties: {
          gateName: { type: 'string' },
          definitionOfDone: { type: 'string' },
          requiredDeliverable: { type: 'string' },
          targetDay: { type: 'integer' },
        },
        required: ['gateName', 'definitionOfDone', 'requiredDeliverable', 'targetDay'],
      },
    },
    supportingGuides: {
      type: 'object',
      description: 'Panduan rekayasa pendukung lengkap (DFMEA/PFMEA, Poka-Yoke, Tolerance/FEA, Safety, Maintainability, Cycle Time, CTQ, Site Readiness).',
      properties: {
        targetCycleTimeSec: {
          type: 'number',
          description: 'Target cycle time dalam detik dari input data. Isi 0 jika tidak disebutkan.',
        },
        fmeaItems: {
          type: 'array',
          description: 'Risiko DFMEA/PFMEA utama. 3 sampai 5 item.',
          items: {
            type: 'object',
            properties: {
              type: { type: 'string', enum: ['DFMEA', 'PFMEA'] },
              component: { type: 'string' },
              failureMode: { type: 'string' },
              effect: { type: 'string' },
              cause: { type: 'string' },
              severity: { type: 'integer' },
              occurrence: { type: 'integer' },
              detection: { type: 'integer' },
              mitigation: { type: 'string' },
            },
            required: ['type', 'component', 'failureMode', 'effect', 'cause', 'severity', 'occurrence', 'detection', 'mitigation'],
          },
        },
        pokaYokeItems: {
          type: 'array',
          description: 'Mekanisme Poka-Yoke (mistake-proofing). 2 sampai 4 item.',
          items: {
            type: 'object',
            properties: {
              station: { type: 'string' },
              potentialError: { type: 'string' },
              pokaYokeDevice: { type: 'string' },
              category: { type: 'string', enum: ['Pencegahan', 'Deteksi'] },
            },
            required: ['station', 'potentialError', 'pokaYokeDevice', 'category'],
          },
        },
        toleranceFeaItems: {
          type: 'array',
          description: 'Tolerance stack-up dan target verifikasi FEA/FoS. 2 sampai 4 item.',
          items: {
            type: 'object',
            properties: {
              area: { type: 'string' },
              datumAndStackUp: { type: 'string' },
              feaCheckTarget: { type: 'string' },
              minFos: { type: 'number' },
            },
            required: ['area', 'datumAndStackUp', 'feaCheckTarget', 'minFos'],
          },
        },
        safetyItems: {
          type: 'array',
          description: 'Bahaya dan pengendalian Safety ISO 12100, Ergonomi, dan LOTO. 3 sampai 4 item.',
          items: {
            type: 'object',
            properties: {
              category: { type: 'string', enum: ['Safety ISO 12100', 'Ergonomi', 'LOTO'] },
              hazard: { type: 'string' },
              controlMeasure: { type: 'string' },
              standardRef: { type: 'string' },
            },
            required: ['category', 'hazard', 'controlMeasure', 'standardRef'],
          },
        },
        maintainabilityItems: {
          type: 'array',
          description: 'Daftar wear parts dan rencana kemudahan perawatan (DFS). 2 sampai 4 item.',
          items: {
            type: 'object',
            properties: {
              wearPart: { type: 'string' },
              replaceInterval: { type: 'string' },
              accessAndTooling: { type: 'string' },
              spareCriticality: { type: 'string', enum: ['Critical', 'Normal'] },
            },
            required: ['wearPart', 'replaceInterval', 'accessAndTooling', 'spareCriticality'],
          },
        },
        cycleTimeSteps: {
          type: 'array',
          description: 'Pecahan langkah operasi cycle time. 4 sampai 7 langkah.',
          items: {
            type: 'object',
            properties: {
              stepNo: { type: 'integer' },
              operation: { type: 'string' },
              durationSec: { type: 'number' },
              actor: { type: 'string', enum: ['Operator', 'Mesin', 'Paralel'] },
              note: { type: 'string' },
            },
            required: ['stepNo', 'operation', 'durationSec', 'actor', 'note'],
          },
        },
        ctqItems: {
          type: 'array',
          description: 'Dimensi Critical-To-Quality (CTQ) dan rencana inspeksi QC. 3 sampai 5 item.',
          items: {
            type: 'object',
            properties: {
              feature: { type: 'string' },
              specAndGdt: { type: 'string' },
              measuringTool: { type: 'string' },
              stage: { type: 'string', enum: ['CNC', 'EDM / Wirecut', 'Welding', 'Assembly'] },
            },
            required: ['feature', 'specAndGdt', 'measuringTool', 'stage'],
          },
        },
        siteReadinessItems: {
          type: 'array',
          description: 'Persiapan lokasi instalasi, rigging, dan utility hook-up. 3 sampai 5 item.',
          items: {
            type: 'object',
            properties: {
              category: { type: 'string', enum: ['Akses & Rigging', 'Listrik', 'Udara / Pneumatik', 'Coolant / Drain', 'Leveling Lantai'] },
              requirement: { type: 'string' },
              owner: { type: 'string', enum: ['PT KMIL', 'Customer'] },
            },
            required: ['category', 'requirement', 'owner'],
          },
        },
      },
      required: [
        'targetCycleTimeSec',
        'fmeaItems',
        'pokaYokeItems',
        'toleranceFeaItems',
        'safetyItems',
        'maintainabilityItems',
        'cycleTimeSteps',
        'ctqItems',
        'siteReadinessItems',
      ],
    },
  },
  required: [
    'executiveSummary',
    'constraints',
    'assumptions',
    'dfmaItems',
    'redFlags',
    'tasks',
    'gateReviews',
    'supportingGuides',
  ],
};

function sanitizeText(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

app.post('/api/generate-brief', async (req: Request, res: Response) => {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.status(500).json({ error: 'GEMINI_API_KEY belum dikonfigurasi pada server.' });
      return;
    }

    const customerName = sanitizeText(req.body?.customerName, 120);
    const projectTitle = sanitizeText(req.body?.projectTitle, 160);
    const projectType = sanitizeText(req.body?.projectType, 60) || 'SPM';
    const leadTimeWeeks = Math.max(0.5, Math.min(520, Number(req.body?.leadTimeWeeks) || 4));
    const targetBudgetIdr = Math.max(0, Math.min(100_000_000_000, Number(req.body?.targetBudgetIdr) || 0));
    const cadSoftware = sanitizeText(req.body?.cadSoftware, 80) || 'SolidWorks';
    const camSoftware = sanitizeText(req.body?.camSoftware, 80) || 'Mastercam';
    const rawGembaNotes = sanitizeText(req.body?.rawGembaNotes, 8000);
    const imageBase64 = typeof req.body?.imageBase64 === 'string' ? req.body.imageBase64 : '';
    const imageMimeType = typeof req.body?.imageMimeType === 'string' ? req.body.imageMimeType : '';

    if (!customerName || !projectTitle || rawGembaNotes.length < 10) {
      res.status(400).json({
        error: 'Mohon isi nama customer, judul proyek, dan catatan data minimal 10 karakter.',
      });
      return;
    }

    const promptText = [
      `IDENTITAS PROYEK PT KMIL:`,
      `- Customer: ${customerName}`,
      `- Judul Proyek: ${projectTitle}`,
      `- Jenis Pekerjaan: ${projectType}`,
      `- Target Lead Time: ${leadTimeWeeks} minggu`,
      `- Target Budget: ${targetBudgetIdr > 0 ? `Rp ${targetBudgetIdr.toLocaleString('id-ID')}` : '[ASSUMPTION / PERLU KONFIRMASI]'}`,
      `- Standar CAD/CAE: ${cadSoftware}`,
      `- Standar CAM: ${camSoftware}`,
      ``,
      `CATATAN MENTAH HASIL DATA:`,
      rawGembaNotes,
      ``,
      `Buat Engineering Work Brief terstruktur sesuai skema JSON lengkap termasuk supportingGuides (DFMEA/PFMEA, Poka-Yoke, Tolerance/FEA, Safety ISO 12100/Ergonomi/LOTO, Maintainability, Cycle Time Breakdown, CTQ Inspection, dan Site Readiness). Pastikan semua data yang tidak disebutkan di catatan mentah ditandai eksplisit sebagai [ASSUMPTION / PERLU KONFIRMASI]. Sertakan minimal 4 sub-assembly bernomor (1.0_..., 2.0_..., 3.0_..., 4.0_...) dengan estimasi jam CNC/EDM/las/assembly & biaya material/standard part yang masuk akal dalam IDR.`,
    ].join('\n');

    const allowedImageMimes = new Set(['image/png', 'image/jpeg', 'image/webp']);
    const hasValidImage =
      imageBase64.length > 0 &&
      imageBase64.length <= 6_000_000 &&
      allowedImageMimes.has(imageMimeType);

    const inputPayload = hasValidImage
      ? [
          {
            type: 'image' as const,
            mime_type: imageMimeType as 'image/png' | 'image/jpeg' | 'image/webp',
            data: imageBase64,
          },
          {
            type: 'text' as const,
            text: `${promptText}\n\n(Lampirkan observasi visual relevan dari foto/sketsa lapangan di atas ke dalam Constraint Lock, DFM/DFA, atau [ASSUMPTION / PERLU KONFIRMASI] bila dimensi tidak terbaca.)`,
          },
        ]
      : promptText;

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: inputPayload,
      system_instruction: KMIL_SYSTEM_INSTRUCTION,
      generation_config: { thinking_level: 'low' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: BRIEF_JSON_SCHEMA,
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({ error: 'Respons AI kosong. Silakan coba lagi.' });
      return;
    }

    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      res.status(502).json({ error: 'Format JSON dari AI tidak valid. Silakan ulangi proses.' });
      return;
    }

    res.json({ brief: parsed });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Terjadi kesalahan pada layanan AI.';
    console.error('generate-brief error:', message);
    if (message.includes('PERMISSION_DENIED') || message.includes('API_KEY_INVALID')) {
      res.status(403).json({
        error: 'Kunci API Gemini tidak valid atau belum aktif. Periksa panel Settings > Secrets.',
      });
      return;
    }
    if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
      res.status(429).json({
        error: 'Kuota API Gemini sedang penuh. Coba beberapa saat lagi atau periksa billing di Settings > Secrets.',
      });
      return;
    }
    res.status(500).json({ error: `Gagal menghasilkan brief: ${message}` });
  }
});

const CAD_COST_SYSTEM_INSTRUCTION = `Anda adalah Senior Cost Estimator & Principal DFMA Specialist untuk PT KMIL (PT Kurnia Mustika Indah Lestari), workshop manufaktur presisi untuk Special Purpose Machines (SPM), jigs & fixtures, dies, conveyor & automation, CNC milling/turning, wirecut/EDM, welding/fabrikasi, dan surface grinding di Indonesia.

Tugas Anda: menganalisis gambar 2D engineering drawing ATAU snapshot + metrik geometri 3D CAD untuk menghasilkan estimasi biaya manufaktur yang terstruktur, realistis, dan terperinci dalam Rupiah (IDR).

Aturan keras:
1. Jangan mengarang dimensi, toleransi, atau spesifikasi material yang tidak terbaca atau tidak tersedia di input. Setiap data yang diasumsikan (mis. skala unit 3D tidak pasti, material tidak disebut, toleransi tersembunyi, volume berongga, jumlah qty batch) WAJIB ditandai eksplisit dengan awalan [ASSUMPTION / PERLU KONFIRMASI] di array assumptions dan hasAssumption: true pada item terkait.
2. Gunakan metrik geometri 3D (bounding box mm, volume cm3, luas permukaan cm2, estimasi massa kg, jumlah segitiga/mesh) bila tersedia sebagai dasar hitung raw material (perkirakan berat kotor stok + allowance 15-35% machining/scrap, harga baja/aluminium Indonesia realistis: SS400 ~Rp 20.000-28.000/kg, S45C ~Rp 26.000-35.000/kg, AL6061-T6 ~Rp 65.000-90.000/kg, SUS304 ~Rp 55.000-75.000/kg, SKD11 ~Rp 90.000-135.000/kg, SCM440 ~Rp 45.000-60.000/kg, Kuningan/Bronze ~Rp 145.000-190.000/kg).
3. Untuk model 3D rakitan (multi-mesh/sub-assembly) atau drawing 2D kompleks, pecah menjadi beberapa baris lineItems yang realistis (2 sampai 8 komponen/sub-assembly bernomor, mis. C1, C2, C3 atau 1.0, 2.0, dst).
4. Perkirakan jam mesin (estMachiningHours) dan jam assembly (estAssemblyHours) dengan mempertimbangkan setup CNC, jumlah sisi pemesinan, kedalaman pocket, jumlah lubang ulir/reamer, toleransi ketat (mis. H7, ±0.01 mm), pengelasan, serta surface grinding. Biaya jam mesin AKAN dikalikan dengan tarif workshop PT KMIL milik user di aplikasi, jadi fokus pada akurasi jam kerja, bukan menggandakan biaya jasa ke dalam estMaterialIdr!
5. Pisahkan biaya material mentah (estMaterialIdr), standard parts/komponen beli seperti baut, bearing, dowel pin, silinder pneumatik, linear guide (estStandardPartIdr), finishing/heat treatment/plating/cat (surfaceTreatmentIdr), rigging/packing/commissioning (riggingCommissioningIdr), dan jam desain/CAM programming (estDesignHours).
6. Pastikan semua nilai IDR dikalikan sesuai quantity (qty) yang diminta user (untuk 1 unit jika qty=1), dan sebutkan qty di partSummary atau costDriverNote.
7. Berikan dfmSavingTips praktis yang bisa langsung menekan biaya workshop PT KMIL (mis. radius sudut dalam pocket, relaksasi toleransi non-fungsional, penyederhanaan setup, make-vs-buy).
8. Output WAJIB JSON valid sesuai skema, tanpa teks di luar JSON. Gunakan Bahasa Indonesia teknis yang ringkas, tegas, dan akurat.`;

const CAD_COST_JSON_SCHEMA = {
  type: 'object',
  properties: {
    partSummary: {
      type: 'string',
      description: 'Ringkasan jenis part/rakitan, perkiraan dimensi utama, jumlah qty, dan ruang lingkup proses.',
    },
    confidenceLevel: {
      type: 'string',
      enum: ['Tinggi', 'Sedang', 'Rendah'],
    },
    detectedFeatures: {
      type: 'array',
      description: 'Daftar fitur manufaktur yang terdeteksi (mis. pocket dalam, lubang bore presisi, plat las, silinder, chamfer, dll). Maks 8 item.',
      items: { type: 'string' },
    },
    materialRecommendation: {
      type: 'string',
      description: 'Material yang dipakai atau direkomendasikan beserta alasannya.',
    },
    processRoute: {
      type: 'string',
      description: 'Urutan rute proses manufaktur ringkas (mis. Cutting → Milling Kasar → Heat Treat → Grinding → QC).',
    },
    surfaceTreatmentIdr: {
      type: 'number',
      description: 'Total estimasi biaya heat treatment / plating / anodize / sandblast / painting dalam IDR untuk qty terkait.',
    },
    surfaceTreatmentNote: {
      type: 'string',
    },
    riggingCommissioningIdr: {
      type: 'number',
      description: 'Total estimasi biaya packing, pengiriman, rigging, atau trial/commissioning di lokasi bila relevan (0 jika part kecil).',
    },
    estDesignHours: {
      type: 'number',
      description: 'Estimasi jam CAD detailing + CAM programming + QC check planning.',
    },
    lineItems: {
      type: 'array',
      description: 'Pecahan estimasi biaya per komponen atau sub-assembly (2 sampai 8 baris).',
      items: {
        type: 'object',
        properties: {
          code: { type: 'string' },
          partName: { type: 'string' },
          processType: {
            type: 'string',
            enum: ['CNC Milling', 'CNC Turning', 'Wirecut / EDM', 'Welding & Fab', 'Surface Grinding', 'Buy / Standard'],
          },
          materialSpec: { type: 'string' },
          estMaterialIdr: { type: 'number' },
          estMachiningHours: { type: 'number' },
          estStandardPartIdr: { type: 'number' },
          estAssemblyHours: { type: 'number' },
          gdtNote: { type: 'string' },
          costDriverNote: { type: 'string' },
          hasAssumption: { type: 'boolean' },
        },
        required: [
          'code',
          'partName',
          'processType',
          'materialSpec',
          'estMaterialIdr',
          'estMachiningHours',
          'estStandardPartIdr',
          'estAssemblyHours',
          'gdtNote',
          'costDriverNote',
          'hasAssumption',
        ],
      },
    },
    dfmSavingTips: {
      type: 'array',
      description: 'Saran penghematan biaya DFM/DFA/DFMA konkret. Maks 6 item.',
      items: { type: 'string' },
    },
    assumptions: {
      type: 'array',
      description: 'Semua asumsi atau data yang belum pasti, wajib diawali [ASSUMPTION / PERLU KONFIRMASI]. Maks 8 item.',
      items: { type: 'string' },
    },
  },
  required: [
    'partSummary',
    'confidenceLevel',
    'detectedFeatures',
    'materialRecommendation',
    'processRoute',
    'surfaceTreatmentIdr',
    'surfaceTreatmentNote',
    'riggingCommissioningIdr',
    'estDesignHours',
    'lineItems',
    'dfmSavingTips',
    'assumptions',
  ],
};

const VALID_PROCESS_TYPES = new Set([
  'CNC Milling',
  'CNC Turning',
  'Wirecut / EDM',
  'Welding & Fab',
  'Surface Grinding',
  'Buy / Standard',
]);

app.post('/api/analyze-cad-cost', async (req: Request, res: Response) => {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.status(500).json({ error: 'GEMINI_API_KEY belum dikonfigurasi pada server.' });
      return;
    }

    const projectCode = sanitizeText(req.body?.projectCode, 60) || 'KMIL';
    const projectType = sanitizeText(req.body?.projectType, 60) || 'SPM';
    const viewMode = req.body?.viewMode === '2d' ? '2d' : '3d';
    const fileName = sanitizeText(req.body?.fileName, 160) || 'CAD_Model';
    const material = sanitizeText(req.body?.material, 80) || 'Otomatis / Belum Pasti';
    const finishing = sanitizeText(req.body?.finishing, 120) || 'Standar / Belum ditentukan';
    const quantity = Math.max(1, Math.min(10000, Math.round(Number(req.body?.quantity) || 1)));
    const userNotes = sanitizeText(req.body?.userNotes, 2000);
    const rates = req.body?.rates || {};
    const metrics = req.body?.geometryMetrics && typeof req.body.geometryMetrics === 'object'
      ? req.body.geometryMetrics
      : null;

    const imageBase64 = typeof req.body?.imageBase64 === 'string' ? req.body.imageBase64 : '';
    const imageMimeType = typeof req.body?.imageMimeType === 'string' ? req.body.imageMimeType : '';
    const allowedImageMimes = new Set(['image/png', 'image/jpeg', 'image/webp']);
    const hasValidImage =
      imageBase64.length > 0 &&
      imageBase64.length <= 6_000_000 &&
      allowedImageMimes.has(imageMimeType);

    if (!hasValidImage && !metrics) {
      res.status(400).json({
        error: 'Tidak ada gambar 2D/3D atau metrik geometri CAD yang dapat dianalisis.',
      });
      return;
    }

    const metricsBlock = metrics
      ? [
          `METRIK GEOMETRI 3D (diekstrak langsung dari mesh CAD sebelum scaling preview):`,
          `- Bounding Box: ${Number(metrics.bboxX || 0).toFixed(1)} × ${Number(metrics.bboxY || 0).toFixed(1)} × ${Number(metrics.bboxZ || 0).toFixed(1)} ${sanitizeText(metrics.rawUnitLabel, 12) || 'unit'}`,
          `- Unit diasumsikan mm: ${metrics.unitAssumedMm ? 'Ya' : 'Tidak / Perlu Konfirmasi'}`,
          `- Volume Mesh: ${Number(metrics.volumeCm3 || 0).toFixed(1)} cm³ (closed estimate: ${metrics.isClosedEstimate ? 'Ya' : 'Tidak - gunakan sebagai perkiraan kasar'})`,
          `- Volume Bounding Box: ${Number(metrics.bboxVolumeCm3 || 0).toFixed(1)} cm³`,
          `- Luas Permukaan: ${Number(metrics.surfaceAreaCm2 || 0).toFixed(1)} cm²`,
          `- Jumlah Mesh / Sub-part: ${Math.max(1, Number(metrics.meshCount) || 1)}`,
          `- Jumlah Segitiga (triangles): ${Math.max(0, Number(metrics.triangleCount) || 0).toLocaleString('id-ID')}`,
          `- Estimasi Massa (material ${sanitizeText(metrics.selectedMaterial, 60) || material}): ${Number(metrics.estimatedMassKg || 0).toFixed(2)} kg`,
        ].join('\n')
      : `METRIK GEOMETRI 3D: Tidak tersedia (mode 2D drawing — baca dimensi langsung dari gambar jika jelas; jika buram/tidak ada skala, tandai [ASSUMPTION / PERLU KONFIRMASI]).`;

    const promptText = [
      `KONTEKS PROYEK & PERMINTAAN ANALISA BIAYA PT KMIL:`,
      `- Kode Proyek: ${projectCode}`,
      `- Jenis Proyek: ${projectType}`,
      `- Sumber Data: ${viewMode === '3d' ? 'Model 3D CAD (snapshot + metrik geometri)' : 'Drawing 2D Engineering'}`,
      `- Nama File: ${fileName}`,
      `- Material Dipilih: ${material}`,
      `- Quantity (Qty): ${quantity} unit/set`,
      `- Finishing / Heat Treatment: ${finishing}`,
      `- Catatan Tambahan User: ${userNotes || '(Tidak ada)'}`,
      ``,
      `TARIF WORKSHOP PT KMIL (referensi untuk kalkulasi aplikasi):`,
      `- CNC Milling: Rp ${Number(rates.cncMillingRate || 285000).toLocaleString('id-ID')}/jam`,
      `- CNC Turning: Rp ${Number(rates.cncTurningRate || 225000).toLocaleString('id-ID')}/jam`,
      `- Wirecut / EDM: Rp ${Number(rates.wirecutEdmRate || 340000).toLocaleString('id-ID')}/jam`,
      `- Welding & Fab: Rp ${Number(rates.weldingFabRate || 165000).toLocaleString('id-ID')}/jam`,
      `- Surface Grinding: Rp ${Number(rates.surfaceGrindRate || 210000).toLocaleString('id-ID')}/jam`,
      `- Assembly: Rp ${Number(rates.assemblyRate || 145000).toLocaleString('id-ID')}/jam`,
      `- Design Engineering: Rp ${Number(rates.designEngRate || 175000).toLocaleString('id-ID')}/jam`,
      `- Overhead Workshop: ${Number(rates.overheadPct ?? 18)}%`,
      ``,
      metricsBlock,
      ``,
      `Analisis gambar/model di atas secara teliti dan susun estimasi biaya manufaktur terperinci sesuai skema JSON. Pastikan biaya material (estMaterialIdr) dan standard part (estStandardPartIdr) dalam IDR untuk total Qty=${quantity}, sedangkan jam mesin/assembly juga total untuk Qty=${quantity} (mempertimbangkan efisiensi setup batch jika Qty > 1).`,
    ].join('\n');

    const inputPayload = hasValidImage
      ? [
          {
            type: 'image' as const,
            mime_type: imageMimeType as 'image/png' | 'image/jpeg' | 'image/webp',
            data: imageBase64,
          },
          {
            type: 'text' as const,
            text: promptText,
          },
        ]
      : promptText;

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: inputPayload,
      system_instruction: CAD_COST_SYSTEM_INSTRUCTION,
      generation_config: { thinking_level: 'low' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: CAD_COST_JSON_SCHEMA,
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({ error: 'Respons analisa AI kosong. Silakan coba lagi.' });
      return;
    }

    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      res.status(502).json({ error: 'Format JSON analisa biaya dari AI tidak valid.' });
      return;
    }

    const rawItems = Array.isArray(parsed.lineItems) ? parsed.lineItems : [];
    const safeLineItems = rawItems.slice(0, 10).map((item, idx) => {
      const it = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
      const proc = String(it.processType || 'CNC Milling');
      return {
        code: sanitizeText(it.code, 20) || `${idx + 1}.0`,
        partName: sanitizeText(it.partName, 120) || `Komponen ${idx + 1}`,
        processType: VALID_PROCESS_TYPES.has(proc) ? proc : 'CNC Milling',
        materialSpec: sanitizeText(it.materialSpec, 80) || material,
        estMaterialIdr: Math.max(0, Math.min(50_000_000_000, Math.round(Number(it.estMaterialIdr) || 0))),
        estMachiningHours: Math.max(0, Math.min(10_000, Math.round((Number(it.estMachiningHours) || 0) * 10) / 10)),
        estStandardPartIdr: Math.max(0, Math.min(50_000_000_000, Math.round(Number(it.estStandardPartIdr) || 0))),
        estAssemblyHours: Math.max(0, Math.min(10_000, Math.round((Number(it.estAssemblyHours) || 0) * 10) / 10)),
        gdtNote: sanitizeText(it.gdtNote, 300) || '[ASSUMPTION / PERLU KONFIRMASI]',
        costDriverNote: sanitizeText(it.costDriverNote, 400) || '',
        hasAssumption: Boolean(it.hasAssumption),
      };
    });

    const conf = String(parsed.confidenceLevel || 'Sedang');
    const safeEstimate = {
      partSummary: sanitizeText(parsed.partSummary, 1600),
      confidenceLevel: conf === 'Tinggi' || conf === 'Rendah' ? conf : 'Sedang',
      detectedFeatures: Array.isArray(parsed.detectedFeatures)
        ? parsed.detectedFeatures.slice(0, 10).map((f) => sanitizeText(String(f), 240)).filter(Boolean)
        : [],
      materialRecommendation: sanitizeText(parsed.materialRecommendation, 900),
      processRoute: sanitizeText(parsed.processRoute, 700),
      surfaceTreatmentIdr: Math.max(0, Math.min(50_000_000_000, Math.round(Number(parsed.surfaceTreatmentIdr) || 0))),
      surfaceTreatmentNote: sanitizeText(parsed.surfaceTreatmentNote, 700),
      riggingCommissioningIdr: Math.max(0, Math.min(50_000_000_000, Math.round(Number(parsed.riggingCommissioningIdr) || 0))),
      estDesignHours: Math.max(0, Math.min(2000, Math.round((Number(parsed.estDesignHours) || 0) * 10) / 10)),
      lineItems: safeLineItems,
      dfmSavingTips: Array.isArray(parsed.dfmSavingTips)
        ? parsed.dfmSavingTips.slice(0, 8).map((t) => sanitizeText(String(t), 500)).filter(Boolean)
        : [],
      assumptions: Array.isArray(parsed.assumptions)
        ? parsed.assumptions.slice(0, 10).map((a) => sanitizeText(String(a), 500)).filter(Boolean)
        : [],
    };

    res.json({ estimate: safeEstimate });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Terjadi kesalahan pada layanan analisa AI.';
    console.error('analyze-cad-cost error:', message);
    if (message.includes('PERMISSION_DENIED') || message.includes('API_KEY_INVALID')) {
      res.status(403).json({
        error: 'Kunci API Gemini tidak valid atau belum aktif. Periksa panel Settings > Secrets.',
      });
      return;
    }
    if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
      res.status(429).json({
        error: 'Kuota API Gemini sedang penuh. Coba beberapa saat lagi.',
      });
      return;
    }
    res.status(500).json({ error: `Gagal menganalisa gambar CAD: ${message}` });
  }
});

async function setupServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Design DFMA Studio server listening on http://localhost:${PORT}`);
  });
}

setupServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
