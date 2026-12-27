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
    {
      field: 'Recommendation',
      prev: beforeRec,
      next: afterRec,
      changed: beforeRec !== afterRec,
    },
    {
      field: 'Amount',
      prev: formatRs(beforeAmt),
      next: formatRs(afterAmt),
      changed: beforeAmt !== afterAmt,
    },
    {
      field: 'Confidence score',
      prev: `${beforeConf} / 100`,
      next: `${afterConf} / 100`,
      changed: beforeConf !== afterConf,
    },
    {
      field: 'Routing',
      prev: beforeRoute,
      next: afterRoute,
      changed: beforeRoute !== afterRoute,
    },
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
    <div className="rounded-lg border border-[#0F5C56]/35 bg-white p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-[11px] font-medium text-[#0F5C56]">
            Stage 1 <ArrowRight className="inline h-3 w-3" /> Stage 2 comparison
          </p>
          <h3 className="mt-0.5 text-base font-bold text-[#171C1A]">
            What changed — {dispute.id}
          </h3>
        </div>
        {hadSupersededApproval && (
          <span className="font-mono text-[11px] font-medium text-[#B45309]">
            Earlier approval marked superseded in audit log
          </span>
        )}
      </div>

      {dispute.stage_2_new_evidence && (
        <div className="rounded border border-[#DFE3E0] bg-[#F8F9F8] px-3 py-2 text-xs text-[#33403C]">
          <span className="font-semibold text-[#171C1A]">New evidence received: </span>
          {dispute.stage_2_new_evidence.arrives} — &ldquo;
          {dispute.stage_2_new_evidence.merchant_note}&rdquo;
        </div>
      )}

      <div className="overflow-x-auto rounded border border-[#DFE3E0]">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[#DFE3E0] bg-[#F6F7F6] text-[11px] font-semibold text-[#5B6662]">
            <tr>
              <th className="px-3 py-2">Field</th>
              <th className="px-3 py-2">Before (Stage 1)</th>
              <th className="px-3 py-2">After (Stage 2)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#DFE3E0]">
            {rows.map((r) => (
              <tr key={r.field} className={r.changed ? 'bg-[#EAF3F2]/55' : ''}>
                <td className="px-3 py-2 font-medium text-[#171C1A]">{r.field}</td>
                <td className="px-3 py-2 font-mono text-[#5B6662] tabular-nums">{r.prev}</td>
                <td
                  className={`px-3 py-2 font-mono tabular-nums ${
                    r.changed ? 'font-semibold text-[#0F5C56]' : 'text-[#171C1A]'
                  }`}
                >
                  {r.next}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {after.changeExplanation && (
        <div>
          <p className="text-[11px] font-semibold text-[#171C1A]">Why the decision changed</p>
          <p className="mt-1 text-xs leading-relaxed text-[#33403C]">{after.changeExplanation}</p>
        </div>
      )}

      {after.messages && (
        <div className="grid gap-3 border-t border-[#DFE3E0] pt-3 md:grid-cols-2">
          <div>
            <p className="text-[11px] font-semibold text-[#5B6662]">
              Updated customer message ({after.messages.customer_language})
            </p>
            <p
              dir={after.messages.customer_language === 'Urdu' ? 'rtl' : 'ltr'}
              className={`mt-1 rounded border border-[#DFE3E0] bg-[#F8F9F8] p-2.5 text-xs leading-relaxed text-[#171C1A] whitespace-pre-wrap ${
                after.messages.customer_language === 'Urdu' ? 'font-urdu text-right' : ''
              }`}
            >
              {after.messages.customer_message}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-semibold text-[#5B6662]">
              Updated merchant message (English)
            </p>
            <p className="mt-1 rounded border border-[#DFE3E0] bg-[#F8F9F8] p-2.5 text-xs leading-relaxed text-[#171C1A] whitespace-pre-wrap">
              {after.messages.merchant_message}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
