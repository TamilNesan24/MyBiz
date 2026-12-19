import React, { useRef, useState } from 'react';
import { Camera, Check, Eye, EyeOff, Link2, Plus, Trash2, Upload, X } from 'lucide-react';
import { usePos } from '../../context/PosContext';
import { getProductImageUrl, PRESET_PRODUCT_PHOTOS } from '../../data/productVisuals';
import { Product, UnitType } from '../../types/pos';

interface SimpleItemModalProps {
  product?: Product | null;
  defaultCategoryId?: string;
  onClose: () => void;
}

const PRIMARY_UNITS: { value: UnitType; label: string; hint: string }[] = [
  { value: 'kg', label: 'per kg', hint: 'Weight' },
  { value: 'g', label: 'per g', hint: 'Grams' },
  { value: 'piece', label: 'per piece', hint: 'Single' },
  { value: 'dozen', label: 'per dozen', hint: '12 pcs' },
  { value: 'pack', label: 'per pack', hint: 'Box / Bag' },
  { value: 'pcs', label: 'per pcs', hint: 'Count' },
  { value: 'plate', label: 'per plate', hint: 'Dish' },
  { value: 'portion', label: 'per portion', hint: 'Serving' },
  { value: 'glass', label: 'per glass', hint: 'Drink' },
];

type PhotoFilter = 'all' | 'produce' | 'meat' | 'other';

function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read photo file.'));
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

