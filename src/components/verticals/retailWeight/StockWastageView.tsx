import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  ClipboardCheck,
  PackagePlus,
  Search,
  Trash2,
} from 'lucide-react';
import { usePos } from '../../../context/PosContext';
import { StockEntryReason, StockEntryType } from '../../../types/pos';
import { formatInr, formatQty, roundPaise, roundWeight } from '../../../utils/currency';

const WASTAGE_REASONS: StockEntryReason[] = ['Spoiled', 'Trimming Loss', 'Damaged'];

interface StockWastageViewProps {
  embedded?: boolean;
}

export const StockWastageView: React.FC<StockWastageViewProps> = ({ embedded = false }) => {
  const { snapshot, logStockMovement, isMutating, showToast } = usePos();

  const outlet = snapshot?.outlet;
  const products = snapshot?.products ?? [];
  const stockLogs = snapshot?.stock_logs ?? [];

  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [entryType, setEntryType] = useState<StockEntryType>('wastage');
  const [wastageReason, setWastageReason] = useState<StockEntryReason>('Spoiled');
  const [qtyInput, setQtyInput] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [tableTab, setTableTab] = useState<'inventory' | 'history'>('inventory');
  const [searchQuery, setSearchQuery] = useState('');

  const activeProduct = useMemo(() => {
    if (products.length === 0) return null;
    return (
      products.find((p) => p.product_id === selectedProductId) ?? products[0]
    );
  }, [products, selectedProductId]);

  const effectiveReason: StockEntryReason = useMemo(() => {
    if (entryType === 'opening_stock') return 'Opening Balance';
    if (entryType === 'supplier_arrival') return 'Supplier Delivery';
    return wastageReason;
  }, [entryType, wastageReason]);

  const summary = useMemo(() => {
    const lowStockCount = products.filter(
      (p) => p.is_active && p.stock_qty <= p.low_stock_threshold
    ).length;
    const wastageItemCount = products.filter((p) => p.wastage_qty_today > 0).length;
    const wastageValueInr = roundPaise(
      products.reduce((sum, p) => sum + p.wastage_qty_today * p.price_inr, 0)
    );
    return {
      totalSkus: products.length,
      lowStockCount,
      wastageItemCount,
      wastageValueInr,
      logCount: stockLogs.length,
    };
  }, [products, stockLogs.length]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) => p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q)
    );
  }, [products, searchQuery]);

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return stockLogs;
    return stockLogs.filter(
      (l) =>
        l.product_name.toLowerCase().includes(q) ||
        l.sku.toLowerCase().includes(q) ||
        l.reason.toLowerCase().includes(q)
    );
  }, [searchQuery, stockLogs]);

  const parsedQty = Math.max(0, parseFloat(qtyInput) || 0);

  const projectedStock = useMemo(() => {
    if (!activeProduct) return 0;
    if (entryType === 'opening_stock') return roundWeight(parsedQty);
    if (entryType === 'supplier_arrival') {
      return roundWeight(activeProduct.stock_qty + parsedQty);
    }
    return Math.max(0, roundWeight(activeProduct.stock_qty - parsedQty));
  }, [activeProduct, entryType, parsedQty]);

  if (!outlet || !outlet.settings.enable_wastage_log) {
    return null;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProduct) return;
    if (parsedQty <= 0 && entryType !== 'opening_stock') {
      showToast('error', 'Enter a positive quantity.');
      return;
    }

    try {
      await logStockMovement({
        product_id: activeProduct.product_id,
        entry_type: entryType,
        reason: effectiveReason,
        qty: parsedQty,
        notes,
      });
      setQtyInput('');
      setNotes('');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Unable to log stock movement.');
    }
  };

  return (
    <div className={embedded ? 'space-y-6' : 'max-w-[1600px] mx-auto px-4 sm:px-6 py-6 space-y-6'}>
      {!embedded && (
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs text-slate-500">
              {outlet.name} · {outlet.code} · Perishable Inventory Module
            </p>
            <h1 className="text-2xl font-bold text-slate-900 mt-0.5">
              Stock & Wastage Log
            </h1>
          </div>
        </div>
      )}

      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <div className="text-xs font-medium text-slate-500">Tracked Perishable SKUs</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900">
            {summary.totalSkus}
          </div>
          <div className="text-xs text-slate-500">Scoped to {outlet.code}</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <div className="text-xs font-medium text-slate-500">Low-Stock Alerts</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-amber-700">
            {summary.lowStockCount}
          </div>
          <div className="text-xs text-slate-500">At or below reorder threshold</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <div className="text-xs font-medium text-slate-500">Shrinkage Value Today</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-red-700">
            {formatInr(summary.wastageValueInr)}
          </div>
          <div className="text-xs text-slate-500">
            Across {summary.wastageItemCount} items
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <div className="text-xs font-medium text-slate-500">Stock Movements Logged</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900">
            {summary.logCount}
          </div>
          <div className="text-xs text-slate-500">Opening, arrivals & wastage</div>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Log Stock / Wastage Form */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4 lg:sticky lg:top-20"
        >
          <div className="border-b border-slate-100 pb-3">
            <h2 className="text-base font-bold text-slate-900">
              Record Stock or Wastage Entry
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Updates live POS inventory immediately for {outlet.name}.
            </p>
          </div>

          {/* Entry Type Selector */}
          <div className="space-y-1.5">
            <span className="text-xs font-medium text-slate-700">Movement Type</span>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  {
                    id: 'wastage',
                    label: 'Wastage',
                    icon: <Trash2 className="w-3.5 h-3.5" />,
                  },
                  {
                    id: 'supplier_arrival',
                    label: 'Arrival',
                    icon: <PackagePlus className="w-3.5 h-3.5" />,
                  },
                  {
                    id: 'opening_stock',
                    label: 'Opening',
                    icon: <ClipboardCheck className="w-3.5 h-3.5" />,
                  },
                ] as const
              ).map((opt) => {
                const active = entryType === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setEntryType(opt.id)}
                    className={`flex flex-col items-center justify-center gap-1 py-2.5 px-2 rounded-lg border text-xs font-semibold min-h-[56px] transition-colors ${
                      active
                        ? opt.id === 'wastage'
                          ? 'bg-red-50 border-red-600 text-red-800'
                          : 'bg-teal-50 border-teal-700 text-teal-900'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {opt.icon}
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Product Selector */}
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-700">Select Item</span>
            <select
              value={activeProduct?.product_id ?? ''}
              onChange={(e) => setSelectedProductId(e.target.value)}
              className="w-full px-3 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600 min-h-[44px]"
            >
              {products.map((p) => (
                <option key={p.product_id} value={p.product_id}>
                  {p.name} ({formatQty(p.stock_qty, p.unit)} on hand)
                </option>
              ))}
            </select>
          </label>

          {/* Wastage Reason (when wastage selected) */}
          {entryType === 'wastage' && (
            <div className="space-y-1.5">
              <span className="text-xs font-medium text-slate-700">Shrinkage Reason</span>
              <div className="grid grid-cols-3 gap-1.5">
                {WASTAGE_REASONS.map((reason) => (
                  <button
                    key={reason}
                    type="button"
                    onClick={() => setWastageReason(reason)}
                    className={`py-2 px-2 rounded-lg border text-xs font-medium min-h-[40px] ${
                      wastageReason === reason
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {reason}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Quantity Input */}
          {activeProduct && (
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700">
                {entryType === 'opening_stock'
                  ? `Verified Opening Stock (${activeProduct.unit})`
                  : entryType === 'supplier_arrival'
                    ? `Received Quantity (${activeProduct.unit})`
                    : `Loss / Wastage Quantity (${activeProduct.unit})`}
              </span>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={entryType === 'opening_stock' ? '0' : '0.01'}
                  step={
                    activeProduct.unit === 'kg'
                      ? '0.05'
                      : activeProduct.unit === 'g'
                        ? '50'
                        : '1'
                  }
                  required
                  value={qtyInput}
                  onChange={(e) => setQtyInput(e.target.value)}
                  placeholder={activeProduct.unit === 'kg' ? 'e.g. 1.5' : 'e.g. 5'}
                  className="flex-1 px-3 py-2.5 text-base font-mono tabular-nums font-bold border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600 min-h-[44px]"
                />
                <span className="px-3 py-2.5 bg-slate-100 border border-slate-200 rounded-lg text-xs font-mono font-semibold text-slate-700">
                  {activeProduct.unit}
                </span>
              </div>
            </label>
          )}

          {/* Stock Impact Preview */}
          {activeProduct && (
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 flex items-center justify-between text-xs">
              <div>
                <div className="text-slate-500">Current Stock</div>
                <div className="font-mono tabular-nums font-semibold text-slate-800">
                  {formatQty(activeProduct.stock_qty, activeProduct.unit)}
                </div>
              </div>
              <div className="text-slate-400">→</div>
              <div className="text-right">
                <div className="text-slate-500">Net Stock After</div>
                <div className="font-mono tabular-nums font-bold text-slate-900">
                  {formatQty(projectedStock, activeProduct.unit)}
                </div>
              </div>
            </div>
          )}

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-700">Notes (Optional)</span>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={
                entryType === 'supplier_arrival'
                  ? 'e.g. Morning crate #12, Vendor invoice'
                  : 'e.g. Overripe / bone trimming'
              }
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600 min-h-[42px]"
            />
          </label>

          <button
            type="submit"
            disabled={isMutating || !activeProduct}
            className={`w-full py-3 px-4 rounded-lg text-white font-semibold text-sm min-h-[46px] transition-colors ${
              entryType === 'wastage'
                ? 'bg-red-600 hover:bg-red-700'
                : 'bg-teal-700 hover:bg-teal-800'
            } disabled:bg-slate-300`}
          >
            {isMutating
              ? 'Saving...'
              : entryType === 'wastage'
                ? `Log ${wastageReason}`
                : entryType === 'supplier_arrival'
                  ? 'Add Supplier Arrival'
                  : 'Set Opening Stock'}
          </button>
        </form>

        {/* Right: Inventory Table & Movement Log */}
        <section className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex bg-slate-100 p-1 rounded-lg">
              <button
                type="button"
                onClick={() => setTableTab('inventory')}
                className={`px-3.5 py-1.5 rounded-md text-xs font-semibold min-h-[34px] ${
                  tableTab === 'inventory'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Current Stock ({products.length})
              </button>
              <button
                type="button"
                onClick={() => setTableTab('history')}
                className={`px-3.5 py-1.5 rounded-md text-xs font-semibold min-h-[34px] ${
                  tableTab === 'history'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Movement Ledger ({stockLogs.length})
              </button>
            </div>

            <div className="relative min-w-[220px]">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter item, SKU, or reason..."
                className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:bg-white focus:border-teal-600 min-h-[38px]"
              />
            </div>
          </div>

          {tableTab === 'inventory' ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                    <th className="py-2.5 pr-3">Item</th>
                    <th className="py-2.5 px-3 text-right">Rate</th>
                    <th className="py-2.5 px-3 text-right">Net On-Hand</th>
                    <th className="py-2.5 px-3 text-right">Wastage Today</th>
                    <th className="py-2.5 px-3 text-right">Loss Value</th>
                    <th className="py-2.5 pl-3 text-right">Quick Log</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredProducts.map((p) => {
                    const isLow = p.stock_qty <= p.low_stock_threshold;
                    const shrinkageInr = roundPaise(p.wastage_qty_today * p.price_inr);
                    return (
                      <tr key={p.product_id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 pr-3">
                          <div className="font-medium text-slate-900">{p.name}</div>
                          <div className="text-xs font-mono text-slate-400">
                            {p.sku}
                            {p.prep_note ? ` · ${p.prep_note}` : ''}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs text-slate-600">
                          {formatInr(p.price_inr)}/{p.unit}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          <span
                            className={`font-semibold ${
                              isLow ? 'text-amber-700' : 'text-slate-900'
                            }`}
                          >
                            {formatQty(p.stock_qty, p.unit)}
                          </span>
                          {isLow && (
                            <div className="inline-flex items-center justify-end gap-1 text-[11px] font-sans font-medium text-amber-700 w-full">
                              <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                              Low Stock
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-red-700 font-medium">
                          {p.wastage_qty_today > 0
                            ? formatQty(p.wastage_qty_today, p.unit)
                            : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs text-slate-700">
                          {shrinkageInr > 0 ? formatInr(shrinkageInr) : '—'}
                        </td>
                        <td className="py-2.5 pl-3 text-right">
                          <button
                            type="button"
                            onClick={() => setSelectedProductId(p.product_id)}
                            className="px-2.5 py-1.5 rounded-md border border-slate-200 hover:bg-slate-100 text-xs font-medium text-slate-700"
                          >
                            Select
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : filteredLogs.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-lg">
              No stock or wastage entries recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                    <th className="py-2.5 pr-3">Time</th>
                    <th className="py-2.5 px-3">Item</th>
                    <th className="py-2.5 px-3">Reason</th>
                    <th className="py-2.5 px-3 text-right">Change</th>
                    <th className="py-2.5 px-3 text-right">Result Stock</th>
                    <th className="py-2.5 pl-3">Staff / Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredLogs.map((log) => (
                    <tr key={log.log_id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 pr-3 font-mono tabular-nums text-xs text-slate-500 whitespace-nowrap">
                        {new Date(log.logged_at).toLocaleTimeString('en-IN', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-medium text-slate-900">{log.product_name}</div>
                        <div className="text-xs font-mono text-slate-400">{log.sku}</div>
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`text-xs font-semibold ${
                            log.entry_type === 'wastage'
                              ? 'text-red-700'
                              : log.entry_type === 'supplier_arrival'
                                ? 'text-teal-700'
                                : 'text-slate-700'
                          }`}
                        >
                          {log.reason}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold">
                        <span
                          className={`inline-flex items-center gap-0.5 ${
                            log.qty_delta < 0 ? 'text-red-700' : 'text-teal-700'
                          }`}
                        >
                          {log.qty_delta >= 0 ? (
                            <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                          ) : (
                            <ArrowDownRight className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                          {log.qty_delta >= 0 ? '+' : ''}
                          {formatQty(log.qty_delta, log.unit)}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800">
                        {formatQty(log.resulting_stock, log.unit)}
                      </td>
                      <td className="py-2.5 pl-3 text-xs text-slate-600">
                        <div className="font-medium">{log.logged_by_name}</div>
                        {log.notes && <div className="text-slate-400">{log.notes}</div>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
