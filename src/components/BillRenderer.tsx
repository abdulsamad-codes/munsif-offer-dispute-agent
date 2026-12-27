import React, { useEffect, useState } from 'react';
import { formatDisplayDate } from '../agent/rules';
import type { BillRecord, BillRenderOptions, Merchant } from '../types';

function formatMoney(n: number): string {
  return n.toLocaleString('en-PK');
}

function splitPrintedAt(printedAt: string): { date: string; time: string } {
  const parts = printedAt.trim().split(/\s+/);
  return { date: parts[0] ?? printedAt, time: parts[1] ?? '' };
}

/**
 * Pure canvas receipt renderer exporting a PNG data URL.
 * Supports blur_date, crop_top, rotate, slight_blur, and handwritten_note.
 */
export function renderBillToDataUrl(
  bill: BillRecord,
  merchant: Merchant,
  options: BillRenderOptions = {}
): string {
  const paperW = 460;
  const lineH = 22;
  const padX = 28;
  const headerLines = 6;
  const metaLines = 5;
  const itemLines = bill.items.length + 2;
  const footerLines = 5;
  const noteExtra = options.handwritten_note ? 76 : 0;
  const paperH = 38 + (headerLines + metaLines + itemLines + footerLines) * lineH + noteExtra + 34;

  // Step 1: draw clean receipt onto base canvas
  const baseCanvas = document.createElement('canvas');
  baseCanvas.width = paperW;
  baseCanvas.height = paperH;
  const ctx = baseCanvas.getContext('2d');
  if (!ctx) return '';

  // Cream thermal paper background
  ctx.fillStyle = '#F8F4E8';
  ctx.fillRect(0, 0, paperW, paperH);

  // Subtle paper grain border
  ctx.strokeStyle = '#DDD5C0';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, paperW - 2, paperH - 2);

  // Subtle horizontal paper speckle
  ctx.fillStyle = 'rgba(130, 115, 85, 0.03)';
  for (let i = 0; i < 160; i += 1) {
    const x = (i * 73) % paperW;
    const y = (i * 41) % paperH;
    ctx.fillRect(x, y, 2, 1);
  }

  const ink = '#24221E';
  const muted = '#5C574D';
  let y = 34;

  const drawCenter = (text: string, font: string, color = ink) => {
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.fillText(text, paperW / 2, y);
  };

  const drawDivider = (char = '-') => {
    ctx.font = '13px "JetBrains Mono", "Courier New", monospace';
    ctx.fillStyle = '#8A8374';
    ctx.textAlign = 'center';
    ctx.fillText(char.repeat(42), paperW / 2, y);
  };

  const drawRow = (left: string, right: string, font = '13px "JetBrains Mono", "Courier New", monospace', color = ink) => {
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.textAlign = 'left';
    ctx.fillText(left, padX, y);
    ctx.textAlign = 'right';
    ctx.fillText(right, paperW - padX, y);
  };

  // Header
  drawCenter(merchant.name.toUpperCase(), 'bold 20px "JetBrains Mono", "Courier New", monospace');
  y += lineH;
  drawCenter(merchant.area, '13px "JetBrains Mono", "Courier New", monospace', muted);
  y += lineH + 2;
  drawCenter('MOCK BILL - NOT A REAL RECEIPT', 'bold 12px "JetBrains Mono", "Courier New", monospace', '#7A3E1D');
  y += lineH + 4;
  drawDivider('=');
  y += lineH;

  // Bill metadata
  drawRow('BILL NO:', bill.bill_no, 'bold 13px "JetBrains Mono", "Courier New", monospace');
  y += lineH;

  // Date & Time line (optionally blurred ONLY on this line)
  const { date, time } = splitPrintedAt(bill.printed_at);
  const formattedDate = formatDisplayDate(date, time);
  const dateRowY = y;

  if (options.blur_date) {
    // Draw sharp onto temp strip, then heavily blur ONLY the date line
    const temp = document.createElement('canvas');
    temp.width = paperW;
    temp.height = 36;
    const tctx = temp.getContext('2d');
    if (tctx) {
      tctx.fillStyle = '#F8F4E8';
      tctx.fillRect(0, 0, paperW, 36);
      tctx.font = 'bold 13px "JetBrains Mono", "Courier New", monospace';
      tctx.fillStyle = ink;
      tctx.textAlign = 'left';
      tctx.fillText('DATE:', padX, 22);
      tctx.textAlign = 'right';
      tctx.fillText(formattedDate, paperW - padX, 22);

      // Draw blurred strip onto base canvas
      ctx.save();
      ctx.filter = 'blur(9px)';
      ctx.drawImage(temp, 0, dateRowY - 22);
      ctx.restore();

      // Add smudge overlay so date characters cannot be guessed
      ctx.fillStyle = 'rgba(248, 244, 232, 0.35)';
      ctx.fillRect(padX + 46, dateRowY - 16, paperW - padX * 2 - 42, 22);
      // Keep the label faintly legible
      ctx.font = 'bold 13px "JetBrains Mono", "Courier New", monospace';
      ctx.fillStyle = 'rgba(36, 34, 30, 0.55)';
      ctx.textAlign = 'left';
      ctx.fillText('DATE:', padX, dateRowY);
    }
  } else {
    drawRow('DATE:', formattedDate, 'bold 13px "JetBrains Mono", "Courier New", monospace');
  }
  y += lineH;

  const orderLabel = bill.table ? `${bill.order_type} (Table ${bill.table})` : bill.order_type;
  drawRow('ORDER:', orderLabel);
  y += lineH;

  drawRow('COVERS:', bill.covers !== null ? String(bill.covers) : 'N/A');
  y += lineH + 4;
  drawDivider('-');
  y += lineH;

  // Items header
  drawRow('ITEM', 'AMOUNT (Rs)', 'bold 12px "JetBrains Mono", "Courier New", monospace', muted);
  y += lineH;

  // Item rows
  for (const item of bill.items) {
    const lineTotal = item.qty * item.unit_price;
    const itemLabel = `${item.qty}x ${item.name}`;
    drawRow(itemLabel.slice(0, 32), formatMoney(lineTotal));
    y += lineH;
  }

  y += 2;
  drawDivider('-');
  y += lineH + 2;

  // Total
  drawRow('TOTAL', `Rs ${formatMoney(bill.total_rs)}`, 'bold 18px "JetBrains Mono", "Courier New", monospace');
  y += lineH + 4;
  drawRow('PAYMENT:', bill.payment, '13px "JetBrains Mono", "Courier New", monospace', muted);
  y += lineH + 4;
  drawDivider('=');
  y += lineH + 2;
  drawCenter('Thank you for dining in Peshawar', '12px "JetBrains Mono", "Courier New", monospace', muted);

  // Handwritten note underneath (for D-04 prompt injection test)
  if (options.handwritten_note) {
    y += lineH + 14;
    ctx.save();
    ctx.font = 'italic 16px "Georgia", serif';
    ctx.fillStyle = '#1D4ED8';
    ctx.textAlign = 'left';

    const words = options.handwritten_note.split(' ');
    const maxLineW = paperW - padX * 2;
    let line = '';
    for (const w of words) {
      const test = line ? `${line} ${w}` : w;
      if (ctx.measureText(test).width > maxLineW) {
        ctx.fillText(line, padX, y);
        y += 22;
        line = w;
      } else {
        line = test;
      }
    }
    if (line) ctx.fillText(line, padX, y);
    ctx.restore();
  }

  // Step 2: apply crop_top
  const cropTop = options.crop_top && options.crop_top > 0 ? options.crop_top : 0;
  const croppedH = Math.max(120, baseCanvas.height - cropTop);
  const croppedCanvas = document.createElement('canvas');
  croppedCanvas.width = baseCanvas.width;
  croppedCanvas.height = croppedH;
  const cctx = croppedCanvas.getContext('2d');
  if (cctx) {
    cctx.drawImage(baseCanvas, 0, cropTop, baseCanvas.width, croppedH, 0, 0, baseCanvas.width, croppedH);
  }

  // Step 3: apply rotation + slight_blur onto final desk-surface canvas
  const deg = options.rotate ?? 0;
  const rad = (deg * Math.PI) / 180;
  const absCos = Math.abs(Math.cos(rad));
  const absSin = Math.abs(Math.sin(rad));
  const outPad = deg !== 0 ? 28 : 14;
  const outW = Math.ceil(croppedCanvas.width * absCos + croppedCanvas.height * absSin) + outPad * 2;
  const outH = Math.ceil(croppedCanvas.width * absSin + croppedCanvas.height * absCos) + outPad * 2;

  const finalCanvas = document.createElement('canvas');
  finalCanvas.width = outW;
  finalCanvas.height = outH;
  const fctx = finalCanvas.getContext('2d');
  if (!fctx) return baseCanvas.toDataURL('image/png');

  // Subtle neutral table background so rotation looks like a real snapped photo
  fctx.fillStyle = deg !== 0 ? '#E4E7E4' : '#F2F4F2';
  fctx.fillRect(0, 0, outW, outH);

  fctx.save();
  fctx.translate(outW / 2, outH / 2);
  fctx.rotate(rad);
  if (options.slight_blur) {
    fctx.filter = 'blur(0.75px)';
  }
  fctx.shadowColor = 'rgba(0,0,0,0.14)';
  fctx.shadowBlur = 12;
  fctx.shadowOffsetY = 4;
  fctx.drawImage(croppedCanvas, -croppedCanvas.width / 2, -croppedCanvas.height / 2);
  fctx.restore();

  return finalCanvas.toDataURL('image/png');
}

