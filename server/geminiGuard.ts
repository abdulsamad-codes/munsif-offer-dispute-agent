/**
 * Pure usage guard and step allowlist for POST /api/gemini.
 * Kept free of Node-only imports so both server/index.ts and the
 * built-in test runner can execute the exact handler logic directly.
 *
 * Note: Usage counters are held in memory per server instance.
 * On Cloud Run, deploy with `--max-instances 2` to bound total budget.
 */

export interface UsageGuardConfig {
  perIpLimit: number;
  perIpWindowMs: number;
  globalLimit: number;
  globalWindowMs: number;
}

export const DEFAULT_USAGE_GUARD_CONFIG: UsageGuardConfig = {
  perIpLimit: 80,
  perIpWindowMs: 10 * 60 * 1000, // 10 minutes
  globalLimit: 600,
  globalWindowMs: 60 * 60 * 1000, // 1 hour
};

export const ALLOWED_GEMINI_STEPS = [
  'plan',
  'read_bill',
  'parse_statements',
  'assess_claims',
  'assess_claims (quote retry)',
  'draft_messages',
  'insights_prevention',
  'explain_change',
  'ask_munsif_plan',
  'ask_munsif_answer',
  'ask_munsif_draft',
] as const;

export type AllowedGeminiStep = (typeof ALLOWED_GEMINI_STEPS)[number];

const ALLOWED_STEP_SET = new Set<string>(ALLOWED_GEMINI_STEPS);

export interface GuardIncomingPart {
  text?: string;
  inlineData?: {
    mimeType: string;
    data: string;
  };
}

export interface GuardRequest {
  body?: {
    step?: unknown;
    systemInstruction?: unknown;
    parts?: unknown;
    responseSchema?: unknown;
  };
  headers?: Record<string, string | string[] | undefined>;
  ip?: string;
}

export interface GuardResponse {
  status: (code: number) => GuardResponse;
  json: (payload: unknown) => void;
}

export interface UsageTracker {
  ipTimestamps: Map<string, number[]>;
  globalTimestamps: number[];
}

export function createUsageTracker(): UsageTracker {
  return {
    ipTimestamps: new Map<string, number[]>(),
    globalTimestamps: [],
  };
}

export function extractClientIp(req: GuardRequest): string {
  // On Cloud Run / Google Front End, the proxy appends the true client IP as the
  // LAST entry of X-Forwarded-For. Taking the last entry prevents client spoofing.
  const xff = req.headers?.['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) {
    const parts = xff.split(',').map((s) => s.trim()).filter(Boolean);
    if (parts.length > 0) return parts[parts.length - 1];
  }
  if (Array.isArray(xff) && xff.length > 0) {
    const joined = xff.join(',');
    const parts = joined.split(',').map((s) => s.trim()).filter(Boolean);
    if (parts.length > 0) return parts[parts.length - 1];
  }
  return req.ip?.trim() || 'unknown';
}

export function pruneAndCountUsage(
  tracker: UsageTracker,
  now: number,
  config: UsageGuardConfig = DEFAULT_USAGE_GUARD_CONFIG
): { callsLastHour: number } {
  const globalCutoff = now - config.globalWindowMs;
  tracker.globalTimestamps = tracker.globalTimestamps.filter((t) => t > globalCutoff);

  const ipCutoff = now - config.perIpWindowMs;
  for (const [ip, list] of tracker.ipTimestamps.entries()) {
    const filtered = list.filter((t) => t > ipCutoff);
    if (filtered.length === 0) {
      tracker.ipTimestamps.delete(ip);
    } else {
      tracker.ipTimestamps.set(ip, filtered);
    }
  }

  return { callsLastHour: tracker.globalTimestamps.length };
}

export function isAllowedGeminiStep(step: unknown): step is AllowedGeminiStep {
  return typeof step === 'string' && ALLOWED_STEP_SET.has(step.trim());
}

