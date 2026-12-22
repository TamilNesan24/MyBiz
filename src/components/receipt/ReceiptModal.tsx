import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, MessageCircle, Printer, X } from 'lucide-react';
import { Order, Outlet, ReceiptWidth } from '../../types/pos';
import { formatInr, formatQty, getOrderNetTotal, roundPaise } from '../../utils/currency';

import { formatMyBizSubdomain, usePos } from '../../context/PosContext';
import { usePrinter } from '../../context/PrinterContext';

interface ReceiptModalProps {
  order: Order;
  outlet: Outlet;
  onClose: () => void;
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({
  order,
  outlet,
  onClose,
}) => {
  const { snapshot, markOrderDelivered, showToast } = usePos();
  const printer = usePrinter();
  const [paperWidth, setPaperWidth] = useState<ReceiptWidth>(
    outlet.settings.receipt_width
  );
  const [waCopied, setWaCopied] = useState(false);
  const [hasTriggeredPrint, setHasTriggeredPrint] = useState(false);
  const [hasSharedWa, setHasSharedWa] = useState(Boolean(order.whatsapp_shared_at));
  const printButtonRef = useRef<HTMLButtonElement>(null);
  const doneButtonRef = useRef<HTMLButtonElement>(null);
  const wasAutoPrinted =
    Boolean(printer.lastPrintedSlip) &&
    printer.lastPrintedSlip?.title === `Bill ${order.order_number}`;
  const isPrinted = wasAutoPrinted || hasTriggeredPrint || Boolean(order.printed_at);
  const saleDateLabel = order.sale_date || order.created_at.slice(0, 10);
  const storeSubdomain = formatMyBizSubdomain(snapshot?.tenant.slug);
  const hasReturns = (order.returns?.length ?? 0) > 0;
  const netTotal = getOrderNetTotal(order);

  const taxSlabs = useMemo(() => {
    const map = new Map<
      number,
      { rate: number; taxable: number; cgst: number; sgst: number }
    >();
    for (const item of order.items) {
      const existing = map.get(item.gst_rate) ?? {
        rate: item.gst_rate,
        taxable: 0,
        cgst: 0,
        sgst: 0,
      };
      existing.taxable = roundPaise(existing.taxable + item.taxable_amount);
      existing.cgst = roundPaise(existing.cgst + item.cgst_amount);
      existing.sgst = roundPaise(existing.sgst + item.sgst_amount);
      map.set(item.gst_rate, existing);
    }
    return Array.from(map.values()).sort((a, b) => a.rate - b.rate);
  }, [order.items]);

  const formattedTime = useMemo(() => {
    return new Date(order.created_at).toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }, [order.created_at]);

  const handleCopyWhatsAppBill = useCallback(async () => {
    const itemLines = order.items.map((item) => {
      const unitLabel = formatQty(item.qty, item.unit);
      const cutInfo = item.prep_note ? ` (${item.prep_note})` : '';
      return `• ${item.product_name} × ${unitLabel}${cutInfo} — ${formatInr(item.line_total)}`;
    });

    const paySummary = order.payments
      .map((p) => `${p.mode.toUpperCase()} ${formatInr(p.amount)}`)
      .join(' + ');

    const lines = [
      `*${outlet.name}*`,
      outlet.gstin ? `GSTIN: ${outlet.gstin}` : '',
      `Bill No: *${order.order_number}* | ${formattedTime}`,
      order.customer_name ? `Customer: ${order.customer_name}` : '',
      '------------------------',
      ...itemLines,
      '------------------------',
      order.bill_discount + order.item_discount_total > 0
        ? `Discounts: -${formatInr(order.bill_discount + order.item_discount_total)}`
        : '',
      order.cgst_total + order.sgst_total > 0
        ? `GST (CGST+SGST): ${formatInr(roundPaise(order.cgst_total + order.sgst_total))}`
        : '',
      hasReturns
        ? `Original Total: ${formatInr(order.grand_total)}`
        : `*TOTAL: ${formatInr(order.grand_total)}*`,
      `Paid via: ${paySummary}`,
      ...(order.returns ?? []).map((r) => {
        const retItems = r.returned_items
          .map((ri) => `${ri.product_name} (${formatQty(ri.qty, ri.unit)})`)
          .join(', ');
        const adj =
          r.net_adjustment > 0
            ? `Extra paid ${formatInr(r.net_adjustment)}`
            : `Refunded ${formatInr(Math.abs(r.net_adjustment))}`;
        return `${r.type.toUpperCase()}: ${retItems}${
          r.replacement_item
            ? ` -> ${r.replacement_item.product_name} (${formatQty(
                r.replacement_item.qty,
                r.replacement_item.unit
              )})`
            : ''
        } | ${adj}`;
      }),
      hasReturns ? `*NET TOTAL: ${formatInr(netTotal)}*` : '',
      outlet.settings.receipt_footer_note || 'Thank you for shopping with us!',
      `Powered by MyBiz (${storeSubdomain})`,
    ].filter(Boolean);

    const text = lines.join('\n');
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const area = document.createElement('textarea');
      area.value = text;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      document.body.removeChild(area);
    }

    setWaCopied(true);
    setHasSharedWa(true);
    void markOrderDelivered(order.order_id, 'whatsapp');
    showToast(
      'success',
      order.customer_phone
        ? `WhatsApp bill copied & saved to ${saleDateLabel} for ${order.customer_phone}`
        : `WhatsApp bill ${order.order_number} copied & saved to ${saleDateLabel}`
    );
    window.setTimeout(() => setWaCopied(false), 2200);
  }, [formattedTime, hasReturns, markOrderDelivered, netTotal, order, outlet, saleDateLabel, showToast, storeSubdomain]);

