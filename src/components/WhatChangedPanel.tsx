import React from 'react';
import { ArrowRight } from 'lucide-react';
import { formatRs } from '../agent/rules';
import type { CaseRunResult, Dispute } from '../types';

interface WhatChangedPanelProps {
  dispute: Dispute;
  before: CaseRunResult;
  after: CaseRunResult;
  hadSupersededApproval: boolean;
}

export const WhatChangedPanel: React.FC<WhatChangedPanelProps> = ({
  dispute,
  before,
  after,
  hadSupersededApproval,
}) => {
  const beforeConds = new Map(
    (before.checkConditions?.conditions ?? []).map((c) => [c.condition, c])
  );
  const afterConds = after.checkConditions?.conditions ?? [];

  const beforeRec = before.assessment?.recommendation ?? '—';
  const afterRec = after.assessment?.recommendation ?? '—';
  const beforeAmt = before.assessment?.amount_rs ?? 0;
  const afterAmt = after.assessment?.amount_rs ?? 0;
  const beforeConf = before.confidence?.score ?? 0;
  const afterConf = after.confidence?.score ?? 0;
  const beforeRoute = before.routing?.route ?? '—';
  const afterRoute = after.routing?.route ?? '—';

  const rows: Array<{ field: string; prev: string; next: string; changed: boolean }> = [
    { field: 'Recommendation', prev: beforeRec, next: afterRec, changed: beforeRec !== afterRec },
    { field: 'Amount', prev: formatRs(beforeAmt), next: formatRs(afterAmt), changed: beforeAmt !== afterAmt },
    { field: 'Confidence score', prev: `${beforeConf} / 100`, next: `${afterConf} / 100`, changed: beforeConf !== afterConf },
    { field: 'Routing', prev: beforeRoute, next: afterRoute, changed: beforeRoute !== afterRoute },
  ];

  for (const ac of afterConds) {
    const bc = beforeConds.get(ac.condition);
    const prevVal = bc ? bc.status : '—';
    rows.push({
      field: `Condition: ${ac.label}`,
      prev: prevVal,
      next: ac.status,
      changed: prevVal !== ac.status,
    });
  }

  return (
    <div className="surface-card border-[var(--color-primary)]/40 p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-[11px] font-semibold text-[var(--color-primary)]">
            Stage 1 <ArrowRight className="inline h-3 w-3" /> Stage 2 comparison
          </p>
          <h3 className="mt-0.5 text-base font-bold text-[var(--text-ink)]">
            What changed — {dispute.id}
          </h3>
        </div>
        {hadSupersededApproval && (
          <span className="font-mono text-[11px] font-semibold text-[var(--color-accent)]">
            Earlier approval marked superseded in audit log
          </span>
        )}
      </div>

      {dispute.stage_2_new_evidence && (
        <div className="rounded-lg border border-[var(--border-line)] bg-[var(--bg-subtle)] px-3 py-2 text-xs text-[var(--text-ink)]">
          <span className="font-semibold">New evidence received: </span>
          {dispute.stage_2_new_evidence.arrives} — &ldquo;
          {dispute.stage_2_new_evidence.merchant_note}&rdquo;
        </div>
      )}

      {after.changeExplanation && (
        <p className="text-xs leading-relaxed text-[var(--text-ink)]">{after.changeExplanation}</p>
      )}

      <div className="overflow-x-auto rounded-lg border border-[var(--border-line)]">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[var(--border-line)] bg-[var(--bg-subtle)] text-[11px] font-semibold text-[var(--text-muted)]">
            <tr>
              <th className="px-3 py-2">Field</th>
              <th className="px-3 py-2">Before (Stage 1)</th>
              <th className="px-3 py-2">After (Stage 2)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-line)]">
            {rows.map((r) => (
              <tr key={r.field} className={r.changed ? 'bg-[var(--color-primary-soft)]' : ''}>
                <td className="px-3 py-2 font-medium text-[var(--text-ink)]">{r.field}</td>
                <td className="px-3 py-2 font-mono text-[var(--text-muted)] tabular-nums">{r.prev}</td>
                <td
                  className={`px-3 py-2 font-mono tabular-nums ${
                    r.changed ? 'font-bold text-[var(--color-primary)]' : 'text-[var(--text-ink)]'
                  }`}
                >
                  {r.changed && <ArrowRight className="mr-1 inline h-3 w-3" />}
                  {r.next}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
