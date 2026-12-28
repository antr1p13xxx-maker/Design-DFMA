import { GoogleGenAI } from '@google/genai';

export interface HandlerResult {
  status: number;
  body: Record<string, unknown>;
}

function getAiClient(): GoogleGenAI {
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function sanitizeText(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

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
8. Tulis setiap poin secara padat, ringkas, dan langsung ke inti teknis lantai produksi (1-2 kalimat per field) agar respons cepat dan siap dieksekusi.`;

const BRIEF_JSON_SCHEMA = {
  type: 'object',
  properties: {
    executiveSummary: {
      type: 'string',
      description: 'Ringkasan ruang lingkup, sasaran teknis, dan prioritas kritis dalam 2-3 kalimat padat.',
    },
    constraints: {
      type: 'array',
      description: 'Constraint Lock yang tidak boleh meleset. 3 sampai 5 item ringkas.',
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
      description: 'Daftar data yang kurang dengan tag [ASSUMPTION / PERLU KONFIRMASI]. 3 sampai 5 item ringkas.',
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
      description: 'Analisis terpisah DFM, DFA, dan DFMA. 3 sampai 4 item ringkas.',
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
      description: 'Risiko kritis dipetakan ke pilar 4M. 3 sampai 4 item ringkas.',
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
      description: 'Pecahan sub-assembly bernomor (1.0_Main Frame, 2.0_..., dst). Tepat 4 item dengan maks 3 checklist singkat per item.',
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
      description: 'Tahapan Gate Review dan Definition of Done sebelum drawing release ke workshop. 3 sampai 4 item ringkas.',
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
  },
  required: [
    'executiveSummary',
    'constraints',
    'assumptions',
    'dfmaItems',
    'redFlags',
    'tasks',
    'gateReviews',
  ],
};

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

function mapAiError(err: unknown, contextLabel: string): HandlerResult {
  const message = err instanceof Error ? err.message : 'Terjadi kesalahan pada layanan AI.';
  console.error(`${contextLabel} error:`, message);
  if (message.includes('PERMISSION_DENIED') || message.includes('API_KEY_INVALID')) {
    return {
      status: 403,
      body: { error: 'Kunci API Gemini tidak valid atau belum aktif. Periksa konfigurasi environment variable GEMINI_API_KEY.' },
    };
  }
  if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
    return {
      status: 429,
      body: { error: 'Kuota API Gemini sedang penuh. Coba beberapa saat lagi.' },
    };
  }
  return {
    status: 500,
    body: { error: `Gagal memproses ${contextLabel}: ${message}` },
  };
}

export async function runGenerateBrief(body: Record<string, unknown> | null | undefined): Promise<HandlerResult> {
  try {
    if (!process.env.GEMINI_API_KEY) {
      return { status: 500, body: { error: 'GEMINI_API_KEY belum dikonfigurasi pada server.' } };
    }

    const input = body || {};
    const customerName = sanitizeText(input.customerName, 120);
    const projectTitle = sanitizeText(input.projectTitle, 160);
    const projectType = sanitizeText(input.projectType, 60) || 'SPM';
    const leadTimeWeeks = Math.max(0.5, Math.min(520, Number(input.leadTimeWeeks) || 4));
    const targetBudgetIdr = Math.max(0, Math.min(100_000_000_000, Number(input.targetBudgetIdr) || 0));
    const cadSoftware = sanitizeText(input.cadSoftware, 80) || 'SolidWorks';
    const camSoftware = sanitizeText(input.camSoftware, 80) || 'Mastercam';
    const rawGembaNotes = sanitizeText(input.rawGembaNotes, 8000);
    const imageBase64 = typeof input.imageBase64 === 'string' ? input.imageBase64 : '';
    const imageMimeType = typeof input.imageMimeType === 'string' ? input.imageMimeType : '';

    if (!customerName || !projectTitle || rawGembaNotes.length < 10) {
      return {
        status: 400,
        body: { error: 'Mohon isi nama customer, judul proyek, dan catatan data minimal 10 karakter.' },
      };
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
      `Buat Engineering Work Brief inti secara ringkas dan padat sesuai skema JSON (constraints, assumptions, dfmaItems, redFlags, 4 sub-assembly tasks dengan estimasi biaya IDR & maks 3 checklist singkat per task, dan 3-4 gateReviews). Pastikan data yang tidak disebutkan di catatan mentah ditandai eksplisit sebagai [ASSUMPTION / PERLU KONFIRMASI].`,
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

    const ai = getAiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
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
      return { status: 502, body: { error: 'Respons AI kosong. Silakan coba lagi.' } };
    }

    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      return { status: 502, body: { error: 'Format JSON dari AI tidak valid. Silakan ulangi proses.' } };
    }

    return { status: 200, body: { brief: parsed } };
  } catch (err) {
    return mapAiError(err, 'generate-brief');
  }
}

export async function runAnalyzeCadCost(body: Record<string, unknown> | null | undefined): Promise<HandlerResult> {
  try {
    if (!process.env.GEMINI_API_KEY) {
      return { status: 500, body: { error: 'GEMINI_API_KEY belum dikonfigurasi pada server.' } };
    }

    const input = body || {};
    const projectCode = sanitizeText(input.projectCode, 60) || 'KMIL';
    const projectType = sanitizeText(input.projectType, 60) || 'SPM';
    const viewMode = input.viewMode === '2d' ? '2d' : '3d';
    const fileName = sanitizeText(input.fileName, 160) || 'CAD_Model';
    const material = sanitizeText(input.material, 80) || 'Otomatis / Belum Pasti';
    const finishing = sanitizeText(input.finishing, 120) || 'Standar / Belum ditentukan';
    const quantity = Math.max(1, Math.min(10000, Math.round(Number(input.quantity) || 1)));
    const userNotes = sanitizeText(input.userNotes, 2000);
    const rates = (input.rates && typeof input.rates === 'object' ? input.rates : {}) as Record<string, unknown>;
    const metrics = input.geometryMetrics && typeof input.geometryMetrics === 'object'
      ? (input.geometryMetrics as Record<string, unknown>)
      : null;

    const imageBase64 = typeof input.imageBase64 === 'string' ? input.imageBase64 : '';
    const imageMimeType = typeof input.imageMimeType === 'string' ? input.imageMimeType : '';
    const allowedImageMimes = new Set(['image/png', 'image/jpeg', 'image/webp']);
    const hasValidImage =
      imageBase64.length > 0 &&
      imageBase64.length <= 6_000_000 &&
      allowedImageMimes.has(imageMimeType);

    if (!hasValidImage && !metrics) {
      return {
        status: 400,
        body: { error: 'Tidak ada gambar 2D/3D atau metrik geometri CAD yang dapat dianalisis.' },
      };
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

    const ai = getAiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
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
      return { status: 502, body: { error: 'Respons analisa AI kosong. Silakan coba lagi.' } };
    }

    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      return { status: 502, body: { error: 'Format JSON analisa biaya dari AI tidak valid.' } };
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

    return { status: 200, body: { estimate: safeEstimate } };
  } catch (err) {
    return mapAiError(err, 'analyze-cad-cost');
  }
}

const VALID_PROJECT_TYPES = new Set([
  'SPM',
  'Jig & Fixture',
  'Dies',
  'Precision Machining',
  'Conveyor & Automation',
]);

const VALID_CAD_OPTIONS = new Set([
  'SolidWorks',
  'Autodesk Inventor',
  'Siemens NX',
  'SolidWorks + ANSYS',
  'Siemens NX + ANSYS',
]);

const VALID_CAM_OPTIONS = new Set([
  'Mastercam',
  'PowerMill',
  'Mastercam / PowerMill',
]);

const VALID_FOUR_M = new Set(['Man', 'Machine', 'Method', 'Material']);
const VALID_PRIORITIES = new Set(['Critical', 'High', 'Medium']);
const VALID_MAKE_OR_BUY = new Set(['Make', 'Buy', 'Hybrid']);

const AUTOFILL_META_SCHEMA = {
  type: 'object',
  properties: {
    customerName: { type: 'string', description: 'Nama perusahaan/customer jika disebut, kosongkan jika tidak ada.' },
    projectTitle: { type: 'string', description: 'Judul proyek ringkas dan profesional berdasarkan isi catatan/gambar.' },
    projectType: {
      type: 'string',
      enum: ['SPM', 'Jig & Fixture', 'Dies', 'Precision Machining', 'Conveyor & Automation'],
    },
    leadTimeWeeks: { type: 'number', description: 'Target lead time dalam minggu jika disebut, isi 0 jika tidak ada.' },
    targetBudgetIdr: { type: 'number', description: 'Target budget dalam Rupiah (angka murni) jika disebut, isi 0 jika tidak ada.' },
    cadSoftware: {
      type: 'string',
      enum: ['SolidWorks', 'Autodesk Inventor', 'Siemens NX', 'SolidWorks + ANSYS', 'Siemens NX + ANSYS'],
    },
    camSoftware: {
      type: 'string',
      enum: ['Mastercam', 'PowerMill', 'Mastercam / PowerMill'],
    },
    extractedNotes: {
      type: 'string',
      description: 'Ringkasan poin teknis rapi dari foto/sketsa atau catatan mentah. Jangan mengarang angka yang tidak tertulis.',
    },
    missingFields: {
      type: 'array',
      description: 'Daftar field yang belum ada di input sehingga perlu dikonfirmasi user.',
      items: { type: 'string' },
    },
  },
  required: [
    'customerName',
    'projectTitle',
    'projectType',
    'leadTimeWeeks',
    'targetBudgetIdr',
    'cadSoftware',
    'camSoftware',
    'extractedNotes',
    'missingFields',
  ],
};

export async function runAutofillProjectMeta(body: Record<string, unknown> | null | undefined): Promise<HandlerResult> {
  try {
    if (!process.env.GEMINI_API_KEY) {
      return { status: 500, body: { error: 'GEMINI_API_KEY belum dikonfigurasi pada server.' } };
    }

    const input = body || {};
    const rawGembaNotes = sanitizeText(input.rawGembaNotes, 8000);
    const imageBase64 = typeof input.imageBase64 === 'string' ? input.imageBase64 : '';
    const imageMimeType = typeof input.imageMimeType === 'string' ? input.imageMimeType : '';
    const allowedImageMimes = new Set(['image/png', 'image/jpeg', 'image/webp']);
    const hasValidImage =
      imageBase64.length > 0 &&
      imageBase64.length <= 6_000_000 &&
      allowedImageMimes.has(imageMimeType);

    if (rawGembaNotes.length < 5 && !hasValidImage) {
      return {
        status: 400,
        body: { error: 'Tempel catatan customer/WA atau lampirkan foto/sketsa terlebih dahulu.' },
      };
    }

    const promptText = [
      `Ekstrak metadata proyek PT KMIL dari catatan mentah / transkrip chat WA / foto sketsa berikut.`,
      `Aturan keras:`,
      `1. Jangan mengarang nama customer, budget, atau lead time jika tidak disebut. Jika tidak ada, isi customerName="", leadTimeWeeks=0, targetBudgetIdr=0, dan catat di missingFields.`,
      `2. Buat projectTitle teknis yang jelas dan ringkas jika deskripsi proyek cukup jelas.`,
      `3. Pilih projectType, cadSoftware, dan camSoftware yang paling sesuai konteks.`,
      `4. Isi extractedNotes dengan poin-poin teknis yang terbaca dari catatan dan/atau foto (tandai info buram/belum pasti dengan [ASSUMPTION / PERLU KONFIRMASI]).`,
      ``,
      `CATATAN INPUT:`,
      rawGembaNotes || '(Tidak ada teks, baca langsung dari gambar lampiran.)',
    ].join('\n');

    const inputPayload = hasValidImage
      ? [
          {
            type: 'image' as const,
            mime_type: imageMimeType as 'image/png' | 'image/jpeg' | 'image/webp',
            data: imageBase64,
          },
          { type: 'text' as const, text: promptText },
        ]
      : promptText;

    const ai = getAiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      input: inputPayload,
      system_instruction:
        'Anda adalah asisten Senior Engineering Manager PT KMIL. Ekstrak metadata proyek secara akurat dalam JSON valid tanpa teks tambahan.',
      generation_config: { thinking_level: 'low' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: AUTOFILL_META_SCHEMA,
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      return { status: 502, body: { error: 'Respons AI kosong. Silakan coba lagi.' } };
    }

    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      return { status: 502, body: { error: 'Format JSON dari AI tidak valid.' } };
    }

    const pt = sanitizeText(parsed.projectType, 60);
    const cad = sanitizeText(parsed.cadSoftware, 60);
    const cam = sanitizeText(parsed.camSoftware, 60);
    const rawLead = Number(parsed.leadTimeWeeks);
    const rawBudget = Number(parsed.targetBudgetIdr);

    return {
      status: 200,
      body: {
        meta: {
          customerName: sanitizeText(parsed.customerName, 120),
          projectTitle: sanitizeText(parsed.projectTitle, 160),
          projectType: VALID_PROJECT_TYPES.has(pt) ? pt : 'SPM',
          leadTimeWeeks: rawLead > 0 ? Math.min(520, Math.round(rawLead * 2) / 2) : 0,
          targetBudgetIdr: rawBudget > 0 ? Math.min(100_000_000_000, Math.round(rawBudget)) : 0,
          cadSoftware: VALID_CAD_OPTIONS.has(cad) ? cad : 'SolidWorks',
          camSoftware: VALID_CAM_OPTIONS.has(cam) ? cam : 'Mastercam',
          extractedNotes: sanitizeText(parsed.extractedNotes, 4000),
          missingFields: Array.isArray(parsed.missingFields)
            ? parsed.missingFields.slice(0, 8).map((m) => sanitizeText(String(m), 120)).filter(Boolean)
            : [],
        },
      },
    };
  } catch (err) {
    return mapAiError(err, 'autofill-project-meta');
  }
}

const DFMA_ASSIST_SCHEMA = {
  type: 'object',
  properties: {
    items: {
      type: 'array',
      description: '2 sampai 4 baris analisis DFM/DFA/DFMA baru yang tidak duplikat.',
      items: {
        type: 'object',
        properties: {
          area: { type: 'string' },
          dfmNote: { type: 'string' },
          dfaNote: { type: 'string' },
          dfmaTradeOff: { type: 'string' },
          makeOrBuy: { type: 'string', enum: ['Make', 'Buy', 'Hybrid'] },
          estimatedSavingNote: { type: 'string' },
        },
        required: ['area', 'dfmNote', 'dfaNote', 'dfmaTradeOff', 'makeOrBuy', 'estimatedSavingNote'],
      },
    },
  },
  required: ['items'],
};

const TASKS_ASSIST_SCHEMA = {
  type: 'object',
  properties: {
    items: {
      type: 'array',
      description: '2 sampai 4 usulan sub-assembly / tugas baru yang tidak duplikat.',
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
          checklist: { type: 'array', items: { type: 'string' } },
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
  },
  required: ['items'],
};

const GUIDE_SCHEMAS: Record<string, Record<string, unknown>> = {
  fmea: {
    type: 'object',
    properties: {
      items: {
        type: 'array',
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
    },
    required: ['items'],
  },
  pokaYoke: {
    type: 'object',
    properties: {
      items: {
        type: 'array',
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
    },
    required: ['items'],
  },
  toleranceFea: {
    type: 'object',
    properties: {
      items: {
        type: 'array',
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
    },
    required: ['items'],
  },
  safety: {
    type: 'object',
    properties: {
      items: {
        type: 'array',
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
    },
    required: ['items'],
  },
  maintainability: {
    type: 'object',
    properties: {
      items: {
        type: 'array',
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
    },
    required: ['items'],
  },
  cycleTime: {
    type: 'object',
    properties: {
      items: {
        type: 'array',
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
    },
    required: ['items'],
  },
  ctq: {
    type: 'object',
    properties: {
      items: {
        type: 'array',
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
    },
    required: ['items'],
  },
  siteReadiness: {
    type: 'object',
    properties: {
      items: {
        type: 'array',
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
    required: ['items'],
  },
};

const GUIDE_LABELS: Record<string, string> = {
  fmea: 'DFMEA / PFMEA',
  pokaYoke: 'Poka-Yoke (Mistake-Proofing)',
  toleranceFea: 'Tolerance Stack-Up & FEA',
  safety: 'Safety ISO 12100, Ergonomi & LOTO',
  maintainability: 'Maintainability / Wear Parts (DFS)',
  cycleTime: 'Cycle Time Breakdown',
  ctq: 'CTQ & QC Inspection Plan',
  siteReadiness: 'Site Readiness & Utility Hook-up',
};

export async function runAssistSection(body: Record<string, unknown> | null | undefined): Promise<HandlerResult> {
  try {
    if (!process.env.GEMINI_API_KEY) {
      return { status: 500, body: { error: 'GEMINI_API_KEY belum dikonfigurasi pada server.' } };
    }

    const input = body || {};
    const section = String(input.section || '');
    if (section !== 'dfma' && section !== 'tasks' && section !== 'guides') {
      return { status: 400, body: { error: 'Tipe section tidak valid (gunakan dfma, tasks, atau guides).' } };
    }

    const guideCategory = sanitizeText(input.guideCategory, 40) || 'fmea';
    if (section === 'guides' && !GUIDE_SCHEMAS[guideCategory]) {
      return { status: 400, body: { error: 'Kategori panduan tidak valid.' } };
    }

    const ctx = (input.projectContext && typeof input.projectContext === 'object'
      ? input.projectContext
      : {}) as Record<string, unknown>;
    const existing = Array.isArray(input.existingSummary)
      ? input.existingSummary.slice(0, 20).map((s) => sanitizeText(String(s), 160)).filter(Boolean)
      : [];
    const userInstruction = sanitizeText(input.userInstruction, 1200);
    const nextCodeHint = sanitizeText(input.nextCodeHint, 20) || '';

    const sectionLabel =
      section === 'dfma'
        ? 'Baris Analisis DFM / DFA / DFMA'
        : section === 'tasks'
          ? `Sub-Assembly / Tugas Baru (mulai kode dari ${nextCodeHint || 'nomor berikutnya'})`
          : `Item Panduan Rekayasa: ${GUIDE_LABELS[guideCategory]}`;

    const promptText = [
      `KONTEKS PROYEK PT KMIL:`,
      `- Kode: ${sanitizeText(ctx.code, 40) || '-'}`,
      `- Customer: ${sanitizeText(ctx.customerName, 120) || '-'}`,
      `- Judul Proyek: ${sanitizeText(ctx.projectTitle, 160) || '-'}`,
      `- Jenis: ${sanitizeText(ctx.projectType, 60) || 'SPM'} | Lead Time: ${Number(ctx.leadTimeWeeks) || 0} mgg | Budget: Rp ${Number(ctx.targetBudgetIdr || 0).toLocaleString('id-ID')}`,
      `- CAD/CAM: ${sanitizeText(ctx.cadSoftware, 60) || 'SolidWorks'} / ${sanitizeText(ctx.camSoftware, 60) || 'Mastercam'}`,
      `- Ringkasan Brief: ${sanitizeText(ctx.executiveSummary, 1000) || '-'}`,
      `- Catatan Data Lapangan: ${sanitizeText(ctx.rawGembaNotes, 2000) || '-'}`,
      ``,
      `ITEM YANG SUDAH ADA (JANGAN DUPLIKASI):`,
      existing.length > 0 ? existing.map((e, i) => `${i + 1}. ${e}`).join('\n') : '(Belum ada)',
      ``,
      `INSTRUKSI TAMBAHAN USER:`,
      userInstruction || 'Lengkapi bagian yang paling kritis dan bernilai tinggi untuk proyek ini.',
      ``,
      `Buatkan 2 sampai 4 item baru untuk: ${sectionLabel}. Tandai data yang belum pasti dengan [ASSUMPTION / PERLU KONFIRMASI]. Jangan mengulang item yang sudah ada.`,
    ].join('\n');

    const schema =
      section === 'dfma'
        ? DFMA_ASSIST_SCHEMA
        : section === 'tasks'
          ? TASKS_ASSIST_SCHEMA
          : GUIDE_SCHEMAS[guideCategory];

    const ai = getAiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      input: promptText,
      system_instruction: KMIL_SYSTEM_INSTRUCTION,
      generation_config: { thinking_level: 'low' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema,
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      return { status: 502, body: { error: 'Respons AI kosong. Silakan coba lagi.' } };
    }

    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      return { status: 502, body: { error: 'Format JSON dari AI tidak valid.' } };
    }

    const rawItems = Array.isArray(parsed.items) ? parsed.items.slice(0, 6) : [];
    if (section === 'dfma') {
      const items = rawItems.map((entry) => {
        const it = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
        const mob = sanitizeText(it.makeOrBuy, 16);
        return {
          area: sanitizeText(it.area, 120) || 'Sub-Assembly',
          dfmNote: sanitizeText(it.dfmNote, 500),
          dfaNote: sanitizeText(it.dfaNote, 500),
          dfmaTradeOff: sanitizeText(it.dfmaTradeOff, 500),
          makeOrBuy: VALID_MAKE_OR_BUY.has(mob) ? mob : 'Make',
          estimatedSavingNote: sanitizeText(it.estimatedSavingNote, 300),
          status: 'Open',
        };
      });
      return { status: 200, body: { section: 'dfma', items } };
    }

    if (section === 'tasks') {
      const items = rawItems.map((entry, idx) => {
        const it = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
        const fm = sanitizeText(it.fourMPillar, 20);
        const pr = sanitizeText(it.priority, 20);
        const proc = sanitizeText(it.estProcessType, 40);
        return {
          code: sanitizeText(it.code, 20) || `${idx + 1}.0`,
          subAssemblyName: sanitizeText(it.subAssemblyName, 100) || `Sub-Assembly ${idx + 1}`,
          title: sanitizeText(it.title, 140) || `Tugas Desain ${idx + 1}`,
          description: sanitizeText(it.description, 800),
          fourMPillar: VALID_FOUR_M.has(fm) ? fm : 'Method',
          priority: VALID_PRIORITIES.has(pr) ? pr : 'High',
          cadTool: sanitizeText(it.cadTool, 60) || sanitizeText(ctx.cadSoftware, 60) || 'SolidWorks',
          gdtNote: sanitizeText(it.gdtNote, 240) || '[ASSUMPTION / PERLU KONFIRMASI]',
          picPrimary: sanitizeText(it.picPrimary, 80) || 'Engineer 1',
          picBackup: sanitizeText(it.picBackup, 80) || 'Lead Engineer',
          deadlineOffsetDays: Math.max(1, Math.min(365, Math.round(Number(it.deadlineOffsetDays) || 7))),
          checklist: Array.isArray(it.checklist)
            ? it.checklist.slice(0, 8).map((c) => sanitizeText(String(c), 180)).filter(Boolean)
            : [],
          estMaterialIdr: Math.max(0, Math.min(50_000_000_000, Math.round(Number(it.estMaterialIdr) || 0))),
          estMachiningHours: Math.max(0, Math.min(5000, Math.round((Number(it.estMachiningHours) || 0) * 10) / 10)),
          estProcessType: VALID_PROCESS_TYPES.has(proc) ? proc : 'CNC Milling',
          estStandardPartIdr: Math.max(0, Math.min(50_000_000_000, Math.round(Number(it.estStandardPartIdr) || 0))),
          estAssemblyHours: Math.max(0, Math.min(5000, Math.round((Number(it.estAssemblyHours) || 0) * 10) / 10)),
          hasAssumption: Boolean(it.hasAssumption),
        };
      });
      return { status: 200, body: { section: 'tasks', items } };
    }

    return { status: 200, body: { section: 'guides', guideCategory, items: rawItems } };
  } catch (err) {
    return mapAiError(err, 'assist-section');
  }
}

const ENHANCE_SUMMARY_SCHEMA = {
  type: 'object',
  properties: {
    suggestions: {
      type: 'array',
      description: '3 opsi Ringkasan Eksekutif PT KMIL siap pakai sesuai mode yang diminta.',
      items: {
        type: 'object',
        properties: {
          label: { type: 'string', description: 'Label singkat opsi, mis. Teknis Lengkap, Ringkas Manajemen, Fokus Biaya & Risiko' },
          text: { type: 'string', description: 'Teks Ringkasan Eksekutif (maks 1600 karakter).' },
        },
        required: ['label', 'text'],
      },
    },
  },
  required: ['suggestions'],
};

export async function runEnhanceSummary(body: Record<string, unknown> | null | undefined): Promise<HandlerResult> {
  try {
    if (!process.env.GEMINI_API_KEY) {
      return { status: 500, body: { error: 'GEMINI_API_KEY belum dikonfigurasi pada server.' } };
    }

    const input = body || {};
    const modeRaw = sanitizeText(input.mode, 30) || 'suggest';
    const currentText = sanitizeText(input.currentSummary, 2000);
    const userFocus = sanitizeText(input.userFocus, 600);
    const ctx = (input.projectContext && typeof input.projectContext === 'object'
      ? input.projectContext
      : {}) as Record<string, unknown>;

    const modeGuidance: Record<string, string> = {
      suggest:
        'Buatkan 3 variasi Ringkasan Eksekutif baru yang profesional dari konteks proyek: (1) Teknis Seimbang, (2) Ringkas untuk Manajemen, (3) Fokus DFMA, Biaya & Lead Time.',
      expand:
        'Kembangkan draf Ringkasan Eksekutif saat ini agar lebih matang, tegas, dan operasional (mencakup ruang lingkup, sasaran teknis/cycle time, prioritas DFMA/4M, batasan biaya & lead time, serta poin yang perlu dikonfirmasi). Buat 3 opsi pengembangan.',
      concise:
        'Padatkan Ringkasan Eksekutif saat ini menjadi 1-2 kalimat super tajam siap presentasi ke manajemen/customer. Buat 3 opsi ringkas.',
      cost_risk:
        'Arahkan ulang Ringkasan Eksekutif agar menonjolkan kontrol biaya (target budget, make-vs-buy, risiko rework), mitigasi risiko 4M kritis, dan pengamanan jadwal lead time. Buat 3 opsi.',
    };

    const promptText = [
      `KONTEKS PROYEK PT KMIL:`,
      `- Kode: ${sanitizeText(ctx.code, 40) || '-'}`,
      `- Customer: ${sanitizeText(ctx.customerName, 120) || '-'}`,
      `- Judul Proyek: ${sanitizeText(ctx.projectTitle, 160) || '-'}`,
      `- Jenis: ${sanitizeText(ctx.projectType, 60) || 'SPM'} | Lead Time: ${Number(ctx.leadTimeWeeks) || 0} minggu | Target Budget: ${Number(ctx.targetBudgetIdr || 0) > 0 ? `Rp ${Number(ctx.targetBudgetIdr).toLocaleString('id-ID')}` : '[ASSUMPTION / PERLU KONFIRMASI]'}`,
      `- CAD/CAM: ${sanitizeText(ctx.cadSoftware, 60) || 'SolidWorks'} / ${sanitizeText(ctx.camSoftware, 60) || 'Mastercam'}`,
      `- Ringkasan Constraint Lock: ${sanitizeText(ctx.constraintsSummary, 800) || '-'}`,
      `- Asumsi Belum Konfirmasi: ${sanitizeText(ctx.assumptionsSummary, 800) || '-'}`,
      `- Risiko 4M Utama: ${sanitizeText(ctx.redFlagsSummary, 800) || '-'}`,
      `- Catatan Data Lapangan: ${sanitizeText(ctx.rawGembaNotes, 2000) || '-'}`,
      ``,
      `DRAF RINGKASAN EKSEKUTIF SAAT INI:`,
      currentText || '(Kosong)',
      ``,
      userFocus ? `ARAHAN TAMBAHAN USER: ${userFocus}\n` : '',
      `TUGAS: ${modeGuidance[modeRaw] || modeGuidance.suggest}`,
      `Aturan keras: Jangan mengarang spesifikasi/angka yang tidak ada di input; jika belum pasti, tandai singkat dengan [ASSUMPTION / PERLU KONFIRMASI]. Maksimal 1500 karakter per opsi. Gunakan Bahasa Indonesia teknis yang lugas.`,
    ].join('\n');

    const ai = getAiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      input: promptText,
      system_instruction:
        'Anda adalah Senior Mechanical Engineering Manager PT KMIL. Berikan tepat 3 opsi Ringkasan Eksekutif dalam JSON valid tanpa teks tambahan.',
      generation_config: { thinking_level: 'low' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: ENHANCE_SUMMARY_SCHEMA,
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      return { status: 502, body: { error: 'Respons AI kosong. Silakan coba lagi.' } };
    }

    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      return { status: 502, body: { error: 'Format JSON dari AI tidak valid.' } };
    }

    const rawList = Array.isArray(parsed.suggestions) ? parsed.suggestions : [];
    const suggestions = rawList
      .slice(0, 4)
      .map((item, idx) => {
        const it = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
        return {
          label: sanitizeText(it.label, 60) || `Opsi ${idx + 1}`,
          text: sanitizeText(it.text, 1800),
        };
      })
      .filter((s) => s.text.length > 0);

    return { status: 200, body: { suggestions } };
  } catch (err) {
    return mapAiError(err, 'enhance-summary');
  }
}

const REEVALUATE_BRIEF_SCHEMA = {
  type: 'object',
  properties: {
    constraints: {
      type: 'array',
      description: 'Constraint Lock yang selaras dengan Ringkasan Eksekutif terbaru. 3 sampai 6 item.',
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
      description: 'Daftar asumsi yang masih perlu dikonfirmasi sesuai Ringkasan Eksekutif terbaru. 2 sampai 6 item.',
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
      description: 'Matriks DFM/DFA/DFMA yang diperbarui agar selaras dengan Ringkasan Eksekutif terbaru. 3 sampai 5 item.',
      items: {
        type: 'object',
        properties: {
          area: { type: 'string' },
          dfmNote: { type: 'string' },
          dfaNote: { type: 'string' },
          dfmaTradeOff: { type: 'string' },
          makeOrBuy: { type: 'string', enum: ['Make', 'Buy', 'Hybrid'] },
          estimatedSavingNote: { type: 'string' },
        },
        required: ['area', 'dfmNote', 'dfaNote', 'dfmaTradeOff', 'makeOrBuy', 'estimatedSavingNote'],
      },
    },
    redFlags: {
      type: 'array',
      description: 'Risiko kritis 4M yang diperbarui. 3 sampai 5 item.',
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
    gateReviews: {
      type: 'array',
      description: 'Tahapan Gate Review yang selaras dengan Ringkasan Eksekutif terbaru. 3 sampai 4 item.',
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
  },
  required: ['constraints', 'assumptions', 'dfmaItems', 'redFlags', 'gateReviews'],
};

export async function runReevaluateBrief(body: Record<string, unknown> | null | undefined): Promise<HandlerResult> {
  try {
    if (!process.env.GEMINI_API_KEY) {
      return { status: 500, body: { error: 'GEMINI_API_KEY belum dikonfigurasi pada server.' } };
    }

    const input = body || {};
    const ctx = (input.projectContext && typeof input.projectContext === 'object'
      ? input.projectContext
      : {}) as Record<string, unknown>;
    const executiveSummary = sanitizeText(ctx.executiveSummary, 2000);
    if (executiveSummary.length < 10) {
      return { status: 400, body: { error: 'Ringkasan Eksekutif minimal 10 karakter untuk dievaluasi ulang.' } };
    }

    const promptText = [
      `EVALUASI ULANG & SINKRONKAN DATA BRIEF PROYEK PT KMIL:`,
      `- Kode: ${sanitizeText(ctx.code, 40) || '-'}`,
      `- Customer: ${sanitizeText(ctx.customerName, 120) || '-'}`,
      `- Judul Proyek: ${sanitizeText(ctx.projectTitle, 160) || '-'}`,
      `- Jenis: ${sanitizeText(ctx.projectType, 60) || 'SPM'} | Lead Time: ${Number(ctx.leadTimeWeeks) || 0} mgg | Target Budget: ${Number(ctx.targetBudgetIdr || 0) > 0 ? `Rp ${Number(ctx.targetBudgetIdr).toLocaleString('id-ID')}` : '[ASSUMPTION / PERLU KONFIRMASI]'}`,
      `- CAD/CAM: ${sanitizeText(ctx.cadSoftware, 60) || 'SolidWorks'} / ${sanitizeText(ctx.camSoftware, 60) || 'Mastercam'}`,
      ``,
      `RINGKASAN EKSEKUTIF TERBARU (SUMBER ACUAN UTAMA):`,
      executiveSummary,
      ``,
      `CATATAN DATA LAPANGAN:`,
      sanitizeText(ctx.rawGembaNotes, 2000) || '(Tidak ada catatan tambahan)',
      ``,
      `TUGAS: Evaluasi ulang dan selaraskan constraints, assumptions, dfmaItems, redFlags, dan gateReviews agar 100% konsisten dengan Ringkasan Eksekutif terbaru di atas. Tulis ringkas, tegas, dan tandai hal yang belum pasti dengan [ASSUMPTION / PERLU KONFIRMASI].`,
    ].join('\n');

    const ai = getAiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      input: promptText,
      system_instruction: KMIL_SYSTEM_INSTRUCTION,
      generation_config: { thinking_level: 'low' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: REEVALUATE_BRIEF_SCHEMA,
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      return { status: 502, body: { error: 'Respons AI kosong. Silakan coba lagi.' } };
    }

    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      return { status: 502, body: { error: 'Format JSON evaluasi ulang dari AI tidak valid.' } };
    }

    return {
      status: 200,
      body: {
        refreshed: {
          constraints: Array.isArray(parsed.constraints) ? parsed.constraints.slice(0, 12) : [],
          assumptions: Array.isArray(parsed.assumptions) ? parsed.assumptions.slice(0, 12) : [],
          dfmaItems: Array.isArray(parsed.dfmaItems) ? parsed.dfmaItems.slice(0, 12) : [],
          redFlags: Array.isArray(parsed.redFlags) ? parsed.redFlags.slice(0, 12) : [],
          gateReviews: Array.isArray(parsed.gateReviews) ? parsed.gateReviews.slice(0, 8) : [],
        },
      },
    };
  } catch (err) {
    return mapAiError(err, 'reevaluate-brief');
  }
}
