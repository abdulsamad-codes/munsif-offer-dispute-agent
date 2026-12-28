import React, { useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronRight,
  Cog,
  MessageSquare,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import {
  canApproveProposedAction,
  getSuggestedQuestionsForDispute,
  MAX_QUESTIONS_PER_CASE,
} from '../agent/assistant';
import type {
  AssistantCaseChat,
  AssistantMessage,
  AssistantProposedAction,
  Dispute,
} from '../types';

interface AskMunsifPanelProps {
  dispute: Dispute;
  chat: AssistantCaseChat;
  onAsk: (question: string) => void;
  onApproveAction: (messageId: string, action: AssistantProposedAction, typedReason: string) => void;
  onDismissAction: (messageId: string, action: AssistantProposedAction) => void;
}

export const AskMunsifPanel: React.FC<AskMunsifPanelProps> = ({
  dispute,
  chat,
  onAsk,
  onApproveAction,
  onDismissAction,
}) => {
  const [input, setInput] = useState('');
  const [expandedTools, setExpandedTools] = useState<Record<string, boolean>>({});
  const [actionReasons, setActionReasons] = useState<Record<string, string>>({});
  const [actionErrors, setActionErrors] = useState<Record<string, string>>({});

  const remaining = Math.max(0, MAX_QUESTIONS_PER_CASE - chat.questionsUsed);
  const suggestions = getSuggestedQuestionsForDispute(dispute);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || chat.loading || remaining <= 0) return;
    setInput('');
    onAsk(trimmed);
  };

  const toggleTool = (key: string) => {
    setExpandedTools((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleApproveClick = (msg: AssistantMessage, action: AssistantProposedAction) => {
    const typedReason = actionReasons[msg.id] ?? '';
    const check = canApproveProposedAction(action, typedReason);
    if (!check.allowed) {
      setActionErrors((prev) => ({ ...prev, [msg.id]: check.error ?? 'Reason required.' }));
      return;
    }
    setActionErrors((prev) => ({ ...prev, [msg.id]: '' }));
    onApproveAction(msg.id, action, typedReason.trim());
  };

  return (
    <div className="surface-card p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-line)] pb-3">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-[var(--color-primary)]" />
          <h3 className="text-sm font-semibold text-[var(--text-ink)]">Ask Munsif</h3>
        </div>
        <span className="font-mono text-[11px] text-[var(--text-muted)]">
          {remaining} of {MAX_QUESTIONS_PER_CASE} questions left
        </span>
      </div>

      {/* Suggested question chips */}
      <div className="flex flex-wrap gap-1.5">
        {suggestions.map((q) => (
          <button
            key={q}
            type="button"
            disabled={chat.loading || remaining <= 0}
            onClick={() => onAsk(q)}
            className="rounded-full border border-[var(--border-line)] bg-[var(--bg-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-ink)] hover:border-[var(--color-primary)]/50 hover:bg-[var(--color-primary-soft)] disabled:opacity-50 text-left"
          >
            {q}
          </button>
        ))}
      </div>

      {/* Conversation thread */}
      {chat.messages.length > 0 && (
        <div className="space-y-3 max-h-[520px] overflow-y-auto pr-1">
          {chat.messages.map((msg) => {
            if (msg.role === 'user') {
              return (
                <div key={msg.id} className="flex justify-end">
                  <div className="max-w-[85%] rounded-xl rounded-br-sm bg-[var(--color-primary)] px-3.5 py-2 text-xs text-white">
                    {msg.text}
                  </div>
                </div>
              );
            }

            return (
              <div
                key={msg.id}
                className="rounded-xl rounded-bl-sm border border-[var(--border-line)] bg-[var(--bg-subtle)] p-3.5 space-y-2.5 text-xs"
              >
                {msg.error ? (
                  <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-2.5 text-red-700 dark:text-red-300">
                    <div className="flex items-center gap-1.5 font-semibold">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      Assistant error (case unchanged)
                    </div>
                    <p className="mt-1 font-mono text-[11px]">{msg.error}</p>
                  </div>
                ) : (
                  <>
                    {msg.planCorrectionNotice && (
                      <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-800 dark:text-amber-300">
                        {msg.planCorrectionNotice}
                      </div>
                    )}

                    {/* Inline timeline nodes for tool calls */}
                    {msg.toolCalls && msg.toolCalls.length > 0 && (
                      <div className="relative pl-4 space-y-1.5 before:absolute before:left-[6px] before:top-2 before:bottom-2 before:w-[2px] before:bg-[var(--border-line)]">
                        {msg.toolCalls.map((tc, idx) => {
                          const key = `${msg.id}-tc-${idx}`;
                          const isOpen = Boolean(expandedTools[key]);
                          const isWhatIf = tc.tool === 'what_if';
                          const isGeminiTool = tc.tool === 'draft_reply';
                          return (
                            <div key={key} className="relative">
                              <span
                                className="absolute -left-4 top-2.5 h-2.5 w-2.5 rounded-full border-2 border-[var(--color-primary)] bg-[var(--bg-surface)]"
                                aria-hidden="true"
                              />
                              <div className="rounded-lg border border-[var(--border-line)] bg-[var(--bg-surface)] px-2.5 py-2">
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                                    {isGeminiTool ? (
                                      <Sparkles className="h-3 w-3 text-[var(--color-primary)] shrink-0" />
                                    ) : (
                                      <Cog className="h-3 w-3 text-[var(--color-primary)] shrink-0" />
                                    )}
                                    <span className="font-mono text-[11px] font-semibold text-[var(--text-ink)]">
                                      {tc.tool}
                                    </span>
                                    {isWhatIf && (
                                      <span className="rounded-full bg-[var(--color-accent-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--color-accent)]">
                                        What-if, not the real case
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-2 shrink-0">
                                    <span className="font-mono text-[10px] text-[var(--text-muted)]">
                                      {tc.durationMs}ms
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => toggleTool(key)}
                                      className="inline-flex items-center gap-0.5 text-[11px] text-[var(--color-primary)] hover:underline"
                                    >
                                      {isOpen ? (
                                        <>
                                          <ChevronDown className="h-3 w-3" />
                                          Hide
                                        </>
                                      ) : (
                                        <>
                                          <ChevronRight className="h-3 w-3" />
                                          Output
                                        </>
                                      )}
                                    </button>
                                  </div>
                                </div>
                                <p className="mt-1 text-[11px] text-[var(--text-muted)]">{tc.why}</p>
                                {tc.error && (
                                  <p className="mt-1 font-mono text-[11px] text-red-600 dark:text-red-400">
                                    Error: {tc.error}
                                  </p>
                                )}
                                {isOpen && (
                                  <div className="mt-2 space-y-1.5 border-t border-[var(--border-line)] pt-2">
                                    <div className="font-mono text-[10px] text-[var(--text-muted)]">
                                      Input: {JSON.stringify(tc.args)}
                                    </div>
                                    <pre className="max-h-48 overflow-auto rounded-lg bg-[var(--bg-subtle)] p-2 font-mono text-[10px] text-[var(--text-ink)]">
                                      {JSON.stringify(tc.output, null, 2)}
                                    </pre>
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Answer text */}
                    <p className="leading-relaxed text-[var(--text-ink)] whitespace-pre-wrap">{msg.text}</p>

                    {/* Quoted terms with verification */}
                    {msg.quotedTerms && msg.quotedTerms.length > 0 && (
                      <div className="space-y-1.5">
                        {msg.quotedTerms.map((qt, idx) =>
                          qt.verified ? (
                            <div
                              key={idx}
                              className="rounded-lg border-l-4 border-[var(--color-primary)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[11px]"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono font-semibold text-[var(--color-primary)]">
                                  {qt.term_id}
                                </span>
                                <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                                  Verified word for word
                                </span>
                              </div>
                              <p className="mt-0.5 text-[var(--text-ink)]">&ldquo;{qt.text}&rdquo;</p>
                            </div>
                          ) : (
                            <div
                              key={idx}
                              className="rounded-lg border border-red-500/40 bg-red-500/10 px-2.5 py-1.5 text-[11px] text-red-700 dark:text-red-300"
                            >
                              <div className="flex items-center gap-1 font-semibold">
                                <AlertTriangle className="h-3 w-3" />
                                Quote not verified ({qt.term_id})
                              </div>
                              <p className="mt-0.5 italic">&ldquo;{qt.text}&rdquo;</p>
                            </div>
                          )
                        )}
                      </div>
                    )}

                    {/* Evidence refs */}
                    {msg.evidenceRefs && msg.evidenceRefs.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1 text-[10px] text-[var(--text-muted)]">
                        <span>Evidence:</span>
                        {msg.evidenceRefs.map((ref) => (
                          <span
                            key={ref}
                            className="rounded border border-[var(--border-line)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono"
                          >
                            {ref}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Proposed action card */}
                    {msg.proposedAction && (
                      <div className="rounded-xl border border-[var(--color-accent)]/60 bg-[var(--color-accent-soft)] p-3 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1 font-semibold text-[var(--text-ink)]">
                            <Sparkles className="h-3.5 w-3.5 text-[var(--color-accent)]" />
                            Proposed action: {msg.proposedAction.type.replace(/_/g, ' ')}
                          </span>
                          {msg.proposedAction.status && msg.proposedAction.status !== 'pending' && (
                            <span
                              className={`font-mono text-[10px] font-semibold uppercase ${
                                msg.proposedAction.status === 'approved'
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-[var(--text-muted)]'
                              }`}
                            >
                              {msg.proposedAction.status}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-[var(--text-ink)]">{msg.proposedAction.reason}</p>
                        <pre className="overflow-auto rounded-lg bg-[var(--bg-surface)] p-2 font-mono text-[10px] text-[var(--text-muted)]">
                          {JSON.stringify(msg.proposedAction.details, null, 2)}
                        </pre>

                        {(!msg.proposedAction.status || msg.proposedAction.status === 'pending') && (
                          <div className="space-y-2 pt-1">
                            {msg.proposedAction.type === 'change_decision' && (
                              <div>
                                <label className="block text-[11px] font-medium text-[var(--color-accent)]">
                                  Typed reason (required to approve decision change)
                                </label>
                                <input
                                  type="text"
                                  value={actionReasons[msg.id] ?? ''}
                                  onChange={(e) =>
                                    setActionReasons((prev) => ({
                                      ...prev,
                                      [msg.id]: e.target.value,
                                    }))
                                  }
                                  placeholder="Enter your reason for changing the decision…"
                                  className="mt-1 w-full rounded-lg border border-[var(--border-line)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-ink)]"
                                />
                              </div>
                            )}

                            {actionErrors[msg.id] && (
                              <p className="text-[11px] font-medium text-red-600 dark:text-red-400">
                                {actionErrors[msg.id]}
                              </p>
                            )}

                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleApproveClick(msg, msg.proposedAction!)}
                                className="inline-flex items-center gap-1 rounded-lg bg-[var(--color-primary)] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[var(--color-primary-hover)]"
                              >
                                <Check className="h-3 w-3" />
                                Approve
                              </button>
                              <button
                                type="button"
                                onClick={() => onDismissAction(msg.id, msg.proposedAction!)}
                                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-line)] bg-[var(--bg-surface)] px-3 py-1.5 text-[11px] font-medium text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
                              >
                                <X className="h-3 w-3" />
                                Dismiss
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>
            );
          })}

          {chat.loading && (
            <div className="rounded-xl border border-[var(--border-line)] bg-[var(--bg-subtle)] p-3 text-xs text-[var(--text-muted)] animate-pulse">
              Planning and running assistant tools…
            </div>
          )}
        </div>
      )}

      {/* Question input */}
      <form onSubmit={handleSubmit} className="flex items-center gap-2">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          disabled={chat.loading || remaining <= 0}
          placeholder={
            remaining <= 0
              ? 'Question limit reached for this case (10 of 10 used).'
              : 'Ask about terms, amount, what-if scenarios, or redrafts…'
          }
          aria-label="Ask Munsif a question"
          className="flex-1 rounded-lg border border-[var(--border-line)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-ink)] placeholder:text-[var(--text-muted)] focus:border-[var(--color-primary)] focus:outline-none disabled:bg-[var(--bg-subtle)]"
        />
        <button
          type="submit"
          disabled={!input.trim() || chat.loading || remaining <= 0}
          aria-label="Send question"
          className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-primary)] px-3 py-2 text-xs font-semibold text-white hover:bg-[var(--color-primary-hover)] disabled:opacity-50"
        >
          <Send className="h-3.5 w-3.5" />
          Ask
        </button>
      </form>
    </div>
  );
};
