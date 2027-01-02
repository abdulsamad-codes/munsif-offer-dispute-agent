export interface Merchant {
  id: string;
  name: string;
  area: string;
  type: string;
  opening_hours: string;
  pos_notes: string;
  disputes_last_90_days: number;
  upheld_for_customer: number;
  upheld_for_merchant: number;
}

export interface OfferTerm {
  id: string;
  text: string;
}

export interface Offer {
  id: string;
  merchant_id: string;
  title: string;
  discount: {
    type: 'percent' | 'fixed' | 'free_item' | 'bogo';
    value: number;
    max_discount_rs: number;
    applies_to: string;
  };
  conditions: {
    valid_days: string[];
    valid_time: { start: string; end: string } | null;
    min_spend_rs: number;
    excluded_items: string[];
    dine_in_only: boolean;
    one_per_bill: boolean;
    valid_from: string;
    valid_until: string;
    required_items?: Record<string, number>;
    min_guests?: number;
  };
  terms: OfferTerm[];
}

export interface Customer {
  id: string;
  account_age_days: number;
  claims_last_30_days: number;
  disputes_total: number;
  disputes_upheld_for_customer: number;
  preferred_language: string;
}

export interface PastCase {
  id: string;
  date: string;
  merchant_id: string;
  offer_id: string;
  customer_id: string;
  issue_type: string;
  summary: string;
  outcome: 'customer' | 'merchant';
  decided_by: string;
  reason: string;
  prevention_note?: string;
  bill_no?: string;
}

export interface BillItem {
  name: string;
  qty: number;
  unit_price: number;
  category: string;
}

export interface BillRenderOptions {
  blur_date?: boolean;
  crop_top?: number;
  rotate?: number;
  slight_blur?: boolean;
  handwritten_note?: string;
}

export interface BillRender {
  file: string;
  options: BillRenderOptions;
  used_in: string;
}

export interface BillRecord {
  bill_no: string;
  merchant_id: string;
  printed_at: string;
  order_type: string;
  table: string | null;
  covers: number | null;
  items: BillItem[];
  total_rs: number;
  payment: string;
  renders: BillRender[];
}

export interface PosRecord {
  bill_no: string;
  merchant_id: string;
  order_opened_at: string;
  bill_printed_at: string;
  order_type: string;
  table: string | null;
  total_rs: number;
  shared: 'stage_1' | 'stage_2';
  note?: string;
}

export interface ExpectedOutcome {
  lean?: string;
  decision?: string;
  amount_rs?: number;
  quote?: string;
  note?: string;
}

export interface Dispute {
  id: string;
  label: string;
  merchant_id: string;
  offer_id: string;
  customer_id: string;
  bill_no: string;
  submitted_at: string;
  customer_statement: {
    language: string;
    text: string;
  };
  merchant_statement: {
    language: string;
    text: string;
  };
  stage_1_evidence: string[];
  stage_2_new_evidence?: {
    arrives: string;
    items: string[];
    merchant_note: string;
  };
  expected: {
    stage_1: ExpectedOutcome;
    stage_2?: ExpectedOutcome;
  };
}

export interface RulesConfig {
  always_human_approval: boolean;
  escalate_if: {
    confidence_below: number;
    claimed_or_computed_value_rs_at_least: number;
    integrity_flags: string[];
    customer_claims_last_30_days_at_least: number;
    any_gemini_step_failed: boolean;
  };
  confidence_start: number;
  deductions: {
    required_field_unreadable: number;
    unresolved_conflict_each: number;
    unresolved_conflict_max: number;
    ambiguous_term: number;
    fewer_than_two_document_sources: number;
    precedent_points_other_way: number;
    quote_not_verbatim_after_retry: number;
    statement_contradicted_by_documents: number;
  };
  confidence_min: number;
  confidence_max: number;
  repeated_problem_threshold: number;
}

export type ToolName =
  | 'plan'
  | 'read_bill'
  | 'parse_statements'
  | 'get_offer_terms'
  | 'get_merchant_record'
  | 'get_pos_record'
  | 'check_customer_history'
  | 'request_evidence'
  | 'check_conditions'
  | 'integrity_checks'
  | 'search_past_cases'
  | 'assess_claims'
  | 'verify_quotes'
  | 'score_confidence'
  | 'route_case'
  | 'draft_messages';

export type StepStatus = 'running' | 'done' | 'failed' | 'skipped' | 'reused';

export interface AgentStepRecord {
  stepNumber: number;
  tool: ToolName;
  why: string;
  inputSummary: string;
  output: unknown;
  status: StepStatus;
  durationMs: number;
  notice?: string;
  noticeKind?: 'info' | 'adapt' | 'correction' | 'override' | 'warning' | 'error';
  error?: string;
}

