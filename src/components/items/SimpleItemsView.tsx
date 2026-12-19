import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Eye,
  EyeOff,
  Pencil,
  Plus,
  Search,
  Store,
  X,
} from 'lucide-react';
import { usePos } from '../../context/PosContext';
import { ProductThumbnail } from '../../data/productVisuals';
import { Product, UnitType } from '../../types/pos';
import { formatInr } from '../../utils/currency';
import { SimpleItemModal } from './SimpleItemModal';

const INLINE_UNITS: UnitType[] = [
  'kg',
  'g',
  'piece',
  'dozen',
  'pack',
  'pcs',
  'plate',
  'portion',
  'glass',
];

function compressQuickPhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read photo.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Could not load photo.'));
      img.onload = () => {
        const maxDim = 480;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.8));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export const SimpleItemsView: React.FC = () => {
  const {
    snapshot,
    saveProduct,
    createCategory,
    updateOutletConfig,
    isMutating,
    showToast,
  } = usePos();
  const outlet = snapshot?.outlet;
  const categories = snapshot?.categories ?? [];
  const products = snapshot?.products ?? [];

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [editingItem, setEditingItem] = useState<Product | null>(null);
  const [creatingNew, setCreatingNew] = useState(false);

  // Quick inline new group creation
  const [addingGroup, setAddingGroup] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');

  // Editable shop details modal
  const [shopModalOpen, setShopModalOpen] = useState(false);
  const [shopNameDraft, setShopNameDraft] = useState('');
  const [shopPhoneDraft, setShopPhoneDraft] = useState('');
  const [shopAddressDraft, setShopAddressDraft] = useState('');
  const [shopFooterDraft, setShopFooterDraft] = useState('');

  // Free inline edits keyed by product_id (name, price, unit)
  const [nameDrafts, setNameDrafts] = useState<Record<string, string>>({});
  const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>({});
  const [unitDrafts, setUnitDrafts] = useState<Record<string, UnitType>>({});

  // Quick one-tap photo replacement directly from any card
  const photoInputRef = useRef<HTMLInputElement>(null);
  const [photoTargetProduct, setPhotoTargetProduct] = useState<Product | null>(null);

  useEffect(() => {
    setNameDrafts({});
    setPriceDrafts({});
    setUnitDrafts({});
    setSelectedCategoryId('all');
  }, [outlet?.outlet_id]);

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

  const handleSaveCardChanges = async (product: Product) => {
    const nextName = (nameDrafts[product.product_id] ?? product.name).trim();
    const rawPrice = priceDrafts[product.product_id];
    const nextPrice =
      rawPrice !== undefined ? (rawPrice.trim() === '' ? 0 : parseFloat(rawPrice)) : product.price_inr;
    const nextUnit = unitDrafts[product.product_id] ?? product.unit;

    if (!nextName) {
      showToast('error', 'Item name cannot be empty.');
      return;
    }
    if (Number.isNaN(nextPrice) || nextPrice < 0) {
      showToast('error', 'Enter a valid price (0 or higher).');
      return;
    }

    await saveProduct({
      product_id: product.product_id,
      category_id: product.category_id,
      name: nextName,
      unit: nextUnit,
      price_inr: nextPrice,
      prep_note: product.prep_note,
      image_url: product.image_url,
      is_active: product.is_active,
      gst_rate: product.gst_rate,
    });

    setNameDrafts((prev) => {
      const next = { ...prev };
      delete next[product.product_id];
      return next;
    });
    setPriceDrafts((prev) => {
      const next = { ...prev };
      delete next[product.product_id];
      return next;
    });
    setUnitDrafts((prev) => {
      const next = { ...prev };
      delete next[product.product_id];
      return next;
    });
  };

  const handleQuickPhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const target = photoTargetProduct;
    e.target.value = '';
    setPhotoTargetProduct(null);
    if (!file || !target) return;

    try {
      const dataUrl = await compressQuickPhoto(file);
      await saveProduct({
        product_id: target.product_id,
        category_id: target.category_id,
        name: target.name,
        unit: target.unit,
        price_inr: target.price_inr,
        prep_note: target.prep_note,
        image_url: dataUrl,
        is_active: target.is_active,
        gst_rate: target.gst_rate,
      });
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Unable to update photo.');
    }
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

  const handleAddGroup = async () => {
    const cleaned = newGroupName.trim();
    if (!cleaned) return;
    try {
      const created = await createCategory(cleaned);
      setSelectedCategoryId(created.category_id);
      setNewGroupName('');
      setAddingGroup(false);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Could not add group.');
    }
  };

  const openShopModal = () => {
    if (!outlet) return;
    setShopNameDraft(outlet.name);
    setShopPhoneDraft(outlet.phone);
    setShopAddressDraft(outlet.address);
    setShopFooterDraft(outlet.settings.receipt_footer_note);
    setShopModalOpen(true);
  };

  const handleSaveShopInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!outlet || !shopNameDraft.trim()) {
      showToast('error', 'Shop name cannot be empty.');
      return;
    }
    try {
      await updateOutletConfig({
        name: shopNameDraft.trim(),
        phone: shopPhoneDraft.trim(),
        address: shopAddressDraft.trim(),
        gstin: outlet.gstin,
        settings: {
          ...outlet.settings,
          receipt_footer_note: shopFooterDraft.trim(),
        },
        ui_config: {
          ...outlet.ui_config,
          brandBadgeText: shopNameDraft.trim(),
        },
      });
      setShopModalOpen(false);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Could not update shop details.');
    }
  };

  if (!outlet) return null;

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-5 space-y-5">
      {/* Shared hidden file input for instant one-tap card photo updates */}
      <input
        ref={photoInputRef}
        type="file"
        accept="image/*"
        onChange={handleQuickPhotoChange}
        className="hidden"
      />

      {/* Top Action Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
            Items &amp; Prices
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Freely edit any item&apos;s name, price, unit, or photo right on its card for {outlet.name}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openShopModal}
            className="inline-flex items-center gap-2 px-4 py-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-sm font-bold text-slate-800 min-h-[48px] whitespace-nowrap shrink-0"
          >
            <Store className="w-4 h-4 text-slate-600" aria-hidden="true" />
            Edit Shop Info
          </button>

          <button
            type="button"
            onClick={() => setCreatingNew(true)}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-brand-primary text-sm font-bold min-h-[48px] whitespace-nowrap shrink-0 shadow-sm"
          >
            <Plus className="w-5 h-5" aria-hidden="true" />
            Add New Item
          </button>
        </div>
      </div>

      {/* Search & Group Filters */}
      <div className="bg-white border border-slate-200 rounded-2xl p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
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
            <button
              type="button"
              onClick={() => setAddingGroup((prev) => !prev)}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-dashed border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 min-h-[40px] whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              Add Group
            </button>
          </div>
        </div>

        {addingGroup && (
          <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
            <input
              type="text"
              value={newGroupName}
              onChange={(e) => setNewGroupName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleAddGroup();
                }
              }}
              placeholder="New group name (e.g. Leafy Greens, Spices, Oils)"
              className="flex-1 max-w-sm px-3.5 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:bg-white focus:border-brand-primary min-h-[40px]"
            />
            <button
              type="button"
              onClick={() => void handleAddGroup()}
              className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold min-h-[40px]"
            >
              Create
            </button>
            <button
              type="button"
              onClick={() => {
                setAddingGroup(false);
                setNewGroupName('');
              }}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 min-h-[40px]"
            >
              Cancel
            </button>
          </div>
        )}
      </div>

      {/* Visual Item Cards Grid — Every Field Directly Editable */}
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
            const nameVal = nameDrafts[product.product_id] ?? product.name;
            const priceVal =
              priceDrafts[product.product_id] !== undefined
                ? priceDrafts[product.product_id]
                : String(product.price_inr);
            const unitVal = unitDrafts[product.product_id] ?? product.unit;

            const isDirty =
              nameVal.trim() !== product.name ||
              (priceDrafts[product.product_id] !== undefined &&
                (priceVal.trim() === '' ? 0 : parseFloat(priceVal)) !== product.price_inr) ||
              unitVal !== product.unit;

            return (
              <div
                key={product.product_id}
                className={`bg-white border rounded-2xl overflow-hidden flex flex-col transition-opacity ${
                  product.is_active
                    ? 'border-slate-200'
                    : 'border-dashed border-slate-300 opacity-75'
                }`}
              >
                {/* Clickable Photo Preview — Tap to Change Picture Directly */}
                <div className="relative group">
                  <ProductThumbnail
                    product={product}
                    fallbackMode="typographic_box"
                    className="w-full h-36 border-b border-slate-100"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setPhotoTargetProduct(product);
                      photoInputRef.current?.click();
                    }}
                    title="Upload a new photo"
                    className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900/80 hover:bg-slate-900 text-white text-xs font-semibold shadow-sm backdrop-blur-[1px]"
                  >
                    <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                    Photo
                  </button>
                  {!product.is_active && (
                    <span className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-lg bg-slate-900/85 text-white text-xs font-semibold">
                      Hidden from Billing
                    </span>
                  )}
                </div>

                {/* Inline Editable Name, Price & Unit */}
                <div className="p-4 flex-1 flex flex-col gap-3">
                  <div className="space-y-1">
                    <div className="text-xs text-slate-500">
                      {categoryNameById.get(product.category_id) ?? 'Item'}
                    </div>
                    <input
                      type="text"
                      aria-label={`Name for ${product.name}`}
                      value={nameVal}
                      onChange={(e) =>
                        setNameDrafts((prev) => ({
                          ...prev,
                          [product.product_id]: e.target.value,
                        }))
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && isDirty) {
                          e.preventDefault();
                          void handleSaveCardChanges(product);
                        }
                      }}
                      className="w-full px-2.5 py-1.5 -mx-0.5 text-base font-bold text-slate-900 bg-transparent hover:bg-slate-50 focus:bg-white border border-transparent hover:border-slate-200 focus:border-brand-primary rounded-lg focus:outline-none transition-colors"
                    />
                  </div>

                  {/* Price & Unit Row */}
                  <div className="pt-2 border-t border-slate-100 space-y-2 mt-auto">
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-bold font-mono text-slate-500">
                          ₹
                        </span>
                        <input
                          type="number"
                          inputMode="decimal"
                          min="0"
                          step="any"
                          aria-label={`Price for ${product.name}`}
                          value={priceVal}
                          onChange={(e) =>
                            setPriceDrafts((prev) => ({
                              ...prev,
                              [product.product_id]: e.target.value,
                            }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && isDirty) {
                              e.preventDefault();
                              void handleSaveCardChanges(product);
                            }
                          }}
                          className="w-full pl-7 pr-2 py-2 bg-slate-50 border border-slate-300 rounded-xl text-base font-bold font-mono tabular-nums text-slate-900 focus:outline-none focus:bg-white focus:border-brand-primary min-h-[42px]"
                        />
                      </div>

                      <select
                        aria-label={`Unit for ${product.name}`}
                        value={unitVal}
                        onChange={(e) =>
                          setUnitDrafts((prev) => ({
                            ...prev,
                            [product.product_id]: e.target.value as UnitType,
                          }))
                        }
                        className="px-2 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-700 focus:outline-none focus:bg-white focus:border-brand-primary min-h-[42px]"
                      >
                        {INLINE_UNITS.map((u) => (
                          <option key={u} value={u}>
                            / {u}
                          </option>
                        ))}
                      </select>
                    </div>

                    {isDirty && (
                      <button
                        type="button"
                        disabled={isMutating}
                        onClick={() => void handleSaveCardChanges(product)}
                        className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-brand-primary text-xs font-bold min-h-[40px] shadow-sm"
                      >
                        <Check className="w-4 h-4" aria-hidden="true" />
                        Save Changes
                      </button>
                    )}

                    {/* Action Row */}
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setEditingItem(product)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 min-h-[40px]"
                      >
                        <Pencil className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                        More / Delete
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

      {/* Subtle footer summary */}
      <p className="text-xs text-slate-500 text-center">
        Showing {filteredProducts.length} of {products.length} items · Example:{' '}
        {filteredProducts[0]
          ? `${filteredProducts[0].name} at ${formatInr(filteredProducts[0].price_inr)}/${filteredProducts[0].unit}`
          : 'none'}
      </p>

      {/* Edit Full Item Modal */}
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

      {/* Edit Shop Info Modal */}
      {shopModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-shop-info-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-[2px] p-4"
        >
          <form
            onSubmit={handleSaveShopInfo}
            className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between gap-3">
              <div>
                <h2 id="edit-shop-info-title" className="text-base font-bold">
                  Edit Shop Info
                </h2>
                <p className="text-xs text-slate-300">
                  Shown on your billing screen and printed receipts
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShopModalOpen(false)}
                aria-label="Close"
                className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3.5">
              <label className="block space-y-1">
                <span className="text-xs font-bold text-slate-800">Shop Name</span>
                <input
                  type="text"
                  required
                  value={shopNameDraft}
                  onChange={(e) => setShopNameDraft(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-brand-primary min-h-[44px]"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-bold text-slate-800">Phone Number</span>
                <input
                  type="text"
                  value={shopPhoneDraft}
                  onChange={(e) => setShopPhoneDraft(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm font-mono border border-slate-300 rounded-xl focus:outline-none focus:border-brand-primary min-h-[44px]"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-bold text-slate-800">Shop Address</span>
                <textarea
                  rows={2}
                  value={shopAddressDraft}
                  onChange={(e) => setShopAddressDraft(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-brand-primary"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-bold text-slate-800">Receipt Thank-You Note</span>
                <input
                  type="text"
                  value={shopFooterDraft}
                  onChange={(e) => setShopFooterDraft(e.target.value)}
                  placeholder="Thank you for shopping with us!"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-brand-primary min-h-[44px]"
                />
              </label>
            </div>

            <div className="px-5 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShopModalOpen(false)}
                className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 min-h-[44px]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isMutating}
                className="px-5 py-2.5 rounded-xl bg-brand-primary text-sm font-bold min-h-[44px]"
              >
                {isMutating ? 'Saving...' : 'Save Shop Info'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
