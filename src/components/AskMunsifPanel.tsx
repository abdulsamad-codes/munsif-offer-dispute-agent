import React, { useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronRight,
  MessageSquare,
  Send,
  Sparkles,
  Wrench,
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
    <div className="rounded-lg border border-[#DFE3E0] bg-white p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DFE3E0] pb-3">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-[#0F5C56]" />
          <h3 className="text-sm font-semibold text-[#171C1A]">Ask Munsif</h3>
        </div>
        <span className="font-mono text-[11px] text-[#5B6662]">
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
            className="rounded-full border border-[#DFE3E0] bg-[#F8F9F8] px-2.5 py-1 text-[11px] font-medium text-[#171C1A] hover:border-[#0F5C56]/50 hover:bg-[#EAF3F2] disabled:opacity-50 text-left"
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
                  <div className="max-w-[85%] rounded-lg bg-[#0F5C56] px-3 py-2 text-xs text-white">
                    {msg.text}
                  </div>
                </div>
              );
            }

            return (
              <div
                key={msg.id}
                className="rounded-lg border border-[#DFE3E0] bg-[#F8F9F8] p-3 space-y-2.5 text-xs"
              >
                {msg.error ? (
                  <div className="rounded border border-[#DC2626]/30 bg-[#FEF2F2] p-2.5 text-[#991B1B]">
                    <div className="flex items-center gap-1.5 font-semibold">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      Assistant error (case unchanged)
                    </div>
                    <p className="mt-1 font-mono text-[11px]">{msg.error}</p>
                  </div>
                ) : (
                  <>
                    {msg.planCorrectionNotice && (
                      <div className="rounded border border-[#F59E0B]/40 bg-[#FFFBEB] px-2.5 py-1.5 text-[11px] text-[#92400E]">
                        {msg.planCorrectionNotice}
                      </div>
                    )}

                    {/* Tool call cards */}
                    {msg.toolCalls && msg.toolCalls.length > 0 && (
                      <div className="space-y-1.5">
                        {msg.toolCalls.map((tc, idx) => {
                          const key = `${msg.id}-tc-${idx}`;
                          const isOpen = Boolean(expandedTools[key]);
                          const isWhatIf = tc.tool === 'what_if';
                          return (
                            <div
                              key={key}
                              className="rounded border border-[#DFE3E0] bg-white px-2.5 py-2"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <Wrench className="h-3 w-3 text-[#0F5C56] shrink-0" />
                                  <span className="font-mono text-[11px] font-semibold text-[#171C1A]">
                                    {tc.tool}
                                  </span>
                                  {isWhatIf && (
                                    <span className="rounded bg-[#FFFBEB] px-1.5 py-0.5 text-[10px] font-medium text-[#92400E]">
                                      What-if, not the real case
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  <span className="font-mono text-[10px] text-[#5B6662]">
                                    {tc.durationMs}ms
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => toggleTool(key)}
                                    className="inline-flex items-center gap-0.5 text-[11px] text-[#0F5C56] hover:underline"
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
                              <p className="mt-1 text-[11px] text-[#5B6662]">{tc.why}</p>
                              {tc.error && (
                                <p className="mt-1 font-mono text-[11px] text-[#991B1B]">
                                  Error: {tc.error}
                                </p>
                              )}
                              {isOpen && (
                                <div className="mt-2 space-y-1.5 border-t border-[#DFE3E0] pt-2">
                                  <div className="font-mono text-[10px] text-[#5B6662]">
                                    Input: {JSON.stringify(tc.args)}
                                  </div>
                                  <pre className="max-h-48 overflow-auto rounded bg-[#F3F5F4] p-2 font-mono text-[10px] text-[#171C1A]">
                                    {JSON.stringify(tc.output, null, 2)}
                                  </pre>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Answer text */}
                    <p className="leading-relaxed text-[#171C1A] whitespace-pre-wrap">{msg.text}</p>

                    {/* Quoted terms with verification */}
                    {msg.quotedTerms && msg.quotedTerms.length > 0 && (
                      <div className="space-y-1.5">
                        {msg.quotedTerms.map((qt, idx) =>
                          qt.verified ? (
                            <div
                              key={idx}
                              className="rounded border-l-2 border-[#0F5C56] bg-white px-2.5 py-1.5 text-[11px]"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono font-semibold text-[#0F5C56]">
                                  {qt.term_id}
                                </span>
                                <span className="text-[10px] font-medium text-[#166534]">
                                  Verified word for word
                                </span>
                              </div>
                              <p className="mt-0.5 text-[#171C1A]">&ldquo;{qt.text}&rdquo;</p>
                            </div>
                          ) : (
                            <div
                              key={idx}
                              className="rounded border border-[#DC2626]/30 bg-[#FEF2F2] px-2.5 py-1.5 text-[11px] text-[#991B1B]"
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
                      <div className="flex flex-wrap items-center gap-1 text-[10px] text-[#5B6662]">
                        <span>Evidence:</span>
                        {msg.evidenceRefs.map((ref) => (
                          <span
                            key={ref}
                            className="rounded bg-white border border-[#DFE3E0] px-1.5 py-0.5 font-mono"
                          >
                            {ref}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Proposed action card */}
                    {msg.proposedAction && (
                      <div className="rounded-lg border border-[#C8892B]/50 bg-[#FFFBEB] p-3 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1 font-semibold text-[#92400E]">
                            <Sparkles className="h-3.5 w-3.5" />
                            Proposed action: {msg.proposedAction.type.replace(/_/g, ' ')}
                          </span>
                          {msg.proposedAction.status && msg.proposedAction.status !== 'pending' && (
                            <span
                              className={`font-mono text-[10px] font-semibold uppercase ${
                                msg.proposedAction.status === 'approved'
                                  ? 'text-[#166534]'
                                  : 'text-[#5B6662]'
                              }`}
                            >
                              {msg.proposedAction.status}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-[#171C1A]">{msg.proposedAction.reason}</p>
                        <pre className="overflow-auto rounded bg-white/80 p-2 font-mono text-[10px] text-[#5B6662]">
                          {JSON.stringify(msg.proposedAction.details, null, 2)}
                        </pre>

                        {(!msg.proposedAction.status || msg.proposedAction.status === 'pending') && (
                          <div className="space-y-2 pt-1">
                            {msg.proposedAction.type === 'change_decision' && (
                              <div>
                                <label className="block text-[11px] font-medium text-[#92400E]">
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
                                  className="mt-1 w-full rounded border border-[#DFE3E0] bg-white px-2.5 py-1.5 text-xs text-[#171C1A]"
                                />
                              </div>
                            )}

                            {actionErrors[msg.id] && (
                              <p className="text-[11px] font-medium text-[#B91C1C]">
                                {actionErrors[msg.id]}
                              </p>
                            )}

                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleApproveClick(msg, msg.proposedAction!)}
                                className="inline-flex items-center gap-1 rounded bg-[#0F5C56] px-3 py-1.5 text-[11px] font-medium text-white hover:bg-[#0B4A45]"
                              >
                                <Check className="h-3 w-3" />
                                Approve
                              </button>
                              <button
                                type="button"
                                onClick={() => onDismissAction(msg.id, msg.proposedAction!)}
                                className="inline-flex items-center gap-1 rounded border border-[#DFE3E0] bg-white px-3 py-1.5 text-[11px] font-medium text-[#5B6662] hover:bg-[#F3F5F4]"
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
            <div className="rounded-lg border border-[#DFE3E0] bg-[#F8F9F8] p-3 text-xs text-[#5B6662]">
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
          className="flex-1 rounded border border-[#DFE3E0] bg-white px-3 py-2 text-xs text-[#171C1A] placeholder:text-[#5B6662] focus:border-[#0F5C56] focus:outline-none disabled:bg-[#F3F5F4]"
        />
        <button
          type="submit"
          disabled={!input.trim() || chat.loading || remaining <= 0}
          aria-label="Send question"
          className="inline-flex items-center gap-1.5 rounded bg-[#0F5C56] px-3 py-2 text-xs font-medium text-white hover:bg-[#0B4A45] disabled:opacity-50"
        >
          <Send className="h-3.5 w-3.5" />
          Ask
        </button>
      </form>
    </div>
  );
};
