import React, { useMemo, useState } from 'react';
import { Check, Eye, EyeOff, Pencil, Plus, Search, X } from 'lucide-react';
import { usePos } from '../../context/PosContext';
import { ProductThumbnail } from '../../data/productVisuals';
import { Product } from '../../types/pos';
import { formatInr } from '../../utils/currency';
import { SimpleItemModal } from './SimpleItemModal';

export const SimpleItemsView: React.FC = () => {
  const { snapshot, saveProduct, isMutating, showToast } = usePos();
  const outlet = snapshot?.outlet;
  const categories = snapshot?.categories ?? [];
  const products = snapshot?.products ?? [];

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [editingItem, setEditingItem] = useState<Product | null>(null);
  const [creatingNew, setCreatingNew] = useState(false);

  // Quick morning price drafts keyed by product_id
  const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>({});

  const sortedCategories = useMemo(
    () => [...categories].sort((a, b) => a.sort_order - b.sort_order),
    [categories]
  );

  const categoryNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories) {
      map.set(c.category_id, c.name);
    }
    return map;
  }, [categories]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (selectedCategoryId !== 'all' && p.category_id !== selectedCategoryId) {
        return false;
      }
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.prep_note && p.prep_note.toLowerCase().includes(q))
      );
    });
  }, [products, searchQuery, selectedCategoryId]);

  const handleSaveQuickPrice = async (product: Product) => {
    const raw = priceDrafts[product.product_id];
    const parsed = parseFloat(raw ?? '');
    if (Number.isNaN(parsed) || parsed <= 0) {
      showToast('error', 'Enter a valid price greater than 0.');
      return;
    }
    await saveProduct({
      product_id: product.product_id,
      category_id: product.category_id,
      name: product.name,
      unit: product.unit,
      price_inr: parsed,
      prep_note: product.prep_note,
      image_url: product.image_url,
      is_active: product.is_active,
      gst_rate: product.gst_rate,
    });
    setPriceDrafts((prev) => {
      const next = { ...prev };
      delete next[product.product_id];
      return next;
    });
  };

  const handleToggleVisible = async (product: Product) => {
    await saveProduct({
      product_id: product.product_id,
      category_id: product.category_id,
      name: product.name,
      unit: product.unit,
      price_inr: product.price_inr,
      prep_note: product.prep_note,
      image_url: product.image_url,
      is_active: !product.is_active,
      gst_rate: product.gst_rate,
    });
  };

  if (!outlet) return null;

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-5 space-y-5">
      {/* Top Action Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
            Items &amp; Today’s Prices
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Change any price directly below and tap <span className="font-semibold">Save</span>, or add a new item for {outlet.name}.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setCreatingNew(true)}
          className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-brand-primary text-sm font-bold min-h-[48px] whitespace-nowrap shrink-0 shadow-sm"
        >
          <Plus className="w-5 h-5" aria-hidden="true" />
          Add New Item
        </button>
      </div>

      {/* Search & Group Filters */}
      <div className="bg-white border border-slate-200 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search vegetable, fruit, or item..."
            className="w-full pl-10 pr-9 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-brand-primary min-h-[44px]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedCategoryId('all')}
            className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold min-h-[40px] whitespace-nowrap transition-colors ${
              selectedCategoryId === 'all'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            All ({products.length})
          </button>
          {sortedCategories.map((cat) => (
            <button
              key={cat.category_id}
              type="button"
              onClick={() => setSelectedCategoryId(cat.category_id)}
              className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold min-h-[40px] whitespace-nowrap transition-colors ${
                selectedCategoryId === cat.category_id
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>
      </div>

      {/* Visual Item Cards Grid with Instant Price Editing */}
      {filteredProducts.length === 0 ? (
        <div className="bg-white border border-dashed border-slate-300 rounded-2xl py-16 px-4 text-center space-y-3">
          <p className="text-base font-semibold text-slate-800">No items found</p>
          <p className="text-sm text-slate-500">
            Try clearing your search or tap Add New Item to create one.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setSelectedCategoryId('all');
            }}
            className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50 min-h-[42px]"
          >
            Show All Items
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filteredProducts.map((product) => {
            const draftVal = priceDrafts[product.product_id];
            const isDirty =
              draftVal !== undefined &&
              parseFloat(draftVal) !== product.price_inr;

            return (
              <div
                key={product.product_id}
                className={`bg-white border rounded-2xl overflow-hidden flex flex-col transition-opacity ${
                  product.is_active
                    ? 'border-slate-200'
                    : 'border-dashed border-slate-300 opacity-70'
                }`}
              >
                {/* Big Photo Preview */}
                <div className="relative">
                  <ProductThumbnail
                    product={product}
                    fallbackMode="typographic_box"
                    className="w-full h-36 border-b border-slate-100"
                  />
                  {!product.is_active && (
                    <span className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-lg bg-slate-900/85 text-white text-xs font-semibold">
                      Hidden from Billing
                    </span>
                  )}
                </div>

                {/* Item Title & Group */}
                <div className="p-4 flex-1 flex flex-col gap-3">
                  <div>
                    <div className="text-xs text-slate-500">
                      {categoryNameById.get(product.category_id) ?? 'Item'}
                    </div>
                    <h2 className="text-base font-bold text-slate-900 leading-snug mt-0.5">
                      {product.name}
                    </h2>
                    {product.prep_note && (
                      <p className="text-xs text-slate-500 mt-0.5 truncate">
                        {product.prep_note}
                      </p>
                    )}
                  </div>

                  {/* Instant Daily Price Editor */}
                  <div className="pt-2 border-t border-slate-100 space-y-2 mt-auto">
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-bold font-mono text-slate-500">
                          ₹
                        </span>
                        <input
                          type="number"
                          inputMode="decimal"
                          min="0.01"
                          step="0.5"
                          aria-label={`Price for ${product.name}`}
                          value={draftVal !== undefined ? draftVal : String(product.price_inr)}
                          onChange={(e) =>
                            setPriceDrafts((prev) => ({
                              ...prev,
                              [product.product_id]: e.target.value,
                            }))
                          }
                          className="w-full pl-7 pr-2 py-2 bg-slate-50 border border-slate-300 rounded-xl text-base font-bold font-mono tabular-nums text-slate-900 focus:outline-none focus:bg-white focus:border-brand-primary min-h-[42px]"
                        />
                      </div>
                      <span className="text-xs font-semibold text-slate-500 whitespace-nowrap shrink-0">
                        / {product.unit}
                      </span>
                      {isDirty && (
                        <button
                          type="button"
                          disabled={isMutating}
                          onClick={() => void handleSaveQuickPrice(product)}
                          className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-brand-primary text-xs font-bold min-h-[42px] whitespace-nowrap shrink-0"
                        >
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          Save
                        </button>
                      )}
                    </div>

                    {/* Clear Action Row */}
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setEditingItem(product)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 min-h-[40px]"
                      >
                        <Pencil className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                        Edit Details
                      </button>

                      <button
                        type="button"
                        disabled={isMutating}
                        onClick={() => void handleToggleVisible(product)}
                        title={
                          product.is_active
                            ? 'Hide from billing screen'
                            : 'Show on billing screen'
                        }
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-600 min-h-[40px]"
                      >
                        {product.is_active ? (
                          <>
                            <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                            Hide
                          </>
                        ) : (
                          <>
                            <Eye className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                            Show
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Subtle footer hint */}
      <p className="text-xs text-slate-500 text-center">
        Currently showing {filteredProducts.length} of {products.length} items · Current rate example:{' '}
        {filteredProducts[0]
          ? `${filteredProducts[0].name} at ${formatInr(filteredProducts[0].price_inr)}/${filteredProducts[0].unit}`
          : 'none'}
      </p>

      {(creatingNew || editingItem) && (
        <SimpleItemModal
          product={editingItem}
          defaultCategoryId={
            selectedCategoryId !== 'all' ? selectedCategoryId : undefined
          }
          onClose={() => {
            setCreatingNew(false);
            setEditingItem(null);
          }}
        />
      )}
    </div>
  );
};
