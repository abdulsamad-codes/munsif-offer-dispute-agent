import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, type Part } from '@google/genai';
import {
  createGeminiPostHandler,
  createUsageTracker,
  pruneAndCountUsage,
  type GuardIncomingPart,
  type UsageGuardConfig,
} from './geminiGuard.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const GEMINI_MODEL = 'gemini-3.5-flash-lite';
const PORT = Number(process.env.PORT) || 8080;
const VERTEX_LOCATION = process.env.GOOGLE_CLOUD_LOCATION || 'global';

const USAGE_GUARD_CONFIG: UsageGuardConfig = {
  perIpLimit: 80,
  perIpWindowMs: 10 * 60 * 1000,
  globalLimit: 600,
  globalWindowMs: 60 * 60 * 1000,
};

const ai = new GoogleGenAI({
  vertexai: true,
  project: process.env.GOOGLE_CLOUD_PROJECT,
  location: VERTEX_LOCATION,
});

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

const usageTracker = createUsageTracker();

const handleGeminiPost = createGeminiPostHandler({
  tracker: usageTracker,
  config: USAGE_GUARD_CONFIG,
  executeGemini: async ({ step, systemInstruction, parts: rawParts, responseSchema }) => {
    const parts: Part[] = [];
    for (const part of rawParts as GuardIncomingPart[]) {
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
      throw Object.assign(new Error(`No valid input parts provided for step "${step}".`), {
        statusCode: 502,
        clientMessage: `No valid input parts provided for step "${step}".`,
      });
    }

    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: [{ role: 'user', parts }],
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        ...(responseSchema ? { responseSchema } : {}),
      },
    });

    const rawText = response.text ?? '';
    if (!rawText.trim()) {
      throw Object.assign(new Error(`Empty response returned by Gemini for step "${step}".`), {
        statusCode: 502,
      });
    }

    try {
      return JSON.parse(stripCodeFences(rawText));
    } catch (parseErr) {
      const msg = parseErr instanceof Error ? parseErr.message : 'Invalid JSON';
      throw Object.assign(
        new Error(`Gemini returned invalid JSON for step "${step}": ${msg}`),
        {
          statusCode: 502,
          clientMessage: `Gemini returned invalid JSON for step "${step}".`,
        }
      );
    }
  },
});

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  app.get('/healthz', (_req, res) => {
    res.status(200).send('ok');
  });

  app.get('/api/info', (_req, res) => {
    const { callsLastHour } = pruneAndCountUsage(usageTracker, Date.now(), USAGE_GUARD_CONFIG);
    res.json({
      model: GEMINI_MODEL,
      location: VERTEX_LOCATION,
      platform: process.env.K_SERVICE ? 'Cloud Run' : 'local',
      calls_last_hour: callsLastHour,
    });
  });

  app.post('/api/gemini', (req, res) => {
    void handleGeminiPost(req, res);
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
