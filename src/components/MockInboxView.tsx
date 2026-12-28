import React from 'react';
import { Mail } from 'lucide-react';
import { GirihPatternOverlay } from './MunsifMark';
import type { InboxMessage } from '../types';

interface MockInboxViewProps {
  messages: InboxMessage[];
}

export const MockInboxView: React.FC<MockInboxViewProps> = ({ messages }) => {
  const customerMsgs = messages.filter((m) => m.recipient === 'customer');
  const merchantMsgs = messages.filter((m) => m.recipient === 'merchant');

  const renderThread = (title: string, list: InboxMessage[], emptyLabel: string) => (
    <div className="surface-card p-4 space-y-3">
      <div className="flex items-center justify-between border-b border-[var(--border-line)] pb-2.5">
        <h2 className="text-sm font-semibold text-[var(--text-ink)]">{title}</h2>
        <span className="rounded-full bg-[var(--bg-subtle)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--text-muted)]">
          {list.length}
        </span>
      </div>

      {list.length === 0 ? (
        <div className="relative overflow-hidden rounded-lg border border-[var(--border-line)] bg-[var(--bg-subtle)] p-8 text-center">
          <GirihPatternOverlay id={`girih-inbox-${title}`} />
          <div className="relative">
            <Mail className="mx-auto h-5 w-5 text-[var(--text-muted)]" />
            <p className="mt-2 text-xs font-medium text-[var(--text-ink)]">{emptyLabel}</p>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {list.map((msg) => {
            const isRtl = msg.language === 'Urdu' || msg.language === 'Pashto';
            return (
              <div
                key={msg.id}
                className="rounded-xl border border-[var(--border-line)] bg-[var(--bg-subtle)] p-3.5 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono font-bold text-[var(--text-ink)]">{msg.caseId}</span>
                    <span>·</span>
                    <span>Stage {msg.stage}</span>
                    <span>·</span>
                    <span>{msg.recipientName}</span>
                    <span className="rounded-full border border-[var(--border-line)] bg-[var(--bg-surface)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-ink)]">
                      {msg.language}
                    </span>
                  </div>
                  <span className="font-mono text-[10px] tabular-nums">
                    {new Date(msg.sentAt).toLocaleString()}
                  </span>
                </div>
                <h3 className="text-xs font-semibold text-[var(--text-ink)]">{msg.subject}</h3>
                <p className="text-[11px] font-medium text-[var(--color-primary)]">
                  {msg.decisionSummary}
                </p>
                <p
                  dir={isRtl ? 'rtl' : 'ltr'}
                  lang={msg.language === 'Urdu' ? 'ur' : msg.language === 'Pashto' ? 'ps' : undefined}
                  className={`rounded-lg border border-[var(--border-line)] bg-[var(--bg-surface)] p-3 text-xs leading-relaxed text-[var(--text-ink)] whitespace-pre-wrap ${
                    isRtl ? 'font-urdu text-right' : ''
                  }`}
                >
                  {msg.body}
                </p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-5">
      <div className="border-b border-[var(--border-line)] pb-4">
        <h1 className="text-2xl font-bold tracking-tight text-[var(--text-ink)]">Mock inbox</h1>
        <p className="mt-1 text-sm text-[var(--text-muted)]">
          Approved decisions are delivered only to this in-app sandbox inbox. Nothing is sent to real customers or merchants.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {renderThread('Customer thread', customerMsgs, 'No customer messages sent yet.')}
        {renderThread('Merchant thread', merchantMsgs, 'No merchant messages sent yet.')}
      </div>
    </div>
  );
};
