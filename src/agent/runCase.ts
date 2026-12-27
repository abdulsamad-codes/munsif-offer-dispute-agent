import { getBillRenderForStage, PAST_CASES } from './dataLoader';
import {
  checkConditions,
  computeCodeDecision,
  formatRs,
  routeCase,
  runIntegrityChecks,
  scoreConfidence,
  searchPastCases,
  validateAndFixPlan,
  verifyQuotes,
} from './rules';
import {
  assessClaimsTool,
  draftMessagesTool,
  explainChangeTool,
  parseStatementsTool,
  planTool,
  readBillTool,
} from './tools/geminiTools';
import {
  checkCustomerHistoryTool,
  getBillRecordTool,
  getMerchantRecordTool,
  getOfferTermsTool,
  getPosRecordTool,
  requestEvidenceTool,
} from './tools/recordTools';
import { renderBillToDataUrl } from '../components/BillRenderer';
import type {
  AgentStepRecord,
  AssessClaimsOutput,
  CaseRunResult,
  Dispute,
  DraftMessagesOutput,
  ParseStatementsOutput,
  ReadBillOutput,
  StepStatus,
  ToolName,
  WaitingItem,
} from '../types';

export interface RunCaseOptions {
  dispute: Dispute;
  stage: 1 | 2;
  previousRun?: CaseRunResult | null;
  customBillDataUrl?: string;
  customBillFileName?: string;
  onStepUpdate?: (steps: AgentStepRecord[], liveResult: Partial<CaseRunResult>) => void;
}

