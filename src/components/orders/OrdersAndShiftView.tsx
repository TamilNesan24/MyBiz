import React, { useMemo, useState } from 'react';
import { Ban, CheckCircle2, Printer, Search, Wallet } from 'lucide-react';
import { usePos } from '../../context/PosContext';
import { Order, OrderStatus } from '../../types/pos';
import { formatInr, roundPaise } from '../../utils/currency';

interface OrdersAndShiftViewProps {
  onOpenReceipt: (order: Order) => void;
}

type SubTab = 'orders' | 'shift';

const DENOMINATIONS = [500, 200, 100, 50, 20, 10] as const;

export const OrdersAndShiftView: React.FC<OrdersAndShiftViewProps> = ({
  onOpenReceipt,
}) => {
  const { snapshot, voidOrder, saveShiftReconciliation, isMutating, showToast } = usePos();

  const [activeTab, setActiveTab] = useState<SubTab>('orders');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');

  // Void Modal State
  const [voidTarget, setVoidTarget] = useState<Order | null>(null);
  const [voidReason, setVoidReason] = useState('');

  // Shift Cash Reconciliation State
  const [openingFloat, setOpeningFloat] = useState<string>('2000');
  const [denomCounts, setDenomCounts] = useState<Record<number, string>>({
    500: '',
    200: '',
    100: '',
    50: '',
    20: '',
    10: '',
  });
  const [coinsAmount, setCoinsAmount] = useState<string>('');
  const [shiftNotes, setShiftNotes] = useState<string>('');

  const orders = snapshot?.orders ?? [];
  const outlet = snapshot?.outlet;
  const reconciliations = snapshot?.reconciliations ?? [];

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((order) => {
      if (statusFilter !== 'all' && order.status !== statusFilter) return false;
      if (!q) return true;
      return (
        order.order_number.toLowerCase().includes(q) ||
        (order.customer_name && order.customer_name.toLowerCase().includes(q)) ||
        (order.customer_phone && order.customer_phone.includes(q)) ||
        order.cashier_name.toLowerCase().includes(q)
      );
    });
  }, [orders, searchQuery, statusFilter]);

  const shiftSummary = useMemo(() => {
    const todayPrefix = new Date().toISOString().slice(0, 10);
    const todayOrders = orders.filter((o) => o.created_at.slice(0, 10) === todayPrefix);
    const completed = todayOrders.filter((o) => o.status === 'completed');
    const voided = todayOrders.filter((o) => o.status === 'voided');

    let cashSales = 0;
    let upiSales = 0;
    let cardSales = 0;

    for (const ord of completed) {
      for (const p of ord.payments) {
        if (p.mode === 'cash') cashSales = roundPaise(cashSales + p.amount);
        if (p.mode === 'upi') upiSales = roundPaise(upiSales + p.amount);
        if (p.mode === 'card') cardSales = roundPaise(cardSales + p.amount);
      }
    }

    const floatVal = Math.max(0, parseFloat(openingFloat) || 0);
    const expectedCash = roundPaise(floatVal + cashSales);

    const countedNotes = DENOMINATIONS.reduce((sum, note) => {
      const count = Math.max(0, parseInt(denomCounts[note] || '0', 10) || 0);
      return sum + note * count;
    }, 0);
    const countedCoins = Math.max(0, parseFloat(coinsAmount) || 0);
    const countedCash = roundPaise(countedNotes + countedCoins);
    const variance = roundPaise(countedCash - expectedCash);

    return {
      completedCount: completed.length,
      voidedCount: voided.length,
      cashSales,
      upiSales,
      cardSales,
      floatVal,
      expectedCash,
      countedCash,
      variance,
    };
  }, [coinsAmount, denomCounts, openingFloat, orders]);

  const handleConfirmVoid = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!voidTarget) return;
    if (!voidReason.trim()) {
      showToast('error', 'Please enter a reason to void this bill.');
      return;
    }
    try {
      await voidOrder(voidTarget.order_id, voidReason);
      setVoidTarget(null);
      setVoidReason('');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Unable to void order.');
    }
  };

  const handleCloseShift = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await saveShiftReconciliation({
        opening_float: shiftSummary.floatVal,
        expected_cash: shiftSummary.expectedCash,
        counted_cash: shiftSummary.countedCash,
        variance: shiftSummary.variance,
        upi_total: shiftSummary.upiSales,
        card_total: shiftSummary.cardSales,
        completed_order_count: shiftSummary.completedCount,
        voided_order_count: shiftSummary.voidedCount,
        notes: shiftNotes,
      });
      setShiftNotes('');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to close shift.');
    }
  };

  if (!outlet) return null;

  return (
    <div className="max-w-[1600px] mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Header & Sub-Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500">
            {outlet.name} · {outlet.code}
          </p>
          <h1 className="text-2xl font-bold text-slate-900 mt-0.5">
            Orders & End-of-Day Shift Close
          </h1>
        </div>

        <div className="inline-flex bg-slate-200/75 p-1 rounded-lg">
          <button
            type="button"
            onClick={() => setActiveTab('orders')}
            className={`px-4 py-2 rounded-md text-xs font-semibold whitespace-nowrap transition-colors min-h-[38px] ${
              activeTab === 'orders'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Order History ({orders.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('shift')}
            className={`px-4 py-2 rounded-md text-xs font-semibold whitespace-nowrap transition-colors min-h-[38px] ${
              activeTab === 'shift'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Shift Cash Reconciliation
          </button>
        </div>
      </div>

      {activeTab === 'orders' ? (
        <section
          aria-label="Order history ledger"
          className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
        >
          {/* Filters */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[240px] max-w-md">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search bill number, customer, or phone..."
                className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:bg-white focus:border-teal-600 min-h-[42px]"
              />
            </div>

            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
              {(['all', 'completed', 'voided'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setStatusFilter(status)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium capitalize min-h-[34px] ${
                    statusFilter === status
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {status}
                </button>
              ))}
            </div>
          </div>

          {filteredOrders.length === 0 ? (
            <div className="py-14 text-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-lg">
              No bills match the current filter for {outlet.name}.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                    <th className="py-2.5 pr-3">Bill No.</th>
                    <th className="py-2.5 px-3">Date & Time</th>
                    <th className="py-2.5 px-3">Items</th>
                    <th className="py-2.5 px-3">Customer</th>
                    <th className="py-2.5 px-3">Tender</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Total</th>
                    <th className="py-2.5 pl-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredOrders.map((order) => (
                    <tr key={order.order_id} className="hover:bg-slate-50/70">
                      <td className="py-3 pr-3 font-mono font-semibold text-slate-900">
                        {order.order_number}
                      </td>
                      <td className="py-3 px-3 font-mono tabular-nums text-xs text-slate-600">
                        {new Date(order.created_at).toLocaleString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-600 font-mono tabular-nums">
                        {order.items.length} lines
                      </td>
                      <td className="py-3 px-3 text-slate-700">
                        {order.customer_name ? (
                          <div>
                            <div className="text-xs font-medium">{order.customer_name}</div>
                            <div className="text-[11px] font-mono text-slate-400">
                              {order.customer_phone}
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">Walk-in</span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-xs uppercase font-medium text-slate-700">
                        {order.payments
                          .map((p) => `${p.mode} (${formatInr(p.amount)})`)
                          .join(' + ')}
                      </td>
                      <td className="py-3 px-3">
                        {order.status === 'completed' ? (
                          <span className="text-xs font-semibold text-teal-700">
                            Completed
                          </span>
                        ) : (
                          <div>
                            <span className="text-xs font-semibold text-red-600">
                              Voided
                            </span>
                            {order.void_reason && (
                              <div className="text-[11px] text-slate-500 truncate max-w-[160px]">
                                {order.void_reason}
                              </div>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-slate-900">
                        {formatInr(order.grand_total)}
                      </td>
                      <td className="py-3 pl-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onOpenReceipt(order)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 min-h-[34px]"
                          >
                            <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                            Reprint
                          </button>

                          {order.status === 'completed' && (
                            <button
                              type="button"
                              onClick={() => {
                                setVoidTarget(order);
                                setVoidReason('');
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-red-200 bg-red-50/60 hover:bg-red-100 text-xs font-medium text-red-700 min-h-[34px]"
                            >
                              <Ban className="w-3.5 h-3.5" aria-hidden="true" />
                              Void
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Denomination Counter & Shift Close Form */}
          <form
            onSubmit={handleCloseShift}
            className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-5"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Wallet className="w-4 h-4 text-slate-700" aria-hidden="true" />
                <h2 className="text-base font-bold text-slate-900">
                  Cash Drawer Count
                </h2>
              </div>
              <span className="text-xs text-slate-500">
                Date: {new Date().toLocaleDateString('en-IN')}
              </span>
            </div>

            <label className="block space-y-1.5 max-w-xs">
              <span className="text-xs font-medium text-slate-700">
                Opening Cash Float (₹)
              </span>
              <input
                type="number"
                min="0"
                step="10"
                value={openingFloat}
                onChange={(e) => setOpeningFloat(e.target.value)}
                className="w-full px-3 py-2 font-mono tabular-nums text-sm font-semibold border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
              />
            </label>

            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-700">
                INR Cash Denominations
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {DENOMINATIONS.map((note) => {
                  const qty = Math.max(0, parseInt(denomCounts[note] || '0', 10) || 0);
                  return (
                    <div
                      key={note}
                      className="flex items-center justify-between gap-2 p-2.5 bg-slate-50 border border-slate-200 rounded-lg"
                    >
                      <span className="text-xs font-mono font-bold text-slate-700 w-12">
                        ₹{note} ×
                      </span>
                      <input
                        type="number"
                        min="0"
                        value={denomCounts[note]}
                        placeholder="0"
                        onChange={(e) =>
                          setDenomCounts((prev) => ({
                            ...prev,
                            [note]: e.target.value,
                          }))
                        }
                        aria-label={`Count of ₹${note} notes`}
                        className="w-16 px-2 py-1 text-right font-mono tabular-nums text-xs bg-white border border-slate-300 rounded"
                      />
                      <span className="text-xs font-mono tabular-nums text-slate-500 w-16 text-right">
                        {formatInr(note * qty).replace('.00', '')}
                      </span>
                    </div>
                  );
                })}
              </div>

              <label className="block space-y-1 pt-2 max-w-xs">
                <span className="text-xs font-medium text-slate-700">
                  Coins & Loose Change (₹)
                </span>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={coinsAmount}
                  placeholder="0"
                  onChange={(e) => setCoinsAmount(e.target.value)}
                  className="w-full px-3 py-2 font-mono tabular-nums text-sm border border-slate-300 rounded-lg"
                />
              </label>
            </div>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700">
                Shift Handover Notes (Optional)
              </span>
              <textarea
                rows={2}
                value={shiftNotes}
                onChange={(e) => setShiftNotes(e.target.value)}
                placeholder="Note any cash drops, petty expenses, or discrepancy reasons..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
              />
            </label>

            <button
              type="submit"
              disabled={isMutating}
              className="w-full sm:w-auto px-5 py-3 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold min-h-[44px]"
            >
              {isMutating ? 'Saving Shift Close...' : 'Close Shift & Save Reconciliation'}
            </button>
          </form>

          {/* Expected vs Counted Summary + Past Closures */}
          <div className="lg:col-span-5 space-y-5">
            <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h2 className="text-base font-bold text-slate-900">
                Reconciliation Summary
              </h2>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between text-slate-600">
                  <span>Opening Float</span>
                  <span className="font-mono tabular-nums">
                    {formatInr(shiftSummary.floatVal)}
                  </span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Cash Sales ({shiftSummary.completedCount} bills)</span>
                  <span className="font-mono tabular-nums">
                    {formatInr(shiftSummary.cashSales)}
                  </span>
                </div>
                <div className="flex justify-between font-semibold text-slate-900 pt-2 border-t border-slate-100">
                  <span>Expected Drawer Cash</span>
                  <span className="font-mono tabular-nums">
                    {formatInr(shiftSummary.expectedCash)}
                  </span>
                </div>
                <div className="flex justify-between font-semibold text-slate-900">
                  <span>Counted Cash</span>
                  <span className="font-mono tabular-nums">
                    {formatInr(shiftSummary.countedCash)}
                  </span>
                </div>
                <div className="flex justify-between items-center pt-2 border-t border-slate-200">
                  <span className="font-bold text-slate-900">Cash Variance</span>
                  <span
                    className={`font-mono tabular-nums font-bold text-base ${
                      shiftSummary.variance === 0
                        ? 'text-teal-700'
                        : shiftSummary.variance > 0
                          ? 'text-indigo-700'
                          : 'text-red-600'
                    }`}
                  >
                    {shiftSummary.variance >= 0 ? '+' : ''}
                    {formatInr(shiftSummary.variance)}{' '}
                    <span className="text-xs font-sans font-semibold">
                      ({shiftSummary.variance === 0
                        ? 'Balanced'
                        : shiftSummary.variance > 0
                          ? 'Excess'
                          : 'Short'})
                    </span>
                  </span>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 grid grid-cols-2 gap-3 text-xs">
                <div className="bg-slate-50 rounded-lg p-3 border border-slate-200">
                  <div className="text-slate-500">Non-Cash UPI</div>
                  <div className="font-mono tabular-nums font-bold text-slate-900 text-sm mt-0.5">
                    {formatInr(shiftSummary.upiSales)}
                  </div>
                </div>
                <div className="bg-slate-50 rounded-lg p-3 border border-slate-200">
                  <div className="text-slate-500">Non-Cash Card</div>
                  <div className="font-mono tabular-nums font-bold text-slate-900 text-sm mt-0.5">
                    {formatInr(shiftSummary.cardSales)}
                  </div>
                </div>
              </div>
            </section>

            {/* Saved Shift Closures */}
            <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900">
                Recent Shift Closures ({reconciliations.length})
              </h3>
              {reconciliations.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No closed shifts recorded yet for {outlet.name}.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {reconciliations.slice(0, 5).map((rec) => (
                    <div key={rec.reconciliation_id} className="py-2.5 space-y-1 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1 font-semibold text-slate-800">
                          <CheckCircle2 className="w-3.5 h-3.5 text-teal-700" aria-hidden="true" />
                          {new Date(rec.closed_at).toLocaleString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                        <span
                          className={`font-mono tabular-nums font-semibold ${
                            rec.variance === 0 ? 'text-teal-700' : 'text-amber-700'
                          }`}
                        >
                          Var: {rec.variance >= 0 ? '+' : ''}
                          {formatInr(rec.variance)}
                        </span>
                      </div>
                      <div className="text-slate-500 font-mono tabular-nums">
                        Counted {formatInr(rec.counted_cash)} · Closed by {rec.closed_by_name}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* Void Order Confirmation Modal */}
      {voidTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="void-order-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
        >
          <form
            onSubmit={handleConfirmVoid}
            className="w-full max-w-md bg-white rounded-xl border border-slate-200 shadow-2xl p-5 space-y-4"
          >
            <div>
              <h2 id="void-order-title" className="text-base font-bold text-slate-900">
                Void Bill {voidTarget.order_number}
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Voiding restores item stock quantities and excludes{' '}
                <span className="font-mono font-semibold">
                  {formatInr(voidTarget.grand_total)}
                </span>{' '}
                from net shift sales.
              </p>
            </div>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700">
                Void Reason (Required)
              </span>
              <input
                type="text"
                required
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                placeholder="e.g. Wrong weight entered, customer cancelled"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-red-600"
              />
            </label>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setVoidTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50 min-h-[40px]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isMutating}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold min-h-[40px]"
              >
                {isMutating ? 'Voiding...' : 'Confirm Void'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
