import React, { useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Cog,
  Copy,
  Database,
  GitBranch,
  RefreshCw,
  RotateCcw,
  Sparkles,
  UserCheck,
  XCircle,
} from 'lucide-react';
import type { AgentStepRecord, CaseState, StepStatus, ToolName, WaitingItem } from '../types';
import { formatRs } from '../agent/rules';
import { GirihPatternOverlay } from './MunsifMark';

interface AgentTrailProps {
  steps: AgentStepRecord[];
  waitingFor: WaitingItem[];
  isRunning: boolean;
  caseState?: CaseState;
}

type ToolKind = 'gemini' | 'code' | 'data';

const TOOL_META: Record<ToolName, { label: string; kind: ToolKind }> = {
  plan: { label: 'Plan the investigation', kind: 'gemini' },
  read_bill: { label: 'Read the bill photo', kind: 'gemini' },
  parse_statements: { label: 'Translate & extract claims', kind: 'gemini' },
  get_offer_terms: { label: 'Load offer terms', kind: 'data' },
  get_merchant_record: { label: 'Load merchant record', kind: 'data' },
  get_pos_record: { label: 'Check merchant POS record', kind: 'data' },
  check_customer_history: { label: 'Check customer history', kind: 'data' },
  request_evidence: { label: 'Request missing evidence', kind: 'code' },
  integrity_checks: { label: 'Run integrity checks', kind: 'code' },
  check_conditions: { label: 'Check offer conditions & math', kind: 'code' },
  search_past_cases: { label: 'Search past cases', kind: 'code' },
  assess_claims: { label: 'Assess claims & quote terms', kind: 'gemini' },
  verify_quotes: { label: 'Verify quotes word for word', kind: 'code' },
  score_confidence: { label: 'Score confidence', kind: 'code' },
  route_case: { label: 'Route case by rules', kind: 'code' },
  draft_messages: { label: 'Draft customer & merchant replies', kind: 'gemini' },
};

const KIND_BADGE: Record<ToolKind, { label: string; icon: React.ReactNode; className: string }> = {
  gemini: {
    label: 'Gemini',
    icon: <Sparkles className="h-3 w-3" />,
    className:
      'bg-[var(--color-primary-soft)] text-[var(--color-primary)] border-[var(--color-primary)]/30',
  },
  code: {
    label: 'Code rule',
    icon: <Cog className="h-3 w-3" />,
    className:
      'bg-[var(--bg-subtle)] text-[var(--text-ink)] border-[var(--border-line)]',
  },
  data: {
    label: 'Mock data',
    icon: <Database className="h-3 w-3" />,
    className:
      'bg-[var(--bg-subtle)] text-[var(--text-muted)] border-[var(--border-line)]',
  },
};

const STATUS_META: Record<StepStatus, { label: string; className: string; icon: React.ReactNode }> = {
  running: {
    label: 'Running',
    className: 'text-[var(--color-primary)]',
    icon: <RefreshCw className="h-3.5 w-3.5 animate-spin text-[var(--color-primary)]" />,
  },
  done: {
    label: 'Done',
    className: 'text-emerald-700 dark:text-emerald-400',
    icon: <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />,
  },
  failed: {
    label: 'Failed',
    className: 'text-red-700 dark:text-red-400',
    icon: <XCircle className="h-3.5 w-3.5 text-red-700 dark:text-red-400" />,
  },
  skipped: {
    label: 'Skipped',
    className: 'text-[var(--text-muted)]',
    icon: <Clock className="h-3.5 w-3.5 text-[var(--text-muted)]" />,
  },
  reused: {
    label: 'Reused',
    className: 'text-[var(--text-muted)]',
    icon: <RotateCcw className="h-3.5 w-3.5 text-[var(--text-muted)]" />,
  },
};

