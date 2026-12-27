import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, type Part } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const GEMINI_MODEL = 'gemini-3.5-flash-lite';
const PORT = Number(process.env.PORT) || 8080;

const ai = new GoogleGenAI({
  vertexai: true,
  project: process.env.GOOGLE_CLOUD_PROJECT,
  location: process.env.GOOGLE_CLOUD_LOCATION || 'global',
});

interface IncomingPart {
  text?: string;
  inlineData?: {
    mimeType: string;
    data: string;
  };
}

interface GeminiRequestBody {
  step?: string;
  systemInstruction?: string;
  parts?: IncomingPart[];
  responseSchema?: Record<string, unknown>;
}

function stripCodeFences(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('```')) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
  }
  return trimmed;
}

function resolveDistPath(): string {
  const fromCompiled = path.resolve(__dirname, '..', 'dist');
  if (fs.existsSync(fromCompiled)) return fromCompiled;
  return path.resolve(process.cwd(), 'dist');
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  app.get('/healthz', (_req, res) => {
    res.status(200).send('ok');
  });

  app.post('/api/gemini', async (req, res) => {
    const startMs = Date.now();
    const body = (req.body ?? {}) as GeminiRequestBody;
    const step = typeof body.step === 'string' && body.step.trim() ? body.step.trim() : 'unknown';

    try {
      const systemInstruction = typeof body.systemInstruction === 'string' ? body.systemInstruction : '';
      const rawParts = Array.isArray(body.parts) ? body.parts : [];

      const parts: Part[] = [];
      for (const part of rawParts) {
        if (part && part.inlineData && typeof part.inlineData.data === 'string' && part.inlineData.data) {
          parts.push({
            inlineData: {
              mimeType: part.inlineData.mimeType || 'image/png',
              data: part.inlineData.data,
            },
          });
        } else if (part && typeof part.text === 'string') {
          parts.push({ text: part.text });
        }
      }

      if (parts.length === 0) {
        const durationMs = Date.now() - startMs;
        console.error(`[api/gemini] step=${step} durationMs=${durationMs} success=false error="No parts provided"`);
        res.status(502).json({ error: `No valid input parts provided for step "${step}".` });
        return;
      }

      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: [{ role: 'user', parts }],
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          ...(body.responseSchema ? { responseSchema: body.responseSchema } : {}),
        },
      });

      const rawText = response.text ?? '';
      if (!rawText.trim()) {
        const durationMs = Date.now() - startMs;
        console.error(`[api/gemini] step=${step} durationMs=${durationMs} success=false error="Empty response"`);
        res.status(502).json({ error: `Empty response returned by Gemini for step "${step}".` });
        return;
      }

      let parsed: unknown;
      try {
        parsed = JSON.parse(stripCodeFences(rawText));
      } catch (parseErr) {
        const msg = parseErr instanceof Error ? parseErr.message : 'Invalid JSON';
        const durationMs = Date.now() - startMs;
        console.error(`[api/gemini] step=${step} durationMs=${durationMs} success=false error="Invalid JSON: ${msg}"`);
        res.status(502).json({ error: `Gemini returned invalid JSON for step "${step}": ${msg}` });
        return;
      }

      const durationMs = Date.now() - startMs;
      console.log(`[api/gemini] step=${step} durationMs=${durationMs} success=true`);
      res.json(parsed);
    } catch (err: unknown) {
      const durationMs = Date.now() - startMs;
      const message = err instanceof Error ? err.message : 'Unexpected server error calling Gemini on Vertex AI.';
      console.error(`[api/gemini] step=${step} durationMs=${durationMs} success=false error=${JSON.stringify(message)}`);
      res.status(502).json({ error: message });
    }
  });

  if (process.env.NODE_ENV === 'development') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = resolveDistPath();
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Munsif server listening on http://localhost:${PORT} (model=${GEMINI_MODEL})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