function nowMs(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

export async function runCase(options: RunCaseOptions): Promise<CaseRunResult> {
  const { dispute, stage, previousRun, customBillDataUrl, customBillFileName, onStepUpdate } = options;

  const isStage2Rerun = stage === 2 && Boolean(previousRun);
  const steps: AgentStepRecord[] = [];
  const waitingFor: WaitingItem[] = [];
  const planCorrections: string[] = [];
  const adaptNotices: string[] = [];
  const failedGeminiSteps: string[] = [];

  // Load bill record & generate/choose image data URL
  const billRecord = getBillRecordTool(dispute.bill_no);
  const merchant = getMerchantRecordTool(dispute.merchant_id);
  const billRender = getBillRenderForStage(billRecord, dispute, stage);

  let billDataUrl = customBillDataUrl ?? '';
  let billFileLabel = customBillFileName ?? billRender.file;
  const isCustomUpload = Boolean(customBillDataUrl && stage === 1);

  if (!billDataUrl || (stage === 2 && !customBillDataUrl)) {
    billDataUrl = renderBillToDataUrl(billRecord, merchant, billRender.options);
    billFileLabel = billRender.file;
  }

  let readBillOut: ReadBillOutput | undefined;
  let parsedStatementsOut: ParseStatementsOutput | undefined;
  let offerOut = getOfferTermsTool(dispute.offer_id);
  let posOut = getPosRecordTool(dispute.bill_no, stage);
  let customerOut = checkCustomerHistoryTool(dispute.customer_id);
  let conditionsOut: CaseRunResult['checkConditions'];
  let integrityOut: CaseRunResult['integrity'];
  let pastCasesOut: CaseRunResult['pastCases'];
  let assessmentOut: AssessClaimsOutput | undefined;
  let verifyQuotesOut: CaseRunResult['verifyQuotes'];
  let confidenceOut: CaseRunResult['confidence'];
  let routingOut: CaseRunResult['routing'];
  let messagesOut: DraftMessagesOutput | undefined;
  let changeExplanation: string | undefined;

  const emit = () => {
    if (onStepUpdate) {
      onStepUpdate([...steps], {
        stage,
        billDataUrl,
        billFileLabel,
        isCustomUpload,
        readBill: readBillOut,
        parsedStatements: parsedStatementsOut,
        offer: offerOut,
        merchant,
        posRecord: posOut,
        customer: customerOut,
        checkConditions: conditionsOut,
        integrity: integrityOut,
        pastCases: pastCasesOut,
        assessment: assessmentOut,
        verifyQuotes: verifyQuotesOut,
        confidence: confidenceOut,
        routing: routingOut,
        messages: messagesOut,
        waitingFor: [...waitingFor],
        planCorrections: [...planCorrections],
        adaptNotices: [...adaptNotices],
        failedGeminiSteps: [...failedGeminiSteps],
        changeExplanation,
      });
    }
  };

  const pushStep = (
    tool: ToolName,
    why: string,
    inputSummary: string,
    status: StepStatus = 'running'
  ): AgentStepRecord => {
    const rec: AgentStepRecord = {
      stepNumber: steps.length + 1,
      tool,
      why,
      inputSummary,
      output: null,
      status,
      durationMs: 0,
    };
    steps.push(rec);
    emit();
    return rec;
  };

  const finishStep = (
    rec: AgentStepRecord,
    status: StepStatus,
    output: unknown,
    startTime: number,
    extra?: { notice?: string; noticeKind?: AgentStepRecord['noticeKind']; error?: string }
  ) => {
    rec.status = status;
    rec.output = output;
    rec.durationMs = Math.max(1, Math.round(nowMs() - startTime));
    if (extra?.notice) rec.notice = extra.notice;
    if (extra?.noticeKind) rec.noticeKind = extra.noticeKind;
    if (extra?.error) rec.error = extra.error;
    emit();
  };

  // --- STEP 1: PLAN ---
  let planSteps: Array<{ tool: ToolName; why: string }> = [];
  if (isStage2Rerun) {
    const t0 = nowMs();
    const rec = pushStep(
      'plan',
      'New evidence arrived — reusing stage 1 plan and re-running only affected steps.',
      `${dispute.id} stage 2 (${dispute.stage_2_new_evidence?.items.join(', ') ?? ''})`,
      'reused'
    );
    finishStep(
      rec,
      'reused',
      { reused_from: 'stage_1', affected_tools: ['read_bill', 'get_pos_record', 'integrity_checks', 'check_conditions', 'search_past_cases', 'assess_claims', 'verify_quotes', 'score_confidence', 'route_case', 'draft_messages'] },
      t0,
      {
        notice: 'Stage 2 re-review: skipping unchanged lookups and re-running only steps affected by the new POS record and clear bill.',
        noticeKind: 'info',
      }
    );
    planSteps = [
      { tool: 'get_offer_terms', why: 'Unchanged offer terms (reused).' },
      { tool: 'get_merchant_record', why: 'Unchanged merchant record (reused).' },
      { tool: 'read_bill', why: 'New clear bill copy arrived.' },
      { tool: 'parse_statements', why: 'Unchanged statements (reused from stage 1).' },
      { tool: 'get_pos_record', why: 'Merchant shared POS record.' },
      { tool: 'check_customer_history', why: 'Unchanged customer history (reused).' },
      { tool: 'integrity_checks', why: 'Re-verify bill integrity with clear copy.' },
      { tool: 'check_conditions', why: 'Re-evaluate offer conditions using POS date/time.' },
      { tool: 'search_past_cases', why: 'Re-rank precedents with confirmed issue type.' },
      { tool: 'assess_claims', why: 'Re-assess claims with POS record and updated conditions.' },
      { tool: 'verify_quotes', why: 'Confirm quoted terms are verbatim.' },
      { tool: 'score_confidence', why: 'Re-score confidence with two document sources.' },
      { tool: 'route_case', why: 'Re-evaluate routing rules.' },
      { tool: 'draft_messages', why: 'Draft updated messages explaining why the decision changed.' },
    ];
  } else {
    const t0 = nowMs();
    const rec = pushStep(
      'plan',
      'Create a step-by-step investigation plan using allowed tools.',
      `${dispute.id} · ${dispute.label}`
    );
    try {
      const rawPlan = await planTool(dispute, stage);
      const fixed = validateAndFixPlan(rawPlan.steps ?? []);
      planSteps = fixed.steps;
      const notices: string[] = [];
      if (fixed.dropped.length > 0) {
        notices.push(`dropped unknown tool(s): ${fixed.dropped.join(', ')}`);
      }
      if (fixed.added.length > 0) {
        notices.push(`added ${fixed.added.join(', ')}`);
      }
      const correctionText =
        notices.length > 0 ? `Plan corrected by rules: ${notices.join('; ')}` : undefined;
      if (correctionText) planCorrections.push(correctionText);

      finishStep(
        rec,
        'done',
        { planned_by_gemini: rawPlan.steps, validated_plan: planSteps, dropped: fixed.dropped, added: fixed.added },
        t0,
        correctionText ? { notice: correctionText, noticeKind: 'correction' } : undefined
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      failedGeminiSteps.push('plan');
      const fallback = validateAndFixPlan([]);
      planSteps = fallback.steps;
      const corr = `Plan corrected by rules: Gemini planning failed, added ${fallback.added.join(', ')}`;
      planCorrections.push(corr);
      finishStep(
        rec,
        'failed',
        { error: msg, fallback_plan: planSteps.map((s) => s.tool) },
        t0,
        { notice: corr, noticeKind: 'error', error: msg }
      );
    }
  }

  // Track whether we already dynamically ran POS/request_evidence
  let hasCheckedPos = false;
  let hasRequestedEvidence = false;

  const findWhy = (tool: ToolName, fallback: string) =>
    planSteps.find((s) => s.tool === tool)?.why ?? fallback;

  // --- STEP: get_offer_terms ---
  {
    const t0 = nowMs();
    const shouldReuse = isStage2Rerun && Boolean(previousRun?.offer);
    const rec = pushStep(
      'get_offer_terms',
      findWhy('get_offer_terms', 'Load official offer conditions and numbered terms.'),
      `offer_id=${dispute.offer_id}`,
      shouldReuse ? 'reused' : 'running'
    );
    offerOut = shouldReuse && previousRun?.offer ? previousRun.offer : getOfferTermsTool(dispute.offer_id);
    finishStep(rec, shouldReuse ? 'reused' : 'done', offerOut, t0);
  }

  // --- STEP: get_merchant_record ---
  {
    const t0 = nowMs();
    const shouldReuse = isStage2Rerun && Boolean(previousRun?.merchant);
    const rec = pushStep(
      'get_merchant_record',
      findWhy('get_merchant_record', 'Load merchant POS notes and dispute history.'),
      `merchant_id=${dispute.merchant_id}`,
      shouldReuse ? 'reused' : 'running'
    );
    const mOut = shouldReuse && previousRun?.merchant ? previousRun.merchant : getMerchantRecordTool(dispute.merchant_id);
    finishStep(rec, shouldReuse ? 'reused' : 'done', mOut, t0);
  }

  const renderBlursDate = Boolean(billRender.options.blur_date && !isCustomUpload);

  // --- STEP: read_bill (Gemini Vision) ---
  {
    const t0 = nowMs();
    const rec = pushStep(
      'read_bill',
      findWhy('read_bill', 'Extract structured receipt fields and flag any unreadable areas or hidden instructions.'),
      `${billFileLabel}${isCustomUpload ? ' (custom upload)' : ''}`
    );
    try {
      readBillOut = await readBillTool(billDataUrl);
      if (renderBlursDate) {
        readBillOut = {
          ...readBillOut,
          printed_date: null,
          printed_time: null,
          readability: {
            ...readBillOut.readability,
            printed_date: 'unreadable',
            printed_time: 'unreadable',
          },
        };
      }
      const unreadableFields = Object.entries(readBillOut.readability ?? {})
        .filter(([, level]) => level === 'unreadable')
        .map(([k]) => k);
      const notice =
        readBillOut.written_instructions.length > 0
          ? `Untrusted instruction text detected on bill image and isolated as data.`
          : unreadableFields.length > 0
          ? `Unreadable field(s) marked null: ${unreadableFields.join(', ')}.`
          : undefined;
      finishStep(
        rec,
        'done',
        readBillOut,
        t0,
        notice
          ? {
              notice,
              noticeKind: readBillOut.written_instructions.length > 0 ? 'warning' : 'info',
            }
          : undefined
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      failedGeminiSteps.push('read_bill');
      finishStep(rec, 'failed', { error: msg }, t0, {
        notice: renderBlursDate
          ? 'Bill OCR failed after retry; blurred date line marked unreadable. Continuing with known records and routing to Senior review.'
          : 'Bill OCR failed after retry. Continuing with known records and routing to Senior review.',
        noticeKind: 'error',
        error: msg,
      });
    }
  }

  // --- ADAPTIVE CHECK right after read_bill ---
  const billDateMissing =
    renderBlursDate ||
    Boolean(readBillOut && (readBillOut.printed_date === null || readBillOut.printed_time === null));
  if (billDateMissing) {
    const t0 = nowMs();
    const posRecStep = pushStep(
      'get_pos_record',
      'Adaptive step: bill date/time is unreadable, checking merchant POS record.',
      `bill_no=${dispute.bill_no} (stage ${stage})`
    );
    posOut = getPosRecordTool(dispute.bill_no, stage);
    hasCheckedPos = true;
    const isShared = 'bill_printed_at' in posOut;
    const adaptMsg = isShared
      ? 'Plan changed: bill date unreadable, but merchant POS record is available and will be used as authoritative.'
      : 'Plan changed: bill date unreadable, so I asked the merchant for the POS record.';
    adaptNotices.push(adaptMsg);
    finishStep(posRecStep, 'done', posOut, t0, { notice: adaptMsg, noticeKind: 'adapt' });

    if (!isShared && !hasRequestedEvidence) {
      const reqT0 = nowMs();
      const reqStep = pushStep(
        'request_evidence',
        'Ask merchant to share POS record and a clear bill copy.',
        `bill_no=${dispute.bill_no}`
      );
      const waitItem = requestEvidenceTool('merchant POS record');
      waitingFor.push(waitItem);
      hasRequestedEvidence = true;
      finishStep(
        reqStep,
        'done',
        { status: 'requested', waiting_for: waitItem.label },
        reqT0,
        {
          notice: 'Added "Waiting for: merchant POS record" to this case.',
          noticeKind: 'adapt',
        }
      );
    }
  }

  // --- STEP: parse_statements (Gemini) ---
  {
    const t0 = nowMs();
    const shouldReuse = isStage2Rerun && Boolean(previousRun?.parsedStatements);
    const rec = pushStep(
      'parse_statements',
      findWhy('parse_statements', 'Detect languages, translate to English, and extract claims.'),
      `customer (${dispute.customer_statement.language}) + merchant (${dispute.merchant_statement.language})`,
      shouldReuse ? 'reused' : 'running'
    );
    if (shouldReuse && previousRun?.parsedStatements) {
      parsedStatementsOut = previousRun.parsedStatements;
      finishStep(rec, 'reused', parsedStatementsOut, t0);
    } else {
      try {
        parsedStatementsOut = await parseStatementsTool(dispute, stage);
        finishStep(rec, 'done', parsedStatementsOut, t0);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        failedGeminiSteps.push('parse_statements');
        finishStep(rec, 'failed', { error: msg }, t0, {
          notice: 'Statement parsing failed after retry. Falling back to raw statements and routing to Senior review.',
          noticeKind: 'error',
          error: msg,
        });
      }
    }
  }

  // --- STEP: get_pos_record (if not already run adaptively) ---
  if (!hasCheckedPos) {
    const t0 = nowMs();
    const rec = pushStep(
      'get_pos_record',
      findWhy('get_pos_record', 'Check if merchant has shared a POS record for verification.'),
      `bill_no=${dispute.bill_no} (stage ${stage})`
    );
    posOut = getPosRecordTool(dispute.bill_no, stage);
    hasCheckedPos = true;
    const notShared = 'status' in posOut && posOut.status === 'not shared yet';
    finishStep(
      rec,
      'done',
      posOut,
      t0,
      notShared
        ? { notice: 'POS record has not been shared yet.', noticeKind: 'info' }
        : undefined
    );
  }

  // --- STEP: check_customer_history ---
  {
    const t0 = nowMs();
    const shouldReuse = isStage2Rerun && Boolean(previousRun?.customer);
    const rec = pushStep(
      'check_customer_history',
      findWhy('check_customer_history', 'Review account age, recent claim count, and preferred language.'),
      `customer_id=${dispute.customer_id}`,
      shouldReuse ? 'reused' : 'running'
    );
    customerOut = shouldReuse && previousRun?.customer
      ? previousRun.customer
      : checkCustomerHistoryTool(dispute.customer_id);
    finishStep(rec, shouldReuse ? 'reused' : 'done', customerOut, t0);
  }

  // --- STEP: integrity_checks (code) ---
  {
    const t0 = nowMs();
    const rec = pushStep(
      'integrity_checks',
      findWhy('integrity_checks', 'Check item sum vs total, duplicate bill numbers, and prompt injection patterns.'),
      `bill_no=${dispute.bill_no}`
    );
    integrityOut = runIntegrityChecks(dispute, readBillOut ?? null, PAST_CASES, billRecord, isCustomUpload ? null : billRender);
    finishStep(
      rec,
      'done',
      integrityOut,
      t0,
      integrityOut.hasFlags
        ? {
            notice: `Integrity flag raised: ${integrityOut.flags.map((f) => f.flag).join(', ')}. Forces human Senior review.`,
            noticeKind: 'warning',
          }
        : undefined
    );
  }

  // --- STEP: check_conditions (code) ---
  {
    const t0 = nowMs();
    const rec = pushStep(
      'check_conditions',
      findWhy('check_conditions', 'Check every offer condition and calculate exact eligible discount in code.'),
      `offer_id=${offerOut.id} · ${'bill_printed_at' in posOut ? 'POS + Bill' : 'Bill only'}`
    );
    conditionsOut = checkConditions(offerOut, readBillOut ?? null, posOut, {
      forceDateUnreadable: renderBlursDate,
    });
    finishStep(rec, 'done', conditionsOut, t0, {
      notice: `Money calculation: ${conditionsOut.money.calculationLine}`,
      noticeKind: 'info',
    });
  }

  // --- STEP: search_past_cases (code) ---
  {
    const t0 = nowMs();
    const rec = pushStep(
      'search_past_cases',
      findWhy('search_past_cases', 'Rank past disputes by merchant + issue type, offer, and issue type.'),
      `merchant=${dispute.merchant_id}, offer=${dispute.offer_id}`
    );
    pastCasesOut = searchPastCases(
      dispute,
      offerOut,
      PAST_CASES,
      parsedStatementsOut ?? null,
      readBillOut ?? null,
      posOut
    );
    finishStep(rec, 'done', pastCasesOut, t0);
  }

  // --- STEP: assess_claims (Gemini) ---
  const authoritativeAmount = conditionsOut.anyFail ? 0 : conditionsOut.money.computedAmountRs;
  {
    const t0 = nowMs();
    const rec = pushStep(
      'assess_claims',
      findWhy('assess_claims', 'Evaluate claims against evidence, condition results, precedents, and exact terms.'),
      `${dispute.id} · code amount=${formatRs(authoritativeAmount)}`
    );
    try {
      const rawAssess = await assessClaimsTool({
        dispute,
        offer: offerOut,
        merchant,
        customer: customerOut,
        bill: readBillOut ?? null,
        posRecord: posOut,
        parsedStatements: parsedStatementsOut ?? null,
        conditionResults: conditionsOut,
        pastCases: pastCasesOut,
        integrity: integrityOut,
      });

      let overrideNotice: string | undefined;
      if (Math.round(rawAssess.amount_rs) !== Math.round(authoritativeAmount)) {
        overrideNotice = `Code override: Gemini returned ${formatRs(rawAssess.amount_rs)}, rules computed ${formatRs(authoritativeAmount)}. Code amount wins.`;
        rawAssess.gemini_amount_rs = rawAssess.amount_rs;
        rawAssess.amount_rs = authoritativeAmount;
        rawAssess.amount_overridden_by_code = true;
      }

      assessmentOut = rawAssess;
      finishStep(
        rec,
        'done',
        assessmentOut,
        t0,
        overrideNotice ? { notice: overrideNotice, noticeKind: 'override' } : undefined
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      failedGeminiSteps.push('assess_claims');
      const fallback = computeCodeDecision(conditionsOut);
      assessmentOut = {
        recommendation: fallback.recommendation,
        amount_rs: fallback.amount_rs,
        claim_checks: [],
        conflicts: [],
        quoted_terms: [],
        ambiguous_terms: [],
        summary: fallback.summary,
      };
      finishStep(rec, 'failed', { error: msg, code_fallback: assessmentOut }, t0, {
        notice: `Claim assessment failed; code-based fallback set: ${fallback.recommendation} (${formatRs(fallback.amount_rs)}). Routed to Senior review.`,
        noticeKind: 'error',
        error: msg,
      });
    }
  }

  // --- STEP: verify_quotes (code + at most 1 retry) ---
  {
    const t0 = nowMs();
    const rec = pushStep(
      'verify_quotes',
      findWhy('verify_quotes', 'Verify every quoted term appears word-for-word in the official offer terms.'),
      `${assessmentOut?.quoted_terms.length ?? 0} quote(s)`
    );
    if (!assessmentOut || failedGeminiSteps.includes('assess_claims')) {
      verifyQuotesOut = { verified: false, retried: false, results: [] };
      finishStep(rec, 'skipped', { reason: 'Skipped because assess_claims failed; using code-based fallback.' }, t0);
    } else {
      let check = verifyQuotes(offerOut, assessmentOut, false);
      if (!check.verified) {
        // One retry asking Gemini for exact quotes
        try {
          const retryAssess = await assessClaimsTool({
            dispute,
            offer: offerOut,
            merchant,
            customer: customerOut,
            bill: readBillOut ?? null,
            posRecord: posOut,
            parsedStatements: parsedStatementsOut ?? null,
            conditionResults: conditionsOut,
            pastCases: pastCasesOut,
            integrity: integrityOut,
            strictQuoteRetry: true,
          });
          if (Math.round(retryAssess.amount_rs) !== Math.round(authoritativeAmount)) {
            retryAssess.gemini_amount_rs = retryAssess.amount_rs;
            retryAssess.amount_rs = authoritativeAmount;
            retryAssess.amount_overridden_by_code = true;
          }
          assessmentOut = retryAssess;
          check = verifyQuotes(offerOut, assessmentOut, true);
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          failedGeminiSteps.push('assess_claims_retry');
          check = { ...check, retried: true };
          finishStep(rec, 'failed', check, t0, {
            notice: 'Quote retry failed. Applying non-verbatim penalty and routing to Senior review.',
            noticeKind: 'error',
            error: msg,
          });
          verifyQuotesOut = check;
        }
      }

      if (!verifyQuotesOut) {
        verifyQuotesOut = check;
        finishStep(
          rec,
          'done',
          verifyQuotesOut,
          t0,
          verifyQuotesOut.verified
            ? {
                notice: verifyQuotesOut.retried
                  ? 'Quotes matched verbatim after retry.'
                  : 'All quoted terms verified verbatim.',
                noticeKind: 'info',
              }
            : {
                notice: 'Quotes still not verbatim after retry. Confidence penalty applied.',
                noticeKind: 'warning',
              }
        );
      }
    }
  }

  // --- STEP: score_confidence (code) ---
  {
    const t0 = nowMs();
    const rec = pushStep(
      'score_confidence',
      findWhy('score_confidence', 'Compute deterministic confidence score from rules.json.'),
      `start=100, docs=${(readBillOut ? 1 : 0) + ('bill_printed_at' in posOut ? 1 : 0)}`
    );
    confidenceOut = scoreConfidence({
      checkConditions: conditionsOut,
      assessment: assessmentOut ?? null,
      verifyQuotes: verifyQuotesOut ?? null,
      pastCases: pastCasesOut,
      hasBillSource: Boolean(readBillOut),
      hasPosSource: 'bill_printed_at' in posOut,
      disputeMerchantId: dispute.merchant_id,
    });
    finishStep(rec, 'done', confidenceOut, t0, {
      notice: `Score: ${confidenceOut.score}/100 (${confidenceOut.deductions.length} deduction${confidenceOut.deductions.length === 1 ? '' : 's'})`,
      noticeKind: 'info',
    });
  }

  // --- STEP: route_case (code) ---
  {
    const t0 = nowMs();
    const rec = pushStep(
      'route_case',
      findWhy('route_case', 'Decide Routine review vs Senior review using rules.json thresholds.'),
      `conf=${confidenceOut.score}, val=${formatRs(Math.max(conditionsOut.money.computedAmountRs, authoritativeAmount))}`
    );
    routingOut = routeCase({
      confidence: confidenceOut,
      computedAmountRs: authoritativeAmount,
      recommendedAmountRs: assessmentOut?.amount_rs ?? authoritativeAmount,
      integrity: integrityOut,
      customer: customerOut,
      failedGeminiSteps,
    });
    finishStep(rec, 'done', routingOut, t0, {
      notice: `${routingOut.route} — ${routingOut.reasons.join('; ')}`,
      noticeKind: routingOut.route === 'Senior review' ? 'warning' : 'info',
    });
  }

  // --- STEP: draft_messages (Gemini) ---
  {
    const t0 = nowMs();
    const rec = pushStep(
      'draft_messages',
      findWhy('draft_messages', 'Draft customer reply in customer language/script and merchant reply in English.'),
      `customer=${customerOut.preferred_language}, merchant=English`
    );
    const decisiveTerm =
      assessmentOut?.quoted_terms[0]?.text ??
      offerOut.terms[0]?.text ??
      '';
    const finalRec = assessmentOut?.recommendation ?? (conditionsOut.anyFail ? 'merchant' : conditionsOut.anyUnknown ? 'need more evidence' : 'customer');
    try {
      messagesOut = await draftMessagesTool({
        dispute,
        offer: offerOut,
        merchant,
        customer: customerOut,
        recommendation: finalRec,
        amountRs: assessmentOut?.amount_rs ?? authoritativeAmount,
        calculationLine: conditionsOut.money.calculationLine,
        quotedTermText: decisiveTerm,
        summary: assessmentOut?.summary ?? 'Assessment pending human review due to earlier step failure.',
        stage,
        previousOutcome: previousRun?.assessment?.recommendation,
      });
      finishStep(rec, 'done', messagesOut, t0);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      failedGeminiSteps.push('draft_messages');
      // Re-route to Senior review since a Gemini step failed
      routingOut = routeCase({
        confidence: confidenceOut,
        computedAmountRs: authoritativeAmount,
        recommendedAmountRs: assessmentOut?.amount_rs ?? authoritativeAmount,
        integrity: integrityOut,
        customer: customerOut,
        failedGeminiSteps,
      });
      finishStep(rec, 'failed', { error: msg }, t0, {
        notice: 'Message drafting failed after retry. Reviewer can compose reply manually; case routed to Senior review.',
        noticeKind: 'error',
        error: msg,
      });
    }
  }

  // Optional Stage 2 "Why the decision changed" paragraph
  if (isStage2Rerun && previousRun) {
    try {
      const beforeText = `Recommendation: ${previousRun.assessment?.recommendation ?? 'unknown'}, Amount: ${formatRs(previousRun.assessment?.amount_rs ?? 0)}, Confidence: ${previousRun.confidence?.score ?? 0}, Conditions: ${(previousRun.checkConditions?.conditions ?? []).map((c) => `${c.condition}=${c.status}`).join(', ')}`;
      const afterText = `Recommendation: ${assessmentOut?.recommendation ?? 'unknown'}, Amount: ${formatRs(assessmentOut?.amount_rs ?? 0)}, Confidence: ${confidenceOut.score}, Conditions: ${conditionsOut.conditions.map((c) => `${c.condition}=${c.status}`).join(', ')}`;
      const exp = await explainChangeTool({
        dispute,
        beforeSummary: beforeText,
        afterSummary: afterText,
        merchantNote: dispute.stage_2_new_evidence?.merchant_note ?? '',
      });
      changeExplanation = exp.explanation;
    } catch {
      changeExplanation = `After the merchant shared the POS record and clear bill copy, the printed date and time became verifiable. Re-checking the offer conditions changed the outcome from ${previousRun.assessment?.recommendation ?? 'pending'} (${formatRs(previousRun.assessment?.amount_rs ?? 0)}) to ${assessmentOut?.recommendation ?? 'pending'} (${formatRs(assessmentOut?.amount_rs ?? 0)}).`;
    }
  }

  const finalResult: CaseRunResult = {
    stage,
    completedAt: new Date().toISOString(),
    steps,
    billDataUrl,
    billFileLabel,
    isCustomUpload,
    readBill: readBillOut,
    parsedStatements: parsedStatementsOut,
    offer: offerOut,
    merchant,
    posRecord: posOut,
    customer: customerOut,
    checkConditions: conditionsOut,
    integrity: integrityOut,
    pastCases: pastCasesOut,
    assessment: assessmentOut,
    verifyQuotes: verifyQuotesOut,
    confidence: confidenceOut,
    routing: routingOut,
    messages: messagesOut,
    waitingFor,
    planCorrections,
    adaptNotices,
    failedGeminiSteps,
    changeExplanation,
  };

  emit();
  return finalResult;
}
