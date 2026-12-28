import React, { useState } from 'react';
import { Check, CheckCircle2, Copy, Download, Play, RefreshCw, XCircle } from 'lucide-react';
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
      // Fallback textarea copy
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
      <div className="flex flex-col gap-3 border-b border-[#DFE3E0] pb-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#171C1A]">Test runner</h1>
          <p className="mt-1 text-sm text-[#5B6662]">
            Runs D-01 Stage 1, D-01 Stage 2, D-02, D-03, and D-04 without approving anything and compares every check against <span className="font-mono">disputes.json</span>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canExportSavedRuns && (
            <button
              type="button"
              onClick={onExportSavedRuns}
              className="inline-flex items-center gap-1.5 rounded border border-[#DFE3E0] bg-white px-3 py-2 text-xs font-medium text-[#171C1A] hover:bg-[#F3F5F4] whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              Export saved runs
            </button>
          )}
          {results.length > 0 && (
            <button
              type="button"
              onClick={handleCopyMarkdown}
              className="inline-flex items-center gap-1.5 rounded border border-[#DFE3E0] bg-white px-3 py-2 text-xs font-medium text-[#171C1A] hover:bg-[#F3F5F4] whitespace-nowrap"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-[#166534]" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied Markdown' : 'Copy as Markdown'}
            </button>
          )}
          <button
            type="button"
            onClick={onRunAll}
            disabled={running}
            className="inline-flex items-center gap-1.5 rounded bg-[#0F5C56] px-4 py-2 text-xs font-medium text-white hover:bg-[#0B4A45] disabled:opacity-60 whitespace-nowrap"
          >
            {running ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
            {running ? 'Running suite…' : 'Run all tests'}
          </button>
        </div>
      </div>

      {running && (
        <div className="rounded-lg border border-[#0F5C56]/25 bg-[#EAF3F2] px-4 py-3 text-xs text-[#0F5C56]">
          Running: <span className="font-semibold">{currentTestLabel}</span>
        </div>
      )}

      {results.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs tabular-nums">
          <div>
            <span className="text-[#5B6662]">Tests run </span>
            <span className="font-mono font-semibold text-[#171C1A]">{results.length}/5</span>
          </div>
          <div>
            <span className="text-[#5B6662]">Checks passed </span>
            <span
              className={`font-mono font-semibold ${
                passedChecks === totalChecks ? 'text-[#166534]' : 'text-[#B91C1C]'
              }`}
            >
              {passedChecks}/{totalChecks}
            </span>
          </div>
        </div>
      )}

      {results.length === 0 && !running ? (
        <div className="rounded-lg border border-[#DFE3E0] bg-white p-10 text-center">
          <p className="text-sm font-medium text-[#171C1A]">No test results yet</p>
          <p className="mt-1 text-xs text-[#5B6662]">
            Click &ldquo;Run all tests&rdquo; to evaluate all 5 benchmark runs live against Gemini and Munsif&apos;s TypeScript rules.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {results.map((r) => (
            <div key={r.key} className="rounded-lg border border-[#DFE3E0] bg-white overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DFE3E0] bg-[#F8F9F8] px-4 py-2.5">
                <div className="flex items-center gap-2 text-xs">
                  {r.passedAll ? (
                    <CheckCircle2 className="h-4 w-4 text-[#166534]" />
                  ) : (
                    <XCircle className="h-4 w-4 text-[#B91C1C]" />
                  )}
                  <span className="font-semibold text-[#171C1A]">{r.label}</span>
                  <span aria-hidden="true" className="text-[#CBD2CE]">·</span>
                  <span className="font-mono text-[11px] text-[#5B6662] tabular-nums">
                    {(r.durationMs / 1000).toFixed(1)}s
                  </span>
                </div>
                <span
                  className={`font-mono text-[11px] font-semibold ${
                    r.passedAll ? 'text-[#166534]' : 'text-[#B91C1C]'
                  }`}
                >
                  {r.checks.filter((c) => c.passed).length}/{r.checks.length} passed
                </span>
              </div>

              {r.error && (
                <div className="border-b border-[#DC2626]/25 bg-[#FEF2F2] px-4 py-2 font-mono text-[11px] text-[#991B1B]">
                  {r.error}
                </div>
              )}

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#DFE3E0] text-[11px] font-semibold text-[#5B6662]">
                    <tr>
                      <th className="px-4 py-2">Check</th>
                      <th className="px-4 py-2">Expected</th>
                      <th className="px-4 py-2">Actual</th>
                      <th className="px-4 py-2 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DFE3E0]">
                    {r.checks.map((c, idx) => (
                      <tr key={idx} className={!c.passed ? 'bg-[#FEF2F2]/60' : ''}>
                        <td className="px-4 py-2 font-medium text-[#171C1A] whitespace-nowrap">
                          {c.name}
                        </td>
                        <td className="px-4 py-2 font-mono text-[#5B6662]">{c.expected}</td>
                        <td className="px-4 py-2 font-mono text-[#171C1A]">{c.actual}</td>
                        <td
                          className={`px-4 py-2 text-right font-mono font-semibold whitespace-nowrap ${
                            c.passed ? 'text-[#166534]' : 'text-[#B91C1C]'
                          }`}
                        >
                          {c.passed ? 'Pass' : 'Fail'}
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
        <div className="rounded-lg border border-[#DFE3E0] bg-white overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DFE3E0] bg-[#F8F9F8] px-4 py-2.5">
            <div className="flex items-center gap-2 text-xs">
              {assistantGuardChecks.every((c) => c.passed) ? (
                <CheckCircle2 className="h-4 w-4 text-[#166534]" />
              ) : (
                <XCircle className="h-4 w-4 text-[#B91C1C]" />
              )}
              <span className="font-semibold text-[#171C1A]">Assistant and guard checks</span>
              <span className="text-[11px] text-[#5B6662]">(code only, no Gemini)</span>
            </div>
            <span
              className={`font-mono text-[11px] font-semibold ${
                assistantGuardChecks.every((c) => c.passed) ? 'text-[#166534]' : 'text-[#B91C1C]'
              }`}
            >
              {assistantGuardChecks.filter((c) => c.passed).length}/{assistantGuardChecks.length} passed
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#DFE3E0] text-[11px] font-semibold text-[#5B6662]">
                <tr>
                  <th className="px-4 py-2">Check</th>
                  <th className="px-4 py-2">Expected</th>
                  <th className="px-4 py-2">Actual</th>
                  <th className="px-4 py-2 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DFE3E0]">
                {assistantGuardChecks.map((c, idx) => (
                  <tr key={idx} className={!c.passed ? 'bg-[#FEF2F2]/60' : ''}>
                    <td className="px-4 py-2 font-medium text-[#171C1A] whitespace-nowrap">
                      {c.name}
                    </td>
                    <td className="px-4 py-2 font-mono text-[#5B6662]">{c.expected}</td>
                    <td className="px-4 py-2 font-mono text-[#171C1A]">{c.actual}</td>
                    <td
                      className={`px-4 py-2 text-right font-mono font-semibold whitespace-nowrap ${
                        c.passed ? 'text-[#166534]' : 'text-[#B91C1C]'
                      }`}
                    >
                      {c.passed ? 'Pass' : 'Fail'}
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
