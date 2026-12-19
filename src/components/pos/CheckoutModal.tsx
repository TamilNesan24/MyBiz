import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Banknote, CreditCard, QrCode, Split, X } from 'lucide-react';
import { usePos } from '../../context/PosContext';
import { Order, PaymentMode } from '../../types/pos';
import { formatInr, roundPaise } from '../../utils/currency';

interface CheckoutModalProps {
  grandTotal: number;
  initialTenderMode?: TenderSelection;
  onClose: () => void;
  onOrderCompleted: (order: Order) => void;
}

export type TenderSelection = 'cash' | 'upi' | 'card' | 'split';

const TENDER_ORDER: TenderSelection[] = ['upi', 'cash', 'card', 'split'];

export const CheckoutModal: React.FC<CheckoutModalProps> = ({
  grandTotal,
  initialTenderMode = 'upi',
  onClose,
  onOrderCompleted,
}) => {
  const { completeOrder, isMutating, showToast } = usePos();

  const [tenderMode, setTenderMode] = useState<TenderSelection>(initialTenderMode);
  const [cashTendered, setCashTendered] = useState<string>(String(grandTotal));
  const [splitCash, setSplitCash] = useState<string>(
    String(Math.floor(grandTotal / 2))
  );
  const [splitUpi, setSplitUpi] = useState<string>(
    String(roundPaise(grandTotal - Math.floor(grandTotal / 2)))
  );
  const [upiReference, setUpiReference] = useState<string>('');
  const [cardReference, setCardReference] = useState<string>('');

  const cashInputRef = useRef<HTMLInputElement>(null);
  const splitCashInputRef = useRef<HTMLInputElement>(null);
  const submitButtonRef = useRef<HTMLButtonElement>(null);

  const parsedCash = parseFloat(cashTendered) || 0;
  const cashChangeDue = useMemo(() => {
    if (tenderMode !== 'cash') return 0;
    return Math.max(0, roundPaise(parsedCash - grandTotal));
  }, [grandTotal, parsedCash, tenderMode]);

  const splitCashNum = Math.max(0, parseFloat(splitCash) || 0);
  const splitUpiNum = Math.max(0, parseFloat(splitUpi) || 0);
  const splitTotal = roundPaise(splitCashNum + splitUpiNum);
  const splitRemaining = roundPaise(grandTotal - splitTotal);

  const handleSplitCashChange = (val: string) => {
    setSplitCash(val);
    const num = Math.max(0, parseFloat(val) || 0);
    const remaining = Math.max(0, roundPaise(grandTotal - num));
    setSplitUpi(String(remaining));
  };

  const canSubmit = useMemo(() => {
    if (isMutating) return false;
    if (tenderMode === 'cash') {
      return parsedCash >= grandTotal;
    }
    if (tenderMode === 'split') {
      return Math.abs(splitRemaining) < 0.01 && splitCashNum > 0 && splitUpiNum > 0;
    }
    return true;
  }, [grandTotal, isMutating, parsedCash, splitCashNum, splitRemaining, splitUpiNum, tenderMode]);

  // Auto-focus appropriate control when modal opens or payment mode switches
  useEffect(() => {
    const id = window.setTimeout(() => {
      if (tenderMode === 'cash') {
        cashInputRef.current?.focus();
        cashInputRef.current?.select();
      } else if (tenderMode === 'split') {
        splitCashInputRef.current?.focus();
        splitCashInputRef.current?.select();
      } else {
        submitButtonRef.current?.focus();
      }
    }, 0);
    return () => window.clearTimeout(id);
  }, [tenderMode]);

  // Keyboard navigation: Escape cancels, ArrowLeft/Right cycles payment mode, Alt+1..4 / F1..F4 selects mode
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
        return;
      }

      if (e.altKey && ['1', '2', '3', '4'].includes(e.key)) {
        e.preventDefault();
        setTenderMode(TENDER_ORDER[Number(e.key) - 1]);
        return;
      }

      if (['F1', 'F2', 'F3', 'F4'].includes(e.key)) {
        e.preventDefault();
        setTenderMode(TENDER_ORDER[Number(e.key.slice(1)) - 1]);
        return;
      }

      const tag = (e.target as HTMLElement | null)?.tagName;
      const inTextInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      if (!inTextInput && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        e.preventDefault();
        const idx = TENDER_ORDER.indexOf(tenderMode);
        const nextIdx =
          e.key === 'ArrowRight'
            ? (idx + 1) % TENDER_ORDER.length
            : (idx - 1 + TENDER_ORDER.length) % TENDER_ORDER.length;
        setTenderMode(TENDER_ORDER[nextIdx]);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onClose, tenderMode]);

  const handleConfirm = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!canSubmit) return;

    const payments: { mode: PaymentMode; amount: number; reference?: string }[] = [];

    if (tenderMode === 'cash') {
      payments.push({ mode: 'cash', amount: grandTotal });
    } else if (tenderMode === 'upi') {
      payments.push({
        mode: 'upi',
        amount: grandTotal,
        reference: upiReference.trim() || `UPI-${Date.now().toString().slice(-6)}`,
      });
    } else if (tenderMode === 'card') {
      payments.push({
        mode: 'card',
        amount: grandTotal,
        reference: cardReference.trim() || `CARD-${Date.now().toString().slice(-4)}`,
      });
    } else {
      payments.push({ mode: 'cash', amount: roundPaise(splitCashNum) });
      payments.push({
        mode: 'upi',
        amount: roundPaise(splitUpiNum),
        reference: upiReference.trim() || `UPI-${Date.now().toString().slice(-6)}`,
      });
    }

    try {
      const order = await completeOrder(payments);
      onOrderCompleted(order);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to complete order.';
      showToast('error', msg);
    }
  };

  const quickCashNotes = useMemo(() => {
    const exact = grandTotal;
    const candidates = [50, 100, 200, 500, 1000, 2000].filter((n) => n > exact);
    return [exact, ...candidates.slice(0, 4)];
  }, [grandTotal]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="checkout-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-[2px] p-4"
    >
      <form
        noValidate
        onSubmit={(e) => void handleConfirm(e)}
        className="w-full max-w-lg bg-white rounded-xl border border-slate-200 shadow-2xl overflow-hidden"
      >
        {/* Modal Header */}
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
          <div>
            <h2 id="checkout-dialog-title" className="text-lg font-bold">
              Collect Bill
            </h2>
            <p className="text-xs text-slate-300">
              Press F1–F4 to switch payment · Enter to finish
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close payment modal"
            className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Amount Due Display */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex items-center justify-between">
            <span className="text-sm font-bold text-slate-700">Amount to Pay</span>
            <span className="text-3xl font-bold font-mono tabular-nums text-slate-900">
              {formatInr(grandTotal)}
            </span>
          </div>

          {/* Tender Mode Tabs */}
          <div className="grid grid-cols-4 gap-2">
            {(
              [
                { id: 'upi', label: 'UPI', keyHint: 'F1', icon: <QrCode className="w-4 h-4" /> },
                { id: 'cash', label: 'Cash', keyHint: 'F2', icon: <Banknote className="w-4 h-4" /> },
                { id: 'card', label: 'Card', keyHint: 'F3', icon: <CreditCard className="w-4 h-4" /> },
                { id: 'split', label: 'Cash + UPI', keyHint: 'F4', icon: <Split className="w-4 h-4" /> },
              ] as const
            ).map((opt) => {
              const active = tenderMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTenderMode(opt.id)}
                  className={`flex flex-col items-center justify-center gap-1 py-2.5 px-2 rounded-lg border text-xs font-semibold transition-colors min-h-[64px] ${
                    active
                      ? 'bg-brand-soft border-brand-primary text-brand-primary'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {opt.icon}
                  <span className="whitespace-nowrap">{opt.label}</span>
                  <span className="text-[10px] font-mono opacity-60">{opt.keyHint}</span>
                </button>
              );
            })}
          </div>

          {/* Mode-Specific Controls */}
          {tenderMode === 'cash' && (
            <div className="space-y-3">
              <label className="block space-y-1.5">
                <span className="text-sm font-semibold text-slate-800">
                  Cash Given by Customer (₹)
                </span>
                <input
                  ref={cashInputRef}
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="any"
                  value={cashTendered}
                  onChange={(e) => setCashTendered(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-xl font-mono tabular-nums font-bold border border-slate-300 rounded-xl focus:outline-none focus:border-brand-primary"
                />
              </label>

              <div className="flex flex-wrap gap-2">
                {quickCashNotes.map((amt, index) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => {
                      setCashTendered(String(amt));
                      cashInputRef.current?.focus();
                    }}
                    className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-mono tabular-nums font-bold text-slate-800 min-h-[38px]"
                  >
                    {index === 0 ? `Exact (${formatInr(amt)})` : formatInr(amt)}
                  </button>
                ))}
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-sm">
                <span className="font-semibold text-slate-700">Return Change</span>
                <span className="text-lg font-mono tabular-nums font-bold text-emerald-700">
                  {formatInr(cashChangeDue)}
                </span>
              </div>

              {parsedCash < grandTotal && (
                <p className="text-xs font-medium text-red-600">
                  Short by {formatInr(roundPaise(grandTotal - parsedCash))}
                </p>
              )}
            </div>
          )}

          {tenderMode === 'upi' && (
            <div className="space-y-3">
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-slate-700">
                  GPay / PhonePe Note (optional)
                </span>
                <input
                  type="text"
                  value={upiReference}
                  onChange={(e) => setUpiReference(e.target.value)}
                  placeholder="Optional reference number"
                  className="w-full px-3.5 py-2.5 text-sm font-mono border border-slate-300 rounded-xl focus:outline-none focus:border-brand-primary"
                />
              </label>
            </div>
          )}

          {tenderMode === 'card' && (
            <div className="space-y-3">
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-slate-700">
                  Card Note (optional)
                </span>
                <input
                  type="text"
                  value={cardReference}
                  onChange={(e) => setCardReference(e.target.value)}
                  placeholder="Optional last 4 digits"
                  className="w-full px-3.5 py-2.5 text-sm font-mono border border-slate-300 rounded-xl focus:outline-none focus:border-brand-primary"
                />
              </label>
            </div>
          )}

          {tenderMode === 'split' && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Cash Portion (₹)</span>
                  <input
                    ref={splitCashInputRef}
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="any"
                    value={splitCash}
                    onChange={(e) => handleSplitCashChange(e.target.value)}
                    className="w-full px-3 py-2 text-base font-mono tabular-nums font-bold border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">UPI Portion (₹)</span>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="any"
                    value={splitUpi}
                    onChange={(e) => setSplitUpi(e.target.value)}
                    className="w-full px-3 py-2 text-base font-mono tabular-nums font-bold border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">
                  UPI Reference (Optional)
                </span>
                <input
                  type="text"
                  value={upiReference}
                  onChange={(e) => setUpiReference(e.target.value)}
                  placeholder="e.g. UPI-882910"
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
                />
              </label>

              <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-100">
                <span className="text-slate-600">Allocated Total</span>
                <span
                  className={`font-mono tabular-nums font-semibold ${
                    Math.abs(splitRemaining) < 0.01 ? 'text-teal-700' : 'text-red-600'
                  }`}
                >
                  {formatInr(splitTotal)} / {formatInr(grandTotal)}
                  {Math.abs(splitRemaining) >= 0.01 &&
                    ` (${splitRemaining > 0 ? 'Remaining' : 'Over'}: ${formatInr(
                      Math.abs(splitRemaining)
                    )})`}
                </span>
              </div>
            </div>
          )}

          {/* Action Footer */}
          <div className="flex items-center gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-3 px-4 rounded-lg border border-slate-300 text-slate-700 font-medium text-sm hover:bg-slate-50 min-h-[46px]"
            >
              Cancel <span className="text-[11px] opacity-60 font-mono ml-1">Esc</span>
            </button>
            <button
              ref={submitButtonRef}
              type="submit"
              disabled={!canSubmit}
              className="flex-[2] py-3 px-4 rounded-lg bg-brand-primary disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed text-sm font-bold min-h-[46px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-1"
            >
              {isMutating ? (
                'Saving...'
              ) : (
                <>
                  Finish &amp; Print Bill{' '}
                  <span className="text-[11px] opacity-80 font-mono ml-1">↵</span>
                </>
              )}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
