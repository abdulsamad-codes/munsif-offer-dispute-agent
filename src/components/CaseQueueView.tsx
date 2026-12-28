import React, { useState } from 'react';
import { ArrowRight, Play, PlusCircle } from 'lucide-react';
import { getMerchantById, getOfferById } from '../agent/dataLoader';
import { formatRs } from '../agent/rules';
import { ConfidenceRing } from './MunsifMark';
import type { CaseState, SessionDispute } from '../types';

interface CaseQueueViewProps {
  disputes: SessionDispute[];
  caseStates: Record<string, CaseState>;
  onOpenCase: (id: string) => void;
  onRunCase: (id: string) => void;
  onNewDispute?: () => void;
}

const STATUS_LABELS: Record<CaseState['status'], string> = {
  unreviewed: 'Not run yet',
  running: 'Running',
  pending_review: 'Waiting for you',
  approved: 'Approved',
  changed: 'Approved (changed)',
  more_evidence: 'Waiting for evidence',
};

type FilterKey = 'all' | 'waiting_for_you' | 'approved' | 'waiting_evidence' | 'unreviewed';

const FILTERS: Array<{ key: FilterKey; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'waiting_for_you', label: 'Waiting for you' },
  { key: 'approved', label: 'Approved' },
  { key: 'waiting_evidence', label: 'Waiting for evidence' },
  { key: 'unreviewed', label: 'Not run yet' },
];

