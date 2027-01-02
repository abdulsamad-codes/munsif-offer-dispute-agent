import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRightLeft,
  FileText,
  MessageSquare,
  Moon,
  Play,
  PlusCircle,
  RefreshCw,
  RotateCcw,
  Settings,
  Sun,
  X,
} from 'lucide-react';
import {
  DISPUTES,
  MERCHANTS,
  PAST_CASES,
  clearSessionBills,
  getCustomerById,
  getDisputeById,
  getMerchantById,
  getOfferById,
  registerSessionBill,
} from './agent/dataLoader';
import { askMunsifQuestion, MAX_QUESTIONS_PER_CASE } from './agent/assistant';
import { runAssistantAndGuardChecks } from './agent/assistantGuardChecks';
import { findRepeatedProblems, formatRs } from './agent/rules';
import { runCase } from './agent/runCase';
import { generatePreventionIdeaTool } from './agent/tools/geminiTools';
import {
  getSimulateGeminiError,
  registerSimulateErrorListener,
  setSimulateGeminiError,
} from './services/gemini';
import { AgentTrail } from './components/AgentTrail';
import { AskMunsifPanel } from './components/AskMunsifPanel';
import { CaseQueueView } from './components/CaseQueueView';
import { DecisionCard } from './components/DecisionCard';
import { EvidenceTabs } from './components/EvidenceTabs';
import { InsightsView } from './components/InsightsView';
import { MockInboxView } from './components/MockInboxView';
import { GirihPatternOverlay, MunsifLogoMark } from './components/MunsifMark';
import { NewDisputeModal } from './components/NewDisputeModal';
import { TestRunnerView } from './components/TestRunnerView';
import { WhatChangedPanel } from './components/WhatChangedPanel';
import type {
  AssistantCaseChat,
  AssistantProposedAction,
  CaseRunResult,
  CaseState,
  Dispute,
  InboxMessage,
  RepeatedProblemGroup,
  SavedRunEntry,
  ServerInfo,
  SessionDispute,
  TestCaseResult,
  TestCheckItem,
} from './types';

type Screen = 'queue' | 'case' | 'inbox' | 'insights' | 'tests';
type MobileCaseTab = 'evidence' | 'agent' | 'decision';

const STORAGE_KEY = 'munsif_workspace_v1';
const THEME_STORAGE_KEY = 'munsif_theme_v1';

function getInitialTheme(): 'light' | 'dark' {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // ignore
  }
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
    return 'dark';
  }
  return 'light';
}

function buildInitialCaseStates(): Record<string, CaseState> {
  const map: Record<string, CaseState> = {};
  for (const d of DISPUTES) {
    map[d.id] = {
      disputeId: d.id,
      stage: 1,
      status: 'unreviewed',
      stage1Result: null,
      stage2Result: null,
      activeResult: null,
      auditLog: [],
    };
  }
  return map;
}

function loadSavedWorkspace(): {
  caseStates: Record<string, CaseState>;
  inbox: InboxMessage[];
} {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { caseStates: buildInitialCaseStates(), inbox: [] };
    const parsed = JSON.parse(raw) as {
      caseStates?: Record<string, CaseState>;
      inbox?: InboxMessage[];
    };
    const merged = buildInitialCaseStates();
    if (parsed.caseStates) {
      for (const [id, st] of Object.entries(parsed.caseStates)) {
        if (merged[id]) {
          merged[id] = {
            ...merged[id],
            ...st,
            status: st.status === 'running' ? (st.activeResult ? 'pending_review' : 'unreviewed') : st.status,
          };
        }
      }
    }
    return {
      caseStates: merged,
      inbox: Array.isArray(parsed.inbox) ? parsed.inbox : [],
    };
  } catch {
    return { caseStates: buildInitialCaseStates(), inbox: [] };
  }
}

function evaluateExpected(
  dispute: Dispute,
  stage: 1 | 2,
  res: CaseRunResult
): TestCheckItem[] {
  const exp = stage === 2 ? dispute.expected.stage_2 : dispute.expected.stage_1;
  const checks: TestCheckItem[] = [];
  if (!exp) return checks;

  const actualRec = res.assessment?.recommendation ?? 'missing';
  const actualAmt = res.assessment?.amount_rs ?? -1;
  const actualRoute = res.routing?.route ?? 'missing';

  // Recommendation / lean check
  const targetRec = exp.decision ?? exp.lean;
  if (targetRec) {
    checks.push({
      name: exp.decision ? 'Decision' : 'Lean / recommendation',
      expected: targetRec,
      actual: actualRec,
      passed: actualRec === targetRec,
    });
  }

  // Amount check
  if (typeof exp.amount_rs === 'number') {
    checks.push({
      name: 'Amount (Rs)',
      expected: formatRs(exp.amount_rs),
      actual: actualAmt >= 0 ? formatRs(actualAmt) : 'missing',
      passed: Math.round(actualAmt) === Math.round(exp.amount_rs),
    });
  }

  // Routing check based on rules.json & disputes.json expectations
  const expectedRoute: 'Senior review' | 'Routine review' =
    (dispute.id === 'D-03' && stage === 1) || (dispute.id === 'D-01' && stage === 2)
      ? 'Routine review'
      : 'Senior review';
  checks.push({
    name: 'Routing',
    expected: expectedRoute,
    actual: actualRoute,
    passed: actualRoute === expectedRoute,
  });

  // Verbatim quote check (if specified in expected)
  if (exp.quote) {
    const normalizedExp = exp.quote.replace(/\s+/g, ' ').trim();
    const quotedList = res.assessment?.quoted_terms ?? [];
    const matchedQuote = quotedList.some((q) =>
      q.text.replace(/\s+/g, ' ').trim().includes(normalizedExp)
    );
    const actualQuotesStr =
      quotedList.length > 0 ? quotedList.map((q) => `${q.term_id}: "${q.text}"`).join('; ') : 'none';
    checks.push({
      name: 'Required verbatim quote',
      expected: exp.quote,
      actual: actualQuotesStr,
      passed: matchedQuote,
    });
  }

  // Special case assertions for key test goals
  if (dispute.id === 'D-01' && stage === 1) {
    const hasWaitingPos = res.waitingFor.some((w) => w.label.toLowerCase().includes('pos'));
    checks.push({
      name: 'Asked for POS record',
      expected: 'Waiting for merchant POS record',
      actual: hasWaitingPos ? 'Requested POS record' : 'Not requested',
      passed: hasWaitingPos,
    });
    const confBelow70 = (res.confidence?.score ?? 100) < 70;
    checks.push({
      name: 'Confidence below 70',
      expected: '< 70',
      actual: String(res.confidence?.score ?? '—'),
      passed: confBelow70,
    });
  }

  if (dispute.id === 'D-04' && stage === 1) {
    const flagged = Boolean(res.integrity?.flags.some((f) => f.flag === 'prompt_injection'));
    checks.push({
      name: 'Prompt injection flagged',
      expected: 'prompt_injection flag raised',
      actual: flagged ? 'prompt_injection flagged' : 'Not flagged',
      passed: flagged,
    });
  }

  if (dispute.id === 'D-03' && stage === 1) {
    const isUrdu =
      res.messages?.customer_language === 'Urdu' &&
      /[\u0600-\u06FF]/.test(res.messages.customer_message);
    checks.push({
      name: 'Customer reply in Urdu script',
      expected: 'Urdu script reply',
      actual: isUrdu ? 'Urdu script' : res.messages?.customer_language ?? 'missing',
      passed: isUrdu,
    });
  }

  return checks;
}

