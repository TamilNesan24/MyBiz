import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Edit3, Plus, Search, X } from 'lucide-react';
import { usePos } from '../../context/PosContext';
import { GstRate, Product, UnitType } from '../../types/pos';
import { formatInr, formatQty } from '../../utils/currency';
import { StockWastageView } from '../verticals/retailWeight/StockWastageView';

type ItemsTab = 'catalog' | 'wastage';

interface ItemsAndStockViewProps {
  readOnlyCatalog?: boolean;
}

export const ItemsAndStockView: React.FC<ItemsAndStockViewProps> = ({
  readOnlyCatalog = false,
}) => {
  const { snapshot, saveProduct, isMutating, showToast } = usePos();

  const outlet = snapshot?.outlet;
  const categories = snapshot?.categories ?? [];
  const products = snapshot?.products ?? [];
  const wastageEnabled = outlet?.settings.enable_wastage_log ?? false;
  const weightEnabled = outlet?.settings.enable_weight_units ?? false;

  const [activeTab, setActiveTab] = useState<ItemsTab>('catalog');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');

  // Product Add/Edit Modal State
  const [editingModalOpen, setEditingModalOpen] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | undefined>(undefined);
  const [sku, setSku] = useState('');
  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [unit, setUnit] = useState<UnitType>('kg');
  const [priceInr, setPriceInr] = useState('');
  const [gstRate, setGstRate] = useState<GstRate>(0);
  const [stockQty, setStockQty] = useState('');
  const [lowThreshold, setLowThreshold] = useState('');
  const [prepNote, setPrepNote] = useState('');
  const [isActive, setIsActive] = useState(true);

  useEffect(() => {
    if (!wastageEnabled && activeTab === 'wastage') {
      setActiveTab('catalog');
    }
  }, [activeTab, wastageEnabled]);

  useEffect(() => {
    setCategoryFilter('all');
    setSearchQuery('');
  }, [outlet?.outlet_id]);

  const availableUnits: UnitType[] = useMemo(() => {
    if (weightEnabled) {
      return ['kg', 'g', 'piece', 'dozen', 'pack'];
    }
    return ['plate', 'portion', 'piece', 'glass', 'pack'];
  }, [weightEnabled]);

  const categoryNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories) {
      map.set(c.category_id, c.name);
    }
    return map;
  }, [categories]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter !== 'all' && p.category_id !== categoryFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.prep_note && p.prep_note.toLowerCase().includes(q))
      );
    });
  }, [categoryFilter, products, searchQuery]);

  const openAddModal = () => {
    setEditingProductId(undefined);
    setSku('');
    setName('');
    setCategoryId(categories[0]?.category_id ?? '');
    setUnit(availableUnits[0]);
    setPriceInr('');
    setGstRate(outlet?.settings.default_gst_rate ?? 0);
    setStockQty('10');
    setLowThreshold('5');
    setPrepNote('');
    setIsActive(true);
    setEditingModalOpen(true);
  };

  const openEditModal = (p: Product) => {
    setEditingProductId(p.product_id);
    setSku(p.sku);
    setName(p.name);
    setCategoryId(p.category_id);
    setUnit(p.unit);
    setPriceInr(String(p.price_inr));
    setGstRate(p.gst_rate);
    setStockQty(String(p.stock_qty));
    setLowThreshold(String(p.low_stock_threshold));
    setPrepNote(p.prep_note ?? '');
    setIsActive(p.is_active);
    setEditingModalOpen(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !sku.trim() || !categoryId) {
      showToast('error', 'Name, SKU, and category are required.');
      return;
    }
    try {
      await saveProduct({
        product_id: editingProductId,
        category_id: categoryId,
        sku,
        name,
        unit,
        price_inr: parseFloat(priceInr) || 0,
        gst_rate: gstRate,
        stock_qty: parseFloat(stockQty) || 0,
        low_stock_threshold: parseFloat(lowThreshold) || 0,
        prep_note: prepNote,
        is_active: isActive,
      });
      setEditingModalOpen(false);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Unable to save item.');
    }
  };

  if (!outlet) return null;

  return (
    <div className="max-w-[1600px] mx-auto px-4 sm:px-6 py-6 space-y-5">
      {/* Header & Sub-Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500">
            {outlet.name} · {outlet.code} · {products.length} catalog items
            {readOnlyCatalog ? ' · Counter Read-Only View' : ''}
          </p>
          <h1 className="text-2xl font-bold text-slate-900 mt-0.5">
            {readOnlyCatalog ? 'Stock & Item Availability' : 'Items & Stock Management'}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {wastageEnabled && (
            <div className="inline-flex bg-slate-200/75 p-1 rounded-lg">
              <button
                type="button"
                onClick={() => setActiveTab('catalog')}
                className={`px-4 py-2 rounded-md text-xs font-semibold whitespace-nowrap min-h-[38px] ${
                  activeTab === 'catalog'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Product Catalog ({products.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('wastage')}
                className={`px-4 py-2 rounded-md text-xs font-semibold whitespace-nowrap min-h-[38px] ${
                  activeTab === 'wastage'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Stock & Wastage Log
              </button>
            </div>
          )}

          {!readOnlyCatalog && activeTab === 'catalog' && (
            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-brand-primary text-xs font-semibold min-h-[42px] whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              Add Item
            </button>
          )}
        </div>
      </div>

      {activeTab === 'wastage' && wastageEnabled ? (
        <StockWastageView embedded />
      ) : (
        <section
          aria-label="Product catalog ledger"
          className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
        >
          {/* Search & Category Filters */}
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
                placeholder="Search item name, SKU, or prep note..."
                className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:bg-white focus:border-brand-primary min-h-[42px]"
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setCategoryFilter('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap min-h-[36px] ${
                  categoryFilter === 'all'
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                All Categories
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.category_id}
                  type="button"
                  onClick={() => setCategoryFilter(cat.category_id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap min-h-[36px] ${
                    categoryFilter === cat.category_id
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          </div>

          {filteredProducts.length === 0 ? (
            <div className="py-14 text-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-lg">
              No items match your filter in {outlet.name}.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                    <th className="py-2.5 pr-3">SKU</th>
                    <th className="py-2.5 px-3">Item Name</th>
                    <th className="py-2.5 px-3">Category</th>
                    <th className="py-2.5 px-3">Unit</th>
                    <th className="py-2.5 px-3 text-right">Rate (INR)</th>
                    <th className="py-2.5 px-3 text-right">GST</th>
                    <th className="py-2.5 px-3 text-right">On Hand</th>
                    <th className="py-2.5 px-3">Status</th>
                    {!readOnlyCatalog && <th className="py-2.5 pl-3 text-right">Edit</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredProducts.map((p) => {
                    const isLow = p.stock_qty <= p.low_stock_threshold;
                    return (
                      <tr key={p.product_id} className="hover:bg-slate-50/70">
                        <td className="py-3 pr-3 font-mono text-xs text-slate-500 whitespace-nowrap">
                          {p.sku}
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-semibold text-slate-900">{p.name}</div>
                          {p.prep_note && (
                            <div className="text-xs text-slate-500">{p.prep_note}</div>
                          )}
                        </td>
                        <td className="py-3 px-3 text-xs text-slate-600 whitespace-nowrap">
                          {categoryNameMap.get(p.category_id) ?? 'Uncategorized'}
                        </td>
                        <td className="py-3 px-3 font-mono text-xs text-slate-700">
                          {p.unit}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                          {formatInr(p.price_inr)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-xs text-slate-600">
                          {p.gst_rate}%
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums">
                          <span className={isLow ? 'text-amber-700 font-semibold' : 'text-slate-800'}>
                            {formatQty(p.stock_qty, p.unit)}
                          </span>
                          {isLow && (
                            <div className="inline-flex items-center justify-end gap-1 text-[11px] font-sans text-amber-700 w-full">
                              <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                              Low
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3 text-xs font-medium">
                          <span className={p.is_active ? 'text-emerald-700' : 'text-slate-400'}>
                            {p.is_active ? 'Active' : 'Hidden'}
                          </span>
                        </td>
                        {!readOnlyCatalog && (
                          <td className="py-3 pl-3 text-right">
                            <button
                              type="button"
                              onClick={() => openEditModal(p)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 hover:bg-slate-100 text-xs font-medium text-slate-700 min-h-[34px]"
                            >
                              <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                              Edit
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Add / Edit Item Modal */}
      {!readOnlyCatalog && editingModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="item-editor-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
        >
          <form
            onSubmit={handleSaveProduct}
            className="w-full max-w-lg bg-white rounded-xl border border-slate-200 shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div>
                <h2 id="item-editor-title" className="text-base font-bold">
                  {editingProductId ? 'Edit Item Details' : 'Add New Catalog Item'}
                </h2>
                <p className="text-xs text-slate-300">{outlet.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingModalOpen(false)}
                aria-label="Close item editor"
                className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1 sm:col-span-2">
                  <span className="text-xs font-medium text-slate-700">Item Name</span>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Ratnagiri Alphonso Mango"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-brand-primary"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">SKU Code</span>
                  <input
                    type="text"
                    required
                    value={sku}
                    onChange={(e) => setSku(e.target.value)}
                    placeholder="e.g. FRT-MNG-11"
                    className="w-full px-3 py-2 text-sm font-mono uppercase border border-slate-300 rounded-lg focus:outline-none focus:border-brand-primary"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Category</span>
                  <select
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                  >
                    {categories.map((c) => (
                      <option key={c.category_id} value={c.category_id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Selling Unit</span>
                  <select
                    value={unit}
                    onChange={(e) => setUnit(e.target.value as UnitType)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg font-mono"
                  >
                    {availableUnits.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">
                    Unit Price (₹ / {unit})
                  </span>
                  <input
                    type="number"
                    required
                    min="0"
                    step="0.01"
                    value={priceInr}
                    onChange={(e) => setPriceInr(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">GST Slab (%)</span>
                  <select
                    value={gstRate}
                    onChange={(e) => setGstRate(Number(e.target.value) as GstRate)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                  >
                    <option value={0}>0%</option>
                    <option value={5}>5%</option>
                    <option value={12}>12%</option>
                    <option value={18}>18%</option>
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">
                    Current Stock ({unit})
                  </span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={stockQty}
                    onChange={(e) => setStockQty(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">
                    Low-Stock Alert Threshold
                  </span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={lowThreshold}
                    onChange={(e) => setLowThreshold(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
                  />
                </label>

                <label className="block space-y-1 sm:col-span-2">
                  <span className="text-xs font-medium text-slate-700">
                    Cut / Prep Note (Optional)
                  </span>
                  <input
                    type="text"
                    value={prepNote}
                    onChange={(e) => setPrepNote(e.target.value)}
                    placeholder="e.g. Medium pieces, Skinless"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </label>
              </div>

              <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="rounded border-slate-300"
                />
                Item visible on POS billing catalog
              </label>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 min-h-[40px]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isMutating}
                  className="px-5 py-2 rounded-lg bg-brand-primary text-xs font-semibold min-h-[40px]"
                >
                  {isMutating ? 'Saving...' : 'Save Item'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
