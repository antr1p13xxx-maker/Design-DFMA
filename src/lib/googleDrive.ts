import { DriveCadFile } from '../types/engineering';

const DRIVE_API = 'https://www.googleapis.com/drive/v3';
const DRIVE_UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3';
const STUDIO_FOLDER_NAME = 'Design DFMA Studio CAD';

export class DriveApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function handleDriveResponse(res: Response, fallbackMsg: string): Promise<Response> {
  if (res.ok) return res;
  if (res.status === 401) {
    throw new DriveApiError(
      'Sesi Google Drive berakhir. Klik "Hubungkan Google Drive" untuk melanjutkan.',
      401,
    );
  }
  if (res.status === 403 || res.status === 404) {
    throw new DriveApiError(
      'File tidak dapat diakses dari akun ini. Pastikan file dibagikan ke Anda atau buka langsung di Google Drive.',
      res.status,
    );
  }
  let detail = fallbackMsg;
  try {
    const body = await res.json();
    if (body?.error?.message) detail = String(body.error.message);
  } catch {
    // ignore json parse error
  }
  throw new DriveApiError(detail, res.status);
}

export async function findOrCreateStudioFolder(accessToken: string): Promise<string> {
  const q = encodeURIComponent(
    `name = '${STUDIO_FOLDER_NAME}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`,
  );
  const searchRes = await fetch(`${DRIVE_API}/files?q=${q}&fields=files(id,name)&pageSize=5`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  await handleDriveResponse(searchRes, 'Gagal mencari folder Google Drive.');
  const searchJson = (await searchRes.json()) as { files?: { id: string; name: string }[] };
  if (searchJson.files && searchJson.files.length > 0) {
    return searchJson.files[0].id;
  }

  const createRes = await fetch(`${DRIVE_API}/files?fields=id,name`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: STUDIO_FOLDER_NAME,
      mimeType: 'application/vnd.google-apps.folder',
    }),
  });
  await handleDriveResponse(createRes, 'Gagal membuat folder Design DFMA Studio di Google Drive.');
  const created = (await createRes.json()) as { id: string };
  return created.id;
}

export async function uploadCadFileToDrive(
  accessToken: string,
  file: File,
  projectCode: string,
  viewMode: '3d' | '2d',
  uploadedBy: string,
): Promise<DriveCadFile> {
  const folderId = await findOrCreateStudioFolder(accessToken);
  const safeCode = (projectCode || 'PROJ').replace(/[^a-zA-Z0-9_-]/g, '-');
  const displayName = `${safeCode}_${viewMode.toUpperCase()}_${file.name}`;
  const mimeType = file.type || 'application/octet-stream';

  const metadata = {
    name: displayName,
    parents: [folderId],
    description: `File CAD ${viewMode.toUpperCase()} untuk proyek ${projectCode} (Design DFMA Studio PT KMIL)`,
  };

  const form = new FormData();
  form.append(
    'metadata',
    new Blob([JSON.stringify(metadata)], { type: 'application/json' }),
  );
  form.append('file', file);

  const uploadRes = await fetch(
    `${DRIVE_UPLOAD_API}/files?uploadType=multipart&fields=id,name,mimeType,size,webViewLink`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
      body: form,
    },
  );
  await handleDriveResponse(uploadRes, 'Gagal mengunggah file ke Google Drive.');
  const json = (await uploadRes.json()) as {
    id: string;
    name: string;
    mimeType?: string;
    size?: string;
    webViewLink?: string;
  };

  return {
    fileId: json.id,
    fileName: file.name,
    mimeType: json.mimeType || mimeType,
    sizeBytes: Number(json.size) || file.size || 0,
    webViewLink: json.webViewLink || `https://drive.google.com/file/d/${json.id}/view`,
    viewMode,
    uploadedBy: (uploadedBy || 'Engineer').slice(0, 80),
    uploadedAtIso: new Date().toISOString(),
  };
}

export async function downloadCadFileFromDrive(
  accessToken: string,
  fileId: string,
): Promise<ArrayBuffer> {
  const res = await fetch(`${DRIVE_API}/files/${encodeURIComponent(fileId)}?alt=media`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  await handleDriveResponse(res, 'Gagal mengunduh file dari Google Drive.');
  return await res.arrayBuffer();
}

export async function deleteCadFileFromDrive(
  accessToken: string,
  fileId: string,
): Promise<void> {
  const res = await fetch(`${DRIVE_API}/files/${encodeURIComponent(fileId)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (res.status === 204 || res.ok) return;
  await handleDriveResponse(res, 'Gagal menghapus file dari Google Drive.');
}