export const SimpleItemModal: React.FC<SimpleItemModalProps> = ({
  product,
  defaultCategoryId,
  onClose,
}) => {
  const { snapshot, saveProduct, deleteProduct, createCategory, isMutating, showToast } = usePos();
  const categories = snapshot?.categories ?? [];
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const isEditing = Boolean(product);
  const initialCategory =
    product?.category_id || defaultCategoryId || categories[0]?.category_id || '';

  const [name, setName] = useState<string>(product?.name ?? '');
  const [priceInput, setPriceInput] = useState<string>(
    product ? String(product.price_inr) : ''
  );
  const [unit, setUnit] = useState<UnitType>(product?.unit ?? 'kg');
  const [categoryId, setCategoryId] = useState<string>(initialCategory);
  const [prepNote, setPrepNote] = useState<string>(product?.prep_note ?? '');
  const [imageUrl, setImageUrl] = useState<string>(
    product ? (getProductImageUrl(product) ?? '') : ''
  );
  const [photoUrlDraft, setPhotoUrlDraft] = useState<string>(
    product?.image_url && /^https?:\/\//i.test(product.image_url) ? product.image_url : ''
  );
  const [photoFilter, setPhotoFilter] = useState<PhotoFilter>('all');
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [showMoreUnits, setShowMoreUnits] = useState<boolean>(
    Boolean(product && !['kg', 'g', 'piece', 'dozen', 'pack'].includes(product.unit))
  );
  const [isActive, setIsActive] = useState<boolean>(product ? product.is_active : true);

  // Quick inline new group creation
  const [addingGroup, setAddingGroup] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const visibleUnits = showMoreUnits ? PRIMARY_UNITS : PRIMARY_UNITS.slice(0, 5);
  const visiblePresetPhotos =
    photoFilter === 'all'
      ? PRESET_PRODUCT_PHOTOS
      : PRESET_PRODUCT_PHOTOS.filter((p) => p.group === photoFilter);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file);
      setImageUrl(dataUrl);
      setPhotoUrlDraft('');
      setFormError(null);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Unable to add photo.');
    } finally {
      e.target.value = '';
    }
  };

  const handleApplyPhotoUrl = () => {
    const trimmed = photoUrlDraft.trim();
    if (!trimmed) return;
    setImageUrl(trimmed);
    setShowUrlInput(false);
  };

  const handleAddGroup = async () => {
    const cleaned = newGroupName.trim();
    if (!cleaned) return;
    try {
      const created = await createCategory(cleaned);
      setCategoryId(created.category_id);
      setNewGroupName('');
      setAddingGroup(false);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Could not add group.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedName = name.trim();
    const parsedPrice = priceInput.trim() === '' ? 0 : parseFloat(priceInput);

    if (!cleanedName) {
      setFormError('Please type the item name.');
      return;
    }
    if (Number.isNaN(parsedPrice) || parsedPrice < 0) {
      setFormError('Please enter a valid price (0 or higher).');
      return;
    }

    let resolvedCategoryId = categoryId;
    if (!resolvedCategoryId && categories.length > 0) {
      resolvedCategoryId = categories[0].category_id;
    }
    if (!resolvedCategoryId) {
      try {
        const defaultCat = await createCategory('Items');
        resolvedCategoryId = defaultCat.category_id;
      } catch {
        setFormError('Please create a group first.');
        return;
      }
    }

    setFormError(null);
    try {
      await saveProduct({
        product_id: product?.product_id,
        category_id: resolvedCategoryId,
        name: cleanedName,
        price_inr: parsedPrice,
        unit,
        prep_note: prepNote.trim() || undefined,
        image_url: imageUrl.trim(),
        is_active: isActive,
        gst_rate: product?.gst_rate ?? 0,
      });
      onClose();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save item.');
    }
  };

  const handleDelete = async () => {
    if (!product) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    try {
      await deleteProduct(product.product_id);
      onClose();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not remove item.');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="simple-item-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-[2px] p-3 sm:p-4"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-xl bg-white rounded-2xl border border-slate-200 shadow-2xl flex flex-col max-h-[92vh] overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between gap-3 shrink-0">
          <div>
            <h2 id="simple-item-modal-title" className="text-lg font-bold">
              {isEditing ? 'Edit Item' : 'Add New Item'}
            </h2>
            <p className="text-xs text-slate-300">
              Change the name, price, unit, group, or photo anytime
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 min-h-[40px] min-w-[40px] flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {formError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-sm font-medium text-red-700">
              {formError}
            </div>
          )}

          {/* 1. Item Name */}
          <label className="block space-y-1.5">
            <span className="text-sm font-bold text-slate-900">1. Item Name</span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Example: Nattu Tomatoes"
              autoFocus
              className="w-full px-4 py-3 text-base font-medium text-slate-900 bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:bg-white focus:border-brand-primary min-h-[48px]"
            />
          </label>

          {/* 2. Price */}
          <label className="block space-y-1.5">
            <span className="text-sm font-bold text-slate-900">2. Today’s Price (₹)</span>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-xl font-bold font-mono text-slate-500">
                ₹
              </span>
              <input
                type="number"
                inputMode="decimal"
                min="0"
                step="any"
                value={priceInput}
                onChange={(e) => setPriceInput(e.target.value)}
                placeholder="0"
                className="w-full pl-10 pr-4 py-3 text-2xl font-bold font-mono tabular-nums text-slate-900 bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:bg-white focus:border-brand-primary min-h-[54px]"
              />
            </div>
          </label>

          {/* 3. How is it sold? */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-bold text-slate-900">3. How is it sold?</span>
              <button
                type="button"
                onClick={() => setShowMoreUnits((prev) => !prev)}
                className="text-xs font-semibold text-brand-primary hover:underline"
              >
                {showMoreUnits ? 'Fewer units' : 'More units'}
              </button>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
              {visibleUnits.map((opt) => {
                const active = unit === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setUnit(opt.value)}
                    className={`px-2 py-2.5 rounded-xl border text-center transition-colors min-h-[52px] ${
                      active
                        ? 'bg-brand-primary border-brand-primary shadow-sm'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <div className="text-xs font-bold whitespace-nowrap">{opt.label}</div>
                    <div
                      className={`text-[11px] mt-0.5 ${
                        active ? 'opacity-90' : 'text-slate-400'
                      }`}
                    >
                      {opt.hint}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 4. Group / Section */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-bold text-slate-900">4. Group</span>
              <button
                type="button"
                onClick={() => setAddingGroup((prev) => !prev)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-brand-primary hover:underline"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                {addingGroup ? 'Cancel' : 'New Group'}
              </button>
            </div>

            {addingGroup && (
              <div className="flex items-center gap-2 p-2.5 bg-slate-50 border border-slate-200 rounded-xl">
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
                  placeholder="Group name (e.g. Leafy Greens)"
                  className="flex-1 px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg min-h-[40px]"
                />
                <button
                  type="button"
                  onClick={() => void handleAddGroup()}
                  className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-bold min-h-[40px] whitespace-nowrap"
                >
                  Add
                </button>
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              {categories.map((cat) => {
                const active = categoryId === cat.category_id;
                return (
                  <button
                    key={cat.category_id}
                    type="button"
                    onClick={() => setCategoryId(cat.category_id)}
                    className={`px-3.5 py-2 rounded-xl border text-xs sm:text-sm font-semibold min-h-[42px] transition-colors ${
                      active
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {cat.name}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 5. Photo Picker — Upload, Camera, Paste Link, or Pick Any Ready Photo */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-bold text-slate-900">5. Photo</span>
              {imageUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setImageUrl('');
                    setPhotoUrlDraft('');
                  }}
                  className="text-xs font-semibold text-red-600 hover:underline"
                >
                  Remove photo
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="w-24 h-20 rounded-xl border border-slate-200 bg-slate-100 overflow-hidden shrink-0 flex items-center justify-center">
                {imageUrl ? (
                  <img
                    src={imageUrl}
                    alt={name || 'Item preview'}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-xs font-semibold text-slate-400">No photo</span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[200px]">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handlePhotoUpload}
                  className="hidden"
                />

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800 min-h-[40px]"
                >
                  <Upload className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" />
                  Upload Photo
                </button>

                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800 min-h-[40px]"
                >
                  <Camera className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" />
                  Take Photo
                </button>

                <button
                  type="button"
                  onClick={() => setShowUrlInput((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800 min-h-[40px]"
                >
                  <Link2 className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" />
                  Paste Link
                </button>
              </div>
            </div>

            {showUrlInput && (
              <div className="flex items-center gap-2 p-2.5 bg-slate-50 border border-slate-200 rounded-xl">
                <input
                  type="url"
                  value={photoUrlDraft}
                  onChange={(e) => setPhotoUrlDraft(e.target.value)}
                  placeholder="https://... (paste any image link)"
                  className="flex-1 px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg min-h-[38px]"
                />
                <button
                  type="button"
                  onClick={handleApplyPhotoUrl}
                  className="px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-bold min-h-[38px]"
                >
                  Use
                </button>
              </div>
            )}

            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-xs text-slate-500">Or pick a ready photo:</span>
              <div className="inline-flex items-center gap-1 text-[11px] font-semibold">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'produce', label: 'Fruits & Veg' },
                    { id: 'meat', label: 'Meat & Fish' },
                    { id: 'other', label: 'Other' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setPhotoFilter(tab.id)}
                    className={`px-2 py-1 rounded-lg transition-colors ${
                      photoFilter === tab.id
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
              {visiblePresetPhotos.map((photo) => {
                const selected = imageUrl === photo.url;
                return (
                  <button
                    key={photo.id}
                    type="button"
                    onClick={() => {
                      setImageUrl(photo.url);
                      setPhotoUrlDraft('');
                    }}
                    title={photo.label}
                    className={`relative rounded-xl overflow-hidden border-2 aspect-[4/3] transition-colors ${
                      selected
                        ? 'border-brand-primary ring-2 ring-emerald-500/30'
                        : 'border-slate-200 hover:border-slate-400'
                    }`}
                  >
                    <img
                      src={photo.url}
                      alt={photo.label}
                      className="w-full h-full object-cover"
                    />
                    {selected && (
                      <span className="absolute top-1 right-1 w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center shadow">
                        <Check className="w-3 h-3" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 6. Optional Short Note & Show/Hide Toggle */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700">
                Short Note (optional)
              </span>
              <input
                type="text"
                value={prepNote}
                onChange={(e) => setPrepNote(e.target.value)}
                placeholder="e.g. Ripe, farm fresh"
                className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:bg-white focus:border-brand-primary min-h-[44px]"
              />
            </label>

            <div className="space-y-1">
              <span className="text-xs font-semibold text-slate-700 block">Billing Screen</span>
              <button
                type="button"
                onClick={() => setIsActive((prev) => !prev)}
                className={`w-full px-3.5 py-2.5 rounded-xl border text-sm font-semibold inline-flex items-center justify-center gap-2 min-h-[44px] transition-colors ${
                  isActive
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                    : 'bg-slate-100 border-slate-300 text-slate-600'
                }`}
              >
                {isActive ? (
                  <>
                    <Eye className="w-4 h-4" aria-hidden="true" />
                    Shown on Billing
                  </>
                ) : (
                  <>
                    <EyeOff className="w-4 h-4" aria-hidden="true" />
                    Hidden for now
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <div>
            {isEditing && (
              <button
                type="button"
                disabled={isMutating}
                onClick={() => void handleDelete()}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold min-h-[44px] transition-colors ${
                  confirmDelete
                    ? 'bg-red-600 text-white hover:bg-red-700'
                    : 'text-red-600 hover:bg-red-50'
                }`}
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
                {confirmDelete ? 'Tap again to Delete' : 'Delete'}
              </button>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-sm font-semibold text-slate-700 min-h-[46px]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isMutating}
              className="px-6 py-2.5 rounded-xl bg-brand-primary text-sm font-bold min-h-[46px] disabled:opacity-60"
            >
              {isMutating ? 'Saving...' : isEditing ? 'Save Changes' : 'Add Item'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
