import merchantsJson from '../data/merchants.json';
import offersJson from '../data/offers.json';
import customersJson from '../data/customers.json';
import pastCasesJson from '../data/past_cases.json';
import billsJson from '../data/bills.json';
import posRecordsJson from '../data/pos_records.json';
import disputesJson from '../data/disputes.json';
import type {
  BillRecord,
  BillRender,
  Customer,
  Dispute,
  Merchant,
  Offer,
  PastCase,
  PosRecord,
} from '../types';

export const MERCHANTS: Merchant[] = merchantsJson.items as Merchant[];
export const OFFERS: Offer[] = offersJson.items as Offer[];
export const CUSTOMERS: Customer[] = customersJson.items as Customer[];
export const PAST_CASES: PastCase[] = pastCasesJson.items as PastCase[];
export const BILLS: BillRecord[] = billsJson.items as BillRecord[];
export const POS_RECORDS: PosRecord[] = posRecordsJson.items as PosRecord[];
export const DISPUTES: Dispute[] = disputesJson.items as Dispute[];

const SESSION_BILLS = new Map<string, BillRecord>();

export function registerSessionBill(bill: BillRecord): void {
  SESSION_BILLS.set(bill.bill_no, bill);
}

export function clearSessionBills(): void {
  SESSION_BILLS.clear();
}

export function getMerchantById(id: string): Merchant | undefined {
  return MERCHANTS.find((m) => m.id === id);
}

export function getOfferById(id: string): Offer | undefined {
  return OFFERS.find((o) => o.id === id);
}

export function getCustomerById(id: string): Customer | undefined {
  return CUSTOMERS.find((c) => c.id === id);
}

export function getBillByNo(billNo: string): BillRecord | undefined {
  return BILLS.find((b) => b.bill_no === billNo) ?? SESSION_BILLS.get(billNo);
}

export function getPosRecordForBill(billNo: string): PosRecord | undefined {
  return POS_RECORDS.find((p) => p.bill_no === billNo);
}

export function getDisputeById(id: string): Dispute | undefined {
  return DISPUTES.find((d) => d.id === id);
}

export function getBillRenderForStage(
  bill: BillRecord,
  dispute: Dispute,
  stage: 1 | 2
): BillRender {
  const sourceList =
    stage === 2 && dispute.stage_2_new_evidence
      ? dispute.stage_2_new_evidence.items
      : dispute.stage_1_evidence;

  const billEntry = sourceList.find((e) => e.startsWith('bill_photo:'));
  const targetFile = billEntry ? billEntry.replace('bill_photo:', '') : '';

  const found = bill.renders.find((r) => r.file === targetFile);
  if (found) return found;

  return bill.renders[stage === 2 && bill.renders.length > 1 ? 1 : 0] ?? {
    file: `${bill.bill_no}.png`,
    options: {},
    used_in: dispute.id,
  };
}
