import React, { useState } from 'react';
import { Check, CheckCircle2, Copy, Download, Play, RefreshCw, XCircle } from 'lucide-react';
import { GirihPatternOverlay } from './MunsifMark';
import type { TestCaseResult, TestCheckItem } from '../types';

interface TestRunnerViewProps {
  results: TestCaseResult[];
  assistantGuardChecks: TestCheckItem[];
  running: boolean;
  currentTestLabel: string;
  onRunAll: () => void;
  onExportSavedRuns?: () => void;
}

export const TestRunnerView: React.FC<TestRunnerViewProps> = ({
  results,
  assistantGuardChecks,
  running,
  currentTestLabel,
  onRunAll,
  onExportSavedRuns,
}) => {
  const [copied, setCopied] = useState(false);

  const totalChecks = results.reduce((sum, r) => sum + r.checks.length, 0);
  const passedChecks = results.reduce(
    (sum, r) => sum + r.checks.filter((c) => c.passed).length,
    0
  );
  const canExportSavedRuns =
    Boolean(onExportSavedRuns) &&
    results.length === 5 &&
    results.every((r) => r.passedAll && Boolean(r.runResult));

  const buildMarkdownTable = (): string => {
    const lines = [
      '| Case | Stage | Check | Expected | Actual | Result |',
      '| :--- | :---: | :--- | :--- | :--- | :---: |',
    ];
    for (const r of results) {
      for (const c of r.checks) {
        const cleanExp = c.expected.replace(/\|/g, '/');
        const cleanAct = c.actual.replace(/\|/g, '/');
        lines.push(
          `| ${r.disputeId} | Stage ${r.stage} | ${c.name} | ${cleanExp} | ${cleanAct} | ${c.passed ? 'Pass' : 'Fail'} |`
        );
      }
    }
    lines.push('');
    lines.push(`**Summary:** ${passedChecks}/${totalChecks} checks passed across ${results.length} test runs.`);

    if (assistantGuardChecks.length > 0) {
      lines.push('');
      lines.push('### Assistant and guard checks');
      lines.push('');
      lines.push('| Check | Expected | Actual | Result |');
      lines.push('| :--- | :--- | :--- | :---: |');
      for (const c of assistantGuardChecks) {
        const cleanExp = c.expected.replace(/\|/g, '/');
        const cleanAct = c.actual.replace(/\|/g, '/');
        lines.push(`| ${c.name} | ${cleanExp} | ${cleanAct} | ${c.passed ? 'Pass' : 'Fail'} |`);
      }
      const agPassed = assistantGuardChecks.filter((c) => c.passed).length;
      lines.push('');
      lines.push(`**Assistant & guard summary:** ${agPassed}/${assistantGuardChecks.length} checks passed.`);
    }

    return lines.join('\n');
  };

  const handleCopyMarkdown = async () => {
    const md = buildMarkdownTable();
    try {
      await navigator.clipboard.writeText(md);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      const el = document.createElement('textarea');
      el.value = md;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 border-b border-[var(--border-line)] pb-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-ink)]">Test runner</h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Runs D-01 Stage 1, D-01 Stage 2, D-02, D-03, and D-04 without approving anything and compares every check against <span className="font-mono">disputes.json</span>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canExportSavedRuns && (
            <button
              type="button"
              onClick={onExportSavedRuns}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-line)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--text-ink)] hover:bg-[var(--bg-subtle)] whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              Export saved runs
            </button>
          )}
          {results.length > 0 && (
            <button
              type="button"
              onClick={handleCopyMarkdown}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-line)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--text-ink)] hover:bg-[var(--bg-subtle)] whitespace-nowrap"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied Markdown' : 'Copy as Markdown'}
            </button>
          )}
          <button
            type="button"
            onClick={onRunAll}
            disabled={running}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-primary)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--color-primary-hover)] disabled:opacity-60 whitespace-nowrap"
          >
            {running ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
            {running ? 'Running suite…' : 'Run all tests'}
          </button>
        </div>
      </div>

      {running && (
        <div className="rounded-xl border border-[var(--color-primary)]/30 bg-[var(--color-primary-soft)] px-4 py-3 text-xs text-[var(--color-primary)]">
          Running: <span className="font-semibold">{currentTestLabel}</span>
        </div>
      )}

      {results.length > 0 && (
        <div className="surface-card flex flex-wrap items-center justify-between gap-4 px-4 py-3 text-xs tabular-nums">
          <div className="flex items-center gap-4">
            <span className="font-semibold text-[var(--text-ink)]">
              {passedChecks} of {totalChecks} passed
            </span>
            <span className="text-[var(--text-muted)]">
              Runs completed: <span className="font-mono font-semibold text-[var(--text-ink)]">{results.length}/5</span>
            </span>
          </div>
          <span
            className={`rounded-full px-2.5 py-0.5 font-mono text-[11px] font-semibold ${
              passedChecks === totalChecks
                ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300'
                : 'bg-red-500/15 text-red-800 dark:text-red-300'
            }`}
          >
            {passedChecks === totalChecks ? 'All checks passing' : 'Some checks failed'}
          </span>
        </div>
      )}

      {results.length === 0 && !running ? (
        <div className="surface-card relative overflow-hidden p-10 text-center">
          <GirihPatternOverlay id="girih-empty-tests" />
          <div className="relative">
            <p className="text-sm font-semibold text-[var(--text-ink)]">No test results yet</p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Click &ldquo;Run all tests&rdquo; to evaluate all 5 benchmark runs live against Gemini and Munsif&apos;s TypeScript rules.
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {results.map((r) => (
            <div key={r.key} className="surface-card overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-line)] bg-[var(--bg-subtle)] px-4 py-2.5">
                <div className="flex items-center gap-2 text-xs">
                  {r.passedAll ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <XCircle className="h-4 w-4 text-red-600 dark:text-red-400" />
                  )}
                  <span className="font-semibold text-[var(--text-ink)]">{r.label}</span>
                  <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
                  <span className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                    {(r.durationMs / 1000).toFixed(1)}s
                  </span>
                </div>
                <span
                  className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold ${
                    r.passedAll
                      ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300'
                      : 'bg-red-500/15 text-red-800 dark:text-red-300'
                  }`}
                >
                  {r.checks.filter((c) => c.passed).length}/{r.checks.length} passed
                </span>
              </div>

              {r.error && (
                <div className="border-b border-red-500/30 bg-red-500/10 px-4 py-2 font-mono text-[11px] text-red-800 dark:text-red-300">
                  {r.error}
                </div>
              )}

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[var(--border-line)] text-[11px] font-semibold text-[var(--text-muted)]">
                    <tr>
                      <th className="px-4 py-2">Check</th>
                      <th className="px-4 py-2">Expected</th>
                      <th className="px-4 py-2">Actual</th>
                      <th className="px-4 py-2 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-line)]">
                    {r.checks.map((c, idx) => (
                      <tr key={idx} className={!c.passed ? 'bg-red-500/5' : ''}>
                        <td className="px-4 py-2 font-medium text-[var(--text-ink)] whitespace-nowrap">
                          {c.name}
                        </td>
                        <td className="px-4 py-2 font-mono text-[var(--text-muted)]">{c.expected}</td>
                        <td className="px-4 py-2 font-mono text-[var(--text-ink)]">{c.actual}</td>
                        <td className="px-4 py-2 text-right whitespace-nowrap">
                          <span
                            className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold ${
                              c.passed
                                ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300'
                                : 'bg-red-500/15 text-red-800 dark:text-red-300'
                            }`}
                          >
                            {c.passed ? 'Pass' : 'Fail'}
                          </span>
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

      {assistantGuardChecks.length > 0 && (
        <div className="surface-card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-line)] bg-[var(--bg-subtle)] px-4 py-2.5">
            <div className="flex items-center gap-2 text-xs">
              {assistantGuardChecks.every((c) => c.passed) ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <XCircle className="h-4 w-4 text-red-600 dark:text-red-400" />
              )}
              <span className="font-semibold text-[var(--text-ink)]">Assistant and guard checks</span>
              <span className="text-[11px] text-[var(--text-muted)]">(code only, no Gemini)</span>
            </div>
            <span
              className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold ${
                assistantGuardChecks.every((c) => c.passed)
                  ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300'
                  : 'bg-red-500/15 text-red-800 dark:text-red-300'
              }`}
            >
              {assistantGuardChecks.filter((c) => c.passed).length}/{assistantGuardChecks.length} passed
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border-line)] text-[11px] font-semibold text-[var(--text-muted)]">
                <tr>
                  <th className="px-4 py-2">Check</th>
                  <th className="px-4 py-2">Expected</th>
                  <th className="px-4 py-2">Actual</th>
                  <th className="px-4 py-2 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-line)]">
                {assistantGuardChecks.map((c, idx) => (
                  <tr key={idx} className={!c.passed ? 'bg-red-500/5' : ''}>
                    <td className="px-4 py-2 font-medium text-[var(--text-ink)] whitespace-nowrap">
                      {c.name}
                    </td>
                    <td className="px-4 py-2 font-mono text-[var(--text-muted)]">{c.expected}</td>
                    <td className="px-4 py-2 font-mono text-[var(--text-ink)]">{c.actual}</td>
                    <td className="px-4 py-2 text-right whitespace-nowrap">
                      <span
                        className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold ${
                          c.passed
                            ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300'
                            : 'bg-red-500/15 text-red-800 dark:text-red-300'
                        }`}
                      >
                        {c.passed ? 'Pass' : 'Fail'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