  const handlePrint = useCallback(() => {
    if (printer.isPrinting) return;
    setHasTriggeredPrint(true);
    void markOrderDelivered(order.order_id, 'print');
    if (printer.isConnected) {
      void printer
        .printOrderReceipt(order, outlet, { allowBrowserFallback: true })
        .then((res) => {
          if (res.ok) showToast('success', `${res.message} · Saved to ${saleDateLabel}`);
          else showToast('error', res.message);
        });
    } else {
      window.print();
      showToast('success', `Bill ${order.order_number} saved to ${saleDateLabel}`);
    }
  }, [markOrderDelivered, order, outlet, printer, saleDateLabel, showToast]);

  // Auto-focus primary action (Print first, or New Bill if already printed)
  useEffect(() => {
    const id = window.setTimeout(() => {
      if (isPrinted || hasSharedWa) {
        doneButtonRef.current?.focus();
      } else {
        printButtonRef.current?.focus();
      }
    }, 0);
    return () => window.clearTimeout(id);
  }, [hasSharedWa, isPrinted]);

  // Keyboard flow: Enter prints (then closes to New Bill), P reprints, W copies WhatsApp bill, Esc closes
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
        return;
      }
      if (e.key.toLowerCase() === 'p') {
        e.preventDefault();
        handlePrint();
        return;
      }
      if (e.key.toLowerCase() === 'w') {
        e.preventDefault();
        void handleCopyWhatsAppBill();
        return;
      }
      if (e.key === 'Enter' && (e.target as HTMLElement | null)?.tagName !== 'BUTTON') {
        e.preventDefault();
        if (isPrinted || hasSharedWa) {
          onClose();
        } else {
          handlePrint();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [handleCopyWhatsAppBill, handlePrint, hasSharedWa, isPrinted, onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="receipt-preview-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 backdrop-blur-[2px] p-4"
    >
      <div className="w-full max-w-xl bg-white rounded-xl border border-slate-200 shadow-2xl flex flex-col max-h-[92vh]">
        {/* Toolbar */}
        <div className="px-5 py-3.5 bg-slate-900 text-white rounded-t-xl flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="receipt-preview-title" className="text-sm font-bold flex items-center gap-2">
              <span>Thermal Receipt Preview</span>
              {wasAutoPrinted && (
                <span className="text-[11px] font-semibold text-emerald-400">
                  · {printer.mode === 'bluetooth' ? 'Printed' : 'Test Printed'}
                </span>
              )}
            </h2>
            <p className="text-xs text-slate-300 font-mono">
              {order.order_number} · Saved to {saleDateLabel}
              {hasSharedWa ? ' · WhatsApp Sent' : ''}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {/* 58mm / 80mm Paper Width Switch */}
            <div
              role="group"
              aria-label="Thermal paper width"
              className="inline-flex bg-slate-800 p-0.5 rounded-lg border border-slate-700"
            >
              {(['58mm', '80mm'] as const).map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => setPaperWidth(w)}
                  className={`px-2.5 py-1.5 text-xs font-mono rounded-md transition-colors min-h-[34px] ${
                    paperWidth === w
                      ? 'bg-brand-primary font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {w}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => void handleCopyWhatsAppBill()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold rounded-lg min-h-[38px] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              {waCopied ? (
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              {waCopied ? 'Copied WA Bill' : 'WhatsApp (W)'}
            </button>

            <button
              ref={printButtonRef}
              type="button"
              disabled={printer.isPrinting}
              onClick={handlePrint}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg min-h-[38px] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                isPrinted
                  ? 'bg-slate-700 hover:bg-slate-600 text-white'
                  : 'bg-brand-primary'
              }`}
            >
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
              {printer.isPrinting
                ? 'Printing...'
                : printer.mode === 'bluetooth'
                  ? isPrinted
                    ? 'Reprint (P)'
                    : 'Print Bluetooth (↵)'
                  : isPrinted
                    ? 'Reprint (P)'
                    : 'Print Receipt (↵)'}
            </button>

            <button
              ref={doneButtonRef}
              type="button"
              onClick={onClose}
              className={`inline-flex items-center gap-1 px-3.5 py-2 text-xs font-semibold rounded-lg min-h-[38px] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                isPrinted
                  ? 'bg-brand-primary'
                  : 'border border-slate-600 text-slate-200 hover:bg-slate-800'
              }`}
            >
              New Bill <span className="font-mono text-[10px] opacity-80">{isPrinted ? '↵' : 'Esc'}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close receipt preview"
              className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 min-h-[38px] min-w-[38px] flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Thermal Paper Preview Viewport */}
        <div className="p-6 overflow-y-auto bg-slate-100 flex justify-center">
          <div
            id="thermal-receipt-printable"
            data-paper-width={paperWidth}
            className={`bg-white text-slate-950 font-mono border border-slate-300 shadow-sm transition-all ${
              paperWidth === '58mm'
                ? 'w-[224px] p-3 text-[10px] leading-tight'
                : 'w-[310px] p-4 text-xs leading-snug'
            }`}
          >
            {/* Outlet Header */}
            <div className="text-center space-y-1 pb-2.5 border-b border-dashed border-slate-400">
              <div
                className={`font-bold uppercase tracking-tight ${
                  paperWidth === '58mm' ? 'text-xs' : 'text-sm'
                }`}
              >
                {outlet.name}
              </div>
              {outlet.tagline?.trim() && (
                <div className="text-[10px] font-semibold text-slate-800">
                  {outlet.tagline}
                </div>
              )}
              {outlet.address?.trim() && (
                <div className="text-[10px] text-slate-700">{outlet.address}</div>
              )}
              {outlet.phone?.trim() && (
                <div className="text-[10px] text-slate-700">Ph: {outlet.phone}</div>
              )}
              {outlet.gstin?.trim() && (
                <div className="text-[10px] font-semibold">GSTIN: {outlet.gstin}</div>
              )}
              {order.status === 'voided' && (
                <div className="mt-1 py-0.5 border border-slate-900 font-bold uppercase">
                  *** VOIDED BILL ***
                </div>
              )}
            </div>

            {/* Bill Metadata */}
            <div className="py-2 border-b border-dashed border-slate-400 space-y-0.5 text-[10px]">
              <div className="flex justify-between gap-2">
                <span>Bill No:</span>
                <span className="font-semibold text-right">{order.order_number}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span>Date:</span>
                <span className="text-right">{formattedTime}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span>Cashier:</span>
                <span className="text-right">{order.cashier_name}</span>
              </div>
              {order.customer_name && (
                <div className="flex justify-between gap-2">
                  <span>Customer:</span>
                  <span className="text-right">
                    {order.customer_name}
                    {order.customer_phone ? ` (${order.customer_phone})` : ''}
                  </span>
                </div>
              )}
            </div>

            {/* Line Items */}
            <div className="py-2 border-b border-dashed border-slate-400">
              <div className="flex justify-between font-bold pb-1 border-b border-slate-300 text-[10px]">
                <span className="flex-1">ITEM</span>
                <span className={`${paperWidth === '58mm' ? 'w-12' : 'w-16'} text-right`}>
                  QTY
                </span>
                <span className={`${paperWidth === '58mm' ? 'w-14' : 'w-16'} text-right`}>
                  AMT
                </span>
              </div>

              <div className="divide-y divide-dotted divide-slate-300">
                {order.items.map((item) => {
                  const displayRateUnit = item.base_unit ?? item.unit;
                  const displayRate = item.base_unit_price ?? item.unit_price;
                  return (
                    <div key={item.order_item_id} className="py-1.5 space-y-0.5">
                      <div className="flex justify-between items-start gap-1">
                        <span className="flex-1 font-medium break-words">
                          {item.product_name}
                        </span>
                        <span
                          className={`${
                            paperWidth === '58mm' ? 'w-12' : 'w-16'
                          } text-right tabular-nums shrink-0`}
                        >
                          {formatQty(item.qty, item.unit)}
                        </span>
                        <span
                          className={`${
                            paperWidth === '58mm' ? 'w-14' : 'w-16'
                          } text-right tabular-nums font-semibold shrink-0`}
                        >
                          {formatInr(item.line_total)}
                        </span>
                      </div>
                      <div className="flex justify-between gap-1 text-[10px] text-slate-600">
                        <span>
                          @{formatInr(displayRate)}/{displayRateUnit} · GST {item.gst_rate}%
                        </span>
                        {item.discount_amount > 0 && (
                          <span className="shrink-0">
                            Disc -{formatInr(item.discount_amount)}
                          </span>
                        )}
                      </div>
                      {item.prep_note && (
                        <div className="text-[10px] text-slate-700">
                          Cut/Prep: {item.prep_note}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Totals Summary */}
            <div className="py-2 border-b border-dashed border-slate-400 space-y-1 tabular-nums">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span>{formatInr(order.subtotal)}</span>
              </div>
              {order.item_discount_total > 0 && (
                <div className="flex justify-between">
                  <span>Item Discounts</span>
                  <span>-{formatInr(order.item_discount_total)}</span>
                </div>
              )}
              {order.bill_discount > 0 && (
                <div className="flex justify-between">
                  <span>Bill Discount</span>
                  <span>-{formatInr(order.bill_discount)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span>Taxable Value</span>
                <span>{formatInr(order.taxable_total)}</span>
              </div>
              <div className="flex justify-between">
                <span>CGST Total</span>
                <span>{formatInr(order.cgst_total)}</span>
              </div>
              <div className="flex justify-between">
                <span>SGST Total</span>
                <span>{formatInr(order.sgst_total)}</span>
              </div>
              <div
                className={`flex justify-between font-bold pt-1 border-t border-slate-400 ${
                  paperWidth === '58mm' ? 'text-xs' : 'text-sm'
                }`}
              >
                <span>GRAND TOTAL</span>
                <span>{formatInr(order.grand_total)}</span>
              </div>
            </div>

            {/* Itemized GST Slab Breakup */}
            <div className="py-2 border-b border-dashed border-slate-400 text-[10px] tabular-nums space-y-1">
              <div className="font-bold">CGST / SGST BREAKUP</div>
              <div className="grid grid-cols-4 font-semibold text-slate-700">
                <span>GST%</span>
                <span className="text-right">TAXABLE</span>
                <span className="text-right">CGST</span>
                <span className="text-right">SGST</span>
              </div>
              {taxSlabs.map((slab) => (
                <div key={slab.rate} className="grid grid-cols-4">
                  <span>{slab.rate}%</span>
                  <span className="text-right">{slab.taxable.toFixed(2)}</span>
                  <span className="text-right">{slab.cgst.toFixed(2)}</span>
                  <span className="text-right">{slab.sgst.toFixed(2)}</span>
                </div>
              ))}
            </div>

            {/* Payment Modes */}
            <div className="py-2 border-b border-dashed border-slate-400 space-y-0.5 tabular-nums">
              <div className="flex items-center justify-between font-bold text-[10px]">
                <span>PAYMENT DETAILS</span>
                {order.payments.length > 1 && <span>SPLIT</span>}
              </div>
              {order.payments.map((p) => (
                <div key={p.payment_id} className="flex justify-between gap-2 text-[10px]">
                  <span className="uppercase truncate">
                    {p.mode}
                    {p.reference ? ` (${p.reference})` : ''}
                  </span>
                  <span className="font-semibold shrink-0">{formatInr(p.amount)}</span>
                </div>
              ))}
            </div>

            {/* Refund / Exchange Log (if any) */}
            {hasReturns && (
              <div className="py-2 border-b border-dashed border-slate-400 space-y-1.5 text-[10px]">
                <div className="font-bold">REFUND / EXCHANGE</div>
                {(order.returns ?? []).map((r) => (
                  <div key={r.return_id} className="space-y-0.5">
                    <div className="flex justify-between font-semibold">
                      <span className="uppercase">
                        {r.type} ({r.return_date})
                      </span>
                      <span className="tabular-nums">
                        {r.net_adjustment > 0
                          ? `+${formatInr(r.net_adjustment)}`
                          : `-${formatInr(Math.abs(r.net_adjustment))}`}
                      </span>
                    </div>
                    <div className="text-slate-700">
                      Ret:{' '}
                      {r.returned_items
                        .map((ri) => `${ri.product_name} (${formatQty(ri.qty, ri.unit)})`)
                        .join(', ')}
                    </div>
                    {r.replacement_item && (
                      <div className="text-slate-700">
                        New: {r.replacement_item.product_name} (
                        {formatQty(r.replacement_item.qty, r.replacement_item.unit)})
                      </div>
                    )}
                    <div className="text-slate-600 uppercase">
                      {r.reason} · {r.payment_mode}
                    </div>
                  </div>
                ))}
                <div
                  className={`flex justify-between font-bold pt-1 border-t border-slate-400 tabular-nums ${
                    paperWidth === '58mm' ? 'text-xs' : 'text-sm'
                  }`}
                >
                  <span>NET TOTAL</span>
                  <span>{formatInr(netTotal)}</span>
                </div>
              </div>
            )}

            {/* Footer */}
            <div className="pt-2.5 text-center text-[10px] text-slate-700 space-y-1">
              {outlet.settings.receipt_footer_note?.trim() && (
                <p>{outlet.settings.receipt_footer_note}</p>
              )}
              <p className="font-semibold">*** THANK YOU ***</p>
              <p className="text-[9px] text-slate-500">
                MyBiz POS · {storeSubdomain}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
