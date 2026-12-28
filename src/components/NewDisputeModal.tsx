import React, { useMemo, useState } from 'react';
import { Plus, Trash2, Upload, X } from 'lucide-react';
import { CUSTOMERS, MERCHANTS, OFFERS } from '../agent/dataLoader';
import { renderBillToDataUrl } from './BillRenderer';
import type { BillItem, BillRecord, SessionDispute } from '../types';

interface NewDisputeModalProps {
  nextNumber: number;
  onClose: () => void;
  onCreate: (dispute: SessionDispute, customBillDataUrl?: string, customBillFileName?: string) => void;
}

const SAMPLE_ITEMS: Array<{ name: string; unit_price: number; category: BillItem['category'] }> = [
  { name: 'Chicken Karahi (Full)', unit_price: 2200, category: 'food' },
  { name: 'Chapli Kabab Platter', unit_price: 1500, category: 'food' },
  { name: 'Garlic Naan', unit_price: 120, category: 'food' },
  { name: 'Kashmiri Chai', unit_price: 350, category: 'chai' },
  { name: 'Fresh Lime Soda', unit_price: 250, category: 'drinks' },
  { name: 'Molten Lava Cake', unit_price: 680, category: 'desserts' },
  { name: 'Custom Fondant Cake', unit_price: 3500, category: 'custom cakes' },
];

const LANGUAGES = ['English', 'Urdu', 'Roman Urdu', 'Pashto'] as const;
const MAX_FILE_BYTES = 5 * 1024 * 1024;

