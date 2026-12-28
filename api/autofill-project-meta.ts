import { runAutofillProjectMeta } from '../server/aiHandlers.js';

interface ServerlessReq {
  method?: string;
  body?: unknown;
}

interface ServerlessRes {
  status: (code: number) => ServerlessRes;
  json: (data: Record<string, unknown>) => void;
  setHeader: (name: string, value: string) => void;
  end: () => void;
}

function normalizeBody(raw: unknown): Record<string, unknown> {
  if (raw && typeof raw === 'object') return raw as Record<string, unknown>;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  }
  return {};
}

export default async function handler(req: ServerlessReq, res: ServerlessRes): Promise<void> {
  if (req.method === 'OPTIONS') {
    res.setHeader('Allow', 'POST, OPTIONS');
    res.status(204).end();
    return;
  }
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST, OPTIONS');
    res.status(405).json({ error: 'Method not allowed. Gunakan POST.' });
    return;
  }

  const result = await runAutofillProjectMeta(normalizeBody(req.body));
  res.status(result.status).json(result.body);
}
