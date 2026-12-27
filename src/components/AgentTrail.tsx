import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  RefreshCw,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import type { AgentStepRecord, StepStatus, WaitingItem } from '../types';

interface AgentTrailProps {
  steps: AgentStepRecord[];
  waitingFor: WaitingItem[];
  isRunning: boolean;
}

const STATUS_META: Record<StepStatus, { label: string; className: string; icon: React.ReactNode }> = {
  running: {
    label: 'Running',
    className: 'text-[#0F5C56]',
    icon: <RefreshCw className="h-3.5 w-3.5 animate-spin text-[#0F5C56]" />,
  },
  done: {
    label: 'Done',
    className: 'text-[#166534]',
    icon: <CheckCircle2 className="h-3.5 w-3.5 text-[#166534]" />,
  },
  failed: {
    label: 'Failed',
    className: 'text-[#B91C1C]',
    icon: <XCircle className="h-3.5 w-3.5 text-[#B91C1C]" />,
  },
  skipped: {
    label: 'Skipped',
    className: 'text-[#5B6662]',
    icon: <Clock className="h-3.5 w-3.5 text-[#5B6662]" />,
  },
  reused: {
    label: 'Reused',
    className: 'text-[#5B6662]',
    icon: <RotateCcw className="h-3.5 w-3.5 text-[#5B6662]" />,
  },
};

const NOTICE_STYLES: Record<NonNullable<AgentStepRecord['noticeKind']>, string> = {
  info: 'bg-[#F3F5F4] text-[#33403C] border-[#DFE3E0]',
  adapt: 'bg-[#FEF3C7] text-[#78350F] border-[#F59E0B]/40',
  correction: 'bg-[#EAF3F2] text-[#0F5C56] border-[#0F5C56]/25',
  override: 'bg-[#FEF3C7] text-[#78350F] border-[#F59E0B]/40',
  warning: 'bg-[#FEF2F2] text-[#991B1B] border-[#DC2626]/30',
  error: 'bg-[#FEF2F2] text-[#991B1B] border-[#DC2626]/40',
};

export const AgentTrail: React.FC<AgentTrailProps> = ({ steps, waitingFor, isRunning }) => {
  const [expanded, setExpanded] = useState<Record<number, boolean>>({});

  const toggle = (stepNumber: number) => {
    setExpanded((prev) => ({ ...prev, [stepNumber]: !prev[stepNumber] }));
  };

  if (steps.length === 0 && !isRunning) {
    return (
      <div className="rounded-lg border border-[#DFE3E0] bg-white p-6 text-center">
        <p className="text-sm font-medium text-[#171C1A]">Agent trail is empty</p>
        <p className="mt-1 text-xs text-[#5B6662]">
          Run the agent to watch planning, vision extraction, adaptive checks, rules verification, confidence scoring, routing, and message drafting live.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {waitingFor.filter((w) => !w.resolved).length > 0 && (
        <div className="rounded-lg border border-[#F59E0B]/45 bg-[#FFFBEB] px-3.5 py-2.5 text-xs text-[#78350F]">
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#B45309]" />
            <span>
              Waiting for: {waitingFor.filter((w) => !w.resolved).map((w) => w.label).join(', ')}
            </span>
          </div>
          <p className="mt-0.5 text-[11px] text-[#92400E]">
            Use &ldquo;Add new evidence&rdquo; above when the merchant responds to re-run only affected steps.
          </p>
        </div>
      )}

      {steps.map((step) => {
        const meta = STATUS_META[step.status];
        const isOpen = Boolean(expanded[step.stepNumber]);
        const isHighlightNotice = step.noticeKind === 'adapt' || step.noticeKind === 'correction' || step.noticeKind === 'override';

        return (
          <div
            key={`${step.stepNumber}-${step.tool}`}
            className={`rounded-lg border bg-white transition-colors ${
              step.status === 'failed'
                ? 'border-[#DC2626]/40'
                : isHighlightNotice
                ? 'border-[#0F5C56]/35'
                : 'border-[#DFE3E0]'
            }`}
          >
            <div className="px-3.5 py-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="font-mono text-[11px] font-medium text-[#5B6662] tabular-nums">
                      {String(step.stepNumber).padStart(2, '0')}
                    </span>
                    <span className="font-mono text-xs font-semibold text-[#171C1A]">
                      {step.tool}
                    </span>
                    <span aria-hidden="true" className="text-[#CBD2CE]">·</span>
                    <span className={`inline-flex items-center gap-1 text-[11px] font-medium ${meta.className}`}>
                      {meta.icon}
                      {meta.label}
                    </span>
                    {step.durationMs > 0 && (
                      <>
                        <span aria-hidden="true" className="text-[#CBD2CE]">·</span>
                        <span className="font-mono text-[11px] text-[#5B6662] tabular-nums">
                          {step.durationMs} ms
                        </span>
                      </>
                    )}
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[#33403C]">{step.why}</p>
                  <p className="mt-0.5 truncate text-[11px] text-[#5B6662]">
                    Input: <span className="font-mono">{step.inputSummary}</span>
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => toggle(step.stepNumber)}
                  aria-expanded={isOpen}
                  className="inline-flex shrink-0 items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-[#5B6662] hover:bg-[#F3F5F4] hover:text-[#171C1A] whitespace-nowrap"
                >
                  {isOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                  JSON
                </button>
              </div>

              {step.notice && (
                <div
                  className={`mt-2.5 rounded border px-2.5 py-1.5 text-[11px] leading-relaxed font-medium ${
                    NOTICE_STYLES[step.noticeKind ?? 'info']
                  }`}
                >
                  {step.notice}
                </div>
              )}

              {step.error && (
                <div className="mt-2 rounded border border-[#DC2626]/30 bg-[#FEF2F2] px-2.5 py-1.5 font-mono text-[11px] text-[#991B1B] break-words">
                  Error: {step.error}
                </div>
              )}

              {isOpen && (
                <pre className="mt-2.5 max-h-64 overflow-auto rounded border border-[#DFE3E0] bg-[#F6F7F6] p-2.5 font-mono text-[11px] leading-relaxed text-[#171C1A]">
                  {JSON.stringify(step.output, null, 2)}
                </pre>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};