function summarizeStepOutput(step: AgentStepRecord): string {
  const out = step.output as Record<string, unknown> | null;
  if (!out) return step.status === 'running' ? 'Working…' : '—';
  if (step.tool === 'check_conditions' && typeof out.allPass === 'boolean') {
    const money = out.money as { computedAmountRs?: number } | undefined;
    return out.allPass
      ? `All conditions pass · ${formatRs(money?.computedAmountRs ?? 0)}`
      : out.anyFail
      ? 'One or more conditions failed · Rs 0'
      : `Condition unknown · ${formatRs(money?.computedAmountRs ?? 0)}`;
  }
  if (step.tool === 'score_confidence' && typeof out.score === 'number') {
    return `Confidence ${out.score}/100`;
  }
  if (step.tool === 'route_case' && typeof out.route === 'string') {
    return `Routed to ${out.route}`;
  }
  if (step.tool === 'assess_claims' && typeof out.recommendation === 'string') {
    return `Recommends ${out.recommendation} · ${formatRs(Number(out.amount_rs ?? 0))}`;
  }
  if (step.tool === 'verify_quotes' && typeof out.verified === 'boolean') {
    return out.verified ? 'All quotes verified word for word' : 'Quote mismatch detected';
  }
  if (step.tool === 'get_pos_record' && typeof out.status === 'string') {
    return `POS record: ${out.status}`;
  }
  if (step.tool === 'get_pos_record' && typeof out.bill_printed_at === 'string') {
    return `POS printed at ${out.bill_printed_at}`;
  }
  if (step.tool === 'integrity_checks' && Array.isArray(out.flags)) {
    return out.flags.length === 0
      ? 'No integrity flags'
      : `${out.flags.length} flag(s) raised`;
  }
  if (step.tool === 'search_past_cases' && Array.isArray(out.matches)) {
    return `${out.matches.length} precedent(s) ranked`;
  }
  return step.status === 'reused' ? 'Reused from Stage 1' : 'Completed';
}

