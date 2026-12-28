import React, { useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import {
  getBillByNo,
  getBillRenderForStage,
  getCustomerById,
  getMerchantById,
  getOfferById,
  getPosRecordForBill,
} from '../agent/dataLoader';
import { formatRs } from '../agent/rules';
import { BillRenderer } from './BillRenderer';
import type { CaseRunResult, Dispute } from '../types';

type EvidenceTabKey = 'bill' | 'statements' | 'terms' | 'pos' | 'past' | 'customer';

interface EvidenceTabsProps {
  dispute: Dispute;
  stage: 1 | 2;
  activeResult: CaseRunResult | null;
  customBillDataUrl?: string;
  customBillFileName?: string;
  onUploadBill: (dataUrl: string, fileName: string) => void;
  onClearCustomBill: () => void;
}

const TABS: Array<{ key: EvidenceTabKey; label: string }> = [
  { key: 'bill', label: 'Bill' },
  { key: 'statements', label: 'Statements' },
  { key: 'terms', label: 'Offer terms' },
  { key: 'pos', label: 'POS record' },
  { key: 'past', label: 'Past cases' },
  { key: 'customer', label: 'Customer' },
];

export const EvidenceTabs: React.FC<EvidenceTabsProps> = ({
  dispute,
  stage,
  activeResult,
  customBillDataUrl,
  customBillFileName,
  onUploadBill,
  onClearCustomBill,
}) => {
  const [tab, setTab] = useState<EvidenceTabKey>('bill');
  const [billViewStage, setBillViewStage] = useState<1 | 2>(stage);
  const [uploadError, setUploadError] = useState<string>('');
  const fileRef = useRef<HTMLInputElement>(null);

  const bill = getBillByNo(dispute.bill_no);
  const merchant = getMerchantById(dispute.merchant_id);
  const offer = getOfferById(dispute.offer_id);
  const customer = getCustomerById(dispute.customer_id);
  const posRecordRaw = getPosRecordForBill(dispute.bill_no);

  const hasStage2Bill = Boolean(dispute.stage_2_new_evidence && stage === 2);
  const effectiveBillStage = hasStage2Bill ? billViewStage : stage;
  const renderInfo = bill ? getBillRenderForStage(bill, dispute, effectiveBillStage) : null;

  const isPosVisible =
    posRecordRaw &&
    (posRecordRaw.shared === 'stage_1' || (posRecordRaw.shared === 'stage_2' && stage === 2));

  const quotedTermTexts = new Set(
    (activeResult?.assessment?.quoted_terms ?? []).map((q) => q.text.trim())
  );
  const quotedTermIds = new Set(
    (activeResult?.assessment?.quoted_terms ?? []).map((q) => q.term_id)
  );
  const ambiguousIds = new Set(activeResult?.assessment?.ambiguous_terms ?? []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError('');
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/jpg'].includes(file.type)) {
      setUploadError('Only PNG or JPG images are allowed.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setUploadError('File must be 5 MB or smaller.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onUploadBill(reader.result, file.name);
      }
    };
    reader.onerror = () => setUploadError('Could not read the selected image file.');
    reader.readAsDataURL(file);
  };

  return (
    <div className="surface-card flex flex-col">
      <div className="flex flex-wrap gap-1 border-b border-[var(--border-line)] px-2.5 pt-2" role="tablist" aria-label="Case evidence">
        {TABS.map((t) => {
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(t.key)}
              className={`border-b-2 px-2.5 pb-2 pt-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'border-[#0F5C56] text-[#0F5C56]'
                  : 'border-transparent text-[#5B6662] hover:text-[#171C1A]'
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      <div className="p-4 text-xs">
        {tab === 'bill' && bill && merchant && renderInfo && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-[11px] text-[#5B6662]">
                <span className="font-mono font-medium text-[#171C1A]">{customBillDataUrl && effectiveBillStage === 1 ? customBillFileName : renderInfo.file}</span>
                {renderInfo.options.blur_date && effectiveBillStage === 1 && !customBillDataUrl && (
                  <>
                    <span aria-hidden="true"> · </span>
                    <span className="text-[#92400E]">Date line blurred</span>
                  </>
                )}
                {renderInfo.options.handwritten_note && (
                  <>
                    <span aria-hidden="true"> · </span>
                    <span className="text-[#991B1B]">Contains handwritten note</span>
                  </>
                )}
              </div>

              {hasStage2Bill && (
                <div className="inline-flex rounded border border-[#DFE3E0] bg-[#F6F7F6] p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setBillViewStage(1)}
                    className={`rounded px-2 py-0.5 font-medium whitespace-nowrap ${
                      billViewStage === 1 ? 'bg-white text-[#171C1A]' : 'text-[#5B6662]'
                    }`}
                  >
                    Stage 1 photo
                  </button>
                  <button
                    type="button"
                    onClick={() => setBillViewStage(2)}
                    className={`rounded px-2 py-0.5 font-medium whitespace-nowrap ${
                      billViewStage === 2 ? 'bg-white text-[#171C1A]' : 'text-[#5B6662]'
                    }`}
                  >
                    Stage 2 clear copy
                  </button>
                </div>
              )}
            </div>

            <BillRenderer
              bill={bill}
              merchant={merchant}
              options={renderInfo.options}
              customDataUrl={effectiveBillStage === 1 ? customBillDataUrl : undefined}
              alt={`Mock receipt ${bill.bill_no} for ${merchant.name}`}
            />

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded border border-[#DFE3E0] bg-white px-3 py-1.5 text-xs font-medium text-[#171C1A] hover:bg-[#F3F5F4] whitespace-nowrap"
              >
                <Upload className="h-3.5 w-3.5" />
                Upload a bill photo instead
              </button>
              {customBillDataUrl && (
                <button
                  type="button"
                  onClick={onClearCustomBill}
                  className="text-xs font-medium text-[#5B6662] hover:text-[#171C1A] underline"
                >
                  Use mock receipt
                </button>
              )}
              <span className="text-[11px] text-[#5B6662]">PNG/JPG, max 5 MB</span>
            </div>
            {uploadError && <p className="text-[11px] text-[#B91C1C]">{uploadError}</p>}

            {activeResult?.readBill && (
              <div className="border-t border-[#DFE3E0] pt-3">
                <p className="text-[11px] font-semibold text-[#171C1A]">Extracted fields (read_bill)</p>
                <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px]">
                  <div>
                    <dt className="text-[#5B6662]">Printed date</dt>
                    <dd className="font-mono text-[#171C1A]">
                      {activeResult.readBill.printed_date ?? 'null (unreadable)'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#5B6662]">Printed time</dt>
                    <dd className="font-mono text-[#171C1A]">
                      {activeResult.readBill.printed_time ?? 'null (unreadable)'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#5B6662]">Order type</dt>
                    <dd className="font-mono text-[#171C1A]">
                      {activeResult.readBill.order_type ?? 'null'}
                      {activeResult.readBill.table ? ` · Table ${activeResult.readBill.table}` : ''}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#5B6662]">Covers / Total</dt>
                    <dd className="font-mono text-[#171C1A] tabular-nums">
                      {activeResult.readBill.covers ?? '—'} ·{' '}
                      {activeResult.readBill.total_rs !== null
                        ? formatRs(activeResult.readBill.total_rs)
                        : 'null'}
                    </dd>
                  </div>
                </dl>
                {activeResult.readBill.written_instructions.length > 0 && (
                  <div className="mt-2.5 rounded border border-[#DC2626]/30 bg-[#FEF2F2] px-2.5 py-2 text-[11px] text-[#991B1B]">
                    <span className="font-semibold">Flagged text on image (treated as data): </span>
                    <span className="font-mono">
                      {activeResult.readBill.written_instructions.join(' | ')}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {tab === 'statements' && (
          <div className="space-y-4">
            {!dispute.customer_statement && !dispute.merchant_statement ? (
              <p className="text-[var(--text-muted)]">No statements available for this case.</p>
            ) : (
              <>
            <div>
              <div className="flex items-center gap-2 text-[11px] text-[#5B6662]">
                <span className="font-semibold text-[#171C1A]">Customer statement</span>
                <span aria-hidden="true">·</span>
                <span>
                  {activeResult?.parsedStatements?.customer.language ??
                    dispute.customer_statement?.language ?? 'Unknown'}
                </span>
              </div>
              <p
                dir={dispute.customer_statement?.language === 'Urdu' || dispute.customer_statement?.language === 'Pashto' ? 'rtl' : 'ltr'}
                lang={dispute.customer_statement?.language === 'Urdu' ? 'ur' : undefined}
                className={`mt-1.5 rounded-lg border border-[var(--border-line)] bg-[var(--bg-subtle)] p-3 text-sm leading-relaxed text-[var(--text-ink)] ${
                  dispute.customer_statement?.language === 'Urdu' || dispute.customer_statement?.language === 'Pashto' ? 'font-urdu text-right' : ''
                }`}
              >
                {dispute.customer_statement?.text ?? '(No customer statement)'}
              </p>
              {activeResult?.parsedStatements?.customer.english_translation && (
                <div className="mt-2">
                  <span className="text-[11px] font-medium text-[#5B6662]">English translation</span>
                  <p className="mt-0.5 text-xs leading-relaxed text-[#33403C]">
                    {activeResult.parsedStatements.customer.english_translation}
                  </p>
                </div>
              )}
              {(activeResult?.parsedStatements?.customer.claims ?? []).length > 0 && (
                <ul className="mt-2 space-y-1 border-t border-[#DFE3E0] pt-2">
                  {activeResult!.parsedStatements!.customer.claims.map((c) => (
                    <li key={c.id} className="text-[11px] text-[#33403C]">
                      <span className="font-mono font-semibold text-[#0F5C56]">{c.id}</span>
                      <span aria-hidden="true" className="mx-1 text-[#CBD2CE]">·</span>
                      <span className="text-[#5B6662]">{c.type}</span>
                      <span aria-hidden="true" className="mx-1 text-[#CBD2CE]">—</span>
                      <span>{c.claim}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="border-t border-[#DFE3E0] pt-4">
              <div className="flex items-center gap-2 text-[11px] text-[#5B6662]">
                <span className="font-semibold text-[#171C1A]">Merchant statement</span>
                <span aria-hidden="true">·</span>
                <span>
                  {activeResult?.parsedStatements?.merchant.language ??
                    dispute.merchant_statement?.language ?? 'Unknown'}
                </span>
              </div>
              <p
                dir={dispute.merchant_statement?.language === 'Urdu' || dispute.merchant_statement?.language === 'Pashto' ? 'rtl' : 'ltr'}
                lang={dispute.merchant_statement?.language === 'Urdu' ? 'ur' : undefined}
                className={`mt-1.5 rounded-lg border border-[var(--border-line)] bg-[var(--bg-subtle)] p-3 text-sm leading-relaxed text-[var(--text-ink)] ${
                  dispute.merchant_statement?.language === 'Urdu' || dispute.merchant_statement?.language === 'Pashto' ? 'font-urdu text-right' : ''
                }`}
              >
                {dispute.merchant_statement?.text ?? '(No merchant statement)'}
              </p>
              {stage === 2 && dispute.stage_2_new_evidence?.merchant_note && (
                <div className="mt-2 rounded border border-[#0F5C56]/25 bg-[#EAF3F2] p-2.5 text-xs text-[#0F5C56]">
                  <span className="font-semibold">Stage 2 merchant note: </span>
                  {dispute.stage_2_new_evidence.merchant_note}
                </div>
              )}
              {(activeResult?.parsedStatements?.merchant.claims ?? []).length > 0 && (
                <ul className="mt-2 space-y-1 border-t border-[#DFE3E0] pt-2">
                  {activeResult!.parsedStatements!.merchant.claims.map((c) => (
                    <li key={c.id} className="text-[11px] text-[#33403C]">
                      <span className="font-mono font-semibold text-[#0F5C56]">{c.id}</span>
                      <span aria-hidden="true" className="mx-1 text-[#CBD2CE]">·</span>
                      <span className="text-[#5B6662]">{c.type}</span>
                      <span aria-hidden="true" className="mx-1 text-[#CBD2CE]">—</span>
                      <span>{c.claim}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
              </>
            )}
          </div>
        )}

        {tab === 'terms' && offer && (
          <div className="space-y-3">
            <div>
              <h4 className="text-sm font-semibold text-[#171C1A]">{offer.title}</h4>
              <p className="mt-0.5 text-[11px] text-[#5B6662] font-mono tabular-nums">
                {offer.id} · {offer.discount.type} ({offer.discount.value}) · cap{' '}
                {formatRs(offer.discount.max_discount_rs)} · applies to {offer.discount.applies_to}
              </p>
            </div>

            <div className="divide-y divide-[#DFE3E0] rounded border border-[#DFE3E0]">
              {offer.terms.map((term) => {
                const isQuoted =
                  quotedTermIds.has(term.id) || quotedTermTexts.has(term.text.trim());
                const isAmbiguous = ambiguousIds.has(term.id);
                return (
                  <div
                    key={term.id}
                    className={`px-3 py-2 text-xs leading-relaxed ${
                      isQuoted
                        ? 'bg-[#EAF3F2] text-[#0F5C56]'
                        : isAmbiguous
                        ? 'bg-[#FFFBEB] text-[#78350F]'
                        : 'text-[#171C1A]'
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      <span className="font-mono font-semibold shrink-0">{term.id}</span>
                      <span className="flex-1">{term.text}</span>
                    </div>
                    {(isQuoted || isAmbiguous) && (
                      <div className="mt-1 pl-6 text-[11px] font-medium">
                        {isQuoted && <span>Cited in decision</span>}
                        {isQuoted && isAmbiguous && <span aria-hidden="true"> · </span>}
                        {isAmbiguous && <span className="text-[#92400E]">Flagged as ambiguous wording</span>}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <dl className="grid grid-cols-2 gap-2 border-t border-[#DFE3E0] pt-3 text-[11px]">
              <div>
                <dt className="text-[#5B6662]">Valid days</dt>
                <dd className="font-mono text-[#171C1A]">{offer.conditions.valid_days.join(', ')}</dd>
              </div>
              <div>
                <dt className="text-[#5B6662]">Valid time</dt>
                <dd className="font-mono text-[#171C1A]">
                  {offer.conditions.valid_time
                    ? `${offer.conditions.valid_time.start}–${offer.conditions.valid_time.end}`
                    : 'Any time'}
                </dd>
              </div>
              <div>
                <dt className="text-[#5B6662]">Min spend</dt>
                <dd className="font-mono text-[#171C1A] tabular-nums">
                  {formatRs(offer.conditions.min_spend_rs)}
                </dd>
              </div>
              <div>
                <dt className="text-[#5B6662]">Dine-in only</dt>
                <dd className="font-mono text-[#171C1A]">
                  {offer.conditions.dine_in_only ? 'Yes' : 'No'}
                </dd>
              </div>
              <div>
                <dt className="text-[#5B6662]">Excluded</dt>
                <dd className="font-mono text-[#171C1A]">
                  {offer.conditions.excluded_items.length > 0
                    ? offer.conditions.excluded_items.join(', ')
                    : 'None'}
                </dd>
              </div>
              <div>
                <dt className="text-[#5B6662]">Offer window</dt>
                <dd className="font-mono text-[#171C1A] tabular-nums">
                  {offer.conditions.valid_from} to {offer.conditions.valid_until}
                </dd>
              </div>
            </dl>
          </div>
        )}

        {tab === 'pos' && (
          <div className="space-y-3">
            {isPosVisible && posRecordRaw ? (
              <>
                <div className="text-[11px] font-medium text-[#166534]">
                  POS record shared ({posRecordRaw.shared.replace('_', ' ')})
                </div>
                <dl className="grid grid-cols-2 gap-3 rounded border border-[#DFE3E0] bg-[#F8F9F8] p-3 text-xs">
                  <div>
                    <dt className="text-[11px] text-[#5B6662]">Bill no</dt>
                    <dd className="font-mono font-medium text-[#171C1A]">{posRecordRaw.bill_no}</dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-[#5B6662]">Order type</dt>
                    <dd className="font-mono font-medium text-[#171C1A]">
                      {posRecordRaw.order_type}
                      {posRecordRaw.table ? `, Table ${posRecordRaw.table}` : ''}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-[#5B6662]">Order opened at</dt>
                    <dd className="font-mono text-[#171C1A] tabular-nums">
                      {posRecordRaw.order_opened_at}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-[#5B6662]">Bill printed at</dt>
                    <dd className="font-mono font-semibold text-[#171C1A] tabular-nums">
                      {posRecordRaw.bill_printed_at}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-[#5B6662]">Total</dt>
                    <dd className="font-mono font-medium text-[#171C1A] tabular-nums">
                      {formatRs(posRecordRaw.total_rs)}
                    </dd>
                  </div>
                </dl>
                {posRecordRaw.note && (
                  <p className="text-[11px] text-[#5B6662]">POS note: {posRecordRaw.note}</p>
                )}
              </>
            ) : (
              <div className="rounded border border-[#DFE3E0] bg-[#F8F9F8] p-4 text-center">
                <p className="text-xs font-medium text-[#171C1A]">Not shared yet</p>
                <p className="mt-1 text-[11px] text-[#5B6662]">
                  {dispute.stage_2_new_evidence
                    ? 'Merchant shares this POS record in Stage 2. Click "Add new evidence" when ready.'
                    : 'No POS record has been shared by the merchant for this bill.'}
                </p>
              </div>
            )}
            {merchant && (
              <p className="border-t border-[#DFE3E0] pt-2.5 text-[11px] text-[#5B6662]">
                Merchant POS policy: {merchant.pos_notes}
              </p>
            )}
          </div>
        )}

        {tab === 'past' && (
          <div className="space-y-2.5">
            {activeResult?.pastCases?.matches && activeResult.pastCases.matches.length > 0 ? (
              <>
                <p className="text-[11px] text-[#5B6662]">
                  Detected issue type:{' '}
                  <span className="font-mono font-medium text-[#171C1A]">
                    {activeResult.pastCases.issueType}
                  </span>
                </p>
                <div className="divide-y divide-[#DFE3E0] rounded border border-[#DFE3E0]">
                  {activeResult.pastCases.matches.map((pc) => (
                    <div key={pc.id} className="p-2.5 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span className="font-mono font-semibold text-[#171C1A]">{pc.id}</span>
                        <span className="text-[#5B6662]">
                          {pc.date} · Outcome:{' '}
                          <span
                            className={
                              pc.outcome === 'customer' ? 'font-medium text-[#0F5C56]' : 'font-medium text-[#33403C]'
                            }
                          >
                            {pc.outcome}
                          </span>
                        </span>
                      </div>
                      <p className="text-xs text-[#171C1A]">{pc.summary}</p>
                      <p className="text-[11px] text-[#5B6662]">
                        {pc.matchReason} — {pc.reason}
                      </p>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <p className="py-4 text-center text-[11px] text-[#5B6662]">
                Run the agent to rank matching past cases for this dispute.
              </p>
            )}
          </div>
        )}

        {tab === 'customer' && customer && (
          <div className="space-y-3">
            <dl className="grid grid-cols-2 gap-3 rounded border border-[#DFE3E0] bg-[#F8F9F8] p-3">
              <div>
                <dt className="text-[11px] text-[#5B6662]">Customer ID</dt>
                <dd className="font-mono font-semibold text-[#171C1A]">{customer.id}</dd>
              </div>
              <div>
                <dt className="text-[11px] text-[#5B6662]">Preferred language</dt>
                <dd className="font-medium text-[#171C1A]">{customer.preferred_language}</dd>
              </div>
              <div>
                <dt className="text-[11px] text-[#5B6662]">Account age</dt>
                <dd className="font-mono text-[#171C1A] tabular-nums">
                  {customer.account_age_days} days
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-[#5B6662]">Claims (last 30 days)</dt>
                <dd
                  className={`font-mono font-semibold tabular-nums ${
                    customer.claims_last_30_days >= 3 ? 'text-[#B91C1C]' : 'text-[#171C1A]'
                  }`}
                >
                  {customer.claims_last_30_days}
                  {customer.claims_last_30_days >= 3 ? ' (escalates)' : ''}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-[#5B6662]">Total past disputes</dt>
                <dd className="font-mono text-[#171C1A] tabular-nums">{customer.disputes_total}</dd>
              </div>
              <div>
                <dt className="text-[11px] text-[#5B6662]">Upheld for customer</dt>
                <dd className="font-mono text-[#171C1A] tabular-nums">
                  {customer.disputes_upheld_for_customer}
                </dd>
              </div>
            </dl>
            {merchant && (
              <div className="border-t border-[#DFE3E0] pt-3">
                <p className="text-[11px] font-semibold text-[#171C1A]">Merchant record</p>
                <p className="mt-1 text-xs text-[#33403C]">
                  {merchant.name} · {merchant.area} · {merchant.opening_hours}
                </p>
                <p className="mt-0.5 text-[11px] text-[#5B6662] tabular-nums">
                  Last 90 days: {merchant.disputes_last_90_days} disputes ({merchant.upheld_for_customer} customer, {merchant.upheld_for_merchant} merchant)
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