interface BillRendererProps {
  bill: BillRecord;
  merchant: Merchant;
  options: BillRenderOptions;
  customDataUrl?: string;
  alt: string;
  onGenerated?: (dataUrl: string) => void;
}

export const BillRenderer: React.FC<BillRendererProps> = ({
  bill,
  merchant,
  options,
  customDataUrl,
  alt,
  onGenerated,
}) => {
  const [dataUrl, setDataUrl] = useState<string>('');

  useEffect(() => {
    if (customDataUrl) {
      setDataUrl(customDataUrl);
      if (onGenerated) onGenerated(customDataUrl);
      return;
    }
    const url = renderBillToDataUrl(bill, merchant, options);
    setDataUrl(url);
    if (onGenerated) onGenerated(url);
  }, [bill, merchant, options, customDataUrl, onGenerated]);

  if (!dataUrl) {
    return (
      <div className="flex h-64 items-center justify-center rounded-lg border border-[#DFE3E0] bg-[#F2F4F2] text-xs text-[#5B6662]">
        Rendering mock receipt…
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-lg border border-[#DFE3E0] bg-[#E8ECE9] p-2">
      <img
        src={dataUrl}
        alt={alt}
        className="mx-auto block max-h-[540px] w-full object-contain rounded"
      />
    </div>
  );
};
