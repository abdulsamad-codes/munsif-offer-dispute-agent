import React, { useEffect, useRef } from 'react';
import { RefreshCw } from 'lucide-react';
import { RULES } from '../agent/rules';
import { GirihPatternOverlay } from './MunsifMark';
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
      <div className="border-b border-[var(--border-line)] pb-4">
        <h1 className="text-2xl font-bold tracking-tight text-[var(--text-ink)]">
          Repeated problem insights
        </h1>
        <p className="mt-1 text-sm text-[var(--text-muted)]">
          Groups past cases and active disputes by merchant and issue type. Any pattern with{' '}
          <span className="font-mono font-semibold tabular-nums">
            {RULES.repeated_problem_threshold}+
          </span>{' '}
          cases is flagged with a prevention idea drafted by Gemini.
        </p>
      </div>

      {groups.length === 0 ? (
        <div className="surface-card relative overflow-hidden p-10 text-center text-sm text-[var(--text-muted)]">
          <GirihPatternOverlay id="girih-empty-insights" />
          <p className="relative">
            No repeated problem groups have reached the threshold of {RULES.repeated_problem_threshold} cases yet.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {groups.map((g) => (
            <div key={g.key} className="surface-card p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
                    <span className="font-mono font-semibold text-[var(--text-ink)]">{g.merchantId}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{g.issueType}</span>
                    <span aria-hidden="true">·</span>
                    <span className="rounded-full bg-[var(--color-accent-soft)] px-2 py-0.5 font-semibold text-[var(--color-accent)] tabular-nums">
                      {g.cases.length} cases
                    </span>
                  </div>
                  <h2 className="mt-1 text-lg font-semibold text-[var(--text-ink)]">{g.merchantName}</h2>
                </div>

                <button
                  type="button"
                  onClick={() => onGenerateIdea(g.key)}
                  disabled={g.loadingIdea}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-line)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-ink)] hover:bg-[var(--bg-subtle)] disabled:opacity-50 whitespace-nowrap"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${g.loadingIdea ? 'animate-spin' : ''}`} />
                  {g.preventionIdea ? 'Refresh idea' : 'Generate idea'}
                </button>
              </div>

              <div className="rounded-lg border border-[var(--color-primary)]/30 bg-[var(--color-primary-soft)] px-3.5 py-2.5 text-xs text-[var(--color-primary)]">
                <span className="font-semibold">Prevention idea: </span>
                {g.loadingIdea ? (
                  <span>Drafting prevention idea…</span>
                ) : g.ideaError ? (
                  <span className="text-red-600 dark:text-red-400">{g.ideaError}</span>
                ) : g.preventionIdea ? (
                  <span className="text-[var(--text-ink)]">{g.preventionIdea}</span>
                ) : (
                  <span className="text-[var(--text-muted)]">Click &ldquo;Generate idea&rdquo; to draft a suggestion.</span>
                )}
              </div>

              <div className="overflow-x-auto rounded-lg border border-[var(--border-line)]">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[var(--border-line)] bg-[var(--bg-subtle)] text-[11px] font-semibold text-[var(--text-muted)]">
                    <tr>
                      <th className="px-3 py-2">Case</th>
                      <th className="px-3 py-2">Source</th>
                      <th className="px-3 py-2">Date</th>
                      <th className="px-3 py-2">Summary</th>
                      <th className="px-3 py-2">Outcome</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-line)]">
                    {g.cases.map((c) => (
                      <tr key={c.id}>
                        <td className="px-3 py-2 font-mono font-semibold text-[var(--text-ink)] whitespace-nowrap">
                          {c.id}
                        </td>
                        <td className="px-3 py-2 text-[var(--text-muted)] whitespace-nowrap">
                          {c.source === 'past_case' ? 'Past case' : 'Current dispute'}
                        </td>
                        <td className="px-3 py-2 font-mono text-[var(--text-muted)] tabular-nums whitespace-nowrap">
                          {c.date}
                        </td>
                        <td className="px-3 py-2 text-[var(--text-ink)]">{c.summary}</td>
                        <td className="px-3 py-2 font-mono capitalize text-[var(--text-ink)] whitespace-nowrap">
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
