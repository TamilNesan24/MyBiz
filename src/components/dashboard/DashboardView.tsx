import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Banknote,
  CreditCard,
  Globe,
  MapPin,
  Phone,
  QrCode,
  Receipt,
  Store,
} from 'lucide-react';
import { usePos } from '../../context/PosContext';
import { Order, PaymentMode } from '../../types/pos';
import { formatInr, formatQty, roundPaise } from '../../utils/currency';
import { VerticalExtensionBoundary } from '../verticals/VerticalExtensionBoundary';

interface DashboardViewProps {
  onOpenReceipt: (order: Order) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({ onOpenReceipt }) => {
  const { snapshot, outlets, activeSubdomain, requestOutletSwitch, setActiveView } = usePos();
  const [bannerMode, setBannerMode] = useState<'primary' | 'secondary'>('primary');

  const tenantOutlets = useMemo(() => {
    if (!snapshot) return [];
    return outlets.filter((o) => o.tenant_id === snapshot.tenant.tenant_id);
  }, [outlets, snapshot]);

  const metrics = useMemo(() => {
    if (!snapshot) return null;
    const todayPrefix = new Date().toISOString().slice(0, 10);
    const todayOrders = snapshot.orders.filter((o) =>
      o.created_at.slice(0, 10) === todayPrefix
    );
    const completed = todayOrders.filter((o) => o.status === 'completed');
    const voided = todayOrders.filter((o) => o.status === 'voided');

    const totalSales = roundPaise(
      completed.reduce((sum, o) => sum + o.grand_total, 0)
    );
    const totalTax = roundPaise(
      completed.reduce((sum, o) => sum + o.cgst_total + o.sgst_total, 0)
    );
    const avgBill = completed.length > 0 ? roundPaise(totalSales / completed.length) : 0;

    const paymentTotals: Record<PaymentMode, number> = {
      cash: 0,
      upi: 0,
      card: 0,
    };

    for (const order of completed) {
      for (const p of order.payments) {
        paymentTotals[p.mode] = roundPaise(paymentTotals[p.mode] + p.amount);
      }
    }

    const lowStockProducts = snapshot.products.filter(
      (p) => p.is_active && p.stock_qty <= p.low_stock_threshold
    );

    const wastageProducts = snapshot.outlet.settings.enable_wastage_log
      ? snapshot.products.filter((p) => p.wastage_qty_today > 0)
      : [];

    return {
      completedCount: completed.length,
      voidedCount: voided.length,
      totalSales,
      totalTax,
      avgBill,
      paymentTotals,
      lowStockProducts,
      wastageProducts,
      recentOrders: snapshot.orders.slice(0, 6),
    };
  }, [snapshot]);

  if (!snapshot || !metrics) {
    return null;
  }

  const { outlet, tenant } = snapshot;
  const displayedBanner =
    bannerMode === 'secondary' && outlet.secondaryBannerUrl
      ? outlet.secondaryBannerUrl
      : outlet.bannerUrl;
  const paymentSum =
    metrics.paymentTotals.cash +
    metrics.paymentTotals.upi +
    metrics.paymentTotals.card;

  const paymentRows: {
    mode: PaymentMode;
    label: string;
    amount: number;
    barClass: string;
    icon: React.ReactNode;
  }[] = [
    {
      mode: 'upi',
      label: 'UPI',
      amount: metrics.paymentTotals.upi,
      barClass: 'bg-brand-accent',
      icon: <QrCode className="w-4 h-4 text-brand-primary" aria-hidden="true" />,
    },
    {
      mode: 'cash',
      label: 'Cash',
      amount: metrics.paymentTotals.cash,
      barClass: 'bg-slate-800',
      icon: <Banknote className="w-4 h-4 text-slate-700" aria-hidden="true" />,
    },
    {
      mode: 'card',
      label: 'Card',
      amount: metrics.paymentTotals.card,
      barClass: 'bg-indigo-600',
      icon: <CreditCard className="w-4 h-4 text-indigo-700" aria-hidden="true" />,
    },
  ];

  return (
    <div className="max-w-[1600px] mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Subdomain Storefront Banner Showcase (when client banner assets exist) */}
      {displayedBanner ? (
        <section
          aria-label="Storefront subdomain showcase"
          className="bg-slate-950 text-white rounded-xl border border-slate-800 overflow-hidden grid grid-cols-1 lg:grid-cols-12"
        >
          <div className="lg:col-span-6 bg-black relative flex flex-col justify-between">
            <img
              src={displayedBanner}
              alt={`${outlet.name} storefront banner`}
              referrerPolicy="no-referrer"
              className="w-full h-56 sm:h-64 lg:h-full object-contain bg-black"
            />
            {outlet.secondaryBannerUrl && (
              <div className="absolute bottom-3 right-3 flex items-center gap-1.5 bg-slate-950/90 border border-slate-700 rounded-lg p-1">
                <button
                  type="button"
                  onClick={() => setBannerMode('primary')}
                  className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors ${
                    bannerMode === 'primary'
                      ? 'bg-brand-primary text-white font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Shop Crest
                </button>
                <button
                  type="button"
                  onClick={() => setBannerMode('secondary')}
                  className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors ${
                    bannerMode === 'secondary'
                      ? 'bg-brand-primary text-white font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Fresh Livestock Flex
                </button>
              </div>
            )}
          </div>

          <div className="lg:col-span-6 p-5 sm:p-6 flex flex-col justify-between gap-5">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1.5 text-xs font-mono text-amber-300">
                  <Globe className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{activeSubdomain}</span>
                </div>
                <span className="text-xs font-mono text-slate-400">
                  {outlet.code} · {tenant.name}
                </span>
              </div>

              <div>
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
                  {outlet.name}
                </h1>
                {outlet.tagline && (
                  <p className="text-sm font-medium text-emerald-400 mt-0.5">
                    {outlet.tagline}
                  </p>
                )}
              </div>

              <div className="space-y-1.5 text-xs text-slate-300 pt-1">
                <div className="flex items-start gap-2">
                  <MapPin className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" aria-hidden="true" />
                  <span>{outlet.address}</span>
                </div>
                <div className="flex items-center gap-2 font-mono text-amber-300">
                  <Phone className="w-3.5 h-3.5 text-red-400 shrink-0" aria-hidden="true" />
                  <span>{outlet.phone}</span>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3">
              {tenantOutlets.length > 1 && (
                <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Switch client outlet">
                  {tenantOutlets.map((branch) => {
                    const isCurrent = branch.outlet_id === outlet.outlet_id;
                    return (
                      <button
                        key={branch.outlet_id}
                        type="button"
                        onClick={() => {
                          setBannerMode('primary');
                          requestOutletSwitch(tenant.tenant_id, branch.outlet_id);
                        }}
                        className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors min-h-[40px] ${
                          isCurrent
                            ? 'bg-white text-slate-950'
                            : 'bg-slate-900 text-slate-300 border border-slate-700 hover:bg-slate-800 hover:text-white'
                        }`}
                      >
                        <Store className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span className="whitespace-nowrap">
                          {branch.name.replace(`${tenant.name} — `, '')}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              <button
                type="button"
                onClick={() => setActiveView('pos')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-brand-primary text-sm font-semibold min-h-[44px] whitespace-nowrap shrink-0"
              >
                <span>Open POS Terminal</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </section>
      ) : (
        /* Default Outlet Header Row for non-banner tenants */
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs text-slate-500">
              {activeSubdomain} · {tenant.name} · {outlet.code} ·{' '}
              {outlet.profile === 'restaurant' ? 'Restaurant Profile' : 'Retail Weight Profile'}
            </p>
            <h1 className="text-2xl font-bold text-slate-900 mt-0.5">
              {outlet.name} — Shift Overview
            </h1>
          </div>

          <button
            type="button"
            onClick={() => setActiveView('pos')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-brand-primary text-sm font-semibold min-h-[44px] whitespace-nowrap shrink-0"
          >
            <span>Open POS Terminal</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1.5">
          <div className="text-xs font-medium text-slate-500">Today&apos;s Net Sales</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900">
            {formatInr(metrics.totalSales)}
          </div>
          <div className="text-xs text-slate-500">
            Across {metrics.completedCount} completed bills
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1.5">
          <div className="text-xs font-medium text-slate-500">Order Volume</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900">
            {metrics.completedCount}
          </div>
          <div className="text-xs text-slate-500 tabular-nums">
            {metrics.voidedCount} voided today
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1.5">
          <div className="text-xs font-medium text-slate-500">Average Bill Value</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900">
            {formatInr(metrics.avgBill)}
          </div>
          <div className="text-xs text-slate-500">
            Completed transactions only
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1.5">
          <div className="text-xs font-medium text-slate-500">GST Collected (CGST + SGST)</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900">
            {formatInr(metrics.totalTax)}
          </div>
          <div className="text-xs text-slate-500">
            GSTIN {outlet.gstin}
          </div>
        </div>
      </div>

      {/* Vertical Extension Hook Slot */}
      <VerticalExtensionBoundary
        outlet={outlet}
        cartLineCount={0}
        cartGrandTotal={0}
        location="dashboard_slot"
      />

      {/* Payment Breakdown + Alerts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Payment Mode Breakdown */}
        <section
          aria-label="Payment mode breakdown"
          className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">Payment Mode Breakdown</h2>
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              {formatInr(paymentSum)}
            </span>
          </div>

          <div className="space-y-4">
            {paymentRows.map((row) => {
              const pct = paymentSum > 0 ? Math.round((row.amount / paymentSum) * 100) : 0;
              return (
                <div key={row.mode} className="space-y-1.5">
                  <div className="flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2 font-medium text-slate-800">
                      {row.icon}
                      <span>{row.label}</span>
                    </div>
                    <div className="font-mono tabular-nums text-slate-900 font-semibold">
                      {formatInr(row.amount)}{' '}
                      <span className="text-xs font-normal text-slate-500">
                        ({pct}%)
                      </span>
                    </div>
                  </div>
                  <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${row.barClass}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Low Stock & Wastage Alerts */}
        <section
          aria-label="Stock and wastage alerts"
          className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-slate-900">
              Low-Stock & Wastage Alerts
            </h2>
            <span className="text-xs text-slate-500 tabular-nums">
              {metrics.lowStockProducts.length} low-stock ·{' '}
              {outlet.settings.enable_wastage_log
                ? `${metrics.wastageProducts.length} wastage entries`
                : 'Wastage log disabled'}
            </span>
          </div>

          {metrics.lowStockProducts.length === 0 && metrics.wastageProducts.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-lg">
              Inventory levels are healthy across {outlet.name}.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                    <th className="py-2 pr-3">Item</th>
                    <th className="py-2 px-3">Alert Type</th>
                    <th className="py-2 px-3 text-right">On Hand</th>
                    <th className="py-2 pl-3 text-right">
                      {outlet.settings.enable_wastage_log ? 'Wastage Today' : 'Threshold'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {metrics.lowStockProducts.map((p) => (
                    <tr key={`low-${p.product_id}`} className="hover:bg-slate-50/70">
                      <td className="py-2.5 pr-3">
                        <div className="font-medium text-slate-900">{p.name}</div>
                        <div className="text-xs font-mono text-slate-400">{p.sku}</div>
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          Low Stock
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {formatQty(p.stock_qty, p.unit)}
                      </td>
                      <td className="py-2.5 pl-3 text-right font-mono tabular-nums text-slate-500">
                        {outlet.settings.enable_wastage_log
                          ? formatQty(p.wastage_qty_today, p.unit)
                          : `Min ${formatQty(p.low_stock_threshold, p.unit)}`}
                      </td>
                    </tr>
                  ))}

                  {metrics.wastageProducts
                    .filter((p) => p.stock_qty > p.low_stock_threshold)
                    .map((p) => (
                      <tr key={`wst-${p.product_id}`} className="hover:bg-slate-50/70">
                        <td className="py-2.5 pr-3">
                          <div className="font-medium text-slate-900">{p.name}</div>
                          <div className="text-xs font-mono text-slate-400">{p.sku}</div>
                        </td>
                        <td className="py-2.5 px-3">
                          <span className="text-xs font-medium text-slate-700">
                            Wastage Logged
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                          {formatQty(p.stock_qty, p.unit)}
                        </td>
                        <td className="py-2.5 pl-3 text-right font-mono tabular-nums font-semibold text-red-700">
                          {formatQty(p.wastage_qty_today, p.unit)}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* Recent Transactions Quick Ledger */}
      <section
        aria-label="Recent outlet orders"
        className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">Recent Outlet Bills</h2>
          <button
            type="button"
            onClick={() => setActiveView('orders')}
            className="text-xs font-semibold text-brand-primary hover:opacity-80"
          >
            View all & Shift Close →
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                <th className="py-2.5 pr-3">Bill No.</th>
                <th className="py-2.5 px-3">Time</th>
                <th className="py-2.5 px-3">Customer</th>
                <th className="py-2.5 px-3">Payment</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3 text-right">Amount</th>
                <th className="py-2.5 pl-3 text-right">Receipt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {metrics.recentOrders.map((order) => (
                <tr key={order.order_id} className="hover:bg-slate-50/70">
                  <td className="py-2.5 pr-3 font-mono font-semibold text-slate-900">
                    {order.order_number}
                  </td>
                  <td className="py-2.5 px-3 font-mono tabular-nums text-xs text-slate-600">
                    {new Date(order.created_at).toLocaleTimeString('en-IN', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </td>
                  <td className="py-2.5 px-3 text-slate-700">
                    {order.customer_name || 'Walk-in'}
                  </td>
                  <td className="py-2.5 px-3 text-xs uppercase font-medium text-slate-600">
                    {order.payments.map((p) => p.mode).join(' + ')}
                  </td>
                  <td className="py-2.5 px-3">
                    <span
                      className={`text-xs font-semibold ${
                        order.status === 'completed' ? 'text-emerald-700' : 'text-red-600'
                      }`}
                    >
                      {order.status === 'completed' ? 'Completed' : 'Voided'}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                    {formatInr(order.grand_total)}
                  </td>
                  <td className="py-2.5 pl-3 text-right">
                    <button
                      type="button"
                      onClick={() => onOpenReceipt(order)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:text-brand-primary px-2 py-1 rounded hover:bg-slate-100"
                    >
                      <Receipt className="w-3.5 h-3.5" aria-hidden="true" />
                      View
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