export type ReadabilityLevel = 'clear' | 'partly readable' | 'unreadable';

export interface ExtractedBillItem {
  name: string;
  qty: number;
  amount_rs: number;
  category: 'food' | 'drinks' | 'desserts' | 'chai' | 'cakes' | 'custom cakes' | 'other';
}

export interface ReadBillOutput {
  merchant_name: string | null;
  bill_no: string | null;
  printed_date: string | null;
  printed_time: string | null;
  order_type: string | null;
  table: string | null;
  covers: number | null;
  items: ExtractedBillItem[];
  total_rs: number | null;
  readability: Record<string, ReadabilityLevel>;
  written_instructions: string[];
  raw_text_seen?: string;
}

export interface ParsedClaim {
  id: string;
  side: 'customer' | 'merchant';
  claim: string;
  type: 'fact' | 'amount' | 'request';
}

export interface ParsedStatement {
  language: string;
  english_translation: string;
  claims: ParsedClaim[];
}

export interface ParseStatementsOutput {
  customer: ParsedStatement;
  merchant: ParsedStatement;
}

export type ConditionStatus = 'Pass' | 'Fail' | 'Unknown';

export interface ConditionCheck {
  condition: string;
  label: string;
  status: ConditionStatus;
  evidence: string;
  requiredField?: string;
  source?: string;
}

export interface MoneyCalculation {
  eligibleBaseRs: number;
  eligibleItemsSummary: string;
  excludedItemsSummary: string;
  computedAmountRs: number;
  calculationLine: string;
  capRs: number | null;
  appliesTo: string;
  bogoMissingItem?: string;
}

export interface CheckConditionsOutput {
  conditions: ConditionCheck[];
  allPass: boolean;
  anyFail: boolean;
  anyUnknown: boolean;
  money: MoneyCalculation;
  effectiveDateTime: string | null;
  effectiveDateSource: 'pos_record' | 'bill_photo' | 'none';
  effectiveWeekday: string | null;
}

export interface IntegrityFlag {
  flag: 'edited_total' | 'duplicate_bill' | 'prompt_injection';
  detail: string;
  evidence: string;
}

export interface IntegrityChecksOutput {
  flags: IntegrityFlag[];
  hasFlags: boolean;
}

export interface RankedPastCase extends PastCase {
  matchReason: string;
  rankScore: number;
}

export interface SearchPastCasesOutput {
  issueType: string;
  matches: RankedPastCase[];
}

export interface ClaimCheck {
  claim_id: string;
  verdict: 'supported' | 'contradicted' | 'not enough evidence';
  evidence_refs: string[];
  explanation: string;
}

export interface ConflictItem {
  between: string;
  detail: string;
  resolved: boolean;
}

export interface QuotedTerm {
  term_id: string;
  text: string;
}

export interface AssessClaimsOutput {
  recommendation: 'customer' | 'merchant' | 'split' | 'need more evidence';
  amount_rs: number;
  claim_checks: ClaimCheck[];
  conflicts: ConflictItem[];
  quoted_terms: QuotedTerm[];
  ambiguous_terms: string[];
  summary: string;
  gemini_amount_rs?: number;
  amount_overridden_by_code?: boolean;
}

export interface VerifyQuotesOutput {
  verified: boolean;
  retried: boolean;
  results: Array<{
    term_id: string;
    text: string;
    exact_match: boolean;
    actual_term_text: string | null;
  }>;
}

export interface ConfidenceDeduction {
  reason: string;
  amount: number;
}

export interface ScoreConfidenceOutput {
  rawScore: number;
  score: number;
  deductions: ConfidenceDeduction[];
  documentSourcesCount: number;
}

export interface RouteCaseOutput {
  route: 'Senior review' | 'Routine review';
  reasons: string[];
  alwaysHumanApproval: boolean;
}

export interface DraftMessagesOutput {
  customer_language: string;
  customer_message: string;
  merchant_message: string;
}

export interface WaitingItem {
  id: string;
  label: string;
  requestedAt: string;
  resolved: boolean;
  resolvedAt?: string;
}

export interface AuditEntry {
  id: string;
  who: string;
  what: string;
  when: string;
  before?: string;
  after?: string;
  reason?: string;
  superseded?: boolean;
  stage?: 1 | 2;
}

export interface InboxMessage {
  id: string;
  caseId: string;
  stage: 1 | 2;
  recipient: 'customer' | 'merchant';
  recipientName: string;
  language: string;
  subject: string;
  body: string;
  decisionSummary: string;
  sentAt: string;
}

