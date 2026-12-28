import React from 'react';
import { Play, PlusCircle, ArrowRight } from 'lucide-react';
import { getMerchantById, getOfferById } from '../agent/dataLoader';
import { formatRs } from '../agent/rules';
import type { CaseState, Dispute, SessionDispute } from '../types';

interface CaseQueueViewProps {
  disputes: SessionDispute[];
  caseStates: Record<string, CaseState>;
  onOpenCase: (id: string) => void;
  onRunCase: (id: string) => void;
  onNewDispute?: () => void;
}

const STATUS_LABELS: Record<CaseState['status'], string> = {
  unreviewed: 'Not run yet',
  running: 'Agent running',
  pending_review: 'Pending human review',
  approved: 'Approved',
  changed: 'Decision changed',
  more_evidence: 'More evidence requested',
};

export const CaseQueueView: React.FC<CaseQueueViewProps> = ({
  disputes,
  caseStates,
  onOpenCase,
  onRunCase,
  onNewDispute,
}) => {
  const totalCases = disputes.length;
  const analyzedCount = disputes.filter((d) => Boolean(caseStates[d.id]?.activeResult)).length;
  const seniorCount = disputes.filter(
    (d) => caseStates[d.id]?.activeResult?.routing?.route === 'Senior review'
  ).length;
  const approvedCount = disputes.filter(
    (d) => caseStates[d.id]?.status === 'approved' || caseStates[d.id]?.status === 'changed'
  ).length;

  return (
    <div className="space-y-6">
      {/* Intro & quiet summary strip */}
      <div className="flex flex-col gap-4 border-b border-[#DFE3E0] pb-5 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#171C1A]">
            Offer dispute queue
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-[#5B6662]">
            Inspect Peshawar restaurant offer disputes step by step. Every calculation, condition check, and routing rule runs in TypeScript; every decision requires human approval.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs tabular-nums">
          <div>
            <span className="text-[#5B6662]">Cases </span>
            <span className="font-mono font-semibold text-[#171C1A]">{totalCases}</span>
          </div>
          <div>
            <span className="text-[#5B6662]">Analyzed </span>
            <span className="font-mono font-semibold text-[#171C1A]">
              {analyzedCount}/{totalCases}
            </span>
          </div>
          <div>
            <span className="text-[#5B6662]">Senior review </span>
            <span className="font-mono font-semibold text-[#92400E]">{seniorCount}</span>
          </div>
          <div>
            <span className="text-[#5B6662]">Resolved </span>
            <span className="font-mono font-semibold text-[#0F5C56]">
              {approvedCount}/{totalCases}
            </span>
          </div>
          {onNewDispute && (
            <button
              type="button"
              onClick={onNewDispute}
              className="inline-flex items-center gap-1.5 rounded bg-[#0F5C56] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#0B4A45] whitespace-nowrap"
            >
              <PlusCircle className="h-3.5 w-3.5" />
              New dispute
            </button>
          )}
        </div>
      </div>

      {/* 2x2 grid of dispute cards */}
      <div className="grid items-stretch gap-4 md:grid-cols-2">
        {disputes.map((d) => {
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
              className="flex flex-col justify-between rounded-lg border border-[#DFE3E0] bg-white p-5 transition-colors hover:border-[#0F5C56]/45"
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#5B6662]">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-[#171C1A]">{d.id}</span>
                    {d.isSessionCreated && (
                      <span className="rounded bg-[#EAF3F2] px-1.5 py-0.5 text-[10px] font-medium text-[#0F5C56]">
                        Created in this session
                      </span>
                    )}
                    <span aria-hidden="true">·</span>
                    <span>Stage {state?.stage ?? 1}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{d.submitted_at.slice(0, 10)}</span>
                  </div>
                  <span
                    className={`font-medium ${
                      status === 'approved' || status === 'changed'
                        ? 'text-[#166534]'
                        : status === 'running'
                        ? 'text-[#0F5C56]'
                        : status === 'more_evidence'
                        ? 'text-[#B45309]'
                        : 'text-[#5B6662]'
                    }`}
                  >
                    {STATUS_LABELS[status]}
                  </span>
                </div>

                <h2 className="mt-2 text-base font-semibold leading-snug text-[#171C1A]">
                  {d.label}
                </h2>
                <p className="mt-1 text-xs text-[#5B6662]">
                  {merchant?.name ?? d.merchant_id}
                  <span aria-hidden="true"> · </span>
                  {offer?.title ?? d.offer_id}
                  <span aria-hidden="true"> · </span>
                  Bill <span className="font-mono">{d.bill_no}</span>
                  {d.customer_statement.language !== 'English' && (
                    <>
                      <span aria-hidden="true"> · </span>
                      <span>{d.customer_statement.language}</span>
                    </>
                  )}
                </p>

                {res ? (
                  <div className="mt-4 grid grid-cols-3 gap-3 border-t border-[#DFE3E0] pt-3 text-xs tabular-nums">
                    <div>
                      <p className="text-[11px] text-[#5B6662]">Confidence</p>
                      <p className="mt-0.5 font-mono font-semibold text-[#171C1A]">
                        {conf ?? '—'} / 100
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-[#5B6662]">Routing</p>
                      <p
                        className={`mt-0.5 font-medium ${
                          route === 'Senior review' ? 'text-[#92400E]' : 'text-[#166534]'
                        }`}
                      >
                        {route ?? '—'}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-[#5B6662]">Recommendation</p>
                      <p className="mt-0.5 font-mono font-medium capitalize text-[#171C1A]">
                        {res.assessment?.recommendation ?? '—'}
                        {typeof amt === 'number' ? ` · ${formatRs(amt)}` : ''}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="mt-4 border-t border-[#DFE3E0] pt-3 text-[11px] text-[#5B6662]">
                    {d.stage_2_new_evidence
                      ? 'Includes Stage 2 new evidence (POS record + clear bill) for re-review demo.'
                      : 'Ready for step-by-step agent analysis.'}
                  </div>
                )}

                {hasFlags && (
                  <p className="mt-2 text-[11px] font-medium text-[#B91C1C]">
                    Integrity flag: {res!.integrity!.flags.map((f) => f.flag).join(', ')}
                  </p>
                )}
              </div>

              <div className="mt-4 flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => onOpenCase(d.id)}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded bg-[#0F5C56] px-3 py-2 text-xs font-medium text-white hover:bg-[#0B4A45] whitespace-nowrap"
                >
                  Open case
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
                {!res && status !== 'running' && (
                  <button
                    type="button"
                    onClick={() => onRunCase(d.id)}
                    className="inline-flex items-center gap-1.5 rounded border border-[#DFE3E0] bg-white px-3 py-2 text-xs font-medium text-[#171C1A] hover:bg-[#F3F5F4] whitespace-nowrap"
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
