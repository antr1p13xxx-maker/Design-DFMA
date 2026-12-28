import 'dotenv/config';
import express, { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  runAnalyzeCadCost,
  runAssistSection,
  runAutofillProjectMeta,
  runEnhanceSummary,
  runGenerateBrief,
  runReevaluateBrief,
} from './server/aiHandlers';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT || 3000);

app.use(express.json({ limit: '10mb' }));

app.post('/api/generate-brief', async (req: Request, res: Response) => {
  const result = await runGenerateBrief(req.body);
  res.status(result.status).json(result.body);
});

app.post('/api/analyze-cad-cost', async (req: Request, res: Response) => {
  const result = await runAnalyzeCadCost(req.body);
  res.status(result.status).json(result.body);
});

app.post('/api/autofill-project-meta', async (req: Request, res: Response) => {
  const result = await runAutofillProjectMeta(req.body);
  res.status(result.status).json(result.body);
});

app.post('/api/assist-section', async (req: Request, res: Response) => {
  const result = await runAssistSection(req.body);
  res.status(result.status).json(result.body);
});

app.post('/api/enhance-summary', async (req: Request, res: Response) => {
  const result = await runEnhanceSummary(req.body);
  res.status(result.status).json(result.body);
});

app.post('/api/reevaluate-brief', async (req: Request, res: Response) => {
  const result = await runReevaluateBrief(req.body);
  res.status(result.status).json(result.body);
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
