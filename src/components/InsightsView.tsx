import React, { useEffect, useRef } from 'react';
import { RefreshCw } from 'lucide-react';
import { RULES } from '../agent/rules';
import type { RepeatedProblemGroup } from '../types';

interface InsightsViewProps {
  groups: RepeatedProblemGroup[];
  onGenerateIdea: (key: string) => void;
}

export const InsightsView: React.FC<InsightsViewProps> = ({ groups, onGenerateIdea }) => {
  const autoRequested = useRef<Set<string>>(new Set());

  useEffect(() => {
    for (const g of groups) {
      if (!g.preventionIdea && !g.loadingIdea && !g.ideaError && !autoRequested.current.has(g.key)) {
        autoRequested.current.add(g.key);
        onGenerateIdea(g.key);
      }
    }
  }, [groups, onGenerateIdea]);

  return (
    <div className="space-y-5">
      <div className="border-b border-[#DFE3E0] pb-4">
        <h1 className="text-2xl font-bold tracking-tight text-[#171C1A]">
          Repeated problem insights
        </h1>
        <p className="mt-1 text-sm text-[#5B6662]">
          Groups past cases and active disputes by merchant and issue type. Any pattern with{' '}
          <span className="font-mono font-semibold tabular-nums">
            {RULES.repeated_problem_threshold}+
          </span>{' '}
          cases is flagged with a prevention idea drafted by Gemini.
        </p>
      </div>

      {groups.length === 0 ? (
        <div className="rounded-lg border border-[#DFE3E0] bg-white p-10 text-center text-sm text-[#5B6662]">
          No repeated problem groups have reached the threshold of {RULES.repeated_problem_threshold} cases yet.
        </div>
      ) : (
        <div className="space-y-4">
          {groups.map((g) => (
            <div key={g.key} className="rounded-lg border border-[#DFE3E0] bg-white p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-xs text-[#5B6662]">
                    <span className="font-mono font-semibold text-[#171C1A]">{g.merchantId}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{g.issueType}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-[#B45309] tabular-nums">
                      {g.cases.length} cases
                    </span>
                  </div>
                  <h2 className="mt-1 text-lg font-semibold text-[#171C1A]">{g.merchantName}</h2>
                </div>

                <button
                  type="button"
                  onClick={() => onGenerateIdea(g.key)}
                  disabled={g.loadingIdea}
                  className="inline-flex items-center gap-1.5 rounded border border-[#DFE3E0] bg-white px-3 py-1.5 text-xs font-medium text-[#171C1A] hover:bg-[#F3F5F4] disabled:opacity-50 whitespace-nowrap"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${g.loadingIdea ? 'animate-spin' : ''}`} />
                  {g.preventionIdea ? 'Refresh idea' : 'Generate idea'}
                </button>
              </div>

              <div className="rounded border border-[#0F5C56]/25 bg-[#EAF3F2] px-3.5 py-2.5 text-xs text-[#0F5C56]">
                <span className="font-semibold">Prevention idea: </span>
                {g.loadingIdea ? (
                  <span>Drafting prevention idea…</span>
                ) : g.ideaError ? (
                  <span className="text-[#B91C1C]">{g.ideaError}</span>
                ) : g.preventionIdea ? (
                  <span className="text-[#171C1A]">{g.preventionIdea}</span>
                ) : (
                  <span className="text-[#5B6662]">Click &ldquo;Generate idea&rdquo; to draft a suggestion.</span>
                )}
              </div>

              <div className="overflow-x-auto rounded border border-[#DFE3E0]">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#DFE3E0] bg-[#F6F7F6] text-[11px] font-semibold text-[#5B6662]">
                    <tr>
                      <th className="px-3 py-2">Case</th>
                      <th className="px-3 py-2">Source</th>
                      <th className="px-3 py-2">Date</th>
                      <th className="px-3 py-2">Summary</th>
                      <th className="px-3 py-2">Outcome</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DFE3E0]">
                    {g.cases.map((c) => (
                      <tr key={c.id}>
                        <td className="px-3 py-2 font-mono font-semibold text-[#171C1A] whitespace-nowrap">
                          {c.id}
                        </td>
                        <td className="px-3 py-2 text-[#5B6662] whitespace-nowrap">
                          {c.source === 'past_case' ? 'Past case' : 'Current dispute'}
                        </td>
                        <td className="px-3 py-2 font-mono text-[#5B6662] tabular-nums whitespace-nowrap">
                          {c.date}
                        </td>
                        <td className="px-3 py-2 text-[#171C1A]">{c.summary}</td>
                        <td className="px-3 py-2 font-mono capitalize text-[#33403C] whitespace-nowrap">
                          {c.outcome}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
