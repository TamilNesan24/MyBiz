import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Banknote,
  Bookmark,
  CreditCard,
  Flame,
  Minus,
  Pause,
  Pencil,
  Phone,
  Plus,
  Printer,
  QrCode,
  Scale,
  Search,
  ShoppingBag,
  Split,
  Trash2,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { usePos } from '../../context/PosContext';
import { usePrinter } from '../../context/PrinterContext';
import { useScale } from '../../context/ScaleContext';
import {
  CartLineInput,
  Customer,
  Order,
  Product,
  UnitType,
} from '../../types/pos';
import {
  calculateCartTotals,
  formatInr,
  formatQty,
  isWeightUnit,
} from '../../utils/currency';
import { ProductThumbnail } from '../../data/productVisuals';
import { SimpleItemModal } from '../items/SimpleItemModal';
import { QuickWeightPadModal } from '../verticals/retailWeight/QuickWeightPadModal';
import { CheckoutModal, TenderSelection } from './CheckoutModal';
import { PrinterConnectModal } from './PrinterConnectModal';
import { ScaleConnectModal } from './ScaleConnectModal';

interface PosBillingViewProps {
  onOpenReceipt: (order: Order) => void;
  focusSearchTick?: number;
}

interface HeldBillRecord {
  id: string;
  outlet_id: string;
  label: string;
  tableNumber: string;
  customer: Customer | null;
  lines: CartLineInput[];
  billDiscountType: 'flat' | 'percent';
  billDiscountValue: number;
  grandTotal: number;
  heldAt: string;
}

