import {
  createGeminiPostHandler,
  createUsageTracker,
  extractClientIp,
  type GuardResponse,
} from '../../server/geminiGuard';
import { getDisputeById, getOfferById } from './dataLoader';
import {
  canApproveProposedAction,
  runWhatIfTool,
  validateAssistantPlan,
} from './assistant';
import { checkConditions, computeMoney, scoreConfidence } from './rules';
import { getPosRecordTool } from './tools/recordTools';
import type { Offer, ReadBillOutput, TestCheckItem } from '../types';

export async function runAssistantAndGuardChecks(): Promise<TestCheckItem[]> {
  const checks: TestCheckItem[] = [];
  const d01 = getDisputeById('D-01')!;
  const beforeSnapshot = JSON.stringify(d01);

  // 1. what_if on D-01 with 2026-12-17 23:55 makes valid_days Pass and leaves real case unchanged
  try {
    const sim = runWhatIfTool(d01, 1, null, {
      printed_date: '2026-12-17',
      printed_time: '23:55',
    });
    const validDaysAfter = sim.after.conditions.find((c) => c.condition === 'valid_days')?.status ?? 'missing';
    const unchanged = JSON.stringify(d01) === beforeSnapshot;
    checks.push({
      name: 'what_if D-01 Thu 23:55 -> valid_days Pass (real case unchanged)',
      expected: 'Pass, unchanged',
      actual: `${validDaysAfter}, ${unchanged ? 'unchanged' : 'mutated'}`,
      passed: validDaysAfter === 'Pass' && unchanged,
    });
  } catch (err) {
    checks.push({
      name: 'what_if D-01 Thu 23:55 -> valid_days Pass (real case unchanged)',
      expected: 'Pass, unchanged',
      actual: err instanceof Error ? err.message : String(err),
      passed: false,
    });
  }

  // 2. what_if on D-01 with 2026-12-18 00:20 makes valid_days Fail
  try {
    const sim = runWhatIfTool(d01, 1, null, {
      printed_date: '2026-12-18',
      printed_time: '00:20',
    });
    const validDaysAfter = sim.after.conditions.find((c) => c.condition === 'valid_days')?.status ?? 'missing';
    checks.push({
      name: 'what_if D-01 Fri 00:20 -> valid_days Fail',
      expected: 'Fail',
      actual: validDaysAfter,
      passed: validDaysAfter === 'Fail',
    });
  } catch (err) {
    checks.push({
      name: 'what_if D-01 Fri 00:20 -> valid_days Fail',
      expected: 'Fail',
      actual: err instanceof Error ? err.message : String(err),
      passed: false,
    });
  }

  // 3. Assistant plan validator drops unknown tool and cuts 5 tool calls to 3
  const plan = validateAssistantPlan({
    intent: 'explain',
    tool_calls: [
      { tool: 'get_offer_terms', args: { offer_id: 'OFF-1' }, why: '1' },
      { tool: 'hack_database', args: {}, why: 'unknown' },
      { tool: 'get_evidence', args: { evidence_id: 'bill' }, why: '2' },
      { tool: 'explain_amount', args: {}, why: '3' },
      { tool: 'search_past_cases', args: {}, why: '4' },
      { tool: 'what_if', args: {}, why: '5' },
    ],
    needs_case_change: false,
  });
  const hasUnknown = plan.tool_calls.some((c) => (c.tool as string) === 'hack_database');
  const hasCorrection = Boolean(plan.planCorrectionNotice?.includes('Plan corrected by rules'));
  checks.push({
    name: 'Plan validator drops unknown tool and cuts 5 calls to 3',
    expected: '3 tools, no unknown, correction notice',
    actual: `${plan.tool_calls.length} tools, unknown=${hasUnknown}, notice=${hasCorrection}`,
    passed: plan.tool_calls.length === 3 && !hasUnknown && hasCorrection,
  });

  // 4. Proposed change_decision without a typed reason cannot be approved
  const approvalCheck = canApproveProposedAction(
    {
      type: 'change_decision',
      details: { outcome: 'merchant', amount_rs: 0 },
      reason: 'Model suggested change',
    },
    '   '
  );
  checks.push({
    name: 'Proposed change_decision without typed reason blocked',
    expected: 'allowed=false',
    actual: `allowed=${approvalCheck.allowed}`,
    passed: approvalCheck.allowed === false,
  });

  // 5. Server rejects unknown step name with 400 (direct handler test, no network)
  let statusCode = 0;
  let responseBody: unknown = null;
  const handler = createGeminiPostHandler({
    tracker: createUsageTracker(),
    executeGemini: async () => ({ ok: true }),
    logError: () => {},
  });
  const mockRes: GuardResponse = {
    status(code: number) {
      statusCode = code;
      return mockRes;
    },
    json(payload: unknown) {
      responseBody = payload;
    },
  };
  await handler(
    {
      body: { step: 'unknown_step_xyz', parts: [{ text: 'hi' }] },
      headers: { 'x-forwarded-for': '127.0.0.1' },
    },
    mockRes
  );
  checks.push({
    name: 'Server handler rejects unknown step with 400',
    expected: 'HTTP 400',
    actual: `HTTP ${statusCode} (${JSON.stringify(responseBody)})`,
    passed: statusCode === 400,
  });

  // 6. extractClientIp uses LAST X-Forwarded-For entry (anti-spoofing)
  const extractedIp = extractClientIp({
    headers: { 'x-forwarded-for': '1.2.3.4, 203.0.113.9' },
  });
  checks.push({
    name: 'X-Forwarded-For uses last proxy-appended IP',
    expected: '203.0.113.9',
    actual: extractedIp,
    passed: extractedIp === '203.0.113.9',
  });

  // 7. Stage-gated POS disclosure blocks Stage 2 POS in Stage 1
  const posS1 = getPosRecordTool(d01.bill_no, 1);
  checks.push({
    name: 'Stage 1 POS lookup hides Stage 2 POS record',
    expected: 'not shared yet',
    actual: 'status' in posS1 ? posS1.status : 'leaked',
    passed: 'status' in posS1 && posS1.status === 'not shared yet',
  });

  // 8. Overnight valid_time window (22:00-02:00)
  const baseOffer = getOfferById('OFF-1')!;
  const overnightOffer: Offer = {
    ...baseOffer,
    conditions: {
      ...baseOffer.conditions,
      valid_days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
      valid_time: { start: '22:00', end: '02:00' },
    },
  };
  const makeBillAt = (time: string): ReadBillOutput => ({
    merchant_name: 'Test',
    bill_no: 'B-TEST',
    printed_date: '2026-12-17',
    printed_time: time,
    order_type: 'Dine-in',
    table: 'T-1',
    covers: 2,
    items: [{ name: 'Chicken Karahi', qty: 1, amount_rs: 2000, category: 'food' }],
    total_rs: 2000,
    readability: { printed_date: 'clear', printed_time: 'clear', order_type: 'clear', items: 'clear', total_rs: 'clear' },
    written_instructions: [],
  });
  const passLate = checkConditions(overnightOffer, makeBillAt('23:30'), undefined).conditions.find((c) => c.condition === 'valid_time')?.status;
  const passEarly = checkConditions(overnightOffer, makeBillAt('01:15'), undefined).conditions.find((c) => c.condition === 'valid_time')?.status;
  const failOut = checkConditions(overnightOffer, makeBillAt('03:00'), undefined).conditions.find((c) => c.condition === 'valid_time')?.status;
  checks.push({
    name: 'Overnight valid_time (22:00-02:00) handles 23:30, 01:15, 03:00',
    expected: 'Pass, Pass, Fail',
    actual: `${passLate}, ${passEarly}, ${failOut}`,
    passed: passLate === 'Pass' && passEarly === 'Pass' && failOut === 'Fail',
  });

  // 9. BOGO missing named item flags mismatch instead of silent Rs 0
  const bogoOffer: Offer = {
    ...baseOffer,
    discount: { type: 'bogo', value: 0, max_discount_rs: 0, applies_to: 'all_food' },
    conditions: { ...baseOffer.conditions, required_items: { 'Special Burger': 1 } },
  };
  const bogoMoney = computeMoney(bogoOffer, makeBillAt('20:00'));
  checks.push({
    name: 'BOGO flags mismatch when named item is missing',
    expected: 'bogoMissingItem set + BOGO mismatch line',
    actual: `missing=${bogoMoney.bogoMissingItem ?? 'none'}`,
    passed: Boolean(bogoMoney.bogoMissingItem) && bogoMoney.calculationLine.includes('BOGO mismatch'),
  });

  // 10. Zero quoted terms scores differently from failed quote verification
  const dummyConds = checkConditions(baseOffer, makeBillAt('20:00'), undefined);
  const noQuotesScore = scoreConfidence({
    checkConditions: dummyConds,
    assessment: null,
    verifyQuotes: { verified: false, retried: false, results: [] },
    pastCases: { issueType: 'refused_without_reason', matches: [] },
    hasBillSource: true,
    hasPosSource: true,
    disputeMerchantId: baseOffer.merchant_id,
  }).score;
  const failedQuotesScore = scoreConfidence({
    checkConditions: dummyConds,
    assessment: null,
    verifyQuotes: {
      verified: false,
      retried: true,
      results: [{ term_id: 'T1', text: 'wrong', exact_match: false, actual_term_text: 'right' }],
    },
    pastCases: { issueType: 'refused_without_reason', matches: [] },
    hasBillSource: true,
    hasPosSource: true,
    disputeMerchantId: baseOffer.merchant_id,
  }).score;
  checks.push({
    name: 'Zero quoted terms scores differently from failed quote verification',
    expected: 'noQuotesScore > failedQuotesScore',
    actual: `noQuotes=${noQuotesScore}, failedQuotes=${failedQuotesScore}`,
    passed: noQuotesScore > failedQuotesScore,
  });

  return checks;
}
