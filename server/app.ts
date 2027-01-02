import 'dotenv/config';
import express from 'express';
import { ApiError, GoogleGenAI, type Part } from '@google/genai';
import {
  createGeminiPostHandler,
  createUsageTracker,
  pruneAndCountUsage,
  type GuardIncomingPart,
  type UsageGuardConfig,
} from './geminiGuard.js';

export const GEMINI_MODEL = 'gemini-3.5-flash-lite';
const VERTEX_LOCATION = process.env.GOOGLE_CLOUD_LOCATION || 'global';

// A Gemini API key (Google AI Studio) is used when present, for hosts without
// Google Cloud credentials such as Vercel. Otherwise Vertex AI with ADC is used.
const GEMINI_API_KEY = process.env.GEMINI_API_KEY?.trim();

const USAGE_GUARD_CONFIG: UsageGuardConfig = {
  perIpLimit: 80,
  perIpWindowMs: 10 * 60 * 1000,
  globalLimit: 600,
  globalWindowMs: 60 * 60 * 1000,
};

function createGeminiClient(): GoogleGenAI | null {
  if (GEMINI_API_KEY) return new GoogleGenAI({ vertexai: false, apiKey: GEMINI_API_KEY });
  if (!process.env.GOOGLE_CLOUD_PROJECT) return null;
  return new GoogleGenAI({
    vertexai: true,
    project: process.env.GOOGLE_CLOUD_PROJECT,
    location: VERTEX_LOCATION,
  });
}

/** Null when no credentials are set; /healthz then reports 503. */
const ai = createGeminiClient();

function hostPlatform(): 'Cloud Run' | 'Vercel' | 'local' {
  if (process.env.K_SERVICE) return 'Cloud Run';
  if (process.env.VERCEL) return 'Vercel';
  return 'local';
}

/**
 * Turns a Gemini quota error into a clear 429. The free tier's per-minute limit
 * clears quickly, so the wait Google asks for is passed on to the client.
 */
function rethrowGeminiError(err: unknown): never {
  if (err instanceof ApiError && err.status === 429) {
    const delay = err.message.match(/"retryDelay"\s*:\s*"([\d.]+)s"/);
    const perMinute = err.message.includes('PerMinute');
    throw Object.assign(new Error(err.message), {
      statusCode: 429,
      clientMessage: 'Gemini quota reached for now. Please try again in a few minutes.',
      retryAfterS: perMinute && delay ? Math.ceil(Number(delay[1])) : undefined,
    });
  }
  throw err;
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

    if (!ai) {
      throw Object.assign(new Error('No Gemini credentials set on the server.'), {
        statusCode: 503,
        clientMessage: 'Gemini is not configured on this server.',
      });
    }

    const response = await ai.models
      .generateContent({
        model: GEMINI_MODEL,
        contents: [{ role: 'user', parts }],
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          ...(responseSchema ? { responseSchema } : {}),
        },
      })
      .catch(rethrowGeminiError);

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

export function createApp() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  app.get('/healthz', (_req, res) => {
    if (!ai) {
      res.status(503).send('Gemini is not configured');
      return;
    }
    res.status(200).send('ok');
  });

  app.get('/api/info', (_req, res) => {
    const { callsLastHour } = pruneAndCountUsage(usageTracker, Date.now(), USAGE_GUARD_CONFIG);
    res.json({
      model: GEMINI_MODEL,
      provider: GEMINI_API_KEY ? 'Gemini API' : 'Vertex AI',
      location: GEMINI_API_KEY ? 'global' : VERTEX_LOCATION,
      platform: hostPlatform(),
      calls_last_hour: callsLastHour,
    });
  });

  app.post('/api/gemini', (req, res) => {
    void handleGeminiPost(req, res);
  });

  return app;
}
