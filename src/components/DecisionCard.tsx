import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, ShieldAlert } from 'lucide-react';
import { formatRs } from '../agent/rules';
import type { AuditEntry, CaseRunResult, CaseState, Dispute } from '../types';

interface DecisionCardProps {
  dispute: Dispute;
  caseState: CaseState;
  activeResult: CaseRunResult | null;
  isSavedRun?: boolean;
  onApprove: (reason: string) => void;
  onChangeDecision: (
    outcome: 'customer' | 'merchant' | 'split' | 'need more evidence',
    amountRs: number,
    reason: string
  ) => void;
  onAskMoreEvidence: (note: string) => void;
}

export const DecisionCard: React.FC<DecisionCardProps> = ({
  dispute,
  caseState,
  activeResult,
  isSavedRun = false,
  onApprove,
  onChangeDecision,
  onAskMoreEvidence,
}) => {
  const [mode, setMode] = useState<'view' | 'change' | 'evidence'>('view');
  const [approveReason, setApproveReason] = useState('');
  const [changeOutcome, setChangeOutcome] = useState<'customer' | 'merchant' | 'split' | 'need more evidence'>('merchant');
  const [changeAmount, setChangeAmount] = useState<string>('0');
  const [changeReason, setChangeReason] = useState('');
  const [evidenceNote, setEvidenceNote] = useState('');
  const [formError, setFormError] = useState('');

  if (!activeResult) {
    return (
      <div className="rounded-lg border border-[#DFE3E0] bg-white p-5">
        <h3 className="text-sm font-semibold text-[#171C1A]">Decision & human control</h3>
        <p className="mt-1.5 text-xs text-[#5B6662]">
          Run the agent on {dispute.id} to inspect the condition checks, exact rupees calculation, quoted terms, confidence score, routing decision, and drafted messages.
        </p>
        <p className="mt-3 text-[11px] text-[#5B6662]">
          Nothing is sent automatically. Every case requires human approval.
        </p>
      </div>
    );
  }

  const assessment = activeResult.assessment;
  const conds = activeResult.checkConditions;
  const confidence = activeResult.confidence;
  const routing = activeResult.routing;
  const integrity = activeResult.integrity;
  const offer = activeResult.offer;
  const verifyQuotes = activeResult.verifyQuotes;

  const isSenior = routing?.route === 'Senior review';
  const rec = assessment?.recommendation ?? (conds?.anyFail ? 'merchant' : conds?.anyUnknown ? 'need more evidence' : 'customer');
  const amt = assessment?.amount_rs ?? (conds?.anyFail ? 0 : conds?.money.computedAmountRs ?? 0);

  const quotedIds = new Set((assessment?.quoted_terms ?? []).map((q) => q.term_id));
  const ambiguousIds = new Set(assessment?.ambiguous_terms ?? []);

  const handleApproveSubmit = () => {
    setFormError('');
    if (isSenior && !approveReason.trim()) {
      setFormError('Senior review cases require a typed reason even to approve.');
      return;
    }
    onApprove(approveReason.trim() || 'Routine review approved as recommended.');
    setApproveReason('');
  };

  const handleChangeSubmit = () => {
    setFormError('');
    if (!changeReason.trim()) {
      setFormError('Please enter a reason for changing the decision.');
      return;
    }
    const parsedAmt = Math.max(0, Math.round(Number(changeAmount) || 0));
    onChangeDecision(changeOutcome, parsedAmt, changeReason.trim());
    setMode('view');
    setChangeReason('');
  };

  const handleEvidenceSubmit = () => {
    setFormError('');
    if (!evidenceNote.trim()) {
      setFormError('Please describe what evidence is being requested.');
      return;
    }
    onAskMoreEvidence(evidenceNote.trim());
    setMode('view');
    setEvidenceNote('');
  };

  const openChangeMode = () => {
    setFormError('');
    setChangeOutcome(rec === 'customer' ? 'merchant' : 'customer');
    setChangeAmount(String(amt));
    setMode('change');
  };

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-[#DFE3E0] bg-white p-4 space-y-4">
        {/* Header recommendation */}
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[11px] font-medium text-[#5B6662]">
              Recommendation · Stage {activeResult.stage}
            </p>
            <h3 className="mt-0.5 text-lg font-bold capitalize text-[#171C1A]">
              {rec === 'customer'
                ? 'Uphold for customer'
                : rec === 'merchant'
                ? 'Uphold for merchant'
                : rec}
            </h3>
          </div>
          <div className="text-right">
            <p className="text-[11px] text-[#5B6662]">Amount</p>
            <p className="font-mono text-lg font-bold text-[#0F5C56] tabular-nums">
              {formatRs(amt)}
            </p>
          </div>
        </div>

        {/* Calculation line */}
        {conds && (
          <div className="rounded border border-[#DFE3E0] bg-[#F8F9F8] px-3 py-2 text-[11px]">
            <p className="font-medium text-[#5B6662]">Code calculation</p>
            <p className="mt-0.5 font-mono text-[#171C1A] tabular-nums">
              {conds.money.calculationLine}
            </p>
            {conds.anyFail && (
              <p className="mt-0.5 text-[#991B1B]">
                At least one required condition failed → payable amount set to Rs 0.
              </p>
            )}
          </div>
        )}

        {/* Integrity flags */}
        {integrity?.hasFlags && (
          <div className="rounded border border-[#DC2626]/35 bg-[#FEF2F2] px-3 py-2.5 text-xs text-[#991B1B] space-y-1">
            <div className="flex items-center gap-1.5 font-semibold">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              <span>Integrity flag — human review required</span>
            </div>
            {integrity.flags.map((f) => (
              <p key={f.flag} className="text-[11px] leading-relaxed">
                <span className="font-mono font-semibold">{f.flag}</span>: {f.detail}{' '}
                <span className="font-mono text-[#7F1D1D]">({f.evidence})</span>
              </p>
            ))}
          </div>
        )}

        {/* Summary */}
        {assessment?.summary && (
          <p className="text-xs leading-relaxed text-[#33403C]">{assessment.summary}</p>
        )}

        {/* Condition checks */}
        {conds && (
          <div className="border-t border-[#DFE3E0] pt-3">
            <p className="mb-2 text-[11px] font-semibold text-[#171C1A]">Condition checks</p>
            <div className="divide-y divide-[#DFE3E0] rounded border border-[#DFE3E0]">
              {conds.conditions.map((c) => (
                <div key={c.condition} className="px-2.5 py-1.5 text-[11px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-[#171C1A]">{c.label}</span>
                    <span
                      className={`font-mono font-semibold shrink-0 ${
                        c.status === 'Pass'
                          ? 'text-[#166534]'
                          : c.status === 'Fail'
                          ? 'text-[#B91C1C]'
                          : 'text-[#B45309]'
                      }`}
                    >
                      {c.status}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[#5B6662] leading-snug">{c.evidence}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Quoted term highlighted inside full term list */}
        {offer && (
          <div className="border-t border-[#DFE3E0] pt-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="text-[11px] font-semibold text-[#171C1A]">Offer terms (quoted highlighted)</p>
              {verifyQuotes && (
                <span
                  className={`text-[11px] font-medium ${
                    verifyQuotes.verified ? 'text-[#166534]' : 'text-[#B91C1C]'
                  }`}
                >
                  {verifyQuotes.verified ? 'Verbatim match' : 'Mismatch after retry'}
                </span>
              )}
            </div>
            <div className="space-y-1 text-[11px]">
              {offer.terms.map((t) => {
                const isQuoted = quotedIds.has(t.id);
                const isAmbiguous = ambiguousIds.has(t.id);
                return (
                  <div
                    key={t.id}
                    className={`rounded px-2 py-1.5 leading-relaxed ${
                      isQuoted
                        ? 'bg-[#EAF3F2] font-medium text-[#0F5C56]'
                        : isAmbiguous
                        ? 'bg-[#FFFBEB] text-[#78350F]'
                        : 'text-[#5B6662]'
                    }`}
                  >
                    <span className="font-mono font-semibold mr-1.5">{t.id}</span>
                    <span>{t.text}</span>
                    {isAmbiguous && (
                      <span className="ml-1.5 text-[10px] font-semibold text-[#92400E]">
                        (ambiguous wording)
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Confidence bar + deductions */}
        {confidence && (
          <div className="border-t border-[#DFE3E0] pt-3">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-[#171C1A]">Confidence score</span>
              <span className="font-mono font-bold text-[#171C1A] tabular-nums">
                {confidence.score} / 100
              </span>
            </div>
            <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#EAEEEB]">
              <div
                className={`h-full transition-all ${
                  confidence.score >= 70 ? 'bg-[#0F5C56]' : 'bg-[#D97706]'
                }`}
                style={{ width: `${confidence.score}%` }}
              />
            </div>
            <ul className="mt-2 space-y-1 text-[11px] text-[#5B6662]">
              <li className="flex justify-between tabular-nums">
                <span>Starting score</span>
                <span className="font-mono">100</span>
              </li>
              {confidence.deductions.length === 0 ? (
                <li className="text-[#166534]">No deductions applied</li>
              ) : (
                confidence.deductions.map((d, idx) => (
                  <li key={idx} className="flex items-start justify-between gap-2 tabular-nums">
                    <span>{d.reason}</span>
                    <span className="font-mono font-medium text-[#B91C1C] shrink-0">
                      −{d.amount}
                    </span>
                  </li>
                ))
              )}
            </ul>
          </div>
        )}

        {/* Routing */}
        {routing && (
          <div className="border-t border-[#DFE3E0] pt-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold">
              {isSenior ? (
                <AlertTriangle className="h-3.5 w-3.5 text-[#B45309]" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5 text-[#166534]" />
              )}
              <span className={isSenior ? 'text-[#92400E]' : 'text-[#166534]'}>
                {routing.route}
              </span>
            </div>
            <ul className="mt-1 space-y-0.5 text-[11px] text-[#5B6662]">
              {routing.reasons.map((r, i) => (
                <li key={i}>• {r}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Drafted messages preview */}
        {activeResult.messages && (
          <div className="border-t border-[#DFE3E0] pt-3 space-y-2.5">
            <p className="text-[11px] font-semibold text-[#171C1A]">
              Draft messages (sent to Mock inbox on approval)
            </p>
            <div>
              <p className="text-[11px] font-medium text-[#5B6662]">
                To customer ({activeResult.messages.customer_language})
              </p>
              <p
                dir={activeResult.messages.customer_language === 'Urdu' ? 'rtl' : 'ltr'}
                className={`mt-1 rounded border border-[#DFE3E0] bg-[#F8F9F8] p-2.5 text-xs leading-relaxed text-[#171C1A] whitespace-pre-wrap ${
                  activeResult.messages.customer_language === 'Urdu' ? 'font-urdu text-right' : ''
                }`}
              >
                {activeResult.messages.customer_message}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-[#5B6662]">To merchant (English)</p>
              <p className="mt-1 rounded border border-[#DFE3E0] bg-[#F8F9F8] p-2.5 text-xs leading-relaxed text-[#171C1A] whitespace-pre-wrap">
                {activeResult.messages.merchant_message}
              </p>
            </div>
          </div>
        )}

        {/* Human-in-control action panel */}
        <div className="border-t border-[#DFE3E0] pt-3 space-y-2.5">
          {caseState.status === 'approved' || caseState.status === 'changed' ? (
            <div className="rounded border border-[#166534]/30 bg-[#F0FDF4] px-3 py-2 text-xs text-[#166534]">
              <p className="font-semibold">
                {caseState.status === 'approved' ? 'Approved' : 'Decision changed'} (Stage{' '}
                {caseState.finalDecision?.stage})
              </p>
              <p className="mt-0.5 text-[11px]">
                Outcome: <span className="font-medium capitalize">{caseState.finalDecision?.outcome}</span> ·{' '}
                {formatRs(caseState.finalDecision?.amountRs ?? 0)} — Messages delivered to Mock inbox.
              </p>
            </div>
          ) : null}

          {mode === 'view' && (
            <div className="space-y-2">
              {isSenior && (
                <div>
                  <label htmlFor={`approve-reason-${dispute.id}`} className="block text-[11px] font-medium text-[#92400E]">
                    Senior review requires a typed reason to approve
                  </label>
                  <textarea
                    id={`approve-reason-${dispute.id}`}
                    rows={2}
                    value={approveReason}
                    onChange={(e) => setApproveReason(e.target.value)}
                    placeholder="Record why you agree with this recommendation…"
                    className="mt-1 w-full rounded border border-[#DFE3E0] bg-white px-2.5 py-1.5 text-xs text-[#171C1A]"
                  />
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleApproveSubmit}
                  disabled={isSavedRun}
                  className="flex-1 rounded bg-[#0F5C56] px-3 py-2 text-xs font-medium text-white hover:bg-[#0B4A45] disabled:opacity-50 whitespace-nowrap"
                >
                  Approve
                </button>
                <button
                  type="button"
                  onClick={openChangeMode}
                  disabled={isSavedRun}
                  className="rounded border border-[#DFE3E0] bg-white px-3 py-2 text-xs font-medium text-[#171C1A] hover:bg-[#F3F5F4] disabled:opacity-50 whitespace-nowrap"
                >
                  Change decision
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFormError('');
                    setMode('evidence');
                  }}
                  disabled={isSavedRun}
                  className="rounded border border-[#DFE3E0] bg-white px-3 py-2 text-xs font-medium text-[#171C1A] hover:bg-[#F3F5F4] disabled:opacity-50 whitespace-nowrap"
                >
                  Ask for more evidence
                </button>
              </div>
            </div>
          )}

          {mode === 'change' && (
            <div className="space-y-2 rounded border border-[#DFE3E0] bg-[#F8F9F8] p-3">
              <p className="text-xs font-semibold text-[#171C1A]">Change decision</p>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] text-[#5B6662]">New outcome</label>
                  <select
                    value={changeOutcome}
                    onChange={(e) =>
                      setChangeOutcome(
                        e.target.value as 'customer' | 'merchant' | 'split' | 'need more evidence'
                      )
                    }
                    className="mt-1 w-full rounded border border-[#DFE3E0] bg-white px-2 py-1.5 text-xs"
                  >
                    <option value="customer">Customer</option>
                    <option value="merchant">Merchant</option>
                    <option value="split">Split</option>
                    <option value="need more evidence">Need more evidence</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-[#5B6662]">Amount (Rs)</label>
                  <input
                    type="number"
                    min={0}
                    value={changeAmount}
                    onChange={(e) => setChangeAmount(e.target.value)}
                    className="mt-1 w-full rounded border border-[#DFE3E0] bg-white px-2 py-1.5 font-mono text-xs tabular-nums"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] text-[#5B6662]">Reason (required)</label>
                <textarea
                  rows={2}
                  value={changeReason}
                  onChange={(e) => setChangeReason(e.target.value)}
                  placeholder="Explain why the decision is being overridden…"
                  className="mt-1 w-full rounded border border-[#DFE3E0] bg-white px-2 py-1.5 text-xs"
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleChangeSubmit}
                  className="rounded bg-[#0F5C56] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#0B4A45] whitespace-nowrap"
                >
                  Save decision
                </button>
                <button
                  type="button"
                  onClick={() => setMode('view')}
                  className="rounded border border-[#DFE3E0] bg-white px-3 py-1.5 text-xs font-medium text-[#5B6662] whitespace-nowrap"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {mode === 'evidence' && (
            <div className="space-y-2 rounded border border-[#DFE3E0] bg-[#F8F9F8] p-3">
              <p className="text-xs font-semibold text-[#171C1A]">Ask for more evidence</p>
              <textarea
                rows={2}
                value={evidenceNote}
                onChange={(e) => setEvidenceNote(e.target.value)}
                placeholder="e.g. Clear copy of the printed bill and POS timestamp…"
                className="w-full rounded border border-[#DFE3E0] bg-white px-2 py-1.5 text-xs"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleEvidenceSubmit}
                  className="rounded bg-[#0F5C56] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#0B4A45] whitespace-nowrap"
                >
                  Record request
                </button>
                <button
                  type="button"
                  onClick={() => setMode('view')}
                  className="rounded border border-[#DFE3E0] bg-white px-3 py-1.5 text-xs font-medium text-[#5B6662] whitespace-nowrap"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {formError && <p className="text-[11px] font-medium text-[#B91C1C]">{formError}</p>}
        </div>
      </div>

      {/* Audit log */}
      <div className="rounded-lg border border-[#DFE3E0] bg-white p-4">
        <h4 className="text-xs font-semibold text-[#171C1A]">Audit log</h4>
        {caseState.auditLog.length === 0 ? (
          <p className="mt-1.5 text-[11px] text-[#5B6662]">No actions recorded yet.</p>
        ) : (
          <ul className="mt-2 divide-y divide-[#DFE3E0] text-[11px]">
            {caseState.auditLog.map((entry: AuditEntry) => (
              <li
                key={entry.id}
                className={`py-2 ${entry.superseded ? 'opacity-60' : ''}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-[#171C1A]">
                    {entry.what}
                    {entry.superseded && (
                      <span className="ml-1.5 font-mono text-[10px] text-[#B45309]">
                        (superseded)
                      </span>
                    )}
                  </span>
                  <span className="font-mono text-[10px] text-[#5B6662] tabular-nums shrink-0">
                    {new Date(entry.when).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
                <p className="text-[#5B6662]">
                  {entry.who}
                  {entry.before || entry.after ? (
                    <>
                      {' · '}
                      {entry.before ?? '—'} → {entry.after ?? '—'}
                    </>
                  ) : null}
                </p>
                {entry.reason && <p className="mt-0.5 text-[#33403C]">Reason: {entry.reason}</p>}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};