export const CaseQueueView: React.FC<CaseQueueViewProps> = ({
  disputes,
  caseStates,
  onOpenCase,
  onRunCase,
  onNewDispute,
}) => {
  const [filter, setFilter] = useState<FilterKey>('all');

  const totalCases = disputes.length;
  const analyzedCount = disputes.filter((d) => Boolean(caseStates[d.id]?.activeResult)).length;
  const seniorCount = disputes.filter(
    (d) => caseStates[d.id]?.activeResult?.routing?.route === 'Senior review'
  ).length;
  const approvedCount = disputes.filter(
    (d) => caseStates[d.id]?.status === 'approved' || caseStates[d.id]?.status === 'changed'
  ).length;

  const filteredDisputes = disputes.filter((d) => {
    const st = caseStates[d.id]?.status ?? 'unreviewed';
    if (filter === 'all') return true;
    if (filter === 'waiting_for_you') return st === 'pending_review' || st === 'running';
    if (filter === 'approved') return st === 'approved' || st === 'changed';
    if (filter === 'waiting_evidence') return st === 'more_evidence';
    return st === 'unreviewed';
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-[var(--border-line)] pb-5 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-ink)]">Cases</h1>
          <p className="mt-1 max-w-2xl text-sm text-[var(--text-muted)]">
            Peshawar restaurant offer disputes. Every calculation, condition check, and routing rule runs in TypeScript; every decision requires human approval.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs tabular-nums">
          <div>
            <span className="text-[var(--text-muted)]">Cases </span>
            <span className="font-mono font-semibold text-[var(--text-ink)]">{totalCases}</span>
          </div>
          <div>
            <span className="text-[var(--text-muted)]">Analyzed </span>
            <span className="font-mono font-semibold text-[var(--text-ink)]">
              {analyzedCount}/{totalCases}
            </span>
          </div>
          <div>
            <span className="text-[var(--text-muted)]">Senior review </span>
            <span className="font-mono font-semibold text-[var(--color-accent)]">{seniorCount}</span>
          </div>
          <div>
            <span className="text-[var(--text-muted)]">Resolved </span>
            <span className="font-mono font-semibold text-[var(--color-primary)]">
              {approvedCount}/{totalCases}
            </span>
          </div>
          {onNewDispute && (
            <button
              type="button"
              onClick={onNewDispute}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-primary)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--color-primary-hover)] whitespace-nowrap"
            >
              <PlusCircle className="h-3.5 w-3.5" />
              New dispute
            </button>
          )}
        </div>
      </div>

      {/* Status filters */}
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter cases by status">
        {FILTERS.map((f) => {
          const active = filter === f.key;
          return (
            <button
              key={f.key}
              type="button"
              onClick={() => setFilter(f.key)}
              aria-pressed={active}
              className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                active
                  ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)] text-[var(--color-primary)]'
                  : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-ink)]'
              }`}
            >
              {f.label}
            </button>
          );
        })}
      </div>

      {/* Grid of dispute cards */}
      <div className="grid items-stretch gap-4 md:grid-cols-2">
        {filteredDisputes.map((d) => {
          const state = caseStates[d.id];
          const merchant = getMerchantById(d.merchant_id);
          const offer = getOfferById(d.offer_id);
          const res = state?.activeResult;
          const conf = res?.confidence?.score;
          const route = res?.routing?.route;
          const status = state?.status ?? 'unreviewed';
          const amt = res?.assessment?.amount_rs;
          const hasFlags = Boolean(res?.integrity?.hasFlags);

          return (
            <div
              key={d.id}
              className="surface-card flex flex-col justify-between p-5 transition-colors hover:border-[var(--color-primary)]/50"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                      <span className="font-mono font-bold text-[var(--text-ink)]">{d.id}</span>
                      {d.isSessionCreated && (
                        <span className="rounded-full bg-[var(--color-primary-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--color-primary)]">
                          Created in this session
                        </span>
                      )}
                      <span className="rounded-full border border-[var(--border-line)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-ink)]">
                        {d.customer_statement.language}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          status === 'approved' || status === 'changed'
                            ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300'
                            : status === 'pending_review'
                            ? 'bg-[var(--color-accent-soft)] text-[var(--color-accent)]'
                            : status === 'running'
                            ? 'bg-[var(--color-primary-soft)] text-[var(--color-primary)]'
                            : status === 'more_evidence'
                            ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                            : 'bg-[var(--bg-subtle)] text-[var(--text-muted)]'
                        }`}
                      >
                        {STATUS_LABELS[status]}
                      </span>
                    </div>

                    <h2 className="mt-2 text-base font-semibold leading-snug text-[var(--text-ink)]">
                      {d.label}
                    </h2>
                    <p className="mt-1 text-xs text-[var(--text-muted)]">
                      {merchant?.name ?? d.merchant_id} · {offer?.title ?? d.offer_id} · Bill{' '}
                      <span className="font-mono">{d.bill_no}</span>
                    </p>
                  </div>

                  <ConfidenceRing score={conf} size={42} />
                </div>

                {res ? (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-line)] pt-3 text-xs tabular-nums">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        route === 'Senior review'
                          ? 'bg-[var(--color-accent-soft)] text-[var(--color-accent)]'
                          : 'bg-[var(--color-primary-soft)] text-[var(--color-primary)]'
                      }`}
                    >
                      {route ?? '—'}
                    </span>
                    <span className="font-mono font-semibold capitalize text-[var(--text-ink)]">
                      {res.assessment?.recommendation ?? '—'}
                      {typeof amt === 'number' ? ` · ${formatRs(amt)}` : ''}
                    </span>
                  </div>
                ) : (
                  <div className="mt-4 border-t border-[var(--border-line)] pt-3 text-[11px] text-[var(--text-muted)]">
                    {d.stage_2_new_evidence
                      ? 'Includes Stage 2 new evidence (POS record + clear bill) for re-review.'
                      : 'Ready for step-by-step agent analysis.'}
                  </div>
                )}

                {hasFlags && (
                  <p className="mt-2 text-[11px] font-semibold text-red-600 dark:text-red-400">
                    Integrity flag: {res!.integrity!.flags.map((f) => f.flag).join(', ')}
                  </p>
                )}
              </div>

              <div className="mt-4 flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => onOpenCase(d.id)}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[var(--color-primary)] px-3 py-2 text-xs font-semibold text-white hover:bg-[var(--color-primary-hover)] whitespace-nowrap"
                >
                  Open case
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
                {!res && status !== 'running' && (
                  <button
                    type="button"
                    onClick={() => onRunCase(d.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-line)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--text-ink)] hover:bg-[var(--bg-subtle)] whitespace-nowrap"
                  >
                    <Play className="h-3.5 w-3.5" />
                    Run agent
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