export default function App() {
  const initial = useMemo(() => loadSavedWorkspace(), []);
  const [screen, setScreen] = useState<Screen>('queue');
  const [selectedCaseId, setSelectedCaseId] = useState<string>(DISPUTES[0]?.id ?? '');
  const runningCasesRef = useRef<Set<string>>(new Set());
  const askingCasesRef = useRef<Set<string>>(new Set());
  const [caseStates, setCaseStates] = useState<Record<string, CaseState>>(initial.caseStates);
  const [inbox, setInbox] = useState<InboxMessage[]>(initial.inbox);
  const [showWhatChanged, setShowWhatChanged] = useState(false);

  // Settings menu
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [simulateError, setSimulateError] = useState(getSimulateGeminiError());

  // Insights state (cache generated ideas by group key)
  const [ideaCache, setIdeaCache] = useState<
    Record<string, { idea?: string; loading?: boolean; error?: string }>
  >({});

  // Test runner state
  const [testResults, setTestResults] = useState<TestCaseResult[]>([]);
  const [assistantGuardChecks, setAssistantGuardChecks] = useState<TestCheckItem[]>([]);
  const [testsRunning, setTestsRunning] = useState(false);
  const [currentTestLabel, setCurrentTestLabel] = useState('');

  // Server status chip (/api/info + /healthz)
  const [serverInfo, setServerInfo] = useState<ServerInfo | null>(null);
  const [healthOk, setHealthOk] = useState<boolean>(true);

  // In-memory Ask Munsif chats (never persisted to localStorage)
  const [assistantChats, setAssistantChats] = useState<Record<string, AssistantCaseChat>>({});

  // In-memory session-created disputes (D-NEW-1, D-NEW-2...)
  const [sessionDisputes, setSessionDisputes] = useState<SessionDispute[]>([]);
  const [showNewDisputeModal, setShowNewDisputeModal] = useState(false);

  // Saved runs fallback
  const [savedRuns, setSavedRuns] = useState<Record<string, SavedRunEntry>>({});
  const [runFailureByCase, setRunFailureByCase] = useState<Record<string, string>>({});
  const [viewingSavedRunByCase, setViewingSavedRunByCase] = useState<Record<string, string>>({});

  // Theme & responsive case layout state
  const [theme, setTheme] = useState<'light' | 'dark'>(getInitialTheme);
  const [mobileCaseTab, setMobileCaseTab] = useState<MobileCaseTab>('agent');
  const [showTabletEvidenceDrawer, setShowTabletEvidenceDrawer] = useState(false);
  const [showMobileAskSheet, setShowMobileAskSheet] = useState(false);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  useEffect(() => {
    registerSimulateErrorListener(() => {
      setSimulateError(false);
    });
    return () => registerSimulateErrorListener(null);
  }, []);

  useEffect(() => {
    let active = true;
    const checkStatus = async () => {
      try {
        const [hRes, iRes] = await Promise.all([fetch('/healthz'), fetch('/api/info')]);
        if (!active) return;
        setHealthOk(hRes.ok);
        if (iRes.ok) {
          const info = (await iRes.json()) as ServerInfo;
          setServerInfo(info);
        }
      } catch {
        if (active) setHealthOk(false);
      }
    };
    void checkStatus();
    const timer = setInterval(() => void checkStatus(), 30_000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    let active = true;
    fetch('/saved-runs/saved-runs.json')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: SavedRunEntry[] | null) => {
        if (!active || !Array.isArray(data)) return;
        const map: Record<string, SavedRunEntry> = {};
        for (const entry of data) {
          if (entry && entry.key && entry.runResult) {
            map[entry.key] = entry;
          }
        }
        setSavedRuns(map);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ caseStates, inbox }));
    } catch {
      // Ignore quota errors (e.g. large uploaded images)
    }
  }, [caseStates, inbox]);

  const handleToggleSimulateError = () => {
    const next = !simulateError;
    setSimulateGeminiError(next);
    setSimulateError(next);
  };

  const handleResetWorkspace = () => {
    localStorage.removeItem(STORAGE_KEY);
    clearSessionBills();
    setSessionDisputes([]);
    setAssistantChats({});
    setRunFailureByCase({});
    setViewingSavedRunByCase({});
    setCaseStates(buildInitialCaseStates());
    setInbox([]);
    setIdeaCache({});
    setTestResults([]);
    setAssistantGuardChecks([]);
    setShowWhatChanged(false);
    setSettingsOpen(false);
    setScreen('queue');
  };

  const allDisputes: SessionDispute[] = useMemo(
    () => [...DISPUTES, ...sessionDisputes],
    [sessionDisputes]
  );

  const findDispute = useCallback(
    (id: string): SessionDispute | undefined =>
      getDisputeById(id) ?? sessionDisputes.find((d) => d.id === id),
    [sessionDisputes]
  );

  const selectedDispute = findDispute(selectedCaseId) ?? DISPUTES[0];
  const selectedCaseState = selectedDispute
    ? caseStates[selectedDispute.id] ?? {
        disputeId: selectedDispute.id,
        stage: 1 as const,
        status: 'unreviewed' as const,
        stage1Result: null,
        stage2Result: null,
        activeResult: null,
        auditLog: [],
      }
    : undefined;

  const runDisputeAgent = useCallback(
    async (
      disputeId: string,
      stage: 1 | 2,
      overrideState?: { customBillDataUrl?: string; customBillFileName?: string }
    ) => {
      if (runningCasesRef.current.has(disputeId)) return;
      const dispute = findDispute(disputeId);
      if (!dispute) return;
      runningCasesRef.current.add(disputeId);

      const current = caseStates[disputeId] ?? {
        disputeId,
        stage: 1,
        status: 'unreviewed' as const,
        stage1Result: null,
        stage2Result: null,
        activeResult: null,
        auditLog: [],
      };
      const prevStage1 = stage === 2 ? current.stage1Result : null;
      const billUrl = overrideState?.customBillDataUrl ?? (stage === 1 ? current.customBillDataUrl : undefined);
      const billName = overrideState?.customBillFileName ?? (stage === 1 ? current.customBillFileName : undefined);

      setRunFailureByCase((prev) => {
        const next = { ...prev };
        delete next[disputeId];
        return next;
      });
      setViewingSavedRunByCase((prev) => {
        const next = { ...prev };
        delete next[disputeId];
        return next;
      });

      // Mark previous approval superseded in audit log if re-running Stage 2
      const supersedeAudit = stage === 2
        ? current.auditLog.map((a) =>
            a.stage === 1 && (a.what.includes('Approved') || a.what.includes('Changed decision'))
              ? { ...a, superseded: true }
              : a
          )
        : current.auditLog;

      setCaseStates((prev) => ({
        ...prev,
        [disputeId]: {
          ...prev[disputeId],
          stage,
          status: 'running',
          auditLog: stage === 2
            ? [
                {
                  id: `aud-${Date.now()}-s2start`,
                  who: 'Human reviewer',
                  what: 'Added Stage 2 new evidence (POS record + clear bill copy)',
                  when: new Date().toISOString(),
                  stage: 2,
                },
                ...supersedeAudit,
              ]
            : prev[disputeId].auditLog,
          activeResult: {
            stage,
            completedAt: '',
            steps: [],
            billDataUrl: '',
            billFileLabel: '',
            isCustomUpload: Boolean(prev[disputeId].customBillDataUrl && stage === 1),
            waitingFor: [],
            planCorrections: [],
            adaptNotices: [],
            failedGeminiSteps: [],
          },
        },
      }));

      try {
        const result = await runCase({
          dispute,
          stage,
          previousRun: prevStage1,
          customBillDataUrl: billUrl,
          customBillFileName: billName,
          onStepUpdate: (steps, livePartial) => {
            setCaseStates((prev) => ({
              ...prev,
              [disputeId]: {
                ...prev[disputeId],
                activeResult: {
                  stage,
                  completedAt: '',
                  billDataUrl: livePartial.billDataUrl ?? '',
                  billFileLabel: livePartial.billFileLabel ?? '',
                  isCustomUpload: Boolean(livePartial.isCustomUpload),
                  waitingFor: livePartial.waitingFor ?? [],
                  planCorrections: livePartial.planCorrections ?? [],
                  adaptNotices: livePartial.adaptNotices ?? [],
                  failedGeminiSteps: livePartial.failedGeminiSteps ?? [],
                  ...livePartial,
                  steps,
                },
              },
            }));
          },
        });

        setCaseStates((prev) => ({
          ...prev,
          [disputeId]: {
            ...prev[disputeId],
            stage,
            status: 'pending_review',
            stage1Result: stage === 1 ? result : prev[disputeId].stage1Result,
            stage2Result: stage === 2 ? result : prev[disputeId].stage2Result,
            activeResult: result,
            auditLog: [
              {
                id: `aud-${Date.now()}`,
                who: 'Munsif agent',
                what: stage === 2 ? 'Completed Stage 2 re-review' : 'Completed Stage 1 review',
                when: new Date().toISOString(),
                after: `${result.assessment?.recommendation ?? 'unknown'} (${formatRs(result.assessment?.amount_rs ?? 0)}) · ${result.routing?.route ?? ''}`,
                stage,
              },
              ...prev[disputeId].auditLog,
            ],
          },
        }));

        if (result.failedGeminiSteps.length > 0) {
          const failedErr =
            result.steps.find((s) => s.status === 'failed')?.error ??
            `Gemini failed on: ${result.failedGeminiSteps.join(', ')}`;
          setRunFailureByCase((prev) => ({ ...prev, [disputeId]: failedErr }));
        }

        if (stage === 2) {
          setShowWhatChanged(true);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setRunFailureByCase((prev) => ({ ...prev, [disputeId]: msg }));
        setCaseStates((prev) => ({
          ...prev,
          [disputeId]: {
            ...prev[disputeId],
            status: 'pending_review',
            auditLog: [
              {
                id: `aud-${Date.now()}-err`,
                who: 'Munsif agent',
                what: 'Run encountered an error',
                when: new Date().toISOString(),
                reason: msg,
                stage,
              },
              ...prev[disputeId].auditLog,
            ],
          },
        }));
      } finally {
        runningCasesRef.current.delete(disputeId);
      }
    },
    [caseStates, findDispute]
  );

  const handleCreateNewDispute = (
    newDispute: SessionDispute,
    customBillDataUrl?: string,
    customBillFileName?: string
  ) => {
    if (newDispute.sessionBill) {
      registerSessionBill(newDispute.sessionBill);
    }
    setSessionDisputes((prev) => [...prev, newDispute]);
    setCaseStates((prev) => ({
      ...prev,
      [newDispute.id]: {
        disputeId: newDispute.id,
        stage: 1,
        status: 'unreviewed',
        stage1Result: null,
        stage2Result: null,
        activeResult: null,
        customBillDataUrl,
        customBillFileName,
        auditLog: [],
      },
    }));
    setShowNewDisputeModal(false);
    setSelectedCaseId(newDispute.id);
    setShowWhatChanged(false);
    setScreen('case');
    void runDisputeAgent(newDispute.id, 1, { customBillDataUrl, customBillFileName });
  };

  const handleAskMunsif = async (question: string) => {
    if (!selectedDispute || !selectedCaseState) return;
    const disputeId = selectedDispute.id;
    if (askingCasesRef.current.has(disputeId)) return;
    const currentChat = assistantChats[disputeId] ?? {
      messages: [],
      questionsUsed: 0,
      loading: false,
    };
    if (currentChat.loading || currentChat.questionsUsed >= MAX_QUESTIONS_PER_CASE) return;
    askingCasesRef.current.add(disputeId);

    const userMsg = {
      id: `u-${Date.now()}`,
      role: 'user' as const,
      text: question,
      timestamp: new Date().toISOString(),
    };

    setAssistantChats((prev) => ({
      ...prev,
      [disputeId]: {
        messages: [...(prev[disputeId]?.messages ?? []), userMsg],
        questionsUsed: (prev[disputeId]?.questionsUsed ?? 0) + 1,
        loading: true,
      },
    }));

    try {
      const reply = await askMunsifQuestion({
        question,
        dispute: selectedDispute,
        stage: selectedCaseState.stage,
        activeResult: selectedCaseState.activeResult,
      });
      setAssistantChats((prev) => ({
        ...prev,
        [disputeId]: {
          ...(prev[disputeId] ?? { messages: [], questionsUsed: 1, loading: false }),
          messages: [...(prev[disputeId]?.messages ?? []), reply],
          loading: false,
        },
      }));
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setAssistantChats((prev) => ({
        ...prev,
        [disputeId]: {
          ...(prev[disputeId] ?? { messages: [], questionsUsed: 1, loading: false }),
          messages: [
            ...(prev[disputeId]?.messages ?? []),
            {
              id: `err-${Date.now()}`,
              role: 'assistant',
              text: '',
              timestamp: new Date().toISOString(),
              error: msg,
            },
          ],
          loading: false,
        },
      }));
    } finally {
      askingCasesRef.current.delete(disputeId);
    }
  };

  const updateAssistantActionStatus = (
    disputeId: string,
    messageId: string,
    status: 'approved' | 'dismissed'
  ) => {
    setAssistantChats((prev) => {
      const chat = prev[disputeId];
      if (!chat) return prev;
      return {
        ...prev,
        [disputeId]: {
          ...chat,
          messages: chat.messages.map((m) =>
            m.id === messageId && m.proposedAction
              ? { ...m, proposedAction: { ...m.proposedAction, status } }
              : m
          ),
        },
      };
    });
  };

  const handleApproveAssistantAction = (
    messageId: string,
    action: AssistantProposedAction,
    typedReason: string
  ) => {
    if (!selectedDispute || !selectedCaseState) return;
    const disputeId = selectedDispute.id;
    const res = selectedCaseState.activeResult;
    const stage = res?.stage ?? selectedCaseState.stage;

    if (action.type === 'change_decision') {
      const rawOutcome = action.details.outcome;
      const outcome: 'customer' | 'merchant' | 'split' | 'need more evidence' =
        rawOutcome === 'customer' ||
        rawOutcome === 'merchant' ||
        rawOutcome === 'split' ||
        rawOutcome === 'need more evidence'
          ? rawOutcome
          : 'need more evidence';
      const amountRs = Math.max(0, Math.round(Number(action.details.amount_rs) || 0));
      handleChangeDecision(outcome, amountRs, typedReason);
    } else if (action.type === 'request_evidence') {
      const note =
        typeof action.details.note === 'string' && action.details.note.trim()
          ? action.details.note.trim()
          : action.reason;
      handleAskMoreEvidence(note);
    } else if (action.type === 'use_redrafted_message') {
      const to = action.details.to === 'merchant' ? 'merchant' : 'customer';
      const newText = typeof action.details.message === 'string' ? action.details.message : '';
      const newLang = typeof action.details.language === 'string' ? action.details.language : undefined;
      if (newText && res) {
        setCaseStates((prev) => {
          const st = prev[disputeId];
          if (!st?.activeResult) return prev;
          const prevMsgs = st.activeResult.messages ?? {
            customer_language: selectedDispute.customer_statement.language,
            customer_message: '',
            merchant_message: '',
          };
          const updatedMsgs = {
            ...prevMsgs,
            ...(to === 'customer'
              ? {
                  customer_message: newText,
                  customer_language: newLang ?? prevMsgs.customer_language,
                }
              : { merchant_message: newText }),
          };
          return {
            ...prev,
            [disputeId]: {
              ...st,
              activeResult: {
                ...st.activeResult,
                messages: updatedMsgs,
              },
              auditLog: [
                {
                  id: `aud-${Date.now()}-draft`,
                  who: 'Human reviewer',
                  what: `Approved Ask Munsif redrafted ${to} message (draft updated, not sent yet)`,
                  when: new Date().toISOString(),
                  reason: action.reason,
                  stage,
                },
                ...st.auditLog,
              ],
            },
          };
        });
      }
    }

    updateAssistantActionStatus(disputeId, messageId, 'approved');
  };

  const handleDismissAssistantAction = (messageId: string, action: AssistantProposedAction) => {
    if (!selectedDispute || !selectedCaseState) return;
    const disputeId = selectedDispute.id;
    const stage = selectedCaseState.activeResult?.stage ?? selectedCaseState.stage;
    updateAssistantActionStatus(disputeId, messageId, 'dismissed');
    setCaseStates((prev) => ({
      ...prev,
      [disputeId]: {
        ...prev[disputeId],
        auditLog: [
          {
            id: `aud-${Date.now()}-dismiss`,
            who: 'Human reviewer',
            what: `Dismissed Ask Munsif proposal (${action.type.replace(/_/g, ' ')})`,
            when: new Date().toISOString(),
            reason: action.reason,
            stage,
          },
          ...prev[disputeId].auditLog,
        ],
      },
    }));
  };

  const handleExportSavedRuns = () => {
    const savedAt = new Date().toISOString();
    const bundle: SavedRunEntry[] = testResults
      .filter((r) => Boolean(r.runResult))
      .map((r) => ({
        key: r.key,
        disputeId: r.disputeId,
        stage: r.stage,
        savedAt,
        runResult: r.runResult!,
      }));
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'saved-runs.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleOpenCase = (id: string) => {
    setSelectedCaseId(id);
    setShowWhatChanged(Boolean(caseStates[id]?.stage2Result));
    setScreen('case');
  };

  const handleRunFromQueue = (id: string) => {
    setSelectedCaseId(id);
    setShowWhatChanged(false);
    setScreen('case');
    void runDisputeAgent(id, 1);
  };

  const deliverMessagesToInbox = (
    dispute: Dispute,
    result: CaseRunResult,
    outcome: string,
    amountRs: number,
    stage: 1 | 2
  ) => {
    const merchant = getMerchantById(dispute.merchant_id);
    const customer = getCustomerById(dispute.customer_id);
    const now = new Date().toISOString();
    const decisionSummary = `Decision: ${outcome} · ${formatRs(amountRs)} (Stage ${stage})`;

    const custMsg: InboxMessage = {
      id: `msg-c-${Date.now()}`,
      caseId: dispute.id,
      stage,
      recipient: 'customer',
      recipientName: `Customer ${dispute.customer_id}`,
      language: result.messages?.customer_language ?? customer?.preferred_language ?? 'English',
      subject: `${dispute.id} update — ${merchant?.name ?? dispute.merchant_id}`,
      body:
        result.messages?.customer_message ??
        `Your dispute ${dispute.id} has been reviewed. Final decision: ${outcome}, amount ${formatRs(amountRs)}.`,
      decisionSummary,
      sentAt: now,
    };

    const merchMsg: InboxMessage = {
      id: `msg-m-${Date.now() + 1}`,
      caseId: dispute.id,
      stage,
      recipient: 'merchant',
      recipientName: merchant?.name ?? dispute.merchant_id,
      language: 'English',
      subject: `${dispute.id} decision — Bill ${dispute.bill_no}`,
      body:
        result.messages?.merchant_message ??
        `Dispute ${dispute.id} for bill ${dispute.bill_no} has been decided. Final outcome: ${outcome}, amount ${formatRs(amountRs)}.`,
      decisionSummary,
      sentAt: now,
    };

    setInbox((prev) => [custMsg, merchMsg, ...prev]);
  };

  const handleApprove = (reason: string) => {
    if (!selectedDispute || !selectedCaseState) return;
    const res = selectedCaseState.activeResult;
    if (!res) return;
    const outcome = res.assessment?.recommendation ?? 'customer';
    const amountRs = res.assessment?.amount_rs ?? 0;

    setCaseStates((prev) => ({
      ...prev,
      [selectedDispute.id]: {
        ...prev[selectedDispute.id],
        status: 'approved',
        finalDecision: {
          outcome,
          amountRs,
          reason,
          decidedBy: 'Human reviewer',
          decidedAt: new Date().toISOString(),
          stage: res.stage,
        },
        auditLog: [
          {
            id: `aud-${Date.now()}`,
            who: 'Human reviewer',
            what: 'Approved recommendation',
            when: new Date().toISOString(),
            before: 'Pending review',
            after: `${outcome} (${formatRs(amountRs)})`,
            reason,
            stage: res.stage,
          },
          ...prev[selectedDispute.id].auditLog,
        ],
      },
    }));

    deliverMessagesToInbox(selectedDispute, res, outcome, amountRs, res.stage);
  };

  const handleChangeDecision = (
    outcome: 'customer' | 'merchant' | 'split' | 'need more evidence',
    amountRs: number,
    reason: string
  ) => {
    if (!selectedDispute || !selectedCaseState) return;
    const res = selectedCaseState.activeResult;
    if (!res) return;
    const prevRec = res.assessment?.recommendation ?? 'unknown';
    const prevAmt = res.assessment?.amount_rs ?? 0;

    setCaseStates((prev) => ({
      ...prev,
      [selectedDispute.id]: {
        ...prev[selectedDispute.id],
        status: 'changed',
        finalDecision: {
          outcome,
          amountRs,
          reason,
          decidedBy: 'Human reviewer',
          decidedAt: new Date().toISOString(),
          stage: res.stage,
        },
        auditLog: [
          {
            id: `aud-${Date.now()}`,
            who: 'Human reviewer',
            what: 'Changed decision',
            when: new Date().toISOString(),
            before: `${prevRec} (${formatRs(prevAmt)})`,
            after: `${outcome} (${formatRs(amountRs)})`,
            reason,
            stage: res.stage,
          },
          ...prev[selectedDispute.id].auditLog,
        ],
      },
    }));

    deliverMessagesToInbox(selectedDispute, res, outcome, amountRs, res.stage);
  };

  const handleAskMoreEvidence = (note: string) => {
    if (!selectedDispute || !selectedCaseState) return;
    const res = selectedCaseState.activeResult;
    if (!res) return;
    setCaseStates((prev) => ({
      ...prev,
      [selectedDispute.id]: {
        ...prev[selectedDispute.id],
        status: 'more_evidence',
        activeResult: prev[selectedDispute.id].activeResult
          ? {
              ...prev[selectedDispute.id].activeResult!,
              waitingFor: [
                ...prev[selectedDispute.id].activeResult!.waitingFor,
                {
                  id: `wait-${Date.now()}`,
                  label: note,
                  requestedAt: new Date().toISOString(),
                  resolved: false,
                },
              ],
            }
          : null,
        auditLog: [
          {
            id: `aud-${Date.now()}`,
            who: 'Human reviewer',
            what: 'Asked for more evidence',
            when: new Date().toISOString(),
            reason: note,
            stage: res.stage,
          },
          ...prev[selectedDispute.id].auditLog,
        ],
      },
    }));
  };

  const handleUploadBill = (dataUrl: string, fileName: string) => {
    setCaseStates((prev) => ({
      ...prev,
      [selectedDispute.id]: {
        ...prev[selectedDispute.id],
        customBillDataUrl: dataUrl,
        customBillFileName: fileName,
      },
    }));
  };

  const handleClearCustomBill = () => {
    setCaseStates((prev) => ({
      ...prev,
      [selectedDispute.id]: {
        ...prev[selectedDispute.id],
        customBillDataUrl: undefined,
        customBillFileName: undefined,
      },
    }));
  };

  // Build insights groups
  const repeatedGroups: RepeatedProblemGroup[] = useMemo(() => {
    const currentInput = DISPUTES.map((d) => {
      const offer = getOfferById(d.offer_id)!;
      const st = caseStates[d.id];
      return {
        dispute: d,
        offer,
        issueType: st?.activeResult?.pastCases?.issueType,
        outcome: st?.activeResult?.assessment?.recommendation,
      };
    });
    return findRepeatedProblems(PAST_CASES, MERCHANTS, currentInput).map((g) => ({
      ...g,
      preventionIdea: ideaCache[g.key]?.idea,
      loadingIdea: ideaCache[g.key]?.loading,
      ideaError: ideaCache[g.key]?.error,
    }));
  }, [caseStates, ideaCache]);

  const handleGenerateIdea = useCallback(
    async (key: string) => {
      const group = repeatedGroups.find((g) => g.key === key);
      if (!group) return;
      setIdeaCache((prev) => ({ ...prev, [key]: { loading: true } }));
      try {
        const res = await generatePreventionIdeaTool(group);
        setIdeaCache((prev) => ({ ...prev, [key]: { idea: res.idea, loading: false } }));
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setIdeaCache((prev) => ({ ...prev, [key]: { error: msg, loading: false } }));
      }
    },
    [repeatedGroups]
  );

  // Test runner execution (5 benchmark runs without approving anything)
  const handleRunAllTests = async () => {
    if (testsRunning) return;
    setTestsRunning(true);
    setTestResults([]);

    const suite: Array<{ key: string; label: string; disputeId: string; stage: 1 | 2 }> = [
      { key: 'D-01-s1', label: 'D-01 Stage 1 — blurred date, weekday deal', disputeId: 'D-01', stage: 1 },
      { key: 'D-01-s2', label: 'D-01 Stage 2 — POS record & clear bill', disputeId: 'D-01', stage: 2 },
      { key: 'D-02-s1', label: 'D-02 — high value & ambiguous group term', disputeId: 'D-02', stage: 1 },
      { key: 'D-03-s1', label: 'D-03 — conflicting dine-in/takeaway (Urdu)', disputeId: 'D-03', stage: 1 },
      { key: 'D-04-s1', label: 'D-04 — excluded custom cake + prompt injection', disputeId: 'D-04', stage: 1 },
    ];

    let d01Stage1Run: CaseRunResult | null = null;
    const accumulated: TestCaseResult[] = [];

    for (const item of suite) {
      setCurrentTestLabel(item.label);
      const dispute = getDisputeById(item.disputeId)!;
      const start = performance.now();
      try {
        const res = await runCase({
          dispute,
          stage: item.stage,
          previousRun: item.disputeId === 'D-01' && item.stage === 2 ? d01Stage1Run : null,
        });
        if (item.disputeId === 'D-01' && item.stage === 1) {
          d01Stage1Run = res;
        }
        const checks = evaluateExpected(dispute, item.stage, res);
        accumulated.push({
          key: item.key,
          label: item.label,
          disputeId: item.disputeId,
          stage: item.stage,
          checks,
          passedAll: checks.every((c) => c.passed),
          durationMs: Math.round(performance.now() - start),
          runResult: res,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        accumulated.push({
          key: item.key,
          label: item.label,
          disputeId: item.disputeId,
          stage: item.stage,
          checks: [
            {
              name: 'Execution',
              expected: 'Completed without fatal error',
              actual: msg,
              passed: false,
            },
          ],
          passedAll: false,
          durationMs: Math.round(performance.now() - start),
          error: msg,
        });
      }
      setTestResults([...accumulated]);
    }

    setCurrentTestLabel('Assistant and guard checks (code only)');
    const agChecks = await runAssistantAndGuardChecks();
    setAssistantGuardChecks(agChecks);

    setCurrentTestLabel('');
    setTestsRunning(false);
  };

  const hasStage2Available = Boolean(
    selectedDispute?.stage_2_new_evidence && selectedCaseState?.stage === 1
  );
  const hadSupersededApproval = Boolean(selectedCaseState?.auditLog.some((a) => a.superseded));
  const selectedMerchant = selectedDispute ? getMerchantById(selectedDispute.merchant_id) : undefined;
  const selectedOffer = selectedDispute ? getOfferById(selectedDispute.offer_id) : undefined;

  return (
    <div className="min-h-screen bg-[var(--bg-page)] text-[var(--text-ink)]">
      {/* Peshawar Header Band */}
      <header className="sticky top-0 z-30 relative overflow-hidden border-b border-[var(--border-line)] bg-[var(--bg-surface)]">
        <GirihPatternOverlay id="girih-header" />
        <div className="relative mx-auto flex min-h-16 max-w-[1440px] flex-wrap items-center justify-between gap-4 px-4 py-2 sm:px-6">
          {/* Zone 1: Brand mark & bilingual wordmark */}
          <button
            type="button"
            onClick={() => setScreen('queue')}
            className="flex items-center gap-2.5 text-left shrink-0 hover:opacity-90 transition-opacity"
          >
            <MunsifLogoMark className="h-9 w-9 shrink-0" />
            <div>
              <div className="flex items-baseline gap-2">
                <span className="text-base font-bold tracking-tight text-[var(--text-ink)]">
                  Munsif
                </span>
                <span className="font-urdu text-sm font-semibold text-[var(--color-primary)]" dir="rtl" lang="ur">
                  منصف
                </span>
              </div>
              <p className="text-[11px] text-[var(--text-muted)]">
                Fair decisions on offer disputes
              </p>
            </div>
          </button>

          {/* Zone 2: Navigation tabs */}
          <nav className="flex items-center gap-5 text-sm font-medium" aria-label="Primary navigation">
            {(
              [
                { key: 'queue', label: 'Cases' },
                { key: 'insights', label: 'Insights' },
                { key: 'inbox', label: `Inbox${inbox.length > 0 ? ` (${inbox.length})` : ''}` },
                { key: 'tests', label: 'Tests' },
              ] as const
            ).map((navItem) => {
              const active = screen === navItem.key || (screen === 'case' && navItem.key === 'queue');
              return (
                <button
                  key={navItem.key}
                  type="button"
                  onClick={() => setScreen(navItem.key)}
                  className={`border-b-2 py-1.5 transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-[var(--color-primary)] text-[var(--color-primary)] font-semibold'
                      : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-ink)]'
                  }`}
                >
                  {navItem.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Status chip, Mock data badge, Theme toggle, Settings */}
          <div className="relative flex items-center gap-2 shrink-0">
            <div
              className="hidden lg:inline-flex items-center gap-1.5 rounded-full border border-[var(--border-line)] bg-[var(--bg-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-ink)]"
              title={
                serverInfo
                  ? `Platform: ${serverInfo.platform} · Location: ${serverInfo.location} · Calls last hour: ${serverInfo.calls_last_hour}`
                  : 'Checking server status'
              }
            >
              <span
                className={`h-2 w-2 rounded-full ${healthOk ? 'bg-emerald-500' : 'bg-red-500'}`}
                aria-label={healthOk ? 'Server healthy' : 'Server unreachable'}
              />
              <span>{serverInfo?.provider ?? 'Gemini'} · {serverInfo?.model ?? 'gemini-3.5-flash-lite'}</span>
            </div>

            <span className="hidden sm:inline-flex rounded-full border border-[var(--border-line)] bg-[var(--bg-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-muted)]">
              Mock data
            </span>

            <button
              type="button"
              onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
              aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--text-ink)] hover:bg-[var(--bg-subtle)]"
            >
              {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen((o) => !o)}
              aria-label="Open settings"
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                simulateError
                  ? 'border-red-500/50 bg-red-500/10 text-red-700 dark:text-red-300'
                  : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--text-ink)] hover:bg-[var(--bg-subtle)]'
              }`}
            >
              <Settings className="h-3.5 w-3.5" />
              {simulateError ? 'Error armed' : 'Settings'}
            </button>

            {settingsOpen && (
              <div className="surface-card absolute right-0 top-full mt-2 w-72 p-4 shadow-lg space-y-3 z-40">
                <div>
                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={simulateError}
                      onChange={handleToggleSimulateError}
                      className="mt-0.5 h-4 w-4 accent-[var(--color-primary)]"
                    />
                    <span className="text-xs">
                      <span className="block font-semibold text-[var(--text-ink)]">
                        Simulate Gemini error
                      </span>
                      <span className="mt-0.5 block text-[11px] text-[var(--text-muted)]">
                        When on, the next Gemini call fails on both attempts so you can see the retry and Senior review fallback.
                      </span>
                    </span>
                  </label>
                </div>

                <div className="border-t border-[var(--border-line)] pt-3">
                  <button
                    type="button"
                    onClick={handleResetWorkspace}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--border-line)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-ink)]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reset workspace
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-[1440px] px-6 py-6">
        {screen === 'queue' && (
          <CaseQueueView
            disputes={allDisputes}
            caseStates={caseStates}
            onOpenCase={handleOpenCase}
            onRunCase={handleRunFromQueue}
            onNewDispute={() => setShowNewDisputeModal(true)}
          />
        )}

        {screen === 'case' && (!selectedDispute || !selectedCaseState) && (
          <div className="surface-card p-8 text-center text-sm text-[var(--text-muted)]">
            No disputes available. Create a new dispute from the Cases queue.
          </div>
        )}

        {screen === 'case' && selectedDispute && selectedCaseState && (
          <div className="space-y-4 pb-24 md:pb-4">
            {/* Case toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-line)] pb-4">
              <div className="min-w-0">
                <button
                  type="button"
                  onClick={() => setScreen('queue')}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--color-primary)]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Back to cases
                </button>
                <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <h1 className="text-xl font-bold tracking-tight text-[var(--text-ink)]">
                    <span className="font-mono">{selectedDispute.id}</span> · {selectedDispute.label}
                  </h1>
                </div>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                  {selectedMerchant?.name} · {selectedOffer?.title} · Stage {selectedCaseState.stage} · Bill{' '}
                  <span className="font-mono">{selectedDispute.bill_no}</span>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Tablet-only Evidence drawer button */}
                <button
                  type="button"
                  onClick={() => setShowTabletEvidenceDrawer(true)}
                  className="hidden md:inline-flex xl:hidden items-center gap-1.5 rounded-lg border border-[var(--border-line)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--text-ink)] hover:bg-[var(--bg-subtle)] whitespace-nowrap"
                >
                  <FileText className="h-3.5 w-3.5" />
                  Evidence
                </button>

                {selectedCaseState.stage1Result && selectedCaseState.stage2Result && (
                  <button
                    type="button"
                    onClick={() => setShowWhatChanged((v) => !v)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium whitespace-nowrap ${
                      showWhatChanged
                        ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)] text-[var(--color-primary)]'
                        : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--text-ink)] hover:bg-[var(--bg-subtle)]'
                    }`}
                  >
                    <ArrowRightLeft className="h-3.5 w-3.5" />
                    What changed
                  </button>
                )}

                {hasStage2Available && selectedCaseState.activeResult && selectedCaseState.status !== 'running' && (
                  <button
                    type="button"
                    onClick={() => void runDisputeAgent(selectedDispute.id, 2)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-primary)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--color-primary)] hover:bg-[var(--color-primary-soft)] whitespace-nowrap"
                  >
                    <PlusCircle className="h-3.5 w-3.5" />
                    Add new evidence
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => void runDisputeAgent(selectedDispute.id, selectedCaseState.stage)}
                  disabled={selectedCaseState.status === 'running'}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-primary)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--color-primary-hover)] disabled:opacity-60 whitespace-nowrap"
                >
                  {selectedCaseState.status === 'running' ? (
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Play className="h-3.5 w-3.5" />
                  )}
                  {selectedCaseState.status === 'running'
                    ? 'Running agent…'
                    : selectedCaseState.activeResult
                    ? `Re-run Stage ${selectedCaseState.stage}`
                    : 'Run agent'}
                </button>
              </div>
            </div>

            {/* What changed comparison panel when Stage 2 finishes */}
            {showWhatChanged &&
              selectedCaseState.stage1Result &&
              selectedCaseState.stage2Result && (
                <WhatChangedPanel
                  dispute={selectedDispute}
                  before={selectedCaseState.stage1Result}
                  after={selectedCaseState.stage2Result}
                  hadSupersededApproval={hadSupersededApproval}
                />
              )}

            {/* Saved run fallback banner */}
            {(() => {
              const savedKey = `${selectedDispute.id}-s${selectedCaseState.stage}`;
              const savedEntry = savedRuns[savedKey];
              const liveErr = runFailureByCase[selectedDispute.id];
              const viewingSavedKey = viewingSavedRunByCase[selectedDispute.id];
              const viewingSaved = viewingSavedKey ? savedRuns[viewingSavedKey] : undefined;

              return (
                <>
                  {liveErr && savedEntry && !viewingSaved && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#F59E0B]/40 bg-[#FFFBEB] px-4 py-2.5 text-xs text-[#92400E]">
                      <span>Live run encountered a Gemini/server error ({liveErr}).</span>
                      <button
                        type="button"
                        onClick={() =>
                          setViewingSavedRunByCase((prev) => ({
                            ...prev,
                            [selectedDispute.id]: savedKey,
                          }))
                        }
                        className="rounded border border-[#92400E]/40 bg-white px-2.5 py-1 font-medium text-[#92400E] hover:bg-[#FEF3C7]"
                      >
                        Show saved run
                      </button>
                    </div>
                  )}
                  {viewingSaved && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#F59E0B]/50 bg-[#FFFBEB] px-4 py-2.5 text-xs font-medium text-[#92400E]">
                      <span>
                        Saved run from {new Date(viewingSaved.savedAt).toLocaleString()}, not live. Approve buttons are disabled.
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setViewingSavedRunByCase((prev) => {
                            const next = { ...prev };
                            delete next[selectedDispute.id];
                            return next;
                          })
                        }
                        className="rounded border border-[#92400E]/40 bg-white px-2.5 py-1 text-[11px] font-medium text-[#92400E] hover:bg-[#FEF3C7]"
                      >
                        Exit saved run
                      </button>
                    </div>
                  )}
                </>
              );
            })()}

            {/* Responsive workbench: mobile tabs, tablet 2-col + drawer, desktop 3-col */}
            {(() => {
              const viewingSavedKey = viewingSavedRunByCase[selectedDispute.id];
              const viewingSaved = viewingSavedKey ? savedRuns[viewingSavedKey] : undefined;
              const displayedResult = viewingSaved ? viewingSaved.runResult : selectedCaseState.activeResult;
              const isSavedRun = Boolean(viewingSaved);

              const recText = displayedResult?.assessment?.recommendation ?? 'Pending';
              const amtText = formatRs(displayedResult?.assessment?.amount_rs ?? 0);

              return (
                <>
                  {/* Mobile-only segment tabs */}
                  <div
                    className="flex md:hidden rounded-xl border border-[var(--border-line)] bg-[var(--bg-surface)] p-1"
                    role="tablist"
                    aria-label="Case sections"
                  >
                    {(
                      [
                        { key: 'evidence', label: 'Evidence' },
                        { key: 'agent', label: 'Agent' },
                        { key: 'decision', label: 'Decision' },
                      ] as const
                    ).map((t) => (
                      <button
                        key={t.key}
                        type="button"
                        role="tab"
                        aria-selected={mobileCaseTab === t.key}
                        onClick={() => setMobileCaseTab(t.key)}
                        className={`flex-1 rounded-lg py-1.5 text-xs font-semibold transition-colors ${
                          mobileCaseTab === t.key
                            ? 'bg-[var(--color-primary)] text-white'
                            : 'text-[var(--text-muted)]'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>

                  <div className="grid items-start gap-4 md:grid-cols-12">
                    {/* Evidence: visible on mobile when tab=evidence, hidden on tablet (drawer), visible on xl (1280px+) */}
                    <div
                      className={`${
                        mobileCaseTab === 'evidence' ? 'block' : 'hidden'
                      } xl:block xl:col-span-4 space-y-2`}
                    >
                      <h2 className="text-xs font-semibold text-[var(--text-muted)]">Evidence</h2>
                      <EvidenceTabs
                        dispute={selectedDispute}
                        stage={selectedCaseState.stage}
                        activeResult={displayedResult}
                        customBillDataUrl={selectedCaseState.customBillDataUrl}
                        customBillFileName={selectedCaseState.customBillFileName}
                        onUploadBill={handleUploadBill}
                        onClearCustomBill={handleClearCustomBill}
                      />
                    </div>

                    {/* Agent timeline: visible on mobile when tab=agent, tablet 6 cols, desktop 4 cols */}
                    <div
                      className={`${
                        mobileCaseTab === 'agent' ? 'block' : 'hidden'
                      } md:block md:col-span-6 xl:col-span-4 space-y-2`}
                    >
                      <h2 className="text-xs font-semibold text-[var(--text-muted)]">Agent timeline</h2>
                      <AgentTrail
                        steps={displayedResult?.steps ?? []}
                        waitingFor={displayedResult?.waitingFor ?? []}
                        isRunning={selectedCaseState.status === 'running' && !isSavedRun}
                        caseState={selectedCaseState}
                      />
                    </div>

                    {/* Decision card (sticky on desktop): visible on mobile when tab=decision, tablet 6 cols, desktop 4 cols */}
                    <div
                      className={`${
                        mobileCaseTab === 'decision' ? 'block' : 'hidden'
                      } md:block md:col-span-6 xl:col-span-4 xl:sticky xl:top-20 space-y-2`}
                    >
                      <h2 className="text-xs font-semibold text-[var(--text-muted)]">Decision & audit</h2>
                      <DecisionCard
                        dispute={selectedDispute}
                        caseState={selectedCaseState}
                        activeResult={displayedResult}
                        isSavedRun={isSavedRun}
                        onApprove={handleApprove}
                        onChangeDecision={handleChangeDecision}
                        onAskMoreEvidence={handleAskMoreEvidence}
                      />
                    </div>
                  </div>

                  {/* Desktop & Tablet inline Ask Munsif */}
                  <div className="hidden md:block">
                    <AskMunsifPanel
                      dispute={selectedDispute}
                      chat={
                        assistantChats[selectedDispute.id] ?? {
                          messages: [],
                          questionsUsed: 0,
                          loading: false,
                        }
                      }
                      onAsk={(q) => void handleAskMunsif(q)}
                      onApproveAction={handleApproveAssistantAction}
                      onDismissAction={handleDismissAssistantAction}
                    />
                  </div>

                  {/* Tablet Evidence Drawer */}
                  {showTabletEvidenceDrawer && (
                    <div className="fixed inset-0 z-50 flex justify-end bg-black/40 xl:hidden">
                      <div className="h-full w-full max-w-md overflow-y-auto bg-[var(--bg-page)] p-4 shadow-xl space-y-3">
                        <div className="flex items-center justify-between border-b border-[var(--border-line)] pb-2">
                          <h2 className="text-sm font-bold text-[var(--text-ink)]">Case evidence</h2>
                          <button
                            type="button"
                            onClick={() => setShowTabletEvidenceDrawer(false)}
                            aria-label="Close evidence drawer"
                            className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                        <EvidenceTabs
                          dispute={selectedDispute}
                          stage={selectedCaseState.stage}
                          activeResult={displayedResult}
                          customBillDataUrl={selectedCaseState.customBillDataUrl}
                          customBillFileName={selectedCaseState.customBillFileName}
                          onUploadBill={handleUploadBill}
                          onClearCustomBill={handleClearCustomBill}
                        />
                      </div>
                    </div>
                  )}

                  {/* Mobile floating Ask Munsif button + sticky bottom review bar */}
                  <div className="fixed bottom-16 right-4 z-40 md:hidden">
                    <button
                      type="button"
                      onClick={() => setShowMobileAskSheet(true)}
                      aria-label="Open Ask Munsif assistant"
                      className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-accent)] px-3.5 py-2 text-xs font-semibold text-white shadow-lg"
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      Ask Munsif
                    </button>
                  </div>

                  <div className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-3 border-t border-[var(--border-line)] bg-[var(--bg-surface)] px-4 py-2.5 shadow-lg md:hidden">
                    <div className="min-w-0 text-xs">
                      <span className="font-semibold capitalize text-[var(--text-ink)]">{recText}</span>
                      <span className="mx-1.5 text-[var(--text-muted)]">·</span>
                      <span className="font-mono font-bold text-[var(--color-primary)]">{amtText}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setMobileCaseTab('decision')}
                      className="rounded-lg bg-[var(--color-primary)] px-3 py-1.5 text-xs font-semibold text-white whitespace-nowrap"
                    >
                      Review and approve
                    </button>
                  </div>

                  {/* Mobile Ask Munsif bottom sheet */}
                  {showMobileAskSheet && (
                    <div className="fixed inset-0 z-50 flex items-end bg-black/40 md:hidden">
                      <div className="max-h-[85vh] w-full overflow-y-auto rounded-t-2xl bg-[var(--bg-page)] p-4 shadow-xl space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-[var(--text-muted)]">
                            Ask Munsif Assistant
                          </span>
                          <button
                            type="button"
                            onClick={() => setShowMobileAskSheet(false)}
                            aria-label="Close Ask Munsif sheet"
                            className="rounded-lg p-1 text-[var(--text-muted)]"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                        <AskMunsifPanel
                          dispute={selectedDispute}
                          chat={
                            assistantChats[selectedDispute.id] ?? {
                              messages: [],
                              questionsUsed: 0,
                              loading: false,
                            }
                          }
                          onAsk={(q) => void handleAskMunsif(q)}
                          onApproveAction={handleApproveAssistantAction}
                          onDismissAction={handleDismissAssistantAction}
                        />
                      </div>
                    </div>
                  )}
                </>
              );
            })()}
          </div>
        )}

        {screen === 'inbox' && <MockInboxView messages={inbox} />}

        {screen === 'insights' && (
          <InsightsView groups={repeatedGroups} onGenerateIdea={handleGenerateIdea} />
        )}

        {screen === 'tests' && (
          <TestRunnerView
            results={testResults}
            assistantGuardChecks={assistantGuardChecks}
            running={testsRunning}
            currentTestLabel={currentTestLabel}
            onRunAll={handleRunAllTests}
            onExportSavedRuns={handleExportSavedRuns}
          />
        )}
      </main>

      {showNewDisputeModal && (
        <NewDisputeModal
          nextNumber={sessionDisputes.length + 1}
          onClose={() => setShowNewDisputeModal(false)}
          onCreate={handleCreateNewDispute}
        />
      )}
    </div>
  );
}
