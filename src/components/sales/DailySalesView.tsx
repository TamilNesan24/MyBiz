import React, { useMemo, useState } from 'react';
import {
  Ban,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Download,
  MessageCircle,
  Printer,
  ReceiptText,
  RotateCcw,
  Search,
  ShoppingBag,
  TrendingUp,
  X,
} from 'lucide-react';
import { usePos } from '../../context/PosContext';
import { Order } from '../../types/pos';
import { formatInr, formatQty, getOrderNetTotal, roundPaise } from '../../utils/currency';
import { ReturnExchangeModal } from './ReturnExchangeModal';

interface DailySalesViewProps {
  onOpenReceipt: (order: Order) => void;
}

function toLocalDateKey(isoOrDate: string | Date): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function getOrderDateKey(order: Order): string {
  return order.sale_date || toLocalDateKey(order.created_at);
}

function shiftDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + deltaDays);
  return toLocalDateKey(dt);
}

function formatReadableDate(dateKey: string, todayKey: string, yesterdayKey: string): string {
  if (dateKey === todayKey) return 'Today';
  if (dateKey === yesterdayKey) return 'Yesterday';
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  return dt.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export const DailySalesView: React.FC<DailySalesViewProps> = ({ onOpenReceipt }) => {
  const { snapshot, voidOrder, setActiveView, showToast } = usePos();
  const outlet = snapshot?.outlet;
  const orders = snapshot?.orders ?? [];

  const todayKey = useMemo(() => toLocalDateKey(new Date()), []);
  const yesterdayKey = useMemo(() => shiftDateKey(todayKey, -1), [todayKey]);

  const [selectedDate, setSelectedDate] = useState<string>(todayKey);
  const [viewAllDates, setViewAllDates] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [voidTarget, setVoidTarget] = useState<Order | null>(null);
  const [voidReason, setVoidReason] = useState('Customer cancelled');
  const [returnTarget, setReturnTarget] = useState<Order | null>(null);

  // Dates that already have saved bills, sorted newest first
  const dateSummaries = useMemo(() => {
    const map = new Map<string, { count: number; total: number }>();
    for (const o of orders) {
      if (o.status !== 'completed') continue;
      const dk = getOrderDateKey(o);
      if (dk) {
        const cur = map.get(dk) ?? { count: 0, total: 0 };
        cur.count += 1;
        cur.total = roundPaise(cur.total + o.grand_total);
        map.set(dk, cur);
      }
      if (o.returns?.length) {
        for (const r of o.returns) {
          const rdk = r.return_date || dk;
          if (!rdk) continue;
          const rcur = map.get(rdk) ?? { count: 0, total: 0 };
          rcur.total = roundPaise(rcur.total + r.net_adjustment);
          map.set(rdk, rcur);
        }
      }
    }
    return Array.from(map.entries())
      .map(([dk, s]) => [dk, { count: s.count, total: roundPaise(Math.max(0, s.total)) }] as const)
      .sort((a, b) => b[0].localeCompare(a[0]))
      .slice(0, 7);
  }, [orders]);

  // Orders matching the selected date (or all dates) + search filter
  const scopedOrders = useMemo(() => {
    return orders
      .filter((o) => viewAllDates || getOrderDateKey(o) === selectedDate)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }, [orders, selectedDate, viewAllDates]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return scopedOrders;
    return scopedOrders.filter(
      (o) =>
        o.order_number.toLowerCase().includes(q) ||
        (o.customer_name && o.customer_name.toLowerCase().includes(q)) ||
        (o.customer_phone && o.customer_phone.toLowerCase().includes(q)) ||
        o.items.some((item) => item.product_name.toLowerCase().includes(q))
    );
  }, [scopedOrders, searchQuery]);

  // Daily analytics metrics (computed from completed bills in scope)
  const analytics = useMemo(() => {
    const completed = scopedOrders.filter((o) => o.status === 'completed');
    const cancelledCount = scopedOrders.length - completed.length;
    const grossSales = roundPaise(completed.reduce((s, o) => s + o.grand_total, 0));

    let cashTotal = 0;
    let upiTotal = 0;
    let cardTotal = 0;
    let printedCount = 0;
    let whatsappCount = 0;
    let returnAdjustTotal = 0;
    let returnCount = 0;

    const itemMap = new Map<
      string,
      { name: string; unit: string; qty: number; revenue: number; bills: number }
    >();

    for (const o of completed) {
      if (o.printed_at) printedCount += 1;
      if (o.whatsapp_shared_at) whatsappCount += 1;

      for (const p of o.payments) {
        if (p.mode === 'cash') cashTotal = roundPaise(cashTotal + p.amount);
        else if (p.mode === 'upi') upiTotal = roundPaise(upiTotal + p.amount);
        else if (p.mode === 'card') cardTotal = roundPaise(cardTotal + p.amount);
      }

      const seenInOrder = new Set<string>();
      for (const item of o.items) {
        const key = `${item.product_id}_${item.unit}`;
        const existing = itemMap.get(key) ?? {
          name: item.product_name,
          unit: item.unit,
          qty: 0,
          revenue: 0,
          bills: 0,
        };
        existing.qty = Number((existing.qty + item.qty).toFixed(3));
        existing.revenue = roundPaise(existing.revenue + item.line_total);
        if (!seenInOrder.has(key)) {
          existing.bills += 1;
          seenInOrder.add(key);
        }
        itemMap.set(key, existing);
      }
    }

    // Apply refund/exchange adjustments on the date each return was processed
    for (const o of orders) {
      if (o.status !== 'completed' || !o.returns?.length) continue;
      for (const r of o.returns) {
        if (!viewAllDates && r.return_date !== selectedDate) continue;
        returnCount += 1;
        returnAdjustTotal = roundPaise(returnAdjustTotal + r.net_adjustment);
        if (r.payment_mode === 'cash') cashTotal = roundPaise(cashTotal + r.net_adjustment);
        else if (r.payment_mode === 'upi') upiTotal = roundPaise(upiTotal + r.net_adjustment);
        else if (r.payment_mode === 'card') cardTotal = roundPaise(cardTotal + r.net_adjustment);
      }
    }

    const totalSales = roundPaise(Math.max(0, grossSales + returnAdjustTotal));
    const avgBill = completed.length > 0 ? roundPaise(totalSales / completed.length) : 0;

    const topItems = Array.from(itemMap.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 8);

    return {
      completedCount: completed.length,
      cancelledCount,
      totalSales,
      grossSales,
      returnAdjustTotal,
      returnCount,
      avgBill,
      cashTotal,
      upiTotal,
      cardTotal,
      printedCount,
      whatsappCount,
      topItems,
    };
  }, [orders, scopedOrders, selectedDate, viewAllDates]);

  const handleExportCsv = () => {
    const headers = [
      'Date',
      'Time',
      'Bill No',
      'Status',
      'Customer',
      'Items',
      'Payment Modes',
      'Printed',
      'WhatsApp',
      'Returns/Exchanges',
      'Original Total INR',
      'Net Total INR',
    ];
    const rows = filteredOrders.map((o) => {
      const dk = getOrderDateKey(o);
      const time = new Date(o.created_at).toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
      });
      const itemsText = o.items
        .map((i) => `${i.product_name} (${formatQty(i.qty, i.unit)})`)
        .join('; ');
      const pays = o.payments.map((p) => `${p.mode.toUpperCase()}:${p.amount}`).join(' + ');
      const returnsSummary = (o.returns ?? [])
        .map((r) => `${r.type.toUpperCase()} (${r.net_adjustment >= 0 ? '+' : ''}${r.net_adjustment})`)
        .join('; ');
      const netTotal = getOrderNetTotal(o);
      return [
        dk,
        time,
        o.order_number,
        o.status,
        o.customer_name || '',
        itemsText,
        pays,
        o.printed_at ? 'Yes' : 'No',
        o.whatsapp_shared_at ? 'Yes' : 'No',
        returnsSummary,
        o.grand_total.toFixed(2),
        netTotal.toFixed(2),
      ]
        .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
        .join(',');
    });

    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sales-${viewAllDates ? 'all-dates' : selectedDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('success', 'Sales report exported as CSV');
  };

  const handleConfirmVoid = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!voidTarget) return;
    await voidOrder(voidTarget.order_id, voidReason);
    setVoidTarget(null);
    setVoidReason('Customer cancelled');
  };

  const maxItemRevenue = analytics.topItems[0]?.revenue ?? 1;

  if (!outlet) return null;

  return (
    <div className="max-w-[1600px] mx-auto px-4 sm:px-6 py-5 space-y-5">
      {/* Header & Date Selector */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Sales &amp; Bills</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Every printed or WhatsApp bill is saved automatically under its date for sales tracking.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setViewAllDates(false);
              setSelectedDate(todayKey);
            }}
            className={`px-3 py-2 rounded-xl text-xs font-bold border min-h-[40px] ${
              !viewAllDates && selectedDate === todayKey
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            Today
          </button>

          <button
            type="button"
            onClick={() => {
              setViewAllDates(false);
              setSelectedDate(yesterdayKey);
            }}
            className={`px-3 py-2 rounded-xl text-xs font-bold border min-h-[40px] ${
              !viewAllDates && selectedDate === yesterdayKey
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            Yesterday
          </button>

          <div className="inline-flex items-center bg-white border border-slate-300 rounded-xl overflow-hidden min-h-[40px]">
            <button
              type="button"
              onClick={() => {
                setViewAllDates(false);
                setSelectedDate((prev) => shiftDateKey(prev, -1));
              }}
              aria-label="Previous date"
              className="px-2.5 py-2 hover:bg-slate-100 text-slate-700"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <input
              type="date"
              value={selectedDate}
              max={todayKey}
              onChange={(e) => {
                if (e.target.value) {
                  setViewAllDates(false);
                  setSelectedDate(e.target.value);
                }
              }}
              aria-label="Select sales date"
              className="px-2 py-1.5 text-xs font-mono font-bold text-slate-900 focus:outline-none bg-transparent"
            />
            <button
              type="button"
              disabled={selectedDate >= todayKey}
              onClick={() => {
                setViewAllDates(false);
                setSelectedDate((prev) => shiftDateKey(prev, 1));
              }}
              aria-label="Next date"
              className="px-2.5 py-2 hover:bg-slate-100 text-slate-700 disabled:opacity-40"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setViewAllDates((prev) => !prev)}
            className={`px-3 py-2 rounded-xl text-xs font-bold border min-h-[40px] ${
              viewAllDates
                ? 'bg-brand-primary border-transparent'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            All Dates
          </button>

          <button
            type="button"
            disabled={filteredOrders.length === 0}
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-40 text-xs font-bold text-slate-800 min-h-[40px]"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Quick Date Chips for Recent Days with Saved Bills */}
      {dateSummaries.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wide shrink-0 mr-1">
            Saved Dates:
          </span>
          {dateSummaries.map(([dk, stats]) => {
            const active = !viewAllDates && selectedDate === dk;
            return (
              <button
                key={dk}
                type="button"
                onClick={() => {
                  setViewAllDates(false);
                  setSelectedDate(dk);
                }}
                className={`px-3 py-1.5 rounded-xl border text-xs whitespace-nowrap shrink-0 flex items-center gap-2 transition-colors ${
                  active
                    ? 'bg-brand-soft border-brand-primary text-brand-primary font-bold'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 font-medium'
                }`}
              >
                <CalendarDays className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{formatReadableDate(dk, todayKey, yesterdayKey)}</span>
                <span className="font-mono tabular-nums font-bold text-slate-900">
                  {formatInr(stats.total)}
                </span>
                <span className="text-[11px] text-slate-500">({stats.count})</span>
              </button>
            );
          })}
        </div>
      )}

      {/* 4 Summary Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-1">
          <div className="text-xs font-semibold text-slate-500 flex items-center justify-between">
            <span>
              {viewAllDates
                ? 'All-Time Sales'
                : `${formatReadableDate(selectedDate, todayKey, yesterdayKey)} Sales`}
            </span>
            <TrendingUp className="w-4 h-4 text-emerald-600" aria-hidden="true" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900">
            {formatInr(analytics.totalSales)}
          </div>
          <div className="text-xs text-slate-500 font-mono tabular-nums">
            Avg bill: {formatInr(analytics.avgBill)}
            {analytics.returnCount > 0 && (
              <span className="ml-2 text-amber-700 font-semibold">
                · Adj: {analytics.returnAdjustTotal >= 0 ? '+' : ''}
                {formatInr(analytics.returnAdjustTotal)}
              </span>
            )}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-1.5">
          <div className="text-xs font-semibold text-slate-500">Payment Split</div>
          <div className="space-y-1 text-xs font-mono tabular-nums">
            <div className="flex justify-between">
              <span className="text-slate-600 font-sans">UPI</span>
              <span className="font-bold text-slate-900">{formatInr(analytics.upiTotal)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600 font-sans">Cash</span>
              <span className="font-bold text-slate-900">{formatInr(analytics.cashTotal)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600 font-sans">Card</span>
              <span className="font-bold text-slate-900">{formatInr(analytics.cardTotal)}</span>
            </div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-1">
          <div className="text-xs font-semibold text-slate-500 flex items-center justify-between">
            <span>Bills Saved</span>
            <ReceiptText className="w-4 h-4 text-slate-400" aria-hidden="true" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900">
            {analytics.completedCount}
          </div>
          <div className="text-xs text-slate-500 flex flex-wrap gap-x-2.5 gap-y-0.5">
            <span>{analytics.printedCount} printed</span>
            <span>{analytics.whatsappCount} WhatsApp</span>
            {analytics.cancelledCount > 0 && (
              <span className="text-red-600">{analytics.cancelledCount} cancelled</span>
            )}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-1">
          <div className="text-xs font-semibold text-slate-500 flex items-center justify-between">
            <span>Top Selling Item</span>
            <ShoppingBag className="w-4 h-4 text-slate-400" aria-hidden="true" />
          </div>
          {analytics.topItems[0] ? (
            <>
              <div className="text-base font-bold text-slate-900 truncate">
                {analytics.topItems[0].name}
              </div>
              <div className="text-xs font-mono tabular-nums text-slate-600">
                {formatQty(analytics.topItems[0].qty, analytics.topItems[0].unit as never)} ·{' '}
                {formatInr(analytics.topItems[0].revenue)}
              </div>
            </>
          ) : (
            <div className="text-sm text-slate-400 pt-1">No sales yet</div>
          )}
        </div>
      </div>

      {/* Main Split: Top Items Breakdown + Saved Bills List */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Top Items for Selected Date */}
        <section className="xl:col-span-4 bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="px-4 py-3.5 border-b border-slate-200">
            <h2 className="text-sm font-bold text-slate-900">Item Sales Breakdown</h2>
            <p className="text-[11px] text-slate-500">
              {viewAllDates
                ? 'Top items across all saved dates'
                : `Items sold on ${formatReadableDate(selectedDate, todayKey, yesterdayKey)}`}
            </p>
          </div>
          <div className="p-4 space-y-3">
            {analytics.topItems.length === 0 ? (
              <p className="text-xs text-slate-500 py-8 text-center">
                No completed bills on this date yet.
              </p>
            ) : (
              analytics.topItems.map((item) => {
                const pct = Math.max(6, Math.round((item.revenue / maxItemRevenue) * 100));
                return (
                  <div key={`${item.name}_${item.unit}`} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-slate-900 truncate">{item.name}</span>
                      <span className="font-mono tabular-nums font-bold text-slate-900 shrink-0">
                        {formatInr(item.revenue)}
                      </span>
                    </div>
                    <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-brand-primary rounded-full"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500 font-mono tabular-nums">
                      <span>{formatQty(item.qty, item.unit as never)}</span>
                      <span>
                        {item.bills} {item.bills === 1 ? 'bill' : 'bills'}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Saved Bills List for Selected Date */}
        <section className="xl:col-span-8 bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="px-4 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Saved Bills ({filteredOrders.length})
              </h2>
              <p className="text-[11px] text-slate-500">
                {viewAllDates ? 'Showing all dates' : `Date: ${selectedDate}`}
              </p>
            </div>

            <div className="relative min-w-[200px] flex-1 max-w-xs">
              <Search
                className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search bill no, item, phone..."
                className="w-full pl-8 pr-7 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:bg-white focus:border-brand-primary min-h-[38px]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear bill search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {filteredOrders.length === 0 ? (
            <div className="py-14 px-4 text-center space-y-3">
              <p className="text-sm font-bold text-slate-700">
                No bills saved for {viewAllDates ? 'this search' : selectedDate}
              </p>
              <button
                type="button"
                onClick={() => setActiveView('pos')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-primary text-xs font-bold min-h-[40px]"
              >
                Create New Bill
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredOrders.map((order) => {
                const timeText = new Date(order.created_at).toLocaleTimeString('en-IN', {
                  hour: '2-digit',
                  minute: '2-digit',
                });
                const payLabel = order.payments.map((p) => p.mode.toUpperCase()).join(' + ');
                const isVoided = order.status === 'voided';
                const within24h =
                  Date.now() - new Date(order.created_at).getTime() <= 24 * 60 * 60 * 1000;
                const orderReturns = order.returns ?? [];
                const hasAnyReturn = orderReturns.length > 0;
                const netTotal = getOrderNetTotal(order);
                const isFullyRefunded = hasAnyReturn && netTotal <= 0;
                const hasRemainingReturnable = order.items.some((item) => {
                  const retQty = orderReturns.reduce((s, r) => {
                    const hit = r.returned_items.find((ri) => ri.order_item_id === item.order_item_id);
                    return s + (hit ? hit.qty : 0);
                  }, 0);
                  return item.qty - retQty > 0.0005;
                });
                const canReturnOrExchange =
                  !isVoided && within24h && hasRemainingReturnable;
                return (
                  <div
                    key={order.order_id}
                    className={`p-4 flex flex-wrap items-center justify-between gap-3 ${
                      isVoided ? 'bg-slate-50/70 opacity-75' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-bold text-slate-900">
                          {order.order_number}
                        </span>
                        <span className="text-xs text-slate-500 font-mono">
                          {viewAllDates ? `${getOrderDateKey(order)} · ` : ''}
                          {timeText}
                        </span>
                        <span className="text-[11px] font-bold uppercase text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md">
                          {payLabel}
                        </span>
                        {order.printed_at && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md">
                            <Printer className="w-3 h-3" aria-hidden="true" />
                            Printed
                          </span>
                        )}
                        {order.whatsapp_shared_at && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md">
                            <MessageCircle className="w-3 h-3" aria-hidden="true" />
                            WhatsApp
                          </span>
                        )}
                        {hasAnyReturn && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800 bg-amber-50 px-2 py-0.5 rounded-md">
                            <RotateCcw className="w-3 h-3" aria-hidden="true" />
                            {isFullyRefunded
                              ? 'Fully Refunded'
                              : orderReturns.some((r) => r.type === 'exchange')
                                ? 'Exchanged'
                                : 'Refunded'}
                          </span>
                        )}
                        {isVoided && (
                          <span className="text-[11px] font-bold text-red-700 bg-red-50 px-2 py-0.5 rounded-md">
                            Cancelled
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-slate-600 truncate">
                        {order.customer_name ? (
                          <span className="font-semibold text-slate-800 mr-1.5">
                            {order.customer_name}:
                          </span>
                        ) : null}
                        {order.items
                          .map((i) => `${i.product_name} (${formatQty(i.qty, i.unit)})`)
                          .join(', ')}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="text-right mr-1">
                        <div
                          className={`text-base font-bold font-mono tabular-nums ${
                            isVoided ? 'line-through text-slate-400' : 'text-slate-900'
                          }`}
                        >
                          {formatInr(hasAnyReturn ? netTotal : order.grand_total)}
                        </div>
                        {hasAnyReturn && !isVoided && (
                          <div className="text-[11px] font-mono tabular-nums text-slate-400 line-through">
                            Was {formatInr(order.grand_total)}
                          </div>
                        )}
                      </div>

                      {canReturnOrExchange && (
                        <button
                          type="button"
                          onClick={() => setReturnTarget(order)}
                          className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-xs font-bold text-amber-900 min-h-[38px]"
                        >
                          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                          Return
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => onOpenReceipt(order)}
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-xs font-bold text-slate-800 min-h-[38px]"
                      >
                        <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                        Bill
                      </button>

                      {!isVoided && (
                        <button
                          type="button"
                          onClick={() => setVoidTarget(order)}
                          aria-label={`Cancel bill ${order.order_number}`}
                          className="p-2 rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-50 min-h-[38px] min-w-[38px] flex items-center justify-center"
                        >
                          <Ban className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Cancel Bill Confirmation Modal */}
      {voidTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
        >
          <form
            onSubmit={(e) => void handleConfirmVoid(e)}
            className="w-full max-w-sm bg-white rounded-2xl border border-slate-200 shadow-2xl p-5 space-y-4"
          >
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Cancel bill {voidTarget.order_number}?
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                This removes {formatInr(getOrderNetTotal(voidTarget))} from daily sales totals while keeping the record.
              </p>
            </div>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700">Reason</span>
              <input
                type="text"
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-brand-primary"
              />
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setVoidTarget(null)}
                className="flex-1 py-2.5 px-3 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                Keep Bill
              </button>
              <button
                type="submit"
                className="flex-1 py-2.5 px-3 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold"
              >
                Cancel Bill
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 24-Hour Return / Exchange Modal */}
      {returnTarget && (
        <ReturnExchangeModal
          order={returnTarget}
          onClose={() => setReturnTarget(null)}
          onCompleted={(updated) => {
            setReturnTarget(null);
            onOpenReceipt(updated);
          }}
        />
      )}
    </div>
  );
};