export const NewDisputeModal: React.FC<NewDisputeModalProps> = ({
  nextNumber,
  onClose,
  onCreate,
}) => {
  const [merchantId, setMerchantId] = useState(MERCHANTS[0]?.id ?? '');
  const merchantOffers = useMemo(
    () => OFFERS.filter((o) => o.merchant_id === merchantId),
    [merchantId]
  );
  const [offerId, setOfferId] = useState(merchantOffers[0]?.id ?? '');
  const [customerId, setCustomerId] = useState(CUSTOMERS[0]?.id ?? '');
  const [label, setLabel] = useState('Offer discount not applied on bill');

  const [custLang, setCustLang] = useState<string>('English');
  const [custText, setCustText] = useState('');
  const [merchLang, setMerchLang] = useState<string>('English');
  const [merchText, setMerchText] = useState('');

  const [billMode, setBillMode] = useState<'builder' | 'upload'>('builder');
  const [billDate, setBillDate] = useState('2026-12-17');
  const [billTime, setBillTime] = useState('20:30');
  const [orderType, setOrderType] = useState<'Dine-in' | 'Takeaway'>('Dine-in');
  const [covers, setCovers] = useState<number>(2);
  const [items, setItems] = useState<BillItem[]>([
    { name: 'Chicken Karahi (Full)', qty: 1, unit_price: 2200, category: 'food' },
    { name: 'Fresh Lime Soda', qty: 2, unit_price: 250, category: 'drinks' },
  ]);

  const [uploadedDataUrl, setUploadedDataUrl] = useState<string>('');
  const [uploadedFileName, setUploadedFileName] = useState<string>('');
  const [error, setError] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const handleMerchantChange = (newMId: string) => {
    setMerchantId(newMId);
    const matching = OFFERS.filter((o) => o.merchant_id === newMId);
    setOfferId(matching[0]?.id ?? '');
  };

  const handleAddSampleItem = (sampleIdx: number) => {
    const sample = SAMPLE_ITEMS[sampleIdx];
    if (!sample) return;
    setItems((prev) => {
      const existingIdx = prev.findIndex((i) => i.name === sample.name);
      if (existingIdx >= 0) {
        return prev.map((it, idx) => (idx === existingIdx ? { ...it, qty: it.qty + 1 } : it));
      }
      return [...prev, { ...sample, qty: 1 }];
    });
  };

  const handleRemoveItem = (idx: number) => {
    setItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setError('');
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg'].includes(file.type)) {
      setError('Only PNG or JPG images are supported.');
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setError('Bill image must be 5 MB or smaller.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setUploadedDataUrl(reader.result);
        setUploadedFileName(file.name);
      }
    };
    reader.readAsDataURL(file);
  };

  const totalRs = items.reduce((sum, it) => sum + it.qty * it.unit_price, 0);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setError('');
    if (!merchantId || !offerId || !customerId) {
      setError('Please select a merchant, offer, and customer.');
      return;
    }
    if (!custText.trim() || !merchText.trim()) {
      setError('Please enter both customer and merchant statements.');
      return;
    }
    if (billMode === 'builder' && items.length === 0) {
      setError('Please add at least one item to the bill.');
      return;
    }
    if (billMode === 'upload' && !uploadedDataUrl) {
      setError('Please upload a PNG or JPG bill photo.');
      return;
    }

    const merchant = MERCHANTS.find((m) => m.id === merchantId);
    if (!merchant) {
      setError(`Selected merchant "${merchantId}" could not be found.`);
      return;
    }

    setIsSubmitting(true);
    const id = `D-NEW-${nextNumber}`;
    const billNo = `B-NEW-${nextNumber}`;

    const billRecord: BillRecord = {
      bill_no: billNo,
      merchant_id: merchantId,
      printed_at: `${billDate} ${billTime}`,
      order_type: orderType,
      table: orderType === 'Dine-in' ? 'T-4' : null,
      covers: orderType === 'Dine-in' ? covers : null,
      items,
      total_rs: totalRs,
      payment: 'Card',
      renders: [
        {
          file: billMode === 'upload' ? uploadedFileName : `${billNo}.png`,
          options: {},
          used_in: id,
        },
      ],
    };

    const renderedUrl =
      billMode === 'upload'
        ? uploadedDataUrl
        : renderBillToDataUrl(billRecord, merchant, {});

    const newDispute: SessionDispute = {
      id,
      label: label.trim() || 'Session offer dispute',
      merchant_id: merchantId,
      offer_id: offerId,
      customer_id: customerId,
      bill_no: billNo,
      submitted_at: new Date().toISOString(),
      customer_statement: {
        language: custLang,
        text: custText.trim(),
      },
      merchant_statement: {
        language: merchLang,
        text: merchText.trim(),
      },
      stage_1_evidence: [
        `bill_photo:${billNo}.png`,
        'customer_statement',
        'merchant_statement',
        'customer_history',
      ],
      expected: {
        stage_1: {},
      },
      isSessionCreated: true,
      sessionBill: billRecord,
    };

    onCreate(
      newDispute,
      renderedUrl,
      billMode === 'upload' ? uploadedFileName : `${billNo}.png`
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-[#DFE3E0] bg-white p-6 shadow-xl space-y-5">
        <div className="flex items-center justify-between border-b border-[#DFE3E0] pb-3">
          <div>
            <h2 className="text-lg font-bold text-[#171C1A]">File a new dispute</h2>
            <p className="text-xs text-[#5B6662]">
              Creates D-NEW-{nextNumber} in memory and runs the Munsif agent.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded p-1.5 text-[#5B6662] hover:bg-[#F3F5F4]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="block font-semibold text-[#171C1A]">Merchant</label>
              <select
                value={merchantId}
                onChange={(e) => handleMerchantChange(e.target.value)}
                className="mt-1 w-full rounded border border-[#DFE3E0] bg-white px-2.5 py-2"
              >
                {MERCHANTS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-[#171C1A]">Offer</label>
              <select
                value={offerId}
                onChange={(e) => setOfferId(e.target.value)}
                className="mt-1 w-full rounded border border-[#DFE3E0] bg-white px-2.5 py-2"
              >
                {merchantOffers.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-[#171C1A]">Customer</label>
              <select
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
                className="mt-1 w-full rounded border border-[#DFE3E0] bg-white px-2.5 py-2"
              >
                {CUSTOMERS.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.id} ({c.preferred_language})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block font-semibold text-[#171C1A]">Dispute title</label>
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              className="mt-1 w-full rounded border border-[#DFE3E0] bg-white px-3 py-2"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <div className="flex items-center justify-between">
                <label className="font-semibold text-[#171C1A]">Customer statement</label>
                <select
                  value={custLang}
                  onChange={(e) => setCustLang(e.target.value)}
                  className="rounded border border-[#DFE3E0] bg-white px-2 py-1 text-[11px]"
                >
                  {LANGUAGES.map((l) => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  ))}
                </select>
              </div>
              <textarea
                rows={3}
                value={custText}
                onChange={(e) => setCustText(e.target.value)}
                placeholder="Enter customer statement (English, Urdu, Roman Urdu, or Pashto)…"
                className="mt-1 w-full rounded border border-[#DFE3E0] bg-white px-2.5 py-2"
              />
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label className="font-semibold text-[#171C1A]">Merchant statement</label>
                <select
                  value={merchLang}
                  onChange={(e) => setMerchLang(e.target.value)}
                  className="rounded border border-[#DFE3E0] bg-white px-2 py-1 text-[11px]"
                >
                  {LANGUAGES.map((l) => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  ))}
                </select>
              </div>
              <textarea
                rows={3}
                value={merchText}
                onChange={(e) => setMerchText(e.target.value)}
                placeholder="Enter merchant statement…"
                className="mt-1 w-full rounded border border-[#DFE3E0] bg-white px-2.5 py-2"
              />
            </div>
          </div>

          {/* Bill section */}
          <div className="rounded-lg border border-[#DFE3E0] bg-[#F8F9F8] p-3 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[#171C1A]">Bill evidence</span>
              <div className="flex rounded border border-[#DFE3E0] bg-white p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setBillMode('builder')}
                  className={`rounded px-2.5 py-1 font-medium ${
                    billMode === 'builder' ? 'bg-[#0F5C56] text-white' : 'text-[#5B6662]'
                  }`}
                >
                  Build bill
                </button>
                <button
                  type="button"
                  onClick={() => setBillMode('upload')}
                  className={`rounded px-2.5 py-1 font-medium ${
                    billMode === 'upload' ? 'bg-[#0F5C56] text-white' : 'text-[#5B6662]'
                  }`}
                >
                  Upload PNG/JPG
                </button>
              </div>
            </div>

            {billMode === 'builder' ? (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <div>
                    <label className="block text-[11px] text-[#5B6662]">Date</label>
                    <input
                      type="date"
                      value={billDate}
                      onChange={(e) => setBillDate(e.target.value)}
                      className="mt-0.5 w-full rounded border border-[#DFE3E0] bg-white px-2 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#5B6662]">Time</label>
                    <input
                      type="time"
                      value={billTime}
                      onChange={(e) => setBillTime(e.target.value)}
                      className="mt-0.5 w-full rounded border border-[#DFE3E0] bg-white px-2 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#5B6662]">Order type</label>
                    <select
                      value={orderType}
                      onChange={(e) => setOrderType(e.target.value as 'Dine-in' | 'Takeaway')}
                      className="mt-0.5 w-full rounded border border-[#DFE3E0] bg-white px-2 py-1.5"
                    >
                      <option value="Dine-in">Dine-in</option>
                      <option value="Takeaway">Takeaway</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#5B6662]">Covers</label>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={covers}
                      onChange={(e) => setCovers(Math.max(1, Number(e.target.value) || 1))}
                      className="mt-0.5 w-full rounded border border-[#DFE3E0] bg-white px-2 py-1.5"
                    />
                  </div>
                </div>

                <div>
                  <span className="block text-[11px] text-[#5B6662] mb-1">Add item</span>
                  <div className="flex flex-wrap gap-1.5">
                    {SAMPLE_ITEMS.map((s, idx) => (
                      <button
                        key={s.name}
                        type="button"
                        onClick={() => handleAddSampleItem(idx)}
                        className="inline-flex items-center gap-1 rounded border border-[#DFE3E0] bg-white px-2 py-1 text-[11px] hover:border-[#0F5C56]"
                      >
                        <Plus className="h-3 w-3 text-[#0F5C56]" />
                        {s.name} (Rs {s.unit_price})
                      </button>
                    ))}
                  </div>
                </div>

                <div className="rounded border border-[#DFE3E0] bg-white divide-y divide-[#DFE3E0]">
                  {items.map((it, idx) => (
                    <div key={idx} className="flex items-center justify-between px-2.5 py-1.5">
                      <span>
                        {it.qty}× {it.name}{' '}
                        <span className="font-mono text-[10px] text-[#5B6662]">({it.category})</span>
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono">Rs {it.qty * it.unit_price}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveItem(idx)}
                          aria-label={`Remove ${it.name}`}
                          className="text-[#5B6662] hover:text-[#B91C1C]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                  <div className="flex items-center justify-between px-2.5 py-1.5 font-semibold bg-[#F8F9F8]">
                    <span>Total</span>
                    <span className="font-mono">Rs {totalRs}</span>
                  </div>
                </div>
              </div>
            ) : (
              <div>
                <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-[#0F5C56]/40 bg-white p-6 text-center hover:bg-[#EAF3F2]/40">
                  <Upload className="h-4 w-4 text-[#0F5C56]" />
                  <span>
                    {uploadedFileName
                      ? `Selected: ${uploadedFileName}`
                      : 'Choose PNG or JPG bill image (max 5 MB)'}
                  </span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </label>
              </div>
            )}
          </div>

          {error && (
            <p className="rounded border border-[#DC2626]/30 bg-[#FEF2F2] px-3 py-2 text-[#991B1B]">
              {error}
            </p>
          )}

          <div className="flex flex-col gap-2 border-t border-[#DFE3E0] pt-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[11px] text-[#5B6662]">
              Mock data only. Do not enter real personal details.
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded border border-[#DFE3E0] bg-white px-3 py-2 font-medium text-[#5B6662] hover:bg-[#F3F5F4]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="rounded bg-[#0F5C56] px-4 py-2 font-medium text-white hover:bg-[#0B4A45] disabled:opacity-50"
              >
                {isSubmitting ? 'Creating…' : 'Create & run agent'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
