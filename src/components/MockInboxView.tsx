import React, { useState } from 'react';
import { Mail } from 'lucide-react';
import type { InboxMessage } from '../types';

interface MockInboxViewProps {
  messages: InboxMessage[];
}

export const MockInboxView: React.FC<MockInboxViewProps> = ({ messages }) => {
  const [tab, setTab] = useState<'customer' | 'merchant'>('customer');

  const filtered = messages.filter((m) => m.recipient === tab);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 border-b border-[#DFE3E0] pb-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#171C1A]">Mock inbox</h1>
          <p className="mt-1 text-sm text-[#5B6662]">
            Approved decisions are delivered only to this in-app sandbox inbox. Nothing is sent to real customers or merchants.
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-[#DFE3E0] bg-[#F0F2F0] p-1">
          <button
            type="button"
            onClick={() => setTab('customer')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'customer'
                ? 'bg-white text-[#171C1A] shadow-xs'
                : 'text-[#5B6662] hover:text-[#171C1A]'
            }`}
          >
            Customer ({messages.filter((m) => m.recipient === 'customer').length})
          </button>
          <button
            type="button"
            onClick={() => setTab('merchant')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'merchant'
                ? 'bg-white text-[#171C1A] shadow-xs'
                : 'text-[#5B6662] hover:text-[#171C1A]'
            }`}
          >
            Merchant ({messages.filter((m) => m.recipient === 'merchant').length})
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-lg border border-[#DFE3E0] bg-white p-10 text-center">
          <Mail className="mx-auto h-6 w-6 text-[#8A9490]" />
          <p className="mt-2 text-sm font-medium text-[#171C1A]">No {tab} messages yet</p>
          <p className="mt-1 text-xs text-[#5B6662]">
            Approve or change a decision on any dispute in the queue to deliver the drafted {tab} message here.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((msg) => (
            <div key={msg.id} className="rounded-lg border border-[#DFE3E0] bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#5B6662]">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-semibold text-[#171C1A]">{msg.caseId}</span>
                  <span aria-hidden="true">·</span>
                  <span>Stage {msg.stage}</span>
                  <span aria-hidden="true">·</span>
                  <span>{msg.recipientName}</span>
                  <span aria-hidden="true">·</span>
                  <span>{msg.language}</span>
                </div>
                <span className="font-mono text-[11px] tabular-nums">
                  {new Date(msg.sentAt).toLocaleString()}
                </span>
              </div>
              <h3 className="mt-2 text-sm font-semibold text-[#171C1A]">{msg.subject}</h3>
              <p className="mt-0.5 text-[11px] text-[#0F5C56] font-medium">{msg.decisionSummary}</p>
              <p
                dir={msg.language === 'Urdu' ? 'rtl' : 'ltr'}
                className={`mt-3 rounded border border-[#DFE3E0] bg-[#F8F9F8] p-3.5 text-sm leading-relaxed text-[#171C1A] whitespace-pre-wrap ${
                  msg.language === 'Urdu' ? 'font-urdu text-right' : ''
                }`}
              >
                {msg.body}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