export const AgentTrail: React.FC<AgentTrailProps> = ({
  steps,
  waitingFor,
  isRunning,
  caseState,
}) => {
  const [expanded, setExpanded] = useState<Record<number, boolean>>({});
  const [copiedStep, setCopiedStep] = useState<number | null>(null);

  const toggle = (stepNumber: number) => {
    setExpanded((prev) => ({ ...prev, [stepNumber]: !prev[stepNumber] }));
  };

  const handleCopyJson = async (stepNumber: number, output: unknown) => {
    const text = JSON.stringify(output, null, 2);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedStep(stepNumber);
      setTimeout(() => setCopiedStep(null), 1500);
    } catch {
      // Ignore clipboard errors
    }
  };

  if (steps.length === 0 && !isRunning) {
    return (
      <div className="surface-card relative overflow-hidden p-8 text-center">
        <GirihPatternOverlay id="girih-empty-trail" />
        <div className="relative">
          <p className="text-sm font-semibold text-[var(--text-ink)]">Agent timeline is ready</p>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Run the agent to watch planning, vision extraction, adaptive checks, rules verification, confidence scoring, routing, and message drafting live.
          </p>
        </div>
      </div>
    );
  }

  const planStep = steps.find((s) => s.tool === 'plan');
  const planOut = planStep?.output as {
    validated_plan?: Array<{ tool: ToolName; why: string }>;
    added?: string[];
  } | null;
  const plannedTools = planOut?.validated_plan ?? [];
  const addedByRules = new Set(planOut?.added ?? []);

  return (
    <div className="space-y-3">
      {/* Plan checklist at the top */}
      {plannedTools.length > 0 && (
        <div className="surface-card p-3.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-[var(--text-ink)]">Plan</h3>
            <span className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
              {steps.filter((s) => s.status === 'done' || s.status === 'reused').length}/{steps.length} done
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {plannedTools.map((p, idx) => {
              const matchedStep = steps.find((s) => s.tool === p.tool);
              const done = matchedStep?.status === 'done' || matchedStep?.status === 'reused';
              const isAddedByRules = addedByRules.has(p.tool);
              return (
                <span
                  key={`${p.tool}-${idx}`}
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] ${
                    done
                      ? 'border-emerald-600/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'
                      : 'border-[var(--border-line)] bg-[var(--bg-subtle)] text-[var(--text-muted)]'
                  }`}
                >
                  {done ? <Check className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
                  <span>{TOOL_META[p.tool]?.label ?? p.tool}</span>
                  {isAddedByRules && (
                    <span className="ml-0.5 rounded bg-[var(--color-primary-soft)] px-1 text-[9px] font-semibold text-[var(--color-primary)]">
                      Added by rules
                    </span>
                  )}
                </span>
              );
            })}
          </div>
        </div>
      )}

      {waitingFor.filter((w) => !w.resolved).length > 0 && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200">
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>
              Waiting for: {waitingFor.filter((w) => !w.resolved).map((w) => w.label).join(', ')}
            </span>
          </div>
          <p className="mt-0.5 text-[11px] opacity-90">
            Use &ldquo;Add new evidence&rdquo; above when the merchant responds to re-run only affected steps.
          </p>
        </div>
      )}

      {/* Vertical timeline */}
      <div className="relative pl-5 space-y-3 before:absolute before:left-[9px] before:top-3 before:bottom-3 before:w-[2px] before:bg-[var(--border-line)]">
        {steps.map((step) => {
          const meta = STATUS_META[step.status];
          const tMeta = TOOL_META[step.tool] ?? { label: step.tool, kind: 'code' as ToolKind };
          const kindBadge = KIND_BADGE[tMeta.kind];
          const isOpen = Boolean(expanded[step.stepNumber]);
          const isAdapt = step.noticeKind === 'adapt' || step.noticeKind === 'correction' || step.noticeKind === 'override';
          const isReused = step.status === 'reused';
          const isFailed = step.status === 'failed';

          return (
            <div key={`${step.stepNumber}-${step.tool}`} className="relative animate-step-in">
              {/* Timeline node dot */}
              <span
                className={`absolute -left-5 top-3.5 flex h-4 w-4 items-center justify-center rounded-full border-2 bg-[var(--bg-surface)] ${
                  isFailed
                    ? 'border-red-600'
                    : isAdapt
                    ? 'border-[var(--color-accent)]'
                    : step.status === 'done'
                    ? 'border-[var(--color-primary)]'
                    : 'border-[var(--border-line)]'
                }`}
                aria-hidden="true"
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    isFailed
                      ? 'bg-red-600'
                      : isAdapt
                      ? 'bg-[var(--color-accent)]'
                      : step.status === 'done'
                      ? 'bg-[var(--color-primary)]'
                      : 'bg-[var(--text-muted)]'
                  }`}
                />
              </span>

              {/* Plan changed amber card */}
              {isAdapt && step.notice && (
                <div className="mb-2 rounded-xl border border-amber-500/45 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200">
                  <div className="flex items-center gap-1.5 font-semibold">
                    <GitBranch className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                    <span>Plan changed</span>
                  </div>
                  <p className="mt-0.5 text-[11px]">{step.notice}</p>
                </div>
              )}

              <div
                className={`surface-card p-3.5 transition-opacity ${
                  isReused ? 'opacity-65' : ''
                } ${isFailed ? 'border-red-500/50 bg-red-500/5' : ''}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-[11px] font-semibold text-[var(--text-muted)] tabular-nums">
                        {String(step.stepNumber).padStart(2, '0')}
                      </span>
                      <span className="text-xs font-semibold text-[var(--text-ink)]">
                        {tMeta.label}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-medium ${kindBadge.className}`}
                      >
                        {kindBadge.icon}
                        {kindBadge.label}
                      </span>
                      <span className={`inline-flex items-center gap-1 text-[11px] font-medium ${meta.className}`}>
                        {meta.icon}
                        {meta.label}
                      </span>
                      {step.durationMs > 0 && (
                        <span className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                          {step.durationMs} ms
                        </span>
                      )}
                    </div>

                    <p className="mt-1 text-xs text-[var(--text-muted)]">{step.why}</p>
                    <p className="mt-1 text-xs font-medium text-[var(--text-ink)]">
                      {summarizeStepOutput(step)}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => toggle(step.stepNumber)}
                    aria-expanded={isOpen}
                    aria-label={`Toggle details for step ${step.stepNumber}`}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[var(--border-line)] bg-[var(--bg-subtle)] px-2 py-1 text-[11px] font-medium text-[var(--text-ink)] hover:opacity-85 whitespace-nowrap"
                  >
                    {isOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                    Details
                  </button>
                </div>

                {step.notice && !isAdapt && (
                  <div className="mt-2 rounded-lg border border-[var(--border-line)] bg-[var(--bg-subtle)] px-2.5 py-1.5 text-[11px] text-[var(--text-ink)]">
                    {step.notice}
                  </div>
                )}

                {step.error && (
                  <div className="mt-2 rounded-lg border border-red-500/40 bg-red-500/10 px-2.5 py-2 text-[11px] text-red-800 dark:text-red-300">
                    <div className="flex items-center justify-between gap-2 font-semibold">
                      <span>Step failed</span>
                      <span className="rounded bg-red-500/20 px-1.5 py-0.5 font-mono text-[10px]">
                        Retried once
                      </span>
                    </div>
                    <p className="mt-1 font-mono break-words">{step.error}</p>
                  </div>
                )}

                {isOpen && (
                  <div className="mt-2.5 space-y-2 border-t border-[var(--border-line)] pt-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] text-[var(--text-muted)] truncate">
                        Input: {step.inputSummary}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleCopyJson(step.stepNumber, step.output)}
                        aria-label="Copy step JSON"
                        className="inline-flex items-center gap-1 rounded border border-[var(--border-line)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-ink)]"
                      >
                        {copiedStep === step.stepNumber ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-600" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            Copy JSON
                          </>
                        )}
                      </button>
                    </div>
                    <pre className="max-h-64 overflow-auto rounded-lg border border-[var(--border-line)] bg-[var(--bg-subtle)] p-2.5 font-mono text-[11px] leading-relaxed text-[var(--text-ink)]">
                      {JSON.stringify(step.output, null, 2)}
                    </pre>
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {/* Final Human checkpoint node in brass accent */}
        <div className="relative animate-step-in">
          <span
            className="absolute -left-5 top-3.5 flex h-4 w-4 items-center justify-center rounded-full border-2 border-[var(--color-accent)] bg-[var(--bg-surface)]"
            aria-hidden="true"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--color-accent)]" />
          </span>

          <div className="rounded-xl border border-[var(--color-accent)]/60 bg-[var(--color-accent-soft)] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-ink)]">
                <UserCheck className="h-4 w-4 text-[var(--color-accent)]" />
                <span>Human checkpoint</span>
              </div>
              <span className="rounded-full bg-[var(--color-accent)]/20 px-2 py-0.5 text-[10px] font-semibold text-[var(--text-ink)]">
                {caseState?.finalDecision ? 'Decided' : 'Waiting for you'}
              </span>
            </div>
            {caseState?.finalDecision ? (
              <p className="mt-1 text-xs text-[var(--text-ink)]">
                {caseState.finalDecision.decidedBy} chose{' '}
                <span className="font-semibold capitalize">{caseState.finalDecision.outcome}</span> (
                <span className="font-mono">{formatRs(caseState.finalDecision.amountRs)}</span>) on{' '}
                <span className="font-mono text-[11px]">
                  {new Date(caseState.finalDecision.decidedAt).toLocaleString()}
                </span>
              </p>
            ) : (
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                Nothing is sent or finalized until a human reviewer approves or changes the decision.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
