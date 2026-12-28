import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Mail,
  ShieldAlert,
  X,
} from 'lucide-react';
import { formatRs } from '../agent/rules';
import { ConfidenceRing, GirihPatternOverlay } from './MunsifMark';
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
  const [mode, setMode] = useState<'view' | 'change' | 'evidence' | 'confirm_approve'>('view');
  const [approveReason, setApproveReason] = useState('');
  const [changeOutcome, setChangeOutcome] = useState<
    'customer' | 'merchant' | 'split' | 'need more evidence'
  >('merchant');
  const [changeAmount, setChangeAmount] = useState<string>('0');
  const [changeReason, setChangeReason] = useState('');
  const [evidenceNote, setEvidenceNote] = useState('');
  const [formError, setFormError] = useState('');

  if (!activeResult) {
    return (
      <div className="surface-card relative overflow-hidden p-6">
        <GirihPatternOverlay id="girih-empty-decision" />
        <div className="relative space-y-2">
          <h3 className="text-sm font-semibold text-[var(--text-ink)]">Decision & human control</h3>
          <p className="text-xs text-[var(--text-muted)]">
            Run the agent on {dispute.id} to inspect condition checks, exact rupees calculation, quoted terms, confidence score, routing decision, and drafted messages.
          </p>
          <p className="text-[11px] font-medium text-[var(--color-accent)]">
            Nothing is sent automatically. Every case requires human approval.
          </p>
        </div>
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
  const rec =
    assessment?.recommendation ??
    (conds?.anyFail ? 'merchant' : conds?.anyUnknown ? 'need more evidence' : 'customer');
  const amt = assessment?.amount_rs ?? (conds?.anyFail ? 0 : conds?.money?.computedAmountRs ?? 0);

  const isDecided = caseState.status === 'approved' || caseState.status === 'changed';
  const quotedList = assessment?.quoted_terms ?? [];

  const handleOpenConfirmApprove = () => {
    setFormError('');
    if (isDecided || isSavedRun) return;
    if (isSenior && !approveReason.trim()) {
      setFormError('Senior review cases require a typed reason even to approve.');
      return;
    }
    setMode('confirm_approve');
  };

  const handleConfirmApprove = () => {
    if (isDecided || isSavedRun) return;
    onApprove(approveReason.trim() || 'Routine review approved as recommended.');
    setApproveReason('');
    setMode('view');
  };

  const handleChangeSubmit = () => {
    setFormError('');
    if (isDecided || isSavedRun) return;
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

  const recLabel =
    rec === 'customer'
      ? 'Customer'
      : rec === 'merchant'
      ? 'Merchant'
      : rec === 'split'
      ? 'Split'
      : 'Need more evidence';

  return (
    <div className="space-y-4">
      <div className="surface-card p-4 space-y-4">
        {/* 3-step progress strip */}
        <div className="flex items-center justify-between gap-1 rounded-lg border border-[var(--border-line)] bg-[var(--bg-subtle)] px-2.5 py-2 text-[10px] font-semibold">
          <span className="inline-flex items-center gap-1 text-[var(--color-primary)]">
            <CheckCircle2 className="h-3 w-3 shrink-0" />
            Agent recommends
          </span>
          <ArrowRight className="h-3 w-3 text-[var(--text-muted)] shrink-0" />
          <span
            className={
              isDecided ? 'text-[var(--color-primary)]' : 'text-[var(--color-accent)]'
            }
          >
            You decide
          </span>
          <ArrowRight className="h-3 w-3 text-[var(--text-muted)] shrink-0" />
          <span className={isDecided ? 'text-emerald-700 dark:text-emerald-400' : 'text-[var(--text-muted)]'}>
            Messages sent (mock)
          </span>
        </div>

        {/* Large recommendation & amount */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-medium text-[var(--text-muted)]">
              Recommendation · Stage {activeResult.stage}
            </p>
            <h3 className="mt-0.5 text-xl font-bold text-[var(--text-ink)]">{recLabel}</h3>
          </div>
          <div className="text-right">
            <p className="text-[11px] font-medium text-[var(--text-muted)]">Amount</p>
            <p className="mt-0.5 font-mono text-2xl font-bold tabular-nums text-[var(--color-primary)]">
              {formatRs(amt)}
            </p>
          </div>
        </div>

        {conds?.money?.calculationLine && (
          <div className="rounded-lg border border-[var(--border-line)] bg-[var(--bg-subtle)] px-3 py-2 font-mono text-[11px] text-[var(--text-ink)]">
            {conds.money.calculationLine}
          </div>
        )}

        {assessment?.summary && (
          <p className="text-xs leading-relaxed text-[var(--text-ink)]">{assessment.summary}</p>
        )}

        {/* Integrity flags */}
        {integrity?.hasFlags && (
          <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-800 dark:text-red-300 space-y-1">
            <div className="flex items-center gap-1.5 font-semibold">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              Integrity flag raised
            </div>
            {integrity.flags.map((f, idx) => (
              <p key={idx} className="text-[11px]">
                <span className="font-mono font-semibold">{f.flag}</span>: {f.detail}
              </p>
            ))}
          </div>
        )}

        {/* Highlighted quoted term block quote */}
        {quotedList.length > 0 && (
          <div className="border-t border-[var(--border-line)] pt-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-semibold text-[var(--text-ink)]">Quoted offer term</p>
              {verifyQuotes && (
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    verifyQuotes.verified
                      ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300'
                      : 'bg-red-500/15 text-red-800 dark:text-red-300'
                  }`}
                >
                  {verifyQuotes.verified ? (
                    <>
                      <CheckCircle2 className="h-3 w-3" />
                      Verified word for word
                    </>
                  ) : (
                    <>
                      <AlertTriangle className="h-3 w-3" />
                      Mismatch after retry
                    </>
                  )}
                </span>
              )}
            </div>
            {quotedList.map((qt, idx) => (
              <blockquote
                key={idx}
                className="rounded-lg border-l-4 border-[var(--color-primary)] bg-[var(--color-primary-soft)] px-3 py-2 text-xs text-[var(--text-ink)]"
              >
                <span className="font-mono text-[10px] font-bold text-[var(--color-primary)] mr-1.5">
                  {qt.term_id}
                </span>
                &ldquo;{qt.text}&rdquo;
              </blockquote>
            ))}
          </div>
        )}

        {/* Condition checks */}
        {conds && (
          <div className="border-t border-[var(--border-line)] pt-3">
            <p className="mb-2 text-[11px] font-semibold text-[var(--text-ink)]">Condition checks</p>
            <div className="divide-y divide-[var(--border-line)] rounded-lg border border-[var(--border-line)]">
              {conds.conditions.map((c) => (
                <div key={c.condition} className="px-2.5 py-1.5 text-[11px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-[var(--text-ink)]">{c.label}</span>
                    <span
                      className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] font-semibold shrink-0 ${
                        c.status === 'Pass'
                          ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300'
                          : c.status === 'Fail'
                          ? 'bg-red-500/15 text-red-800 dark:text-red-300'
                          : 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                      }`}
                    >
                      {c.status}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[var(--text-muted)] leading-snug">{c.evidence}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Full offer terms reference */}
        {offer && offer.terms.length > 0 && (
          <details className="border-t border-[var(--border-line)] pt-3 text-[11px]">
            <summary className="cursor-pointer font-semibold text-[var(--text-ink)]">
              All offer terms ({offer.terms.length})
            </summary>
            <div className="mt-2 space-y-1">
              {offer.terms.map((t) => (
                <div key={t.id} className="text-[var(--text-muted)]">
                  <span className="font-mono font-semibold text-[var(--text-ink)] mr-1">{t.id}</span>
                  {t.text}
                </div>
              ))}
            </div>
          </details>
        )}

        {/* Confidence ring + deductions */}
        {confidence && (
          <div className="border-t border-[var(--border-line)] pt-3 space-y-2">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold text-[var(--text-ink)]">Confidence score</p>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Starts at 100 · {confidence.documentSourcesCount} document source(s)
                </p>
              </div>
              <ConfidenceRing score={confidence.score} size={44} />
            </div>
            <ul className="space-y-1 text-[11px] text-[var(--text-muted)]">
              {confidence.deductions.length === 0 ? (
                <li className="text-emerald-700 dark:text-emerald-400">No deductions applied</li>
              ) : (
                confidence.deductions.map((d, idx) => (
                  <li key={idx} className="flex justify-between gap-2 tabular-nums">
                    <span>{d.reason}</span>
                    <span className="font-mono font-semibold text-amber-700 dark:text-amber-400 shrink-0">
                      −{Math.abs(d.amount)}
                    </span>
                  </li>
                ))
              )}
            </ul>
          </div>
        )}

        {/* Routing badge & Senior review brass banner */}
        {routing && (
          <div className="border-t border-[var(--border-line)] pt-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-[var(--text-ink)]">Routing</span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  isSenior
                    ? 'bg-[var(--color-accent-soft)] text-[var(--color-accent)] border border-[var(--color-accent)]/40'
                    : 'bg-[var(--color-primary-soft)] text-[var(--color-primary)]'
                }`}
              >
                {routing.route}
              </span>
            </div>
            <ul className="space-y-0.5 text-[11px] text-[var(--text-muted)]">
              {routing.reasons.map((r, i) => (
                <li key={i}>• {r}</li>
              ))}
            </ul>
            {isSenior && (
              <div className="rounded-lg border border-[var(--color-accent)]/50 bg-[var(--color-accent-soft)] px-3 py-2 text-[11px] font-semibold text-[var(--text-ink)]">
                Senior review needed: a typed reason is required.
              </div>
            )}
          </div>
        )}

        {/* Human-in-control action panel */}
        <div className="border-t border-[var(--border-line)] pt-3 space-y-2.5">
          {isDecided && (
            <div className="rounded-lg border border-emerald-600/35 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-300">
              <p className="font-semibold">
                {caseState.status === 'approved' ? 'Approved' : 'Decision changed'} (Stage{' '}
                {caseState.finalDecision?.stage})
              </p>
              <p className="mt-0.5 text-[11px]">
                Outcome: <span className="font-medium capitalize">{caseState.finalDecision?.outcome}</span> ·{' '}
                {formatRs(caseState.finalDecision?.amountRs ?? 0)} — Messages delivered to Mock inbox.
              </p>
            </div>
          )}

          {mode === 'view' && (
            <div className="space-y-2">
              {isSenior && (
                <div>
                  <label
                    htmlFor={`approve-reason-${dispute.id}`}
                    className="block text-[11px] font-medium text-[var(--color-accent)]"
                  >
                    Typed reason (required for Senior review)
                  </label>
                  <textarea
                    id={`approve-reason-${dispute.id}`}
                    rows={2}
                    value={approveReason}
                    onChange={(e) => setApproveReason(e.target.value)}
                    disabled={isSavedRun}
                    placeholder="Record why you agree with this recommendation…"
                    className="mt-1 w-full rounded-lg border border-[var(--border-line)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-ink)]"
                  />
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleOpenConfirmApprove}
                  disabled={isSavedRun || isDecided}
                  className="flex-1 rounded-lg bg-[var(--color-primary)] px-3 py-2 text-xs font-semibold text-white hover:bg-[var(--color-primary-hover)] disabled:opacity-50 whitespace-nowrap"
                >
                  Approve
                </button>
                <button
                  type="button"
                  onClick={openChangeMode}
                  disabled={isSavedRun || isDecided}
                  className="rounded-lg border border-[var(--border-line)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--text-ink)] hover:bg-[var(--bg-subtle)] disabled:opacity-50 whitespace-nowrap"
                >
                  Change decision
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFormError('');
                    setMode('evidence');
                  }}
                  disabled={isSavedRun || isDecided}
                  className="rounded-lg border border-[var(--border-line)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--text-ink)] hover:bg-[var(--bg-subtle)] disabled:opacity-50 whitespace-nowrap"
                >
                  Ask for more evidence
                </button>
              </div>
            </div>
          )}

          {/* Confirm sheet showing exact messages going to mock inbox */}
          {mode === 'confirm_approve' && (
            <div className="rounded-xl border border-[var(--color-primary)]/40 bg-[var(--bg-subtle)] p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-ink)]">
                  <Mail className="h-3.5 w-3.5 text-[var(--color-primary)]" />
                  Confirm & send to Mock inbox
                </span>
                <button
                  type="button"
                  onClick={() => setMode('view')}
                  aria-label="Cancel approval confirmation"
                  className="text-[var(--text-muted)] hover:text-[var(--text-ink)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-2 text-[11px]">
                <div className="rounded-lg border border-[var(--border-line)] bg-[var(--bg-surface)] p-2.5">
                  <p className="font-semibold text-[var(--text-muted)]">
                    To Customer ({activeResult.messages?.customer_language ?? dispute.customer_statement.language}) · Mock inbox
                  </p>
                  <p
                    dir={
                      ['Urdu', 'Pashto'].includes(activeResult.messages?.customer_language ?? dispute.customer_statement.language)
                        ? 'rtl'
                        : 'ltr'
                    }
                    lang={
                      (activeResult.messages?.customer_language ?? dispute.customer_statement.language) === 'Urdu'
                        ? 'ur'
                        : (activeResult.messages?.customer_language ?? dispute.customer_statement.language) === 'Pashto'
                        ? 'ps'
                        : undefined
                    }
                    className={`mt-1 text-[var(--text-ink)] whitespace-pre-wrap ${
                      ['Urdu', 'Pashto'].includes(activeResult.messages?.customer_language ?? dispute.customer_statement.language)
                        ? 'font-urdu text-right'
                        : ''
                    }`}
                  >
                    {activeResult.messages?.customer_message ?? '(Default decision notice)'}
                  </p>
                </div>

                <div className="rounded-lg border border-[var(--border-line)] bg-[var(--bg-surface)] p-2.5">
                  <p className="font-semibold text-[var(--text-muted)]">To Merchant (English) · Mock inbox</p>
                  <p className="mt-1 text-[var(--text-ink)] whitespace-pre-wrap">
                    {activeResult.messages?.merchant_message ?? '(Default decision notice)'}
                  </p>
                </div>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleConfirmApprove}
                  className="flex-1 rounded-lg bg-[var(--color-primary)] px-3 py-2 text-xs font-semibold text-white hover:bg-[var(--color-primary-hover)]"
                >
                  Confirm & send (mock)
                </button>
                <button
                  type="button"
                  onClick={() => setMode('view')}
                  className="rounded-lg border border-[var(--border-line)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--text-muted)]"
                >
                  Back
                </button>
              </div>
            </div>
          )}

          {mode === 'change' && (
            <div className="space-y-2 rounded-xl border border-[var(--border-line)] bg-[var(--bg-subtle)] p-3">
              <p className="text-xs font-semibold text-[var(--text-ink)]">Change decision</p>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] text-[var(--text-muted)]">New outcome</label>
                  <select
                    value={changeOutcome}
                    onChange={(e) =>
                      setChangeOutcome(
                        e.target.value as 'customer' | 'merchant' | 'split' | 'need more evidence'
                      )
                    }
                    className="mt-1 w-full rounded-lg border border-[var(--border-line)] bg-[var(--bg-surface)] px-2 py-1.5 text-xs text-[var(--text-ink)]"
                  >
                    <option value="customer">Customer</option>
                    <option value="merchant">Merchant</option>
                    <option value="split">Split</option>
                    <option value="need more evidence">Need more evidence</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--text-muted)]">Amount (Rs)</label>
                  <input
                    type="number"
                    min={0}
                    value={changeAmount}
                    onChange={(e) => setChangeAmount(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[var(--border-line)] bg-[var(--bg-surface)] px-2 py-1.5 font-mono text-xs tabular-nums text-[var(--text-ink)]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] text-[var(--text-muted)]">Reason (required)</label>
                <textarea
                  rows={2}
                  value={changeReason}
                  onChange={(e) => setChangeReason(e.target.value)}
                  placeholder="Explain why the decision is being overridden…"
                  className="mt-1 w-full rounded-lg border border-[var(--border-line)] bg-[var(--bg-surface)] px-2 py-1.5 text-xs text-[var(--text-ink)]"
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleChangeSubmit}
                  className="rounded-lg bg-[var(--color-primary)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--color-primary-hover)] whitespace-nowrap"
                >
                  Save decision
                </button>
                <button
                  type="button"
                  onClick={() => setMode('view')}
                  className="rounded-lg border border-[var(--border-line)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-muted)] whitespace-nowrap"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {mode === 'evidence' && (
            <div className="space-y-2 rounded-xl border border-[var(--border-line)] bg-[var(--bg-subtle)] p-3">
              <p className="text-xs font-semibold text-[var(--text-ink)]">Ask for more evidence</p>
              <textarea
                rows={2}
                value={evidenceNote}
                onChange={(e) => setEvidenceNote(e.target.value)}
                placeholder="e.g. Clear copy of the printed bill and POS timestamp…"
                className="w-full rounded-lg border border-[var(--border-line)] bg-[var(--bg-surface)] px-2 py-1.5 text-xs text-[var(--text-ink)]"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleEvidenceSubmit}
                  className="rounded-lg bg-[var(--color-primary)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--color-primary-hover)] whitespace-nowrap"
                >
                  Record request
                </button>
                <button
                  type="button"
                  onClick={() => setMode('view')}
                  className="rounded-lg border border-[var(--border-line)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-muted)] whitespace-nowrap"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {formError && <p className="text-[11px] font-medium text-red-600 dark:text-red-400">{formError}</p>}
        </div>
      </div>

      {/* Audit log */}
      <div className="surface-card p-4">
        <h4 className="text-xs font-semibold text-[var(--text-ink)]">Audit log</h4>
        {caseState.auditLog.length === 0 ? (
          <p className="mt-1.5 text-[11px] text-[var(--text-muted)]">No actions recorded yet.</p>
        ) : (
          <ul className="mt-2 divide-y divide-[var(--border-line)] text-[11px]">
            {caseState.auditLog.map((entry: AuditEntry) => (
              <li key={entry.id} className={`py-2 ${entry.superseded ? 'opacity-60' : ''}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-[var(--text-ink)]">
                    {entry.what}
                    {entry.superseded && (
                      <span className="ml-1.5 font-mono text-[10px] text-[var(--color-accent)]">
                        (superseded)
                      </span>
                    )}
                  </span>
                  <span className="font-mono text-[10px] text-[var(--text-muted)] tabular-nums shrink-0">
                    {new Date(entry.when).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
                <p className="text-[var(--text-muted)]">
                  {entry.who}
                  {entry.before || entry.after ? (
                    <>
                      {' · '}
                      {entry.before ?? '—'} → {entry.after ?? '—'}
                    </>
                  ) : null}
                </p>
                {entry.reason && <p className="mt-0.5 text-[var(--text-ink)]">Reason: {entry.reason}</p>}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};