export const PosBillingView: React.FC<PosBillingViewProps> = ({
  onOpenReceipt,
  focusSearchTick = 0,
}) => {
  const {
    appMode,
    snapshot,
    cartLines,
    billDiscountType,
    billDiscountValue,
    selectedCustomer,
    setSelectedCustomer,
    setBillDiscountType,
    setBillDiscountValue,
    addToCart,
    upsertWeightCartLine,
    updateCartLineQty,
    removeFromCart,
    clearCart,
    lookupCustomerByPhone,
    upsertCustomer,
    showToast,
  } = usePos();

  const outlet = snapshot?.outlet;
  const scale = useScale();
  const printer = usePrinter();
  const categories = snapshot?.categories ?? [];
  const products = snapshot?.products ?? [];
  const orders = snapshot?.orders ?? [];
  const searchInputRef = useRef<HTMLInputElement>(null);
  const collectButtonRef = useRef<HTMLButtonElement>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [selectedTender, setSelectedTender] = useState<TenderSelection>('upi');
  const [heldBills, setHeldBills] = useState<HeldBillRecord[]>([]);
  const [heldDrawerOpen, setHeldDrawerOpen] = useState(false);
  const [scaleModalOpen, setScaleModalOpen] = useState(false);
  const [printerModalOpen, setPrinterModalOpen] = useState(false);

  // Simple owner quick-edit mode right on the billing screen
  const [quickEditMode, setQuickEditMode] = useState(false);
  const [itemModalTarget, setItemModalTarget] = useState<Product | 'new' | null>(null);

  // Optional sections kept collapsed so the billing screen stays calm & obvious
  const [showCustomerBox, setShowCustomerBox] = useState(false);
  const [showDiscountBox, setShowDiscountBox] = useState(false);
  const [tableNumber, setTableNumber] = useState('');

  // Quick Weight / Money Pad modal
  const [weightPadTarget, setWeightPadTarget] = useState<{
    product: Product;
    editingExisting: boolean;
    initialQty?: number;
    initialUnit?: UnitType;
    initialPrepNote?: string;
  } | null>(null);

  // Optional Customer Lookup
  const [phoneInput, setPhoneInput] = useState('');
  const [customerSearching, setCustomerSearching] = useState(false);
  const [showNewCustomerForm, setShowNewCustomerForm] = useState(false);
  const [newCustomerName, setNewCustomerName] = useState('');

  // Checkout modal
  const [checkoutOpen, setCheckoutOpen] = useState(false);

  useEffect(() => {
    setSelectedCategoryId('all');
    setQuickEditMode(false);
    setHeldDrawerOpen(false);
    setTableNumber('');
    setShowCustomerBox(false);
    setShowDiscountBox(false);
  }, [outlet?.outlet_id]);

  const sortedCategories = useMemo(
    () => [...categories].sort((a, b) => a.sort_order - b.sort_order),
    [categories]
  );

  const popularProductIds = useMemo(() => {
    const counts = new Map<string, number>();
    for (const ord of orders) {
      if (ord.status !== 'completed') continue;
      for (const item of ord.items) {
        counts.set(item.product_id, (counts.get(item.product_id) ?? 0) + 1);
      }
    }
    const ranked = [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([pid]) => pid);
    if (ranked.length > 0) return new Set(ranked);
    return new Set(
      products
        .filter((p) => p.is_active)
        .slice(0, 6)
        .map((p) => p.product_id)
    );
  }, [orders, products]);

  const categoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of products) {
      if (!p.is_active) continue;
      counts.set(p.category_id, (counts.get(p.category_id) ?? 0) + 1);
    }
    return counts;
  }, [products]);

  const effectiveCategoryId = useMemo(() => {
    if (selectedCategoryId === 'all' || selectedCategoryId === 'popular') {
      return selectedCategoryId;
    }
    return categories.some((c) => c.category_id === selectedCategoryId)
      ? selectedCategoryId
      : 'all';
  }, [categories, selectedCategoryId]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (!p.is_active) return false;
      if (effectiveCategoryId === 'popular' && !popularProductIds.has(p.product_id)) {
        return false;
      }
      if (
        effectiveCategoryId !== 'all' &&
        effectiveCategoryId !== 'popular' &&
        p.category_id !== effectiveCategoryId
      ) {
        return false;
      }
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.prep_note && p.prep_note.toLowerCase().includes(q))
      );
    });
  }, [effectiveCategoryId, popularProductIds, products, searchQuery]);

  const cartTotals = useMemo(() => {
    return calculateCartTotals(
      cartLines,
      billDiscountType,
      billDiscountValue,
      outlet?.settings.tax_inclusive ?? false
    );
  }, [billDiscountType, billDiscountValue, cartLines, outlet?.settings.tax_inclusive]);

  const cartLineMap = useMemo(() => {
    const map = new Map<string, { qty: number; unit: UnitType }>();
    for (const line of cartLines) {
      map.set(line.product.product_id, { qty: line.qty, unit: line.unit });
    }
    return map;
  }, [cartLines]);

  const outletHeldBills = useMemo(() => {
    if (!outlet) return [];
    return heldBills.filter((b) => b.outlet_id === outlet.outlet_id);
  }, [heldBills, outlet]);

  const weightUnitsEnabled = Boolean(outlet?.settings.enable_weight_units);
  const isRestaurant = outlet?.profile === 'restaurant';
  const activeProductCount = products.filter((p) => p.is_active).length;

  const handleProductTap = (product: Product) => {
    if (quickEditMode && appMode === 'owner_portal') {
      setItemModalTarget(product);
      return;
    }
    const existing = cartLines.find((c) => c.product.product_id === product.product_id);
    setWeightPadTarget({
      product,
      editingExisting: Boolean(existing),
      initialQty: existing?.qty,
      initialUnit: existing?.unit,
      initialPrepNote: existing?.prep_note ?? product.prep_note,
    });
  };

  // Focus Search after completing & closing a receipt
  useEffect(() => {
    if (focusSearchTick > 0) {
      window.setTimeout(() => searchInputRef.current?.focus(), 0);
    }
  }, [focusSearchTick]);

  // Global billing keyboard navigation (paused while any modal is open)
  useEffect(() => {
    const anyModalOpen =
      Boolean(weightPadTarget) ||
      checkoutOpen ||
      scaleModalOpen ||
      printerModalOpen ||
      Boolean(itemModalTarget);
    if (anyModalOpen) return;

    const onKeyDown = (e: KeyboardEvent) => {
      const canCollect = cartLines.length > 0 && cartTotals.grand_total > 0;

      if ((e.key === 'F9' || ((e.ctrlKey || e.metaKey) && e.key === 'Enter')) && canCollect) {
        e.preventDefault();
        setCheckoutOpen(true);
        return;
      }

      const tag = (e.target as HTMLElement | null)?.tagName;
      const inInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

      if (e.key === '/' && !inInput) {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
        return;
      }

      if (!inInput && ['F1', 'F2', 'F3', 'F4'].includes(e.key)) {
        e.preventDefault();
        const tenders: TenderSelection[] = ['upi', 'cash', 'card', 'split'];
        setSelectedTender(tenders[Number(e.key.slice(1)) - 1]);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    cartLines.length,
    cartTotals.grand_total,
    checkoutOpen,
    itemModalTarget,
    printerModalOpen,
    scaleModalOpen,
    weightPadTarget,
  ]);

  const handleSaveForLater = () => {
    if (!outlet || cartLines.length === 0) return;
    const label =
      selectedCustomer?.name ||
      (isRestaurant && tableNumber.trim()
        ? `Table ${tableNumber.trim()}`
        : `Saved Bill #${outletHeldBills.length + 1}`);
    const record: HeldBillRecord = {
      id: `hold_${Date.now()}`,
      outlet_id: outlet.outlet_id,
      label,
      tableNumber: tableNumber.trim(),
      customer: selectedCustomer,
      lines: cartLines.map((l) => ({ ...l })),
      billDiscountType,
      billDiscountValue,
      grandTotal: cartTotals.grand_total,
      heldAt: new Date().toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
      }),
    };
    setHeldBills((prev) => [record, ...prev]);
    clearCart();
    setTableNumber('');
    showToast('info', `Saved "${label}" for later`);
  };

  const handleResumeHeldBill = (held: HeldBillRecord) => {
    clearCart();
    setTableNumber(held.tableNumber);
    setSelectedCustomer(held.customer);
    setBillDiscountType(held.billDiscountType);
    setBillDiscountValue(held.billDiscountValue);
    for (const line of held.lines) {
      upsertWeightCartLine(line.product, line.qty, line.unit, line.prep_note, 'replace');
    }
    setHeldBills((prev) => prev.filter((b) => b.id !== held.id));
    setHeldDrawerOpen(false);
    showToast('success', `Opened "${held.label}"`);
  };

  const handleCustomerLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = phoneInput.replace(/\D/g, '').trim();
    if (cleaned.length < 4) {
      showToast('error', 'Enter at least 4 digits of the phone number.');
      return;
    }
    setCustomerSearching(true);
    try {
      const found = await lookupCustomerByPhone(cleaned);
      if (found) {
        setSelectedCustomer(found);
        setShowNewCustomerForm(false);
        setPhoneInput('');
        showToast('success', `Added customer: ${found.name}`);
      } else {
        setShowNewCustomerForm(true);
      }
    } finally {
      setCustomerSearching(false);
    }
  };

  const handleCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = phoneInput.replace(/\D/g, '').trim();
    if (!newCustomerName.trim() || cleaned.length < 7) {
      showToast('error', 'Enter customer name and phone number.');
      return;
    }
    const created = await upsertCustomer(newCustomerName, cleaned);
    setSelectedCustomer(created);
    setShowNewCustomerForm(false);
    setNewCustomerName('');
    setPhoneInput('');
    showToast('success', `Saved customer ${created.name}`);
  };

  const getStepForUnit = (unit: UnitType): number => {
    if (unit === 'kg') return 0.25;
    if (unit === 'g') return 100;
    return 1;
  };

  if (!outlet) return null;

  const tenderLabel =
    selectedTender === 'upi'
      ? 'UPI'
      : selectedTender === 'cash'
        ? 'Cash'
        : selectedTender === 'card'
          ? 'Card'
          : 'Split';

  const hasTax = cartTotals.cgst_total > 0 || cartTotals.sgst_total > 0;
  const totalDiscount = cartTotals.item_discount_total + cartTotals.bill_discount_amount;

  return (
    <div className="max-w-[1680px] mx-auto px-3 sm:px-5 py-4 space-y-4">
      {/* Simple Top Bar: Search + Add/Edit Items (Owner) + Saved Bills */}
      <div className="bg-white border border-slate-200 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-lg">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            ref={searchInputRef}
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && filteredProducts.length > 0) {
                e.preventDefault();
                handleProductTap(filteredProducts[0]);
              } else if (e.key === 'Escape' && searchQuery) {
                e.preventDefault();
                setSearchQuery('');
              }
            }}
            placeholder={
              outlet.outlet_id === 'outlet_hb_fruit'
                ? 'Search tomato, apple, onion, banana...'
                : 'Search item name...'
            }
            aria-label="Search items"
            className="w-full pl-10 pr-9 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm sm:text-base text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-brand-primary min-h-[44px]"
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

        <div className="flex flex-wrap items-center gap-2 relative">
          {weightUnitsEnabled && (
            <button
              type="button"
              onClick={() => setScaleModalOpen(true)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs sm:text-sm font-bold min-h-[44px] whitespace-nowrap transition-colors ${
                scale.isConnected
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-900 hover:bg-emerald-100'
                  : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-50'
              }`}
            >
              <Scale
                className={`w-4 h-4 shrink-0 ${
                  scale.isConnected ? 'text-emerald-700' : 'text-slate-500'
                }`}
                aria-hidden="true"
              />
              {scale.isConnected ? (
                <span className="font-mono tabular-nums">
                  {(scale.liveWeightKg ?? 0).toFixed(3)} kg
                </span>
              ) : (
                <span>Connect Scale</span>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => setPrinterModalOpen(true)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs sm:text-sm font-bold min-h-[44px] whitespace-nowrap transition-colors ${
              printer.isConnected
                ? 'bg-emerald-50 border-emerald-300 text-emerald-900 hover:bg-emerald-100'
                : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-50'
            }`}
          >
            <Printer
              className={`w-4 h-4 shrink-0 ${
                printer.isConnected ? 'text-emerald-700' : 'text-slate-500'
              }`}
              aria-hidden="true"
            />
            <span>
              {printer.isConnected
                ? printer.mode === 'bluetooth'
                  ? 'Printer Ready'
                  : 'Test Printer'
                : 'Connect Printer'}
            </span>
          </button>

          {isRestaurant && (
            <input
              type="text"
              value={tableNumber}
              onChange={(e) => setTableNumber(e.target.value)}
              placeholder="Table #"
              aria-label="Table number"
              className="w-28 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-brand-primary min-h-[44px]"
            />
          )}

          {outletHeldBills.length > 0 && (
            <button
              type="button"
              onClick={() => setHeldDrawerOpen((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs sm:text-sm font-bold min-h-[44px] whitespace-nowrap"
            >
              <Bookmark className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Saved Bills ({outletHeldBills.length})</span>
            </button>
          )}

          {appMode === 'owner_portal' && (
            <>
              <button
                type="button"
                onClick={() => setQuickEditMode((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs sm:text-sm font-bold min-h-[44px] whitespace-nowrap transition-colors ${
                  quickEditMode
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-50'
                }`}
              >
                <Pencil className="w-4 h-4 shrink-0" aria-hidden="true" />
                {quickEditMode ? 'Done Editing' : 'Edit Prices'}
              </button>

              <button
                type="button"
                onClick={() => setItemModalTarget('new')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-primary text-xs sm:text-sm font-bold min-h-[44px] whitespace-nowrap"
              >
                <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                Add Item
              </button>
            </>
          )}

          {heldDrawerOpen && (
            <div className="absolute right-0 top-full mt-2 w-80 max-w-[calc(100vw-2rem)] bg-white border border-slate-200 rounded-2xl shadow-xl z-40 overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                <span className="text-sm font-bold text-slate-900">
                  Saved Bills ({outletHeldBills.length})
                </span>
                <button
                  type="button"
                  onClick={() => setHeldDrawerOpen(false)}
                  aria-label="Close saved bills"
                  className="p-1 text-slate-400 hover:text-slate-700"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                {outletHeldBills.map((held) => (
                  <div key={held.id} className="p-3.5 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-slate-900 truncate">
                          {held.label}
                        </div>
                        <div className="text-xs text-slate-500">
                          {held.lines.length} items · {held.heldAt}
                        </div>
                      </div>
                      <div className="text-sm font-bold font-mono tabular-nums text-slate-900">
                        {formatInr(held.grandTotal)}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleResumeHeldBill(held)}
                        className="flex-1 py-2 px-3 rounded-xl bg-brand-primary text-xs font-bold min-h-[38px]"
                      >
                        Open Bill
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setHeldBills((prev) => prev.filter((b) => b.id !== held.id))
                        }
                        className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:text-red-600 hover:bg-red-50 min-h-[38px]"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Quick Price Edit Banner */}
      {quickEditMode && appMode === 'owner_portal' && (
        <div className="bg-slate-900 text-white rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-medium">
            Tap any item below to change its name, price, unit, or photo.
          </p>
          <button
            type="button"
            onClick={() => setQuickEditMode(false)}
            className="px-4 py-1.5 rounded-xl bg-white text-slate-900 text-xs font-bold min-h-[36px]"
          >
            Back to Billing
          </button>
        </div>
      )}

      {/* Mobile / Tablet Group Tabs */}
      <div
        role="tablist"
        aria-label="Item groups"
        className="lg:hidden flex items-center gap-2 overflow-x-auto pb-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={effectiveCategoryId === 'all'}
          onClick={() => setSelectedCategoryId('all')}
          className={`px-4 py-2.5 rounded-xl text-sm font-semibold whitespace-nowrap shrink-0 min-h-[42px] ${
            effectiveCategoryId === 'all'
              ? 'bg-slate-900 text-white'
              : 'bg-white border border-slate-200 text-slate-700'
          }`}
        >
          All ({activeProductCount})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={effectiveCategoryId === 'popular'}
          onClick={() => setSelectedCategoryId('popular')}
          className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-semibold whitespace-nowrap shrink-0 min-h-[42px] ${
            effectiveCategoryId === 'popular'
              ? 'bg-slate-900 text-white'
              : 'bg-white border border-slate-200 text-slate-700'
          }`}
        >
          <Flame className="w-4 h-4" aria-hidden="true" />
          Popular
        </button>
        {sortedCategories.map((cat) => (
          <button
            key={cat.category_id}
            type="button"
            role="tab"
            aria-selected={effectiveCategoryId === cat.category_id}
            onClick={() => setSelectedCategoryId(cat.category_id)}
            className={`px-4 py-2.5 rounded-xl text-sm font-semibold whitespace-nowrap shrink-0 min-h-[42px] ${
              effectiveCategoryId === cat.category_id
                ? 'bg-slate-900 text-white'
                : 'bg-white border border-slate-200 text-slate-700'
            }`}
          >
            {cat.name}
          </button>
        ))}
      </div>

      {/* Main 3-Column Visual Billing Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Column 1: Clear Group Buttons */}
        <aside
          aria-label="Item groups"
          className="hidden lg:flex lg:col-span-2 bg-white border border-slate-200 rounded-2xl overflow-hidden flex-col lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)]"
        >
          <div className="px-4 py-3 border-b border-slate-200 text-xs font-bold text-slate-500">
            Groups
          </div>
          <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
            <button
              type="button"
              onClick={() => setSelectedCategoryId('all')}
              className={`w-full px-4 py-3.5 text-left flex items-center justify-between gap-2 text-sm font-bold transition-colors min-h-[50px] ${
                effectiveCategoryId === 'all'
                  ? 'bg-brand-primary'
                  : 'text-slate-800 hover:bg-slate-50'
              }`}
            >
              <span className="truncate">All Items</span>
              <span
                className={`font-mono tabular-nums text-xs ${
                  effectiveCategoryId === 'all' ? 'opacity-90' : 'text-slate-400'
                }`}
              >
                {activeProductCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSelectedCategoryId('popular')}
              className={`w-full px-4 py-3.5 text-left flex items-center justify-between gap-2 text-sm font-bold transition-colors min-h-[50px] ${
                effectiveCategoryId === 'popular'
                  ? 'bg-brand-primary'
                  : 'text-slate-800 hover:bg-slate-50'
              }`}
            >
              <span className="inline-flex items-center gap-1.5 truncate">
                <Flame
                  className={`w-4 h-4 shrink-0 ${
                    effectiveCategoryId === 'popular' ? 'opacity-90' : 'text-amber-500'
                  }`}
                  aria-hidden="true"
                />
                <span className="truncate">Popular</span>
              </span>
              <span
                className={`font-mono tabular-nums text-xs ${
                  effectiveCategoryId === 'popular' ? 'opacity-90' : 'text-slate-400'
                }`}
              >
                {popularProductIds.size}
              </span>
            </button>

            {sortedCategories.map((cat) => {
              const isSelected = effectiveCategoryId === cat.category_id;
              return (
                <button
                  key={cat.category_id}
                  type="button"
                  onClick={() => setSelectedCategoryId(cat.category_id)}
                  className={`w-full px-4 py-3.5 text-left flex items-center justify-between gap-2 text-sm font-semibold transition-colors min-h-[50px] ${
                    isSelected
                      ? 'bg-brand-primary font-bold'
                      : 'text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  <span className="truncate">{cat.name}</span>
                  <span
                    className={`font-mono tabular-nums text-xs shrink-0 ${
                      isSelected ? 'opacity-90' : 'text-slate-400'
                    }`}
                  >
                    {categoryCounts.get(cat.category_id) ?? 0}
                  </span>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Column 2: Big Photo Item Grid */}
        <section
          aria-label="Tap an item to add to bill"
          className="lg:col-span-6 space-y-3"
        >
          {filteredProducts.length === 0 ? (
            <div className="bg-white py-16 px-4 text-center space-y-3 border border-dashed border-slate-300 rounded-2xl">
              <p className="text-base font-bold text-slate-800">No items match your search</p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategoryId('all');
                }}
                className="inline-flex items-center px-4 py-2.5 text-sm font-semibold bg-white border border-slate-300 rounded-xl text-slate-700 hover:bg-slate-50 min-h-[42px]"
              >
                Show All Items
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {filteredProducts.map((product: Product) => {
                const inCart = cartLineMap.get(product.product_id);
                const opensWeightPad = true;
                const showStepper = Boolean(inCart) && !opensWeightPad && !quickEditMode;

                return (
                  <div
                    key={product.product_id}
                    className={`rounded-2xl border-2 flex flex-col justify-between transition-colors overflow-hidden bg-white ${
                      quickEditMode
                        ? 'border-slate-300 hover:border-slate-900'
                        : inCart
                          ? 'border-brand-primary bg-brand-soft'
                          : 'border-slate-200 hover:border-slate-400'
                    }`}
                  >
                    {/* Visual Photo + Clear Item Name + Big Price */}
                    <button
                      type="button"
                      onClick={() => handleProductTap(product)}
                      className="flex-1 w-full text-left flex flex-col focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-slate-400"
                    >
                      <div className="relative w-full">
                        <ProductThumbnail
                          product={product}
                          fallbackMode="typographic_box"
                          className="w-full h-28 sm:h-32 border-b border-slate-100"
                        />
                        {inCart && !quickEditMode && (
                          <span className="absolute top-2 right-2 px-2 py-1 rounded-lg bg-slate-900/90 text-white text-xs font-mono font-bold tabular-nums shadow">
                            {formatQty(inCart.qty, inCart.unit)}
                          </span>
                        )}
                        {quickEditMode && appMode === 'owner_portal' && (
                          <span className="absolute top-2 right-2 w-8 h-8 rounded-lg bg-slate-900 text-white flex items-center justify-center shadow">
                            <Pencil className="w-4 h-4" />
                          </span>
                        )}
                      </div>

                      <div className="p-3 flex-1 flex flex-col justify-between gap-1.5">
                        <h3 className="text-sm sm:text-[15px] font-bold text-slate-900 leading-snug line-clamp-2">
                          {product.name}
                        </h3>

                        <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-slate-900">
                          {formatInr(product.price_inr)}
                          <span className="text-xs font-sans font-medium text-slate-500 ml-0.5">
                            / {product.unit}
                          </span>
                        </div>
                      </div>
                    </button>

                    {/* Unmistakable Tap Action Footer */}
                    <div className="px-2.5 pb-2.5">
                      {quickEditMode && appMode === 'owner_portal' ? (
                        <button
                          type="button"
                          onClick={() => setItemModalTarget(product)}
                          className="w-full py-2 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 min-h-[38px]"
                        >
                          <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                          Edit Price
                        </button>
                      ) : showStepper && inCart ? (
                        <div className="flex items-center justify-between gap-1 bg-white border border-slate-200 rounded-xl p-1">
                          <button
                            type="button"
                            onClick={() =>
                              updateCartLineQty(product.product_id, inCart.qty - 1)
                            }
                            aria-label={`Remove 1 ${product.name}`}
                            className="w-9 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-800"
                          >
                            <Minus className="w-4 h-4" />
                          </button>
                          <span className="text-sm font-bold font-mono tabular-nums text-brand-primary">
                            {inCart.qty}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              updateCartLineQty(product.product_id, inCart.qty + 1)
                            }
                            aria-label={`Add 1 ${product.name}`}
                            className="w-9 h-8 rounded-lg bg-brand-primary flex items-center justify-center"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                        </div>
                      ) : inCart ? (
                        <button
                          type="button"
                          onClick={() => handleProductTap(product)}
                          className="w-full py-2 px-3 rounded-xl bg-brand-primary text-xs font-bold min-h-[38px] tabular-nums"
                        >
                          Change ({formatQty(inCart.qty, inCart.unit)})
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleProductTap(product)}
                          className="w-full py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 text-xs font-bold inline-flex items-center justify-center gap-1.5 min-h-[38px] transition-colors"
                        >
                          <Scale className="w-3.5 h-3.5 text-brand-primary" aria-hidden="true" />
                          Weigh &amp; Add
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Column 3: Clear Customer Bill Console */}
        <aside
          aria-label="Customer bill"
          className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl flex flex-col lg:sticky lg:top-20 lg:max-h-[calc(100vh-5.75rem)] overflow-hidden"
        >
          {/* Bill Header */}
          <div className="px-4 py-3.5 border-b border-slate-200 space-y-2.5 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <ShoppingBag className="w-5 h-5 text-brand-primary shrink-0" aria-hidden="true" />
                <div>
                  <h2 className="text-base font-bold text-slate-900 leading-tight">
                    Customer Bill
                  </h2>
                  <p className="text-xs text-slate-500">
                    {cartLines.length === 0
                      ? 'Empty bill'
                      : `${cartLines.length} ${cartLines.length === 1 ? 'item' : 'items'} added`}
                  </p>
                </div>
              </div>

              {cartLines.length > 0 && (
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleSaveForLater}
                    title="Save this bill to serve the next customer"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 min-h-[36px]"
                  >
                    <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                    Hold
                  </button>
                  <button
                    type="button"
                    onClick={clearCart}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-red-600 hover:bg-red-50 min-h-[36px]"
                  >
                    Clear
                  </button>
                </div>
              )}
            </div>

            {/* Optional Customer Name / Phone (kept collapsed until needed) */}
            {selectedCustomer ? (
              <div className="flex items-center justify-between gap-2 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl">
                <div className="flex items-center gap-2 min-w-0">
                  <UserCheck className="w-4 h-4 text-brand-primary shrink-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900 truncate">
                      {selectedCustomer.name}
                    </div>
                    <div className="text-xs font-mono text-slate-500">
                      {selectedCustomer.phone}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedCustomer(null)}
                  aria-label="Remove customer"
                  className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : !showCustomerBox ? (
              <button
                type="button"
                onClick={() => setShowCustomerBox(true)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
              >
                <Phone className="w-3.5 h-3.5" aria-hidden="true" />
                Add customer phone (optional)
              </button>
            ) : (
              <div className="space-y-2">
                <form onSubmit={handleCustomerLookup} className="flex items-center gap-2">
                  <input
                    type="tel"
                    value={phoneInput}
                    onChange={(e) => {
                      setPhoneInput(e.target.value);
                      if (showNewCustomerForm) setShowNewCustomerForm(false);
                    }}
                    placeholder="Phone number"
                    aria-label="Customer phone number"
                    className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:bg-white focus:border-brand-primary min-h-[40px]"
                  />
                  <button
                    type="submit"
                    disabled={customerSearching || !phoneInput.trim()}
                    className="px-3.5 py-2 bg-slate-900 text-white text-xs font-bold rounded-xl min-h-[40px] disabled:opacity-50"
                  >
                    Find
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowCustomerBox(false)}
                    aria-label="Close customer box"
                    className="p-2 text-slate-400 hover:text-slate-700"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </form>

                {showNewCustomerForm && (
                  <form onSubmit={handleCreateCustomer} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={newCustomerName}
                      onChange={(e) => setNewCustomerName(e.target.value)}
                      placeholder="Customer name"
                      className="flex-1 px-3 py-2 bg-white border border-slate-300 rounded-xl text-sm min-h-[40px]"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1 px-3 py-2 bg-brand-primary text-xs font-bold rounded-xl min-h-[40px]"
                    >
                      <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                      Save
                    </button>
                  </form>
                )}
              </div>
            )}
          </div>

          {/* Bill Line Items */}
          <div className="divide-y divide-slate-100 flex-1 min-h-[200px] overflow-y-auto">
            {cartTotals.lines.length === 0 ? (
              <div className="py-14 px-5 text-center space-y-2">
                <p className="text-base font-bold text-slate-700">
                  Tap an item to start
                </p>
                <p className="text-sm text-slate-500">
                  Click any photo on the left to add it to this bill.
                </p>
              </div>
            ) : (
              cartTotals.lines.map((line) => {
                const isWeightCapable =
                  weightUnitsEnabled && isWeightUnit(line.product.unit);
                const step = getStepForUnit(line.unit);

                return (
                  <div key={line.product.product_id} className="p-3.5 space-y-2">
                    <div className="flex items-start gap-2.5">
                      <ProductThumbnail
                        product={line.product}
                        fallbackMode="typographic_box"
                        className="w-11 h-11 rounded-lg border border-slate-200 shrink-0"
                      />

                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-bold text-slate-900 leading-snug truncate">
                          {line.product.name}
                        </div>
                        <div className="text-xs text-slate-500 font-mono tabular-nums">
                          {formatInr(line.product.price_inr)}/{line.product.unit} ×{' '}
                          <span className="font-semibold text-slate-800">
                            {formatQty(line.qty, line.unit)}
                          </span>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="text-base font-bold font-mono tabular-nums text-slate-900">
                          {formatInr(line.line_total)}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pl-[54px]">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            updateCartLineQty(line.product.product_id, line.qty - step)
                          }
                          aria-label={`Less ${line.product.name}`}
                          className="w-9 h-8 flex items-center justify-center rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="min-w-[46px] text-center text-xs font-bold font-mono tabular-nums text-slate-900">
                          {formatQty(line.qty, line.unit)}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            updateCartLineQty(line.product.product_id, line.qty + step)
                          }
                          aria-label={`More ${line.product.name}`}
                          className="w-9 h-8 flex items-center justify-center rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            setWeightPadTarget({
                              product: line.product,
                              editingExisting: true,
                              initialQty: line.qty,
                              initialUnit: line.unit,
                              initialPrepNote: line.prep_note,
                            })
                          }
                          className="h-8 px-2.5 inline-flex items-center gap-1 text-xs font-semibold rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
                        >
                          <Scale className="w-3.5 h-3.5" aria-hidden="true" />
                          {isWeightCapable ? 'Weight' : 'Edit'}
                        </button>
                        <button
                          type="button"
                          onClick={() => removeFromCart(line.product.product_id)}
                          aria-label={`Remove ${line.product.name}`}
                          className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Simple Payment Box */}
          <div className="p-4 border-t border-slate-200 bg-slate-50 space-y-3 shrink-0">
            {/* Optional Discount Toggle */}
            {cartLines.length > 0 && (
              <div>
                {!showDiscountBox && totalDiscount === 0 ? (
                  <button
                    type="button"
                    onClick={() => setShowDiscountBox(true)}
                    className="text-xs font-semibold text-slate-600 hover:text-slate-900"
                  >
                    + Add Discount (optional)
                  </button>
                ) : (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-700">Discount</span>
                    <div className="flex items-center gap-1.5">
                      <select
                        value={billDiscountType}
                        onChange={(e) =>
                          setBillDiscountType(e.target.value as 'flat' | 'percent')
                        }
                        aria-label="Discount type"
                        className="h-8 px-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-800"
                      >
                        <option value="flat">₹</option>
                        <option value="percent">%</option>
                      </select>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        value={billDiscountValue || ''}
                        placeholder="0"
                        onChange={(e) =>
                          setBillDiscountValue(Math.max(0, parseFloat(e.target.value) || 0))
                        }
                        aria-label="Discount amount"
                        className="w-20 h-8 px-2 text-right font-mono tabular-nums text-sm bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Simple Totals */}
            <div className="space-y-1">
              {totalDiscount > 0 && (
                <div className="flex justify-between text-xs font-semibold text-brand-primary">
                  <span>Discount</span>
                  <span className="font-mono tabular-nums">-{formatInr(totalDiscount)}</span>
                </div>
              )}
              {hasTax && (
                <div className="flex justify-between text-xs text-slate-600">
                  <span>GST</span>
                  <span className="font-mono tabular-nums">
                    {formatInr(cartTotals.cgst_total + cartTotals.sgst_total)}
                  </span>
                </div>
              )}
              <div className="flex justify-between items-baseline">
                <span className="text-sm font-bold text-slate-800">Total to Pay</span>
                <span className="text-2xl font-bold font-mono tabular-nums text-slate-900">
                  {formatInr(cartTotals.grand_total)}
                </span>
              </div>
            </div>

            {/* Payment Method Buttons */}
            <div
              role="group"
              aria-label="How is the customer paying?"
              className="grid grid-cols-4 gap-1.5"
            >
              {(
                [
                  { id: 'upi', label: 'UPI', icon: <QrCode className="w-4 h-4" aria-hidden="true" /> },
                  { id: 'cash', label: 'Cash', icon: <Banknote className="w-4 h-4" aria-hidden="true" /> },
                  { id: 'card', label: 'Card', icon: <CreditCard className="w-4 h-4" aria-hidden="true" /> },
                  { id: 'split', label: 'Split', icon: <Split className="w-4 h-4" aria-hidden="true" /> },
                ] as const
              ).map((opt) => {
                const active = selectedTender === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSelectedTender(opt.id)}
                    className={`flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-xl border text-xs font-bold transition-colors min-h-[50px] ${
                      active
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {opt.icon}
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Big Unmistakable Collect Button */}
            <button
              ref={collectButtonRef}
              type="button"
              disabled={cartLines.length === 0 || cartTotals.grand_total <= 0}
              onClick={() => setCheckoutOpen(true)}
              className="w-full py-3.5 px-4 rounded-xl bg-brand-primary disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed font-bold text-base transition-colors min-h-[54px] flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-1"
            >
              <span>Collect</span>
              <span className="font-mono tabular-nums">
                {formatInr(cartTotals.grand_total)}
              </span>
              <span className="opacity-90 text-sm">· {tenderLabel}</span>
              {cartLines.length > 0 && (
                <span className="font-mono text-[11px] opacity-80 ml-1">↵</span>
              )}
            </button>
          </div>
        </aside>
      </div>

      {/* Simple Quick Weight / Money Modal */}
      {weightPadTarget && (
        <QuickWeightPadModal
          product={weightPadTarget.product}
          initialQty={weightPadTarget.initialQty}
          initialUnit={weightPadTarget.initialUnit}
          initialPrepNote={weightPadTarget.initialPrepNote}
          isEditingExisting={weightPadTarget.editingExisting}
          onClose={() => {
            setWeightPadTarget(null);
            window.setTimeout(() => {
              if (cartLines.length > 0) collectButtonRef.current?.focus();
              else searchInputRef.current?.focus();
            }, 0);
          }}
          onConfirm={(qty, unit, prepNote) => {
            upsertWeightCartLine(
              weightPadTarget.product,
              qty,
              unit,
              prepNote,
              'replace'
            );
            setWeightPadTarget(null);
            window.setTimeout(() => collectButtonRef.current?.focus(), 0);
          }}
        />
      )}

      {/* Weighing Scale Pairing Modal */}
      {scaleModalOpen && (
        <ScaleConnectModal onClose={() => setScaleModalOpen(false)} />
      )}

      {/* Bluetooth / Thermal Receipt Printer Modal */}
      {printerModalOpen && (
        <PrinterConnectModal onClose={() => setPrinterModalOpen(false)} />
      )}

      {/* Simple Add / Edit Item Modal directly inside Billing */}
      {itemModalTarget && appMode === 'owner_portal' && (
        <SimpleItemModal
          product={itemModalTarget === 'new' ? null : itemModalTarget}
          defaultCategoryId={
            selectedCategoryId !== 'all' && selectedCategoryId !== 'popular'
              ? selectedCategoryId
              : undefined
          }
          onClose={() => setItemModalTarget(null)}
        />
      )}

      {/* Payment Modal */}
      {checkoutOpen && (
        <CheckoutModal
          grandTotal={cartTotals.grand_total}
          initialTenderMode={selectedTender}
          onClose={() => setCheckoutOpen(false)}
          onOrderCompleted={(createdOrder) => {
            setCheckoutOpen(false);
            if (outlet && printer.isConnected && printer.autoPrintEnabled) {
              void printer.printOrderReceipt(createdOrder, outlet).then((res) => {
                if (res.ok) {
                  showToast('success', res.message);
                } else {
                  showToast('error', res.message);
                }
              });
            }
            onOpenReceipt(createdOrder);
          }}
        />
      )}
    </div>
  );
};
