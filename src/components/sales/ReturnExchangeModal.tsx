import React, { useMemo, useState } from 'react';
import { ArrowLeftRight, Lock, RotateCcw, Scale, X } from 'lucide-react';
import { usePos } from '../../context/PosContext';
import { useScale } from '../../context/ScaleContext';
import {
  Order,
  OrderReturnType,
  PaymentMode,
  ReturnedItemDetail,
  UnitType,
} from '../../types/pos';
import {
  formatInr,
  formatQty,
  getUnitPriceMultiplier,
  roundPaise,
  roundWeight,
} from '../../utils/currency';

interface ReturnExchangeModalProps {
  order: Order;
  onClose: () => void;
  onCompleted: (updatedOrder: Order) => void;
}

const REASON_PRESETS = [
  'Damaged / spoiled',
  'Quality issue',
  'Wrong item billed',
  'Customer changed mind',
] as const;

export const ReturnExchangeModal: React.FC<ReturnExchangeModalProps> = ({
  order,
  onClose,
  onCompleted,
}) => {
  const { snapshot, recordOrderReturn, isMutating, showToast } = usePos();
  const scale = useScale();
  const products = (snapshot?.products ?? []).filter((p) => p.is_active);

  const primaryMode: PaymentMode = order.payments[0]?.mode ?? 'upi';
  const [mode, setMode] = useState<OrderReturnType>('refund');
  const [paymentMode, setPaymentMode] = useState<PaymentMode>(primaryMode);
  const [reason, setReason] = useState<string>(REASON_PRESETS[0]);

  // Compute remaining returnable qty per original order item
  const lineAvailability = useMemo(() => {
    const existingReturns = order.returns ?? [];
    return order.items.map((item) => {
      const returnedSoFar = existingReturns.reduce((sum, r) => {
        const hit = r.returned_items.find((ri) => ri.order_item_id === item.order_item_id);
        return sum + (hit ? hit.qty : 0);
      }, 0);
      const remainingQty = roundWeight(Math.max(0, item.qty - returnedSoFar));
      const perUnitPaid = item.qty > 0 ? item.line_total / item.qty : 0;
      return {
        item,
        returnedSoFar,
        remainingQty,
        perUnitPaid,
      };
    });
  }, [order.items, order.returns]);

  const [selectedQtys, setSelectedQtys] = useState<Record<string, string>>({});

  // Exchange replacement item state
  const [replacementProductId, setReplacementProductId] = useState<string>(
    products[0]?.product_id ?? ''
  );
  const [manualReplacementQty, setManualReplacementQty] = useState<string>('1');

  const replacementProduct = useMemo(
    () => products.find((p) => p.product_id === replacementProductId) ?? null,
    [products, replacementProductId]
  );

  const returnedDetails: ReturnedItemDetail[] = useMemo(() => {
    const result: ReturnedItemDetail[] = [];
    for (const row of lineAvailability) {
      const raw = selectedQtys[row.item.order_item_id];
      if (!raw) continue;
      const qty = Math.min(row.remainingQty, Math.max(0, parseFloat(raw) || 0));
      if (qty <= 0) continue;
      const isFullRemaining = Math.abs(qty - row.remainingQty) < 0.0005;
      const alreadyRefunded = (order.returns ?? []).reduce((sum, r) => {
        const hit = r.returned_items.find((ri) => ri.order_item_id === row.item.order_item_id);
        return sum + (hit ? hit.refund_amount : 0);
      }, 0);
      const refundAmount = isFullRemaining
        ? roundPaise(Math.max(0, row.item.line_total - alreadyRefunded))
        : roundPaise(row.perUnitPaid * qty);

      result.push({
        order_item_id: row.item.order_item_id,
        product_id: row.item.product_id,
        product_name: row.item.product_name,
        unit: row.item.unit,
        qty: roundWeight(qty),
        refund_amount: refundAmount,
      });
    }
    return result;
  }, [lineAvailability, order.returns, selectedQtys]);

  const returnTotal = useMemo(
    () => roundPaise(returnedDetails.reduce((s, r) => s + r.refund_amount, 0)),
    [returnedDetails]
  );

  const hasLiveScaleReading =
    scale.isConnected && scale.liveWeightKg !== null && scale.liveWeightKg > 0 && scale.isStable;

  const replacementCalc = useMemo(() => {
    if (mode !== 'exchange' || !replacementProduct) return null;
    const isScaleLocked = scale.isConnected;
    const unit: UnitType = isScaleLocked
      ? replacementProduct.unit === 'g'
        ? 'g'
        : 'kg'
      : replacementProduct.unit;
    const qty = isScaleLocked
      ? hasLiveScaleReading
        ? unit === 'g'
          ? Math.round((scale.liveWeightKg ?? 0) * 1000)
          : roundWeight(scale.liveWeightKg ?? 0)
        : 0
      : Math.max(0, parseFloat(manualReplacementQty) || 0);
    const multiplier = getUnitPriceMultiplier(replacementProduct.unit, unit);
    const totalAmount = roundPaise(replacementProduct.price_inr * multiplier * qty);
    return {
      product: replacementProduct,
      unit,
      qty: roundWeight(qty),
      totalAmount,
      ready: qty > 0 && totalAmount > 0,
    };
  }, [
    hasLiveScaleReading,
    manualReplacementQty,
    mode,
    replacementProduct,
    scale.isConnected,
    scale.liveWeightKg,
  ]);

  const netAdjustment = useMemo(() => {
    if (mode === 'refund') return roundPaise(-returnTotal);
    if (!replacementCalc) return roundPaise(-returnTotal);
    return roundPaise(replacementCalc.totalAmount - returnTotal);
  }, [mode, replacementCalc, returnTotal]);

  const canSubmit = useMemo(() => {
    if (isMutating || returnedDetails.length === 0 || returnTotal <= 0) return false;
    if (mode === 'exchange') {
      return Boolean(replacementCalc && replacementCalc.ready);
    }
    return true;
  }, [isMutating, mode, replacementCalc, returnTotal, returnedDetails.length]);

  const hoursAgo = Math.max(
    0,
    Math.floor((Date.now() - new Date(order.created_at).getTime()) / (60 * 60 * 1000))
  );
  const hoursLeft = Math.max(0, 24 - hoursAgo);

  const handleToggleItem = (orderItemId: string, remainingQty: number) => {
    setSelectedQtys((prev) => {
      if (prev[orderItemId]) {
        const next = { ...prev };
        delete next[orderItemId];
        return next;
      }
      return { ...prev, [orderItemId]: String(remainingQty) };
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;

    try {
      const updated = await recordOrderReturn({
        order_id: order.order_id,
        type: mode,
        reason,
        payment_mode: paymentMode,
        returned_items: returnedDetails,
        return_total: returnTotal,
        replacement_item:
          mode === 'exchange' && replacementCalc
            ? {
                product_id: replacementCalc.product.product_id,
                product_name: replacementCalc.product.name,
                unit: replacementCalc.unit,
                qty: replacementCalc.qty,
                unit_price: replacementCalc.product.price_inr,
                total_amount: replacementCalc.totalAmount,
              }
            : undefined,
        net_adjustment: netAdjustment,
      });
      onCompleted(updated);
    } catch (err) {
      showToast(
        'error',
        err instanceof Error ? err.message : 'Unable to save refund/exchange.'
      );
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="return-exchange-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 backdrop-blur-[2px] p-4"
    >
      <form
        noValidate
        onSubmit={(e) => void handleSubmit(e)}
        className="w-full max-w-xl bg-white rounded-2xl border border-slate-200 shadow-2xl flex flex-col max-h-[92vh] overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between gap-3 shrink-0">
          <div>
            <h2 id="return-exchange-title" className="text-base font-bold">
              24-Hour Return / Exchange
            </h2>
            <p className="text-xs text-slate-300 font-mono">
              Bill {order.order_number} · {hoursAgo}h ago ({hoursLeft}h left)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          {/* Refund vs Exchange Toggle */}
          <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-xl border border-slate-200">
            <button
              type="button"
              onClick={() => setMode('refund')}
              className={`py-2.5 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 min-h-[42px] transition-colors ${
                mode === 'refund'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-700 hover:bg-white/80'
              }`}
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              Refund (Money Back)
            </button>
            <button
              type="button"
              onClick={() => setMode('exchange')}
              className={`py-2.5 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 min-h-[42px] transition-colors ${
                mode === 'exchange'
                  ? 'bg-brand-primary'
                  : 'text-slate-700 hover:bg-white/80'
              }`}
            >
              <ArrowLeftRight className="w-4 h-4" aria-hidden="true" />
              Exchange Item
            </button>
          </div>

          {/* Step 1: Select Returned Item(s) */}
          <div className="space-y-2">
            <div className="text-xs font-bold text-slate-700">
              1. Select item(s) being returned
            </div>
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
              {lineAvailability.map(({ item, remainingQty, returnedSoFar, perUnitPaid }) => {
                const rawQty = selectedQtys[item.order_item_id] ?? '';
                const isChecked = Boolean(rawQty);
                const disabled = remainingQty <= 0;
                const parsedQty = Math.min(remainingQty, Math.max(0, parseFloat(rawQty) || 0));

                return (
                  <div
                    key={item.order_item_id}
                    className={`p-3 flex flex-wrap items-center justify-between gap-2.5 ${
                      disabled ? 'bg-slate-50 opacity-55' : isChecked ? 'bg-brand-soft/60' : 'bg-white'
                    }`}
                  >
                    <label className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={disabled}
                        checked={isChecked}
                        onChange={() => handleToggleItem(item.order_item_id, remainingQty)}
                        className="w-4 h-4 accent-[#15803D] shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-slate-900 truncate">
                          {item.product_name}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500">
                          Bought: {formatQty(item.qty, item.unit)} · {formatInr(item.line_total)}
                          {returnedSoFar > 0
                            ? ` (${formatQty(returnedSoFar, item.unit)} already returned)`
                            : ''}
                        </div>
                      </div>
                    </label>

                    {!disabled && isChecked && (
                      <div className="flex items-center gap-2 shrink-0">
                        <input
                          type="number"
                          inputMode="decimal"
                          min="0"
                          max={remainingQty}
                          step="any"
                          value={rawQty}
                          onChange={(e) =>
                            setSelectedQtys((prev) => ({
                              ...prev,
                              [item.order_item_id]: e.target.value,
                            }))
                          }
                          aria-label={`Return quantity for ${item.product_name}`}
                          className="w-20 px-2 py-1.5 text-sm font-mono font-bold text-right border border-slate-300 rounded-lg bg-white"
                        />
                        <span className="text-xs font-mono text-slate-600">{item.unit}</span>
                        <span className="min-w-[66px] text-right text-xs font-mono font-bold text-slate-900">
                          {formatInr(
                            Math.abs(parsedQty - remainingQty) < 0.0005
                              ? item.line_total -
                                  (order.returns ?? []).reduce((s, r) => {
                                    const hit = r.returned_items.find(
                                      (ri) => ri.order_item_id === item.order_item_id
                                    );
                                    return s + (hit ? hit.refund_amount : 0);
                                  }, 0)
                              : roundPaise(perUnitPaid * parsedQty)
                          )}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Step 2 (Exchange only): Pick Replacement Item */}
          {mode === 'exchange' && (
            <div className="space-y-2.5 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-xs font-bold text-slate-700">
                2. Replacement item
              </div>
              <select
                value={replacementProductId}
                onChange={(e) => setReplacementProductId(e.target.value)}
                className="w-full px-3 py-2.5 text-sm font-semibold bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-brand-primary"
              >
                {products.map((p) => (
                  <option key={p.product_id} value={p.product_id}>
                    {p.name} — {formatInr(p.price_inr)} / {p.unit}
                  </option>
                ))}
              </select>

              {scale.isConnected ? (
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-900">
                  <span className="inline-flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                    Scale weight (locked):
                  </span>
                  <span className="font-mono tabular-nums text-sm">
                    {hasLiveScaleReading
                      ? formatQty(replacementCalc?.qty ?? 0, replacementCalc?.unit ?? 'kg')
                      : 'Place item on scale...'}
                  </span>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <Scale className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="any"
                    value={manualReplacementQty}
                    onChange={(e) => setManualReplacementQty(e.target.value)}
                    aria-label="Replacement quantity"
                    className="w-28 px-3 py-2 text-sm font-mono font-bold bg-white border border-slate-300 rounded-xl"
                  />
                  <span className="text-xs font-semibold text-slate-600">
                    {replacementProduct?.unit ?? 'kg'}
                  </span>
                  <span className="ml-auto text-sm font-mono font-bold text-slate-900">
                    {formatInr(replacementCalc?.totalAmount ?? 0)}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Reason & Payment Mode */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-bold text-slate-700">Reason</span>
              <select
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full px-3 py-2 text-xs font-semibold bg-white border border-slate-300 rounded-xl"
              >
                {REASON_PRESETS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-bold text-slate-700">
                {netAdjustment > 0 ? 'Collect Extra Via' : 'Refund Via'}
              </span>
              <select
                value={paymentMode}
                onChange={(e) => setPaymentMode(e.target.value as PaymentMode)}
                className="w-full px-3 py-2 text-xs font-semibold bg-white border border-slate-300 rounded-xl uppercase"
              >
                <option value="upi">UPI</option>
                <option value="cash">Cash</option>
                <option value="card">Card</option>
              </select>
            </label>
          </div>

          {/* Live Summary */}
          <div className="bg-slate-900 text-white rounded-xl p-4 flex items-center justify-between gap-3">
            <div>
              <div className="text-xs text-slate-300">
                Return credit: {formatInr(returnTotal)}
                {mode === 'exchange' && replacementCalc
                  ? ` · New item: ${formatInr(replacementCalc.totalAmount)}`
                  : ''}
              </div>
              <div className="text-sm font-bold mt-0.5">
                {mode === 'refund'
                  ? 'Refund to Customer'
                  : netAdjustment > 0
                    ? 'Customer Pays Extra'
                    : netAdjustment < 0
                      ? 'Refund Balance to Customer'
                      : 'Even Exchange (No Payment)'}
              </div>
            </div>
            <div
              className={`text-2xl font-mono font-bold tabular-nums shrink-0 ${
                netAdjustment > 0 ? 'text-emerald-300' : 'text-amber-300'
              }`}
            >
              {formatInr(Math.abs(netAdjustment))}
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-3 px-4 rounded-xl border border-slate-300 text-slate-700 text-sm font-bold hover:bg-slate-50 min-h-[46px]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!canSubmit}
              className="flex-[2] py-3 px-4 rounded-xl bg-brand-primary disabled:bg-slate-300 disabled:text-slate-500 text-sm font-bold min-h-[46px]"
            >
              {isMutating
                ? 'Saving...'
                : mode === 'exchange'
                  ? 'Confirm Exchange'
                  : 'Confirm Refund'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
