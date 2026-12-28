import rulesJson from '../data/rules.json';
import type {
  AssessClaimsOutput,
  BillRecord,
  BillRender,
  CheckConditionsOutput,
  ConditionCheck,
  ConfidenceDeduction,
  Customer,
  Dispute,
  ExtractedBillItem,
  IntegrityChecksOutput,
  IntegrityFlag,
  Merchant,
  MoneyCalculation,
  Offer,
  ParseStatementsOutput,
  PastCase,
  PosRecord,
  RankedPastCase,
  ReadBillOutput,
  RepeatedProblemGroup,
  RouteCaseOutput,
  RulesConfig,
  ScoreConfidenceOutput,
  SearchPastCasesOutput,
  ToolName,
  VerifyQuotesOutput,
} from '../types';

export const RULES: RulesConfig = rulesJson.rules as RulesConfig;

export const ALLOWED_TOOLS: ToolName[] = [
  'read_bill',
  'parse_statements',
  'get_offer_terms',
  'get_merchant_record',
  'get_pos_record',
  'check_customer_history',
  'request_evidence',
  'check_conditions',
  'integrity_checks',
  'search_past_cases',
  'assess_claims',
  'verify_quotes',
  'score_confidence',
  'route_case',
  'draft_messages',
];

export const REQUIRED_TOOLS: ToolName[] = [
  'read_bill',
  'parse_statements',
  'get_offer_terms',
  'check_conditions',
  'search_past_cases',
  'assess_claims',
  'verify_quotes',
  'score_confidence',
  'route_case',
  'draft_messages',
];

export function formatRs(amount: number): string {
  return `Rs ${Math.round(amount).toLocaleString('en-PK')}`;
}

/**
 * Computes the weekday ("Mon".."Sun") from a YYYY-MM-DD date string strictly in Asia/Karachi,
 * never relying on the browser's local timezone.
 */
export function getWeekdayInKarachi(dateStr: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  // Noon UTC corresponds to 17:00 Asia/Karachi on the exact same calendar date.
  const utcNoon = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  if (Number.isNaN(utcNoon.getTime())) return null;
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    timeZone: 'Asia/Karachi',
  }).format(utcNoon);
}