export interface GeminiHandlerDeps {
  tracker: UsageTracker;
  config?: UsageGuardConfig;
  executeGemini: (params: {
    step: string;
    systemInstruction: string;
    parts: GuardIncomingPart[];
    responseSchema?: Record<string, unknown>;
  }) => Promise<unknown>;
  nowFn?: () => number;
  log?: (msg: string) => void;
  logError?: (msg: string) => void;
}

export function createGeminiPostHandler(deps: GeminiHandlerDeps) {
  const config = deps.config ?? DEFAULT_USAGE_GUARD_CONFIG;
  const nowFn = deps.nowFn ?? (() => Date.now());
  const log = deps.log ?? ((msg: string) => console.log(msg));
  const logError = deps.logError ?? ((msg: string) => console.error(msg));

  return async function handleGeminiPost(req: GuardRequest, res: GuardResponse): Promise<void> {
    const startMs = nowFn();
    const body = (req.body ?? {}) as Record<string, unknown>;
    const rawStep = typeof body.step === 'string' ? body.step.trim() : '';

    if (!isAllowedGeminiStep(rawStep)) {
      const durationMs = nowFn() - startMs;
      logError(
        `[api/gemini] step=${JSON.stringify(body.step)} durationMs=${durationMs} success=false error="Unknown step"`
      );
      res.status(400).json({
        error: `Unknown step "${rawStep || String(body.step ?? '')}".`,
      });
      return;
    }

    const step = rawStep;
    const now = nowFn();
    pruneAndCountUsage(deps.tracker, now, config);
    const clientIp = extractClientIp(req);
    const ipList = deps.tracker.ipTimestamps.get(clientIp) ?? [];

    if (
      ipList.length >= config.perIpLimit ||
      deps.tracker.globalTimestamps.length >= config.globalLimit
    ) {
      const durationMs = nowFn() - startMs;
      logError(
        `[api/gemini] step=${step} ip=${clientIp} durationMs=${durationMs} success=false error="Usage limit reached"`
      );
      res.status(429).json({
        error: 'Usage limit reached. Please try again in a few minutes.',
      });
      return;
    }

    ipList.push(now);
    deps.tracker.ipTimestamps.set(clientIp, ipList);
    deps.tracker.globalTimestamps.push(now);

    try {
      const systemInstruction =
        typeof body.systemInstruction === 'string' ? body.systemInstruction : '';
      const rawParts = Array.isArray(body.parts) ? (body.parts as GuardIncomingPart[]) : [];
      const responseSchema =
        body.responseSchema && typeof body.responseSchema === 'object'
          ? (body.responseSchema as Record<string, unknown>)
          : undefined;

      const parsed = await deps.executeGemini({
        step,
        systemInstruction,
        parts: rawParts,
        responseSchema,
      });

      const durationMs = nowFn() - startMs;
      log(`[api/gemini] step=${step} durationMs=${durationMs} success=true`);
      res.status(200).json(parsed);
    } catch (err: unknown) {
      const durationMs = nowFn() - startMs;
      const status =
        err &&
        typeof err === 'object' &&
        'statusCode' in err &&
        typeof (err as { statusCode: unknown }).statusCode === 'number'
          ? (err as { statusCode: number }).statusCode
          : 502;
      const rawMessage =
        err instanceof Error ? err.message : 'Unexpected server error calling Gemini on Vertex AI.';
      logError(
        `[api/gemini] step=${step} durationMs=${durationMs} success=false error=${JSON.stringify(rawMessage)}`
      );
      const clientMessage =
        err &&
        typeof err === 'object' &&
        'clientMessage' in err &&
        typeof (err as { clientMessage: unknown }).clientMessage === 'string'
          ? (err as { clientMessage: string }).clientMessage
          : `Gemini request failed on step "${step}". Please try again.`;
      const retryAfterS =
        err && typeof err === 'object' && 'retryAfterS' in err
          ? (err as { retryAfterS?: number }).retryAfterS
          : undefined;
      res.status(status).json({
        error: clientMessage,
        ...(retryAfterS ? { retry_after_s: retryAfterS } : {}),
      });
    }
  };
}