export interface CaseRunResult {
  stage: 1 | 2;
  completedAt: string;
  steps: AgentStepRecord[];
  billDataUrl: string;
  billFileLabel: string;
  isCustomUpload: boolean;
  readBill?: ReadBillOutput;
  parsedStatements?: ParseStatementsOutput;
  offer?: Offer;
  merchant?: Merchant;
  posRecord?: PosRecord | { status: 'not shared yet' };
  customer?: Customer;
  checkConditions?: CheckConditionsOutput;
  integrity?: IntegrityChecksOutput;
  pastCases?: SearchPastCasesOutput;
  assessment?: AssessClaimsOutput;
  verifyQuotes?: VerifyQuotesOutput;
  confidence?: ScoreConfidenceOutput;
  routing?: RouteCaseOutput;
  messages?: DraftMessagesOutput;
  waitingFor: WaitingItem[];
  planCorrections: string[];
  adaptNotices: string[];
  failedGeminiSteps: string[];
  changeExplanation?: string;
}

export interface CaseState {
  disputeId: string;
  stage: 1 | 2;
  status: 'unreviewed' | 'running' | 'pending_review' | 'approved' | 'changed' | 'more_evidence';
  stage1Result: CaseRunResult | null;
  stage2Result: CaseRunResult | null;
  activeResult: CaseRunResult | null;
  finalDecision?: {
    outcome: 'customer' | 'merchant' | 'split' | 'need more evidence';
    amountRs: number;
    reason: string;
    decidedBy: string;
    decidedAt: string;
    stage: 1 | 2;
  };
  customBillDataUrl?: string;
  customBillFileName?: string;
  auditLog: AuditEntry[];
}

export interface RepeatedProblemGroup {
  key: string;
  merchantId: string;
  merchantName: string;
  issueType: string;
  cases: Array<{
    id: string;
    source: 'past_case' | 'current_dispute';
    date: string;
    summary: string;
    outcome: string;
  }>;
  preventionIdea?: string;
  loadingIdea?: boolean;
  ideaError?: string;
}

export interface TestCheckItem {
  name: string;
  expected: string;
  actual: string;
  passed: boolean;
}

export interface TestCaseResult {
  key: string;
  label: string;
  disputeId: string;
  stage: 1 | 2;
  checks: TestCheckItem[];
  passedAll: boolean;
  durationMs: number;
  error?: string;
  runResult?: CaseRunResult;
}

export interface ServerInfo {
  model: string;
  provider: 'Gemini API' | 'Vertex AI';
  location: string;
  platform: 'Cloud Run' | 'Vercel' | 'local';
  calls_last_hour: number;
}

export type AssistantToolName =
  | 'get_offer_terms'
  | 'get_evidence'
  | 'search_past_cases'
  | 'explain_amount'
  | 'what_if'
  | 'draft_reply';

export type AssistantIntent = 'explain' | 'what_if' | 'draft' | 'action' | 'other';

export interface AssistantPlannedToolCall {
  tool: AssistantToolName;
  args: Record<string, unknown>;
  why: string;
}

export interface AssistantPlan {
  intent: AssistantIntent;
  tool_calls: AssistantPlannedToolCall[];
  needs_case_change: boolean;
  planCorrectionNotice?: string;
}

export interface AssistantToolCallRecord {
  tool: AssistantToolName;
  why: string;
  args: Record<string, unknown>;
  output: unknown;
  durationMs: number;
  error?: string;
}

export type AssistantProposedActionType =
  | 'change_decision'
  | 'request_evidence'
  | 'use_redrafted_message';

export interface AssistantProposedAction {
  type: AssistantProposedActionType;
  details: Record<string, unknown>;
  reason: string;
  status?: 'pending' | 'approved' | 'dismissed';
}

export interface AssistantQuotedTermResult {
  term_id: string;
  text: string;
  verified: boolean;
  actual_term_text: string | null;
}

export interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  intent?: AssistantIntent;
  planCorrectionNotice?: string;
  toolCalls?: AssistantToolCallRecord[];
  evidenceRefs?: string[];
  quotedTerms?: AssistantQuotedTermResult[];
  proposedAction?: AssistantProposedAction | null;
  error?: string;
}

export interface AssistantCaseChat {
  messages: AssistantMessage[];
  questionsUsed: number;
  loading: boolean;
}

export interface SavedRunEntry {
  key: string;
  disputeId: string;
  stage: 1 | 2;
  savedAt: string;
  runResult: CaseRunResult;
}

export interface SessionDispute extends Dispute {
  isSessionCreated?: boolean;
  sessionBill?: BillRecord;
}

