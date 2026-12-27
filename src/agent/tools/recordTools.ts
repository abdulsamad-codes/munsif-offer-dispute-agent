import {
  getBillByNo,
  getCustomerById,
  getMerchantById,
  getOfferById,
  getPosRecordForBill,
} from '../dataLoader';
import type {
  BillRecord,
  Customer,
  Merchant,
  Offer,
  PosRecord,
  WaitingItem,
} from '../../types';

export function getOfferTermsTool(offerId: string): Offer {
  const offer = getOfferById(offerId);
  if (!offer) {
    throw new Error(`Offer ${offerId} not found in offers.json`);
  }
  return offer;
}

export function getMerchantRecordTool(merchantId: string): Merchant {
  const merchant = getMerchantById(merchantId);
  if (!merchant) {
    throw new Error(`Merchant ${merchantId} not found in merchants.json`);
  }
  return merchant;
}

export function getPosRecordTool(
  billNo: string,
  stage: 1 | 2
): PosRecord | { status: 'not shared yet' } {
  const rec = getPosRecordForBill(billNo);
  if (!rec) {
    return { status: 'not shared yet' };
  }
  if (rec.shared === 'stage_1') {
    return rec;
  }
  if (rec.shared === 'stage_2' && stage === 2) {
    return rec;
  }
  return { status: 'not shared yet' };
}

export function checkCustomerHistoryTool(customerId: string): Customer {
  const customer = getCustomerById(customerId);
  if (!customer) {
    throw new Error(`Customer ${customerId} not found in customers.json`);
  }
  return customer;
}

export function getBillRecordTool(billNo: string): BillRecord {
  const bill = getBillByNo(billNo);
  if (!bill) {
    throw new Error(`Bill ${billNo} not found in bills.json`);
  }
  return bill;
}

export function requestEvidenceTool(label: string): WaitingItem {
  return {
    id: `wait-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    label,
    requestedAt: new Date().toISOString(),
    resolved: false,
  };
}