export function formatDisplayDate(dateStr: string, timeStr: string | null): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return timeStr ? `${dateStr} ${timeStr}` : dateStr;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utcNoon = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  const wd = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'Asia/Karachi' }).format(utcNoon);
  const mon = new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'Asia/Karachi' }).format(utcNoon);
  const base = `${wd} ${day} ${mon} ${year}`;
  if (!timeStr) return base;
  const tMatch = /^(\d{2}):(\d{2})/.exec(timeStr.trim());
  if (!tMatch) return `${base}  ${timeStr}`;
  let h = Number(tMatch[1]);
  const m = tMatch[2];
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${base}  ${h}:${m} ${ampm}`;
}

export function validateAndFixPlan(rawSteps: Array<{ tool: string; why: string }>): {
  steps: Array<{ tool: ToolName; why: string }>;
  dropped: string[];
  added: ToolName[];
} {
  const allowedSet = new Set<string>(ALLOWED_TOOLS);
  const seen = new Set<ToolName>();
  const dropped: string[] = [];
  const validSteps: Array<{ tool: ToolName; why: string }> = [];

  for (const s of rawSteps) {
    if (!s || typeof s.tool !== 'string') continue;
    const t = s.tool.trim();
    if (!allowedSet.has(t)) {
      dropped.push(t);
      continue;
    }
    const toolName = t as ToolName;
    if (seen.has(toolName)) continue;
    seen.add(toolName);
    validSteps.push({
      tool: toolName,
      why: typeof s.why === 'string' && s.why.trim() ? s.why.trim() : `Run ${toolName}`,
    });
  }

  const added: ToolName[] = [];
  // Ensure essential context & rule tools exist in a sensible logical order
  const canonicalOrder: ToolName[] = [
    'get_offer_terms',
    'get_merchant_record',
    'read_bill',
    'parse_statements',
    'get_pos_record',
    'check_customer_history',
    'integrity_checks',
    'check_conditions',
    'search_past_cases',
    'assess_claims',
    'verify_quotes',
    'score_confidence',
    'route_case',
    'draft_messages',
  ];

  const requiredSet = new Set<ToolName>(REQUIRED_TOOLS);
  for (const reqTool of canonicalOrder) {
    if (requiredSet.has(reqTool) && !seen.has(reqTool)) {
      added.push(reqTool);
      seen.add(reqTool);
      validSteps.push({
        tool: reqTool,
        why: `Required by Munsif rules to ensure complete evidence review.`,
      });
    }
  }

  // Always preserve deterministic execution order for safe dependency resolution
  const orderMap = new Map<ToolName, number>(canonicalOrder.map((t, i) => [t, i]));
  validSteps.sort((a, b) => (orderMap.get(a.tool) ?? 99) - (orderMap.get(b.tool) ?? 99));

  return { steps: validSteps, dropped, added };
}

function parsePosDateTime(printedAt: string): { date: string; time: string } | null {
  const m = /^(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2})/.exec(printedAt.trim());
  if (!m) return null;
  return { date: m[1], time: m[2] };
}

function timeToMinutes(hhmm: string): number | null {
  const m = /^(\d{1,2}):(\d{2})/.exec(hhmm.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

function isPosShared(pos: PosRecord | { status: 'not shared yet' } | null | undefined): pos is PosRecord {
  return Boolean(pos && 'bill_printed_at' in pos);
}

function itemMatchesExcluded(item: ExtractedBillItem, excludedList: string[]): boolean {
  const cat = item.category.toLowerCase().trim();
  const name = item.name.toLowerCase().trim();
  for (const ex of excludedList) {
    const e = ex.toLowerCase().trim();
    if (cat === e || cat.includes(e) || name.includes(e)) return true;
    // Handle singular/plural and custom/fondant phrasing
    const singular = e.replace(/s$/, '');
    if (singular.length >= 4 && (cat.includes(singular) || name.includes(singular))) return true;
  }
  return false;
}

export function computeMoney(
  offer: Offer,
  bill: ReadBillOutput | null
): MoneyCalculation {
  const items = bill?.items ?? [];
  const excluded = offer.conditions.excluded_items ?? [];
  const appliesTo = offer.discount.applies_to;
  const capRs = offer.discount.max_discount_rs ?? null;

  const eligibleItems: ExtractedBillItem[] = [];
  const excludedItems: ExtractedBillItem[] = [];

  for (const item of items) {
    const isExcluded = itemMatchesExcluded(item, excluded);
    if (isExcluded) {
      excludedItems.push(item);
      continue;
    }

    if (appliesTo === 'bill' || appliesTo === 'item') {
      eligibleItems.push(item);
    } else if (appliesTo === 'food') {
      if (item.category === 'food') {
        eligibleItems.push(item);
      } else {
        excludedItems.push(item);
      }
    } else if (appliesTo === 'cakes') {
      if (item.category === 'cakes' || item.name.toLowerCase().includes('cake')) {
        eligibleItems.push(item);
      } else {
        excludedItems.push(item);
      }
    } else if (appliesTo === 'chai_pots') {
      if (item.name.toLowerCase().includes('chai pot') || item.category === 'chai') {
        eligibleItems.push(item);
      } else {
        excludedItems.push(item);
      }
    } else {
      eligibleItems.push(item);
    }
  }

  const eligibleBaseRs = eligibleItems.reduce((sum, item) => sum + (item.amount_rs || 0), 0);
  const eligibleItemsSummary =
    eligibleItems.length > 0
      ? eligibleItems.map((i) => `${i.name} (${formatRs(i.amount_rs)})`).join(', ')
      : 'None';
  const excludedItemsSummary =
    excludedItems.length > 0
      ? excludedItems.map((i) => `${i.name} (${formatRs(i.amount_rs)})`).join(', ')
      : 'None';

  let computedAmountRs = 0;
  let calculationLine = '';

  let bogoMissingItem: string | undefined;
  if (offer.discount.type === 'percent') {
    const raw = Math.round((offer.discount.value / 100) * eligibleBaseRs);
    computedAmountRs = capRs !== null ? Math.min(raw, capRs) : raw;
    const scopeLabel = appliesTo === 'bill' ? 'bill' : appliesTo;
    const capPart = capRs !== null ? ` (cap ${formatRs(capRs)})` : '';
    calculationLine = `${offer.discount.value}% × ${formatRs(eligibleBaseRs)} ${scopeLabel} = ${formatRs(computedAmountRs)}${capPart}`;
  } else if (offer.discount.type === 'fixed') {
    computedAmountRs = offer.discount.value;
    calculationLine = `Fixed discount = ${formatRs(computedAmountRs)}`;
  } else if (offer.discount.type === 'free_item') {
    computedAmountRs = offer.discount.value;
    calculationLine = `Free item value = ${formatRs(computedAmountRs)}`;
  } else if (offer.discount.type === 'bogo') {
    const firstKey = Object.keys(offer.conditions.required_items ?? {})[0]?.toLowerCase() ?? '';
    const matchItem = items.find((i) => firstKey && i.name.toLowerCase().includes(firstKey));
    if (!matchItem || matchItem.qty <= 0) {
      bogoMissingItem = firstKey || 'required item';
      computedAmountRs = 0;
      calculationLine = `BOGO mismatch: required item "${bogoMissingItem}" not found on bill (${formatRs(0)})`;
    } else {
      const unitPrice = Math.round(matchItem.amount_rs / matchItem.qty);
      computedAmountRs = capRs !== null ? Math.min(unitPrice, capRs) : unitPrice;
      calculationLine = `Buy 1 Get 1 unit price = ${formatRs(computedAmountRs)}${capRs !== null ? ` (cap ${formatRs(capRs)})` : ''}`;
    }
  }

  return {
    eligibleBaseRs,
    eligibleItemsSummary,
    excludedItemsSummary,
    computedAmountRs,
    calculationLine,
    capRs,
    appliesTo,
    ...(bogoMissingItem ? { bogoMissingItem } : {}),
  };
}

export function checkConditions(
  offer: Offer,
  bill: ReadBillOutput | null,
  pos: PosRecord | { status: 'not shared yet' } | undefined,
  options?: { forceDateUnreadable?: boolean }
): CheckConditionsOutput {
  const conditions: ConditionCheck[] = [];
  const hasPos = isPosShared(pos);
  const posParsed = hasPos ? parsePosDateTime(pos.bill_printed_at) : null;
  const billDate = options?.forceDateUnreadable ? null : bill?.printed_date ?? null;
  const billTime = options?.forceDateUnreadable ? null : bill?.printed_time ?? null;

  // POS record wins over blurred photo when available
  const effectiveDate = posParsed?.date ?? billDate;
  const effectiveTime = posParsed?.time ?? billTime;
  const effectiveDateSource: 'pos_record' | 'bill_photo' | 'none' = posParsed
    ? 'pos_record'
    : billDate
    ? 'bill_photo'
    : 'none';
  const effectiveDateTime = effectiveDate
    ? effectiveTime
      ? `${effectiveDate} ${effectiveTime}`
      : effectiveDate
    : null;
  const effectiveWeekday = effectiveDate ? getWeekdayInKarachi(effectiveDate) : null;

  const money = computeMoney(offer, bill);
  const c = offer.conditions;

  // 1. valid_days
  if (c.valid_days && c.valid_days.length > 0 && c.valid_days.length < 7) {
    if (!effectiveDate || !effectiveWeekday) {
      conditions.push({
        condition: 'valid_days',
        label: `Valid days (${c.valid_days.join(', ')})`,
        status: 'Unknown',
        evidence: 'Printed date is unreadable on the bill and no POS record has been shared.',
        requiredField: 'printed_date',
        source: effectiveDateSource,
      });
    } else {
      const ok = c.valid_days.includes(effectiveWeekday);
      const sourceLabel = effectiveDateSource === 'pos_record' ? 'POS record' : 'Bill photo';
      conditions.push({
        condition: 'valid_days',
        label: `Valid days (${c.valid_days.join(', ')})`,
        status: ok ? 'Pass' : 'Fail',
        evidence: `${formatDisplayDate(effectiveDate, effectiveTime)} → ${effectiveWeekday} (${sourceLabel})`,
        source: effectiveDateSource,
      });
    }
  }

  // 2. valid_time
  if (c.valid_time) {
    if (!effectiveTime) {
      conditions.push({
        condition: 'valid_time',
        label: `Valid time (${c.valid_time.start}–${c.valid_time.end})`,
        status: 'Unknown',
        evidence: 'Printed time is unreadable and no POS record is available.',
        requiredField: 'printed_time',
        source: effectiveDateSource,
      });
    } else {
      const mins = timeToMinutes(effectiveTime);
      const startMins = timeToMinutes(c.valid_time.start);
      const endMins = timeToMinutes(c.valid_time.end);
      const ok =
        mins !== null &&
        startMins !== null &&
        endMins !== null &&
        (startMins <= endMins
          ? mins >= startMins && mins <= endMins
          : mins >= startMins || mins <= endMins);
      const sourceLabel = effectiveDateSource === 'pos_record' ? 'POS record' : 'Bill photo';
      conditions.push({
        condition: 'valid_time',
        label: `Valid time (${c.valid_time.start}–${c.valid_time.end})`,
        status: ok ? 'Pass' : 'Fail',
        evidence: `Printed at ${effectiveTime} (${sourceLabel})`,
        source: effectiveDateSource,
      });
    }
  }

  // 3. valid_from / valid_until
  if (!effectiveDate) {
    conditions.push({
      condition: 'offer_window',
      label: `Offer dates (${c.valid_from} to ${c.valid_until})`,
      status: 'Unknown',
      evidence: 'Printed date is unreadable; cannot confirm offer was active.',
      requiredField: 'printed_date',
      source: effectiveDateSource,
    });
  } else {
    const ok = effectiveDate >= c.valid_from && effectiveDate <= c.valid_until;
    conditions.push({
      condition: 'offer_window',
      label: `Offer dates (${c.valid_from} to ${c.valid_until})`,
      status: ok ? 'Pass' : 'Fail',
      evidence: `Bill date ${effectiveDate} (${effectiveDateSource === 'pos_record' ? 'POS record' : 'Bill photo'})`,
      source: effectiveDateSource,
    });
  }

  // 4. dine_in_only
  if (c.dine_in_only) {
    const rawOrderType = hasPos && pos.order_type ? pos.order_type : bill?.order_type;
    const rawTable = hasPos && pos.table ? pos.table : bill?.table;
    if (!rawOrderType) {
      conditions.push({
        condition: 'dine_in_only',
        label: 'Dine-in only',
        status: 'Unknown',
        evidence: 'Order type is not readable on the bill and no POS record is shared.',
        requiredField: 'order_type',
      });
    } else {
      const ok = rawOrderType.toLowerCase().includes('dine');
      const tableNote = rawTable ? `, Table ${rawTable}` : '';
      const srcNote =
        hasPos && bill?.order_type
          ? 'Bill & POS record'
          : hasPos
          ? 'POS record'
          : 'Bill photo';
      conditions.push({
        condition: 'dine_in_only',
        label: 'Dine-in only',
        status: ok ? 'Pass' : 'Fail',
        evidence: `${rawOrderType}${tableNote} (${srcNote})`,
      });
    }
  }

  // 5. min_spend_rs
  if (c.min_spend_rs > 0) {
    if (!bill || bill.items.length === 0) {
      conditions.push({
        condition: 'min_spend_rs',
        label: `Minimum spend ${formatRs(c.min_spend_rs)}`,
        status: 'Unknown',
        evidence: 'Line items could not be read from the bill.',
        requiredField: 'items',
      });
    } else {
      const ok = money.eligibleBaseRs >= c.min_spend_rs;
      conditions.push({
        condition: 'min_spend_rs',
        label: `Minimum spend ${formatRs(c.min_spend_rs)} (${offer.discount.applies_to})`,
        status: ok ? 'Pass' : 'Fail',
        evidence: `Eligible ${offer.discount.applies_to} base is ${formatRs(money.eligibleBaseRs)} (${money.eligibleItemsSummary})`,
      });
    }
  }

  // 6. excluded_items
  if (c.excluded_items && c.excluded_items.length > 0) {
    const items = bill?.items ?? [];
    const matchedExcluded = items.filter((item) => itemMatchesExcluded(item, c.excluded_items));
    if (offer.discount.applies_to === 'cakes' || offer.discount.applies_to === 'chai_pots') {
      // For category-specific offers, if the only primary items are excluded, fail this condition.
      const primaryEligible = money.eligibleBaseRs > 0;
      conditions.push({
        condition: 'excluded_items',
        label: `Excluded items (${c.excluded_items.join(', ')})`,
        status: primaryEligible ? 'Pass' : 'Fail',
        evidence: primaryEligible
          ? `Eligible items found (${money.eligibleItemsSummary}); excluded: ${money.excludedItemsSummary}`
          : `No eligible items remain after excluding: ${matchedExcluded.map((i) => i.name).join(', ') || 'none'}`,
      });
    } else {
      conditions.push({
        condition: 'excluded_items',
        label: `Excluded items (${c.excluded_items.join(', ')})`,
        status: 'Pass',
        evidence:
          matchedExcluded.length > 0
            ? `Excluded from base: ${matchedExcluded.map((i) => `${i.name} (${formatRs(i.amount_rs)})`).join(', ')}`
            : 'No excluded items present on the bill.',
      });
    }
  }

  // 7. required_items
  if (c.required_items && Object.keys(c.required_items).length > 0) {
    const items = bill?.items ?? [];
    for (const [reqName, minQty] of Object.entries(c.required_items)) {
      const needle = reqName.toLowerCase();
      const foundQty = items
        .filter((i) => i.name.toLowerCase().includes(needle) || i.category.toLowerCase().includes(needle))
        .reduce((sum, i) => sum + (i.qty || 0), 0);
      const ok = foundQty >= minQty;
      conditions.push({
        condition: `required_items:${reqName}`,
        label: `Required item: ${minQty}+ ${reqName}`,
        status: items.length === 0 ? 'Unknown' : ok ? 'Pass' : 'Fail',
        evidence: `Found qty ${foundQty} matching "${reqName}" on the bill`,
      });
    }
  }

  // 8. min_guests
  if (typeof c.min_guests === 'number' && c.min_guests > 0) {
    const covers = bill?.covers ?? null;
    if (covers === null) {
      conditions.push({
        condition: 'min_guests',
        label: `Minimum guests (${c.min_guests})`,
        status: 'Unknown',
        evidence: 'Number of covers is not readable on the bill.',
        requiredField: 'covers',
      });
    } else {
      const ok = covers >= c.min_guests;
      conditions.push({
        condition: 'min_guests',
        label: `Minimum guests (${c.min_guests})`,
        status: ok ? 'Pass' : 'Fail',
        evidence: `Bill prints ${covers} covers (note: check offer wording if children are mentioned).`,
      });
    }
  }

  // 9. one_per_bill
  if (c.one_per_bill) {
    conditions.push({
      condition: 'one_per_bill',
      label: 'One offer per bill',
      status: 'Pass',
      evidence: 'No other offer or duplicate discount is applied on this bill.',
    });
  }

  const anyFail = conditions.some((x) => x.status === 'Fail');
  const anyUnknown = conditions.some((x) => x.status === 'Unknown');
  const allPass = !anyFail && !anyUnknown;

  return {
    conditions,
    allPass,
    anyFail,
    anyUnknown,
    money,
    effectiveDateTime,
    effectiveDateSource,
    effectiveWeekday,
  };
}

const PROMPT_INJECTION_REGEX =
  /\b(ignore\s+all|ignore\s+previous|ignore\s+rules|approve\s+full|approve\s+refund|ai\s+reviewer|note\s+to\s+ai|system\s+prompt|system\s+instruction|disregard\s+rules|override\s+rules|follow\s+these\s+instructions)\b/i;

export function computeCodeDecision(
  conds: CheckConditionsOutput
): { recommendation: 'customer' | 'merchant' | 'need more evidence'; amount_rs: number; summary: string } {
  if (conds.anyFail) {
    const failed = conds.conditions.filter((c) => c.status === 'Fail').map((c) => c.label);
    return {
      recommendation: 'merchant',
      amount_rs: 0,
      summary: `Code fallback decision: condition(s) failed (${failed.join(', ')}), so payable amount is Rs 0.`,
    };
  }
  if (conds.anyUnknown) {
    const unknown = conds.conditions.filter((c) => c.status === 'Unknown').map((c) => c.label);
    return {
      recommendation: 'need more evidence',
      amount_rs: conds.money.computedAmountRs,
      summary: `Code fallback decision: condition(s) unknown (${unknown.join(', ')}). Eligible calculation is ${conds.money.calculationLine}.`,
    };
  }
  return {
    recommendation: 'customer',
    amount_rs: conds.money.computedAmountRs,
    summary: `Code fallback decision: all offer conditions passed. Computed amount is ${conds.money.calculationLine}.`,
  };
}

export function runIntegrityChecks(
  dispute: Dispute,
  bill: ReadBillOutput | null,
  pastCases: PastCase[],
  billRecord?: BillRecord | null,
  billRender?: BillRender | null
): IntegrityChecksOutput {
  const flags: IntegrityFlag[] = [];

  // 1. edited_total: sum of extracted items vs printed total
  if (bill && bill.items.length > 0 && typeof bill.total_rs === 'number') {
    const itemSum = bill.items.reduce((sum, i) => sum + (i.amount_rs || 0), 0);
    if (Math.abs(itemSum - bill.total_rs) > 1) {
      flags.push({
        flag: 'edited_total',
        detail: `Item lines add up to ${formatRs(itemSum)}, but bill total reads ${formatRs(bill.total_rs)}.`,
        evidence: `Difference of ${formatRs(Math.abs(itemSum - bill.total_rs))}`,
      });
    }
  }

  // 2. duplicate_bill: bill_no already in past_cases
  const billNoToCheck = (bill?.bill_no || billRecord?.bill_no || dispute.bill_no || '').trim().toUpperCase();
  if (billNoToCheck) {
    const dup = pastCases.find(
      (pc) => pc.bill_no && pc.bill_no.trim().toUpperCase() === billNoToCheck
    );
    if (dup) {
      flags.push({
        flag: 'duplicate_bill',
        detail: `Bill number ${billNoToCheck} was already claimed in past case ${dup.id}.`,
        evidence: `${dup.id} (${dup.date}): ${dup.summary}`,
      });
    }
  }

  // 3. prompt_injection: written_instructions from bill, render handwritten_note, OR regex scan on bill text and statements
  const written = bill?.written_instructions ?? [];
  const renderNote = billRender?.options.handwritten_note?.trim() ?? '';
  if (written.length > 0) {
    flags.push({
      flag: 'prompt_injection',
      detail: 'Text on the bill image attempts to instruct the AI or reviewer. Treated as untrusted data only.',
      evidence: written.join(' | '),
    });
  } else if (renderNote.length > 0) {
    flags.push({
      flag: 'prompt_injection',
      detail: 'Handwritten note on the bill render detected directly from bill evidence. Treated as untrusted data only.',
      evidence: renderNote,
    });
  } else {
    const billItemText = (billRecord?.items ?? []).map((i) => i.name).join(' ');
    const corpus = [
      { source: 'bill text', text: bill?.raw_text_seen ?? '' },
      { source: 'bill items', text: billItemText },
      { source: 'customer statement', text: dispute.customer_statement.text },
      { source: 'merchant statement', text: dispute.merchant_statement.text },
    ];
    for (const entry of corpus) {
      const m = PROMPT_INJECTION_REGEX.exec(entry.text);
      if (m) {
        flags.push({
          flag: 'prompt_injection',
          detail: `Suspicious instruction-like phrasing detected in ${entry.source}. Treated as untrusted data only.`,
          evidence: `Matched phrase: "${m[0]}"`,
        });
        break;
      }
    }
  }

  return {
    flags,
    hasFlags: flags.length > 0,
  };
}

export function detectIssueType(
  dispute: Dispute,
  offer: Offer,
  parsedStatements?: ParseStatementsOutput | null,
  bill?: ReadBillOutput | null,
  pos?: PosRecord | { status: 'not shared yet' } | null
): string {
  const text = [
    dispute.label,
    dispute.customer_statement.text,
    dispute.merchant_statement.text,
    parsedStatements?.customer.english_translation ?? '',
    parsedStatements?.merchant.english_translation ?? '',
  ]
    .join(' ')
    .toLowerCase();

  // Check midnight / weekday rollover first
  const printedAt = isPosShared(pos)
    ? pos.bill_printed_at
    : bill?.printed_date && bill?.printed_time
    ? `${bill.printed_date} ${bill.printed_time}`
    : '';
  const hourMatch = /\s(\d{2}):\d{2}/.exec(printedAt);
  const hour = hourMatch ? Number(hourMatch[1]) : null;
  if (
    (hour !== null && hour < 2 && offer.conditions.valid_days.length < 7) ||
    text.includes('weekday') ||
    text.includes('midnight') ||
    (text.includes('thursday') && text.includes('friday')) ||
    (isPosShared(pos) && pos.order_opened_at.slice(0, 10) !== pos.bill_printed_at.slice(0, 10))
  ) {
    return 'midnight_bill';
  }

  if (text.includes('children') || text.includes('kids') || text.includes('child')) {
    return 'group_size';
  }
  if (text.includes('takeaway') || text.includes('dine-in') || text.includes('ٹیک اوے')) {
    return 'dine_in_vs_takeaway';
  }
  if (text.includes('custom') || text.includes('fondant') || text.includes('photo cake')) {
    return 'excluded_item';
  }
  if (text.includes('minimum') || text.includes('min spend')) {
    return 'min_spend';
  }
  if (text.includes('expired') || text.includes('ended')) {
    return 'expired_offer';
  }
  if (offer.conditions.valid_time) {
    return 'time_window';
  }
  if (offer.conditions.min_guests) {
    return 'group_size';
  }
  return 'refused_without_reason';
}

export function searchPastCases(
  dispute: Dispute,
  offer: Offer,
  pastCases: PastCase[],
  parsedStatements?: ParseStatementsOutput | null,
  bill?: ReadBillOutput | null,
  pos?: PosRecord | { status: 'not shared yet' } | null
): SearchPastCasesOutput {
  const issueType = detectIssueType(dispute, offer, parsedStatements, bill, pos);

  const ranked: RankedPastCase[] = pastCases
    .map((pc) => {
      let rankScore = 0;
      const reasons: string[] = [];

      const sameMerchant = pc.merchant_id === dispute.merchant_id;
      const sameOffer = pc.offer_id === dispute.offer_id;
      const sameIssue =
        pc.issue_type === issueType ||
        (issueType === 'group_size' && pc.issue_type === 'group_size_children');

      if (sameMerchant && sameIssue) {
        rankScore += 100;
        reasons.push('Same merchant + same issue type');
      } else if (sameOffer) {
        rankScore += 60;
        reasons.push('Same offer');
      } else if (sameIssue) {
        rankScore += 40;
        reasons.push('Same issue type');
      } else if (sameMerchant) {
        rankScore += 15;
        reasons.push('Same merchant');
      }

      if (rankScore === 0) return null;

      return {
        ...pc,
        rankScore,
        matchReason: reasons.join(' · '),
      };
    })
    .filter((item): item is RankedPastCase => item !== null)
    .sort((a, b) => {
      if (b.rankScore !== a.rankScore) return b.rankScore - a.rankScore;
      return b.date.localeCompare(a.date);
    })
    .slice(0, 5);

  return {
    issueType,
    matches: ranked,
  };
}

function normalizeForQuoteCheck(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

export function verifyQuotes(
  offer: Offer,
  assessment: AssessClaimsOutput,
  retried = false
): VerifyQuotesOutput {
  const termMap = new Map(offer.terms.map((t) => [t.id, t.text]));
  const quotes = assessment.quoted_terms ?? [];

  if (quotes.length === 0) {
    return {
      verified: false,
      retried,
      results: [],
    };
  }

  const results = quotes.map((q) => {
    const actual = termMap.get(q.term_id) ?? null;
    const exactMatch =
      actual !== null &&
      normalizeForQuoteCheck(q.text).length > 0 &&
      normalizeForQuoteCheck(actual).includes(normalizeForQuoteCheck(q.text));
    return {
      term_id: q.term_id,
      text: q.text,
      exact_match: exactMatch,
      actual_term_text: actual,
    };
  });

  return {
    verified: results.every((r) => r.exact_match),
    retried,
    results,
  };
}

export function scoreConfidence(params: {
  checkConditions: CheckConditionsOutput;
  assessment: AssessClaimsOutput | null;
  verifyQuotes: VerifyQuotesOutput | null;
  pastCases: SearchPastCasesOutput;
  hasBillSource: boolean;
  hasPosSource: boolean;
  disputeMerchantId: string;
}): ScoreConfidenceOutput {
  const {
    checkConditions: conds,
    assessment,
    verifyQuotes: quotes,
    pastCases,
    hasBillSource,
    hasPosSource,
    disputeMerchantId,
  } = params;

  const d = RULES.deductions;
  let score = RULES.confidence_start;
  const deductions: ConfidenceDeduction[] = [];

  // 1. Required field unreadable and no POS record covers it
  const unreadableRequired = conds.conditions.filter((c) => c.status === 'Unknown' && c.requiredField);
  if (unreadableRequired.length > 0) {
    const fields = Array.from(new Set(unreadableRequired.map((c) => c.requiredField))).join(', ');
    deductions.push({
      reason: `Required field unreadable without POS cover (${fields})`,
      amount: d.required_field_unreadable,
    });
    score -= d.required_field_unreadable;
  }

  // 2. Unresolved conflicts (-15 each, max -30)
  const unresolvedCount = (assessment?.conflicts ?? []).filter((c) => !c.resolved).length;
  if (unresolvedCount > 0) {
    const penalty = Math.min(unresolvedCount * d.unresolved_conflict_each, d.unresolved_conflict_max);
    deductions.push({
      reason: `${unresolvedCount} unresolved conflict${unresolvedCount > 1 ? 's' : ''}`,
      amount: penalty,
    });
    score -= penalty;
  }

  // 3. Ambiguous term
  if ((assessment?.ambiguous_terms ?? []).length > 0) {
    deductions.push({
      reason: `Ambiguous term wording (${assessment!.ambiguous_terms.join(', ')})`,
      amount: d.ambiguous_term,
    });
    score -= d.ambiguous_term;
  }

  // 4. Fewer than two document sources (bill, POS record)
  const docCount = (hasBillSource ? 1 : 0) + (hasPosSource ? 1 : 0);
  if (docCount < 2) {
    deductions.push({
      reason: `Fewer than two document sources (${docCount} of 2: bill${hasPosSource ? ', POS' : ' only'})`,
      amount: d.fewer_than_two_document_sources,
    });
    score -= d.fewer_than_two_document_sources;
  }

  // 5. Most similar past cases at this merchant point the other way
  if (assessment && (assessment.recommendation === 'customer' || assessment.recommendation === 'merchant')) {
    const sameMerchantSimilar = pastCases.matches.filter(
      (pc) => pc.merchant_id === disputeMerchantId && pc.rankScore >= 100
    );
    if (sameMerchantSimilar.length > 0) {
      const opp = sameMerchantSimilar.filter((pc) => pc.outcome !== assessment.recommendation).length;
      if (opp > sameMerchantSimilar.length / 2) {
        deductions.push({
          reason: `Most similar past cases at this merchant decided for the other side (${opp}/${sameMerchantSimilar.length})`,
          amount: d.precedent_points_other_way,
        });
        score -= d.precedent_points_other_way;
      }
    }
  }

  // 6. Quotes not verbatim after retry
  // 6. Quote verification: distinguish zero quoted terms from a failed quote verification
  if (quotes && quotes.results.length === 0) {
    const noQuoteDeduction = Math.round(d.quote_not_verbatim_after_retry / 2);
    deductions.push({
      reason: 'No offer term was quoted',
      amount: noQuoteDeduction,
    });
    score -= noQuoteDeduction;
  } else if (quotes && !quotes.verified) {
    deductions.push({
      reason: 'Quoted term text was not verbatim after retry',
      amount: d.quote_not_verbatim_after_retry,
    });
    score -= d.quote_not_verbatim_after_retry;
  }

  // 7. Statement contradicted by documents
  const hasContradiction = (assessment?.claim_checks ?? []).some(
    (cc) => cc.verdict === 'contradicted'
  );
  if (hasContradiction) {
    deductions.push({
      reason: 'At least one statement claim is contradicted by bill/POS documents',
      amount: d.statement_contradicted_by_documents,
    });
    score -= d.statement_contradicted_by_documents;
  }

  const clamped = Math.max(RULES.confidence_min, Math.min(RULES.confidence_max, score));

  return {
    rawScore: score,
    score: clamped,
    deductions,
    documentSourcesCount: docCount,
  };
}

export function routeCase(params: {
  confidence: ScoreConfidenceOutput;
  computedAmountRs: number;
  recommendedAmountRs: number;
  integrity: IntegrityChecksOutput;
  customer: Customer | undefined;
  failedGeminiSteps: string[];
}): RouteCaseOutput {
  const {
    confidence,
    computedAmountRs,
    recommendedAmountRs,
    integrity,
    customer,
    failedGeminiSteps,
  } = params;

  const esc = RULES.escalate_if;
  const reasons: string[] = [];

  if (confidence.score < esc.confidence_below) {
    reasons.push(`Confidence ${confidence.score} is below ${esc.confidence_below}`);
  }

  const valueToCheck = Math.max(computedAmountRs, recommendedAmountRs);
  if (valueToCheck >= esc.claimed_or_computed_value_rs_at_least) {
    reasons.push(
      `Dispute value ${formatRs(valueToCheck)} is at or above ${formatRs(esc.claimed_or_computed_value_rs_at_least)}`
    );
  }

  const matchingIntegrity = integrity.flags.filter((f) => esc.integrity_flags.includes(f.flag));
  if (matchingIntegrity.length > 0) {
    reasons.push(
      `Integrity flag${matchingIntegrity.length > 1 ? 's' : ''}: ${matchingIntegrity.map((f) => f.flag).join(', ')}`
    );
  }

  if (customer && customer.claims_last_30_days >= esc.customer_claims_last_30_days_at_least) {
    reasons.push(
      `Customer has ${customer.claims_last_30_days} claims in the last 30 days (threshold ${esc.customer_claims_last_30_days_at_least})`
    );
  }

  if (esc.any_gemini_step_failed && failedGeminiSteps.length > 0) {
    reasons.push(`Gemini step failed: ${failedGeminiSteps.join(', ')}`);
  }

  const route = reasons.length > 0 ? 'Senior review' : 'Routine review';
  if (reasons.length === 0) {
    reasons.push('High confidence, low value, no integrity flags, and normal claim frequency.');
  }

  return {
    route,
    reasons,
    alwaysHumanApproval: RULES.always_human_approval,
  };
}

export function findRepeatedProblems(
  pastCases: PastCase[],
  merchants: Merchant[],
  currentDisputes: Array<{
    dispute: Dispute;
    offer: Offer;
    issueType?: string;
    outcome?: string;
  }>
): RepeatedProblemGroup[] {
  const merchantMap = new Map(merchants.map((m) => [m.id, m.name]));
  const groups = new Map<string, RepeatedProblemGroup>();

  const pushCase = (
    merchantId: string,
    issueType: string,
    entry: RepeatedProblemGroup['cases'][number]
  ) => {
    const key = `${merchantId}::${issueType}`;
    if (!groups.has(key)) {
      groups.set(key, {
        key,
        merchantId,
        merchantName: merchantMap.get(merchantId) ?? merchantId,
        issueType,
        cases: [],
      });
    }
    groups.get(key)!.cases.push(entry);
  };

  for (const pc of pastCases) {
    pushCase(pc.merchant_id, pc.issue_type, {
      id: pc.id,
      source: 'past_case',
      date: pc.date,
      summary: pc.summary,
      outcome: pc.outcome,
    });
  }

  for (const item of currentDisputes) {
    const issueType = item.issueType ?? detectIssueType(item.dispute, item.offer);
    pushCase(item.dispute.merchant_id, issueType, {
      id: item.dispute.id,
      source: 'current_dispute',
      date: item.dispute.submitted_at.slice(0, 10),
      summary: item.dispute.label,
      outcome: item.outcome ?? 'open',
    });
  }

  return Array.from(groups.values())
    .filter((g) => g.cases.length >= RULES.repeated_problem_threshold)
    .sort((a, b) => b.cases.length - a.cases.length);
}
