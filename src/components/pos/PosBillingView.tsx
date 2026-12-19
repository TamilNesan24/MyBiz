import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Banknote,
  Bookmark,
  CreditCard,
  ExternalLink,
  Flame,
  KeyRound,
  LayoutGrid,
  List,
  Minus,
  Package,
  Pause,
  Percent,
  Phone,
  Plus,
  QrCode,
  RotateCcw,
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
import {
  BillingMode,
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
import { getProductImageUrl, ProductThumbnail } from '../../data/productVisuals';
import { QuickWeightPadModal } from '../verticals/retailWeight/QuickWeightPadModal';
import { CheckoutModal, TenderSelection } from './CheckoutModal';

interface PosBillingViewProps {
  onOpenReceipt: (order: Order) => void;
}

type OrderChannelType = 'counter' | 'delivery' | 'dine_in';

interface HeldBillRecord {
  id: string;
  outlet_id: string;
  label: string;
  orderType: OrderChannelType;
  tableNumber: string;
  customer: Customer | null;
  lines: CartLineInput[];
  billDiscountType: 'flat' | 'percent';
  billDiscountValue: number;
  grandTotal: number;
  heldAt: string;
}

const CATEGORY_SWATCHES = [
  'bg-teal-600',
  'bg-rose-600',
  'bg-amber-600',
  'bg-indigo-600',
  'bg-emerald-600',
  'bg-sky-600',
];

export const PosBillingView: React.FC<PosBillingViewProps> = ({ onOpenReceipt }) => {
  const {
    appMode,
    snapshot,
    activeUser,
    setActiveView,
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
    updateCartLineUnit,
    updateCartLineDiscount,
    removeFromCart,
    clearCart,
    repeatOrder,
    lookupCustomerByPhone,
    upsertCustomer,
    showToast,
  } = usePos();

  const outlet = snapshot?.outlet;
  const categories = snapshot?.categories ?? [];
  const products = snapshot?.products ?? [];
  const orders = snapshot?.orders ?? [];
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [editingDiscountProductId, setEditingDiscountProductId] = useState<string | null>(null);
  const [billingMode, setBillingMode] = useState<BillingMode>(
    outlet?.ui_config.defaultBillingMode ?? 'pos_grid'
  );

  // Petpooja + Square register state
  const [orderType, setOrderType] = useState<OrderChannelType>(
    outlet?.profile === 'restaurant' ? 'dine_in' : 'counter'
  );
  const [tableNumber, setTableNumber] = useState<string>('');
  const [selectedTender, setSelectedTender] = useState<TenderSelection>('upi');
  const [heldBills, setHeldBills] = useState<HeldBillRecord[]>([]);
  const [heldDrawerOpen, setHeldDrawerOpen] = useState<boolean>(false);

  // Sync defaults when switching outlets
  useEffect(() => {
    if (outlet?.ui_config.defaultBillingMode) {
      setBillingMode(outlet.ui_config.defaultBillingMode);
    }
    setOrderType(outlet?.profile === 'restaurant' ? 'dine_in' : 'counter');
    setTableNumber('');
    setHeldDrawerOpen(false);
  }, [outlet?.outlet_id, outlet?.profile, outlet?.ui_config.defaultBillingMode]);

  // Fast keyboard '/' shortcut to focus POS search (Petpooja & Square counter speed)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inEditable =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT';
      if (e.key === '/' && !inEditable) {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'Escape' && document.activeElement === searchInputRef.current) {
        setSearchQuery('');
        searchInputRef.current?.blur();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Quick Weight/Price Pad state (only active when enable_weight_units is true)
  const [weightPadTarget, setWeightPadTarget] = useState<{
    product: Product;
    editingExisting: boolean;
    initialQty?: number;
    initialUnit?: UnitType;
    initialPrepNote?: string;
  } | null>(null);

  // Customer lookup state
  const [phoneInput, setPhoneInput] = useState('');
  const [customerSearching, setCustomerSearching] = useState(false);
  const [showNewCustomerForm, setShowNewCustomerForm] = useState(false);
  const [newCustomerName, setNewCustomerName] = useState('');

  // Checkout modal
  const [checkoutOpen, setCheckoutOpen] = useState(false);

  const sortedCategories = useMemo(() => {
    return [...categories].sort((a, b) => a.sort_order - b.sort_order);
  }, [categories]);

  const categoryIndexMap = useMemo(() => {
    const map = new Map<string, number>();
    sortedCategories.forEach((cat, idx) => {
      map.set(cat.category_id, idx);
    });
    return map;
  }, [sortedCategories]);

  // Top-selling product IDs computed from completed orders for Petpooja "Popular" rail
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
      .slice(0, 8)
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
        p.sku.toLowerCase().includes(q) ||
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

  const repeatCandidateOrder = useMemo(() => {
    const completed = orders.filter((o) => o.status === 'completed');
    if (selectedCustomer) {
      return (
        completed.find(
          (o) =>
            o.customer_id === selectedCustomer.customer_id ||
            (o.customer_phone && o.customer_phone === selectedCustomer.phone)
        ) ?? null
      );
    }
    return completed[0] ?? null;
  }, [orders, selectedCustomer]);

  const outletHeldBills = useMemo(() => {
    if (!outlet) return [];
    return heldBills.filter((b) => b.outlet_id === outlet.outlet_id);
  }, [heldBills, outlet]);

  const handleProductTileClick = (product: Product) => {
    if (outlet?.settings.enable_weight_units && isWeightUnit(product.unit)) {
      const existing = cartLines.find((c) => c.product.product_id === product.product_id);
      setWeightPadTarget({
        product,
        editingExisting: Boolean(existing),
        initialQty: existing?.qty,
        initialUnit: existing?.unit,
        initialPrepNote: existing?.prep_note ?? product.prep_note,
      });
      return;
    }
    addToCart(product);
  };

  const handleHoldCurrentBill = () => {
    if (!outlet || cartLines.length === 0) return;
    const label =
      selectedCustomer?.name ||
      (orderType === 'dine_in' && tableNumber.trim()
        ? `Table ${tableNumber.trim()}`
        : `Bill #${outletHeldBills.length + 1}`);
    const record: HeldBillRecord = {
      id: `hold_${Date.now()}`,
      outlet_id: outlet.outlet_id,
      label,
      orderType,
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
    showToast('info', `Held "${label}" (${formatInr(record.grandTotal)}) for next customer`);
  };

  const handleRecallHeldBill = (held: HeldBillRecord) => {
    clearCart();
    setOrderType(held.orderType);
    setTableNumber(held.tableNumber);
    setSelectedCustomer(held.customer);
    setBillDiscountType(held.billDiscountType);
    setBillDiscountValue(held.billDiscountValue);
    for (const line of held.lines) {
      upsertWeightCartLine(line.product, line.qty, line.unit, line.prep_note, 'replace');
      if (line.item_discount_value > 0) {
        updateCartLineDiscount(
          line.product.product_id,
          line.item_discount_type,
          line.item_discount_value
        );
      }
    }
    setHeldBills((prev) => prev.filter((b) => b.id !== held.id));
    setHeldDrawerOpen(false);
    showToast('success', `Resumed "${held.label}"`);
  };

  const handleDiscardHeldBill = (id: string) => {
    setHeldBills((prev) => prev.filter((b) => b.id !== id));
  };

  const handleCustomerLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = phoneInput.replace(/\D/g, '').trim();
    if (cleaned.length < 4) {
      showToast('error', 'Enter at least 4 digits to look up a customer phone number.');
      return;
    }
    setCustomerSearching(true);
    try {
      const found = await lookupCustomerByPhone(cleaned);
      if (found) {
        setSelectedCustomer(found);
        setShowNewCustomerForm(false);
        setPhoneInput('');
        showToast('success', `Attached customer: ${found.name}`);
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
      showToast('error', 'Enter customer name and a valid phone number.');
      return;
    }
    const created = await upsertCustomer(newCustomerName, cleaned);
    setSelectedCustomer(created);
    setShowNewCustomerForm(false);
    setNewCustomerName('');
    setPhoneInput('');
    showToast('success', `Saved & attached ${created.name}`);
  };

  const getStepForUnit = (unit: UnitType): number => {
    if (unit === 'kg') return 0.25;
    if (unit === 'g') return 100;
    return 1;
  };

  if (!outlet) {
    return null;
  }

  const weightUnitsEnabled = outlet.settings.enable_weight_units;
  const activeProductCount = products.filter((p) => p.is_active).length;

  const orderTypeLabel =
    orderType === 'counter'
      ? 'Counter'
      : orderType === 'delivery'
        ? 'Delivery'
        : tableNumber.trim()
          ? `Dine-In · ${tableNumber.trim()}`
          : 'Dine-In';

  const tenderLabel =
    selectedTender === 'upi'
      ? 'UPI'
      : selectedTender === 'cash'
        ? 'Cash'
        : selectedTender === 'card'
          ? 'Card'
          : 'Split';

  return (
    <div className="max-w-[1680px] mx-auto px-3 sm:px-5 py-3.5 space-y-3">
      {/* Role Context Bar: Owner Back-Office Shortcuts vs Locked Employee Register */}
      <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
          <span className="font-semibold text-slate-900">
            {appMode === 'owner_portal' ? 'Owner Register Mode' : 'Employee Counter Mode'}
          </span>
          <span aria-hidden="true" className="text-slate-300">
            ·
          </span>
          <span>
            {outlet.name}
          </span>
          <span aria-hidden="true" className="text-slate-300">
            ·
          </span>
          <span className="font-mono text-slate-500">
            {weightUnitsEnabled ? 'Scale / Weight Pad Enabled' : 'Table & Menu Counter'}
          </span>
          {appMode === 'pos_terminal' && activeUser && (
            <>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span>Cashier: {activeUser.name}</span>
            </>
          )}
        </div>

        {appMode === 'owner_portal' ? (
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <button
              type="button"
              onClick={() => setActiveView('items')}
              className="inline-flex items-center gap-1 font-medium text-slate-700 hover:text-slate-900 whitespace-nowrap"
            >
              <Package className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
              Edit Prices &amp; Menu
            </button>
            <button
              type="button"
              onClick={() => setActiveView('terminals')}
              className="inline-flex items-center gap-1 font-medium text-slate-700 hover:text-slate-900 whitespace-nowrap"
            >
              <KeyRound className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
              Shop Keys &amp; PINs
            </button>
            {snapshot?.terminal?.outlet_slug && (
              <a
                href={`/${snapshot.terminal.outlet_slug}/pos`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-brand-primary hover:opacity-80 whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                Open Employee POS
              </a>
            )}
          </div>
        ) : (
          <div className="text-xs text-slate-500">
            Press <kbd className="px-1.5 py-0.5 bg-slate-100 border border-slate-200 rounded font-mono text-[11px]">/</kbd> to search SKU or item
          </div>
        )}
      </div>

      {/* Top Register Action Strip (Petpooja Order Type + Fast Search + Held Bills) */}
      <div className="bg-white border border-slate-200 rounded-xl p-2.5 flex flex-wrap items-center justify-between gap-2.5">
        {/* Order Channel Switcher */}
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Order type"
            className="inline-flex bg-slate-100 p-1 rounded-lg border border-slate-200"
          >
            {(
              [
                { id: 'counter', label: 'Takeaway' },
                { id: 'delivery', label: 'Delivery' },
                { id: 'dine_in', label: 'Dine-In' },
              ] as const
            ).map((opt) => {
              const active = orderType === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setOrderType(opt.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap min-h-[34px] transition-colors ${
                    active
                      ? 'bg-slate-900 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {orderType === 'dine_in' && (
            <input
              type="text"
              value={tableNumber}
              onChange={(e) => setTableNumber(e.target.value)}
              placeholder="Table / Token #"
              aria-label="Table or token number"
              className="w-32 px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-brand-primary min-h-[36px]"
            />
          )}
        </div>

        {/* Search Input */}
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            ref={searchInputRef}
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search item, SKU, or cut note ( / )"
            aria-label="Search products by name, SKU, or cut note"
            className="w-full pl-9 pr-9 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-brand-primary min-h-[38px]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Display Switch + Held Bills Recall */}
        <div className="flex items-center gap-2 relative">
          <button
            type="button"
            onClick={() => setHeldDrawerOpen((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold min-h-[38px] whitespace-nowrap transition-colors ${
              outletHeldBills.length > 0
                ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Bookmark className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Held Bills</span>
            <span className="font-mono tabular-nums">({outletHeldBills.length})</span>
          </button>

          <div
            className="inline-flex bg-slate-100 p-1 rounded-lg border border-slate-200 shrink-0"
            role="group"
            aria-label="Catalog display mode"
          >
            <button
              type="button"
              onClick={() => setBillingMode('pos_grid')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium min-h-[30px] ${
                billingMode === 'pos_grid'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
              Tiles
            </button>
            <button
              type="button"
              onClick={() => setBillingMode('quick_invoice')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium min-h-[30px] ${
                billingMode === 'quick_invoice'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <List className="w-3.5 h-3.5" aria-hidden="true" />
              List
            </button>
          </div>

          {heldDrawerOpen && (
            <div className="absolute right-0 top-full mt-2 w-80 max-w-[calc(100vw-2rem)] bg-white border border-slate-200 rounded-xl shadow-xl z-40 overflow-hidden">
              <div className="px-3.5 py-2.5 border-b border-slate-100 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900">
                  Parked / Held Bills ({outletHeldBills.length})
                </span>
                <button
                  type="button"
                  onClick={() => setHeldDrawerOpen(false)}
                  aria-label="Close held bills list"
                  className="p-1 text-slate-400 hover:text-slate-700"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              {outletHeldBills.length === 0 ? (
                <div className="p-5 text-center text-xs text-slate-500">
                  No held bills right now. Use &ldquo;Hold&rdquo; on any active bill to serve the next customer.
                </div>
              ) : (
                <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                  {outletHeldBills.map((held) => (
                    <div key={held.id} className="p-3 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 truncate">
                            {held.label}
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono">
                            {held.lines.length} items · Held {held.heldAt}
                          </div>
                        </div>
                        <div className="text-xs font-bold font-mono tabular-nums text-slate-900">
                          {formatInr(held.grandTotal)}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleRecallHeldBill(held)}
                          className="flex-1 py-1.5 px-2.5 rounded-lg bg-brand-primary text-xs font-semibold min-h-[34px]"
                        >
                          Resume Bill
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDiscardHeldBill(held.id)}
                          aria-label={`Discard held bill ${held.label}`}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-600 hover:text-red-600 hover:bg-red-50 min-h-[34px]"
                        >
                          Discard
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Mobile / Tablet Horizontal Categories (lg:hidden) */}
      <div
        role="tablist"
        aria-label="Product categories"
        className="lg:hidden flex items-center gap-1.5 overflow-x-auto pb-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={effectiveCategoryId === 'all'}
          onClick={() => setSelectedCategoryId('all')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 min-h-[38px] ${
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
          className={`inline-flex items-center gap-1 px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 min-h-[38px] ${
            effectiveCategoryId === 'popular'
              ? 'bg-slate-900 text-white'
              : 'bg-white border border-slate-200 text-slate-700'
          }`}
        >
          <Flame className="w-3.5 h-3.5" aria-hidden="true" />
          Popular
        </button>
        {sortedCategories.map((cat) => {
          const isSelected = effectiveCategoryId === cat.category_id;
          return (
            <button
              key={cat.category_id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => setSelectedCategoryId(cat.category_id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 min-h-[38px] ${
                isSelected
                  ? 'bg-slate-900 text-white'
                  : 'bg-white border border-slate-200 text-slate-700'
              }`}
            >
              {cat.name}
            </button>
          );
        })}
      </div>

      {/* 3-Column Petpooja + Square POS Register Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Column 1: Vertical Category Rail (Petpooja Signature) */}
        <aside
          aria-label="Menu categories"
          className="hidden lg:flex lg:col-span-2 bg-white border border-slate-200 rounded-xl overflow-hidden flex-col lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)]"
        >
          <div className="px-3.5 py-3 border-b border-slate-200 text-xs font-bold text-slate-800">
            Categories
          </div>
          <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
            <button
              type="button"
              onClick={() => setSelectedCategoryId('all')}
              className={`w-full px-3.5 py-3 text-left flex items-center justify-between gap-2 text-xs font-semibold transition-colors min-h-[44px] ${
                effectiveCategoryId === 'all'
                  ? 'bg-brand-primary'
                  : 'text-slate-700 hover:bg-slate-50'
              }`}
            >
              <span className="truncate">All Items</span>
              <span
                className={`font-mono tabular-nums text-[11px] ${
                  effectiveCategoryId === 'all' ? 'opacity-90' : 'text-slate-400'
                }`}
              >
                {activeProductCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSelectedCategoryId('popular')}
              className={`w-full px-3.5 py-3 text-left flex items-center justify-between gap-2 text-xs font-semibold transition-colors min-h-[44px] ${
                effectiveCategoryId === 'popular'
                  ? 'bg-brand-primary'
                  : 'text-slate-700 hover:bg-slate-50'
              }`}
            >
              <span className="inline-flex items-center gap-1.5 truncate">
                <Flame
                  className={`w-3.5 h-3.5 shrink-0 ${
                    effectiveCategoryId === 'popular' ? 'opacity-90' : 'text-amber-500'
                  }`}
                  aria-hidden="true"
                />
                <span className="truncate">Top Sellers</span>
              </span>
              <span
                className={`font-mono tabular-nums text-[11px] ${
                  effectiveCategoryId === 'popular' ? 'opacity-90' : 'text-slate-400'
                }`}
              >
                {popularProductIds.size}
              </span>
            </button>

            {sortedCategories.map((cat, idx) => {
              const isSelected = effectiveCategoryId === cat.category_id;
              const swatch = CATEGORY_SWATCHES[idx % CATEGORY_SWATCHES.length];
              const count = categoryCounts.get(cat.category_id) ?? 0;
              return (
                <button
                  key={cat.category_id}
                  type="button"
                  onClick={() => setSelectedCategoryId(cat.category_id)}
                  className={`w-full px-3.5 py-3 text-left flex items-center justify-between gap-2 text-xs font-semibold transition-colors min-h-[46px] ${
                    isSelected
                      ? 'bg-brand-primary'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span
                      className={`w-2 h-2 rounded-sm shrink-0 ${
                        isSelected ? 'bg-white' : swatch
                      }`}
                      aria-hidden="true"
                    />
                    <span className="truncate">{cat.name}</span>
                  </span>
                  <span
                    className={`font-mono tabular-nums text-[11px] shrink-0 ${
                      isSelected ? 'opacity-90' : 'text-slate-400'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Column 2: Center Touch Item Selection Matrix (Square + Petpooja) */}
        <section
          aria-label="Product catalog"
          className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-3.5 space-y-3"
        >
          <div className="flex items-center justify-between gap-2 text-xs text-slate-500 pb-1 border-b border-slate-100">
            <span className="font-semibold text-slate-800">
              {effectiveCategoryId === 'all'
                ? 'All Menu & Store Items'
                : effectiveCategoryId === 'popular'
                  ? 'Top Sellers'
                  : sortedCategories.find((c) => c.category_id === effectiveCategoryId)?.name ??
                    'Items'}
            </span>
            <span className="font-mono tabular-nums">
              {filteredProducts.length} {filteredProducts.length === 1 ? 'item' : 'items'}
            </span>
          </div>

          {filteredProducts.length === 0 ? (
            <div className="py-16 text-center space-y-2 border border-dashed border-slate-200 rounded-lg bg-slate-50/50">
              <p className="text-sm font-medium text-slate-700">
                No matching products in {outlet.name}
              </p>
              <p className="text-xs text-slate-500">
                Try another search term or switch back to all categories.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategoryId('all');
                }}
                className="mt-2 inline-flex items-center px-4 py-2 text-xs font-medium bg-white border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50 min-h-[40px]"
              >
                Reset Filters
              </button>
            </div>
          ) : billingMode === 'pos_grid' ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {filteredProducts.map((product: Product) => {
                const inCart = cartLineMap.get(product.product_id);
                const isLowStock = product.stock_qty <= product.low_stock_threshold;
                const isOutOfStock = product.stock_qty <= 0;
                const opensWeightPad = weightUnitsEnabled && isWeightUnit(product.unit);
                const catIdx = categoryIndexMap.get(product.category_id) ?? 0;
                const swatch = CATEGORY_SWATCHES[catIdx % CATEGORY_SWATCHES.length];
                const showInlineTileStepper = Boolean(inCart) && !opensWeightPad && !isOutOfStock;
                const hasPhoto = Boolean(getProductImageUrl(product));

                return (
                  <div
                    key={product.product_id}
                    className={`rounded-xl border flex flex-col justify-between transition-colors min-h-[128px] overflow-hidden ${
                      isOutOfStock
                        ? 'bg-slate-50 border-slate-200 opacity-60'
                        : inCart
                          ? 'bg-brand-soft border-brand-primary'
                          : 'bg-white border-slate-200 hover:border-slate-400'
                    }`}
                  >
                    {/* Clickable Main Tile Body (Real Photo Banner or Crisp Typographic Tile) */}
                    <button
                      type="button"
                      disabled={isOutOfStock}
                      onClick={() => handleProductTileClick(product)}
                      className="flex-1 w-full text-left flex flex-col justify-between focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-slate-400 disabled:cursor-not-allowed"
                    >
                      {hasPhoto && (
                        <div className="relative w-full">
                          <ProductThumbnail
                            product={product}
                            fallbackMode="none"
                            className="w-full h-24 border-b border-slate-100"
                          />
                          {inCart && (
                            <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded bg-slate-900/90 text-white text-[10px] font-mono font-bold tabular-nums shadow-sm">
                              {formatQty(inCart.qty, inCart.unit)}
                            </span>
                          )}
                        </div>
                      )}

                      <div className="w-full p-2.5 pb-2 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`h-1 w-6 rounded-full ${
                              inCart ? 'bg-brand-primary' : swatch
                            }`}
                            aria-hidden="true"
                          />
                          <div className="flex items-center gap-1.5 min-w-0">
                            {!hasPhoto && inCart && (
                              <span className="px-1.5 py-0.5 rounded bg-slate-900 text-white text-[10px] font-mono font-bold tabular-nums shrink-0">
                                {formatQty(inCart.qty, inCart.unit)}
                              </span>
                            )}
                            <span className="text-[10px] font-mono text-slate-400 inline-flex items-center gap-1 truncate">
                              {opensWeightPad && (
                                <Scale
                                  className="w-3 h-3 text-brand-primary shrink-0"
                                  aria-hidden="true"
                                />
                              )}
                              {product.sku}
                            </span>
                          </div>
                        </div>

                        <h3 className="text-xs sm:text-sm font-semibold text-slate-900 leading-snug line-clamp-2">
                          {product.name}
                        </h3>

                        {product.prep_note && (
                          <p className="text-[11px] text-slate-500 truncate">
                            {product.prep_note}
                          </p>
                        )}
                      </div>
                    </button>

                    {/* Tile Footer: Rate + Inline Quick Stepper / Stock */}
                    <div className="px-3 py-2 border-t border-slate-100 flex items-center justify-between gap-2 bg-white/60">
                      <div className="min-w-0">
                        <div className="text-sm font-bold font-mono tabular-nums text-slate-900">
                          {formatInr(product.price_inr)}
                          <span className="text-[11px] font-normal text-slate-500">
                            /{product.unit}
                          </span>
                        </div>
                      </div>

                      {showInlineTileStepper && inCart ? (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              updateCartLineQty(product.product_id, inCart.qty - 1)
                            }
                            aria-label={`Remove 1 ${product.name}`}
                            className="w-7 h-7 rounded-md border border-slate-300 bg-white hover:bg-slate-100 flex items-center justify-center text-slate-700"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="min-w-[22px] text-center text-xs font-bold font-mono tabular-nums text-brand-primary">
                            {inCart.qty}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              updateCartLineQty(product.product_id, inCart.qty + 1)
                            }
                            aria-label={`Add 1 ${product.name}`}
                            className="w-7 h-7 rounded-md bg-brand-primary flex items-center justify-center"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      ) : inCart ? (
                        <button
                          type="button"
                          onClick={() => handleProductTileClick(product)}
                          className="text-[11px] font-mono font-bold text-brand-primary tabular-nums hover:underline shrink-0"
                        >
                          {formatQty(inCart.qty, inCart.unit)}
                        </button>
                      ) : (
                        <div
                          className={`text-[11px] font-medium tabular-nums shrink-0 ${
                            isOutOfStock
                              ? 'text-red-600'
                              : isLowStock
                                ? 'text-amber-700'
                                : 'text-slate-500'
                          }`}
                        >
                          {isOutOfStock
                            ? 'Out'
                            : formatQty(product.stock_qty, product.unit)}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-500">
                    <th className="py-2.5 px-3">Item / SKU</th>
                    <th className="py-2.5 px-3 text-right">Rate</th>
                    <th className="py-2.5 px-3 text-right">Stock</th>
                    <th className="py-2.5 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredProducts.map((product) => {
                    const inCart = cartLineMap.get(product.product_id);
                    const isOutOfStock = product.stock_qty <= 0;
                    const opensWeightPad = weightUnitsEnabled && isWeightUnit(product.unit);

                    return (
                      <tr
                        key={product.product_id}
                        className={inCart ? 'bg-brand-soft' : 'hover:bg-slate-50/70'}
                      >
                        <td className="py-2 px-3">
                          <div className="flex items-center gap-2.5">
                            <ProductThumbnail
                              product={product}
                              fallbackMode="typographic_box"
                              className="w-11 h-11 rounded-lg border border-slate-200 shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                                {opensWeightPad && (
                                  <Scale
                                    className="w-3.5 h-3.5 text-brand-primary shrink-0"
                                    aria-hidden="true"
                                  />
                                )}
                                <span className="truncate">{product.name}</span>
                              </div>
                              <div className="text-xs text-slate-500 font-mono truncate">
                                {product.sku} · GST {product.gst_rate}%
                                {product.prep_note ? ` · ${product.prep_note}` : ''}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                          {formatInr(product.price_inr)}/{product.unit}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap">
                          {isOutOfStock
                            ? 'Out'
                            : formatQty(product.stock_qty, product.unit)}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <button
                            type="button"
                            disabled={isOutOfStock}
                            onClick={() => handleProductTileClick(product)}
                            className="px-3 py-1.5 rounded-lg bg-brand-primary disabled:bg-slate-300 text-xs font-semibold min-h-[36px] whitespace-nowrap"
                          >
                            {inCart
                              ? `${formatQty(inCart.qty, inCart.unit)}`
                              : opensWeightPad
                                ? 'Weigh / Add'
                                : '+ Add'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Column 3: Right Live Ticket & Payment Console (Petpooja + Square Register) */}
        <aside
          aria-label="Active billing ticket"
          className="lg:col-span-4 bg-white border border-slate-200 rounded-xl flex flex-col lg:sticky lg:top-20 lg:max-h-[calc(100vh-5.75rem)]"
        >
          {/* Ticket Header */}
          <div className="px-4 py-3 border-b border-slate-200 space-y-2.5 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <ShoppingBag className="w-4 h-4 text-brand-primary shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h2 className="text-sm font-bold text-slate-900">Current Bill</h2>
                    <span className="text-xs text-slate-500 font-mono tabular-nums">
                      · {cartLines.length} {cartLines.length === 1 ? 'item' : 'items'}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {orderTypeLabel} · {outlet.code}
                  </div>
                </div>
              </div>

              {cartLines.length > 0 && (
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleHoldCurrentBill}
                    title="Park this bill to serve another customer"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 min-h-[34px]"
                  >
                    <Pause className="w-3 h-3" aria-hidden="true" />
                    Hold
                  </button>
                  <button
                    type="button"
                    onClick={clearCart}
                    className="px-2.5 py-1.5 rounded-md text-xs font-semibold text-red-600 hover:text-red-700 hover:bg-red-50 min-h-[34px]"
                  >
                    Clear
                  </button>
                </div>
              )}
            </div>

            {/* Customer Phone Lookup & Repeat Last Order */}
            {selectedCustomer ? (
              <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <UserCheck className="w-4 h-4 text-brand-primary shrink-0" aria-hidden="true" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 truncate">
                        {selectedCustomer.name}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500">
                        {selectedCustomer.phone} · {selectedCustomer.loyalty_points} pts
                        {selectedCustomer.khata_balance > 0
                          ? ` · Khata ${formatInr(selectedCustomer.khata_balance)}`
                          : ''}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedCustomer(null)}
                    aria-label="Detach customer"
                    className="p-1.5 text-slate-400 hover:text-slate-700 rounded min-h-[32px] min-w-[32px] flex items-center justify-center"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {repeatCandidateOrder && (
                  <button
                    type="button"
                    onClick={() => repeatOrder(repeatCandidateOrder)}
                    className="w-full flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-white hover:bg-brand-soft border border-brand-soft text-xs font-semibold text-brand-primary transition-colors min-h-[36px]"
                  >
                    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                      <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      Repeat Last Order
                    </span>
                    <span className="font-mono tabular-nums text-[11px] text-slate-600 truncate">
                      {repeatCandidateOrder.items.length} items ·{' '}
                      {formatInr(repeatCandidateOrder.grand_total)}
                    </span>
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                <form onSubmit={handleCustomerLookup} className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Phone
                      className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      type="tel"
                      value={phoneInput}
                      onChange={(e) => {
                        setPhoneInput(e.target.value);
                        if (showNewCustomerForm) setShowNewCustomerForm(false);
                      }}
                      placeholder="Attach customer phone (optional)"
                      aria-label="Customer phone lookup"
                      className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-brand-primary min-h-[38px]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={customerSearching || !phoneInput.trim()}
                    className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 disabled:opacity-50 min-h-[38px]"
                  >
                    {customerSearching ? 'Finding...' : 'Lookup'}
                  </button>
                </form>

                {showNewCustomerForm && (
                  <form
                    onSubmit={handleCreateCustomer}
                    className="p-2 bg-slate-50 border border-slate-200 rounded-lg flex items-center gap-2"
                  >
                    <input
                      type="text"
                      value={newCustomerName}
                      onChange={(e) => setNewCustomerName(e.target.value)}
                      placeholder="New customer name"
                      aria-label="New customer name"
                      className="flex-1 px-2.5 py-1.5 bg-white border border-slate-200 rounded text-xs min-h-[34px]"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1 px-3 py-1.5 bg-brand-primary text-xs font-medium rounded min-h-[34px] whitespace-nowrap shrink-0"
                    >
                      <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                      Save
                    </button>
                  </form>
                )}

                {repeatCandidateOrder && cartLines.length === 0 && !showNewCustomerForm && (
                  <button
                    type="button"
                    onClick={() => repeatOrder(repeatCandidateOrder)}
                    className="w-full flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-slate-50 hover:bg-brand-soft border border-slate-200 hover:border-brand-soft text-xs font-semibold text-slate-800 hover:text-brand-primary transition-colors min-h-[38px]"
                  >
                    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                      <RotateCcw className="w-3.5 h-3.5 text-brand-primary shrink-0" aria-hidden="true" />
                      Repeat Last Order
                    </span>
                    <span className="font-mono tabular-nums text-[11px] text-slate-500 truncate">
                      {repeatCandidateOrder.customer_name || repeatCandidateOrder.order_number} ·{' '}
                      {formatInr(repeatCandidateOrder.grand_total)}
                    </span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Ticket Line Items */}
          <div className="divide-y divide-slate-100 flex-1 min-h-[180px] overflow-y-auto">
            {cartTotals.lines.length === 0 ? (
              <div className="py-12 px-4 text-center space-y-1.5">
                <p className="text-sm font-medium text-slate-600">No items in bill</p>
                <p className="text-xs text-slate-400">
                  {weightUnitsEnabled
                    ? 'Tap any product tile on the left to enter weight or add to bill.'
                    : `Tap any dish or item tile on the left to build this ${orderTypeLabel.toLowerCase()} bill.`}
                </p>
              </div>
            ) : (
              cartTotals.lines.map((line) => {
                const rawLine = cartLines.find(
                  (c) => c.product.product_id === line.product.product_id
                )!;
                const isWeightCapable =
                  weightUnitsEnabled && isWeightUnit(line.product.unit);
                const step = getStepForUnit(line.unit);
                const isEditingDisc = editingDiscountProductId === line.product.product_id;

                return (
                  <div key={line.product.product_id} className="p-3 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-semibold text-slate-900 leading-snug">
                          {line.product.name}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                          {formatInr(line.product.price_inr)}/{line.product.unit} ×{' '}
                          <span className="font-semibold text-slate-700">
                            {formatQty(line.qty, line.unit)}
                          </span>
                          {line.product.gst_rate > 0
                            ? ` · ${line.product.gst_rate}% GST`
                            : ' · 0% GST'}
                        </div>
                        {line.prep_note && (
                          <div className="text-[11px] text-slate-600 mt-0.5">
                            Note: {line.prep_note}
                          </div>
                        )}
                      </div>

                      <div className="text-right shrink-0">
                        <div className="text-sm font-bold font-mono tabular-nums text-slate-900">
                          {formatInr(line.line_total)}
                        </div>
                        {line.item_discount_amount > 0 && (
                          <div className="text-[11px] font-mono tabular-nums text-brand-primary">
                            -{formatInr(line.item_discount_amount)}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Quantity / Weight Steppers & Item Controls */}
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            updateCartLineQty(line.product.product_id, line.qty - step)
                          }
                          aria-label={`Decrease ${line.product.name} quantity`}
                          className="w-8 h-8 flex items-center justify-center rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <input
                          type="number"
                          min="0.001"
                          step={line.unit === 'kg' ? '0.05' : line.unit === 'g' ? '50' : '1'}
                          value={line.qty}
                          onChange={(e) => {
                            const val = parseFloat(e.target.value);
                            if (!Number.isNaN(val)) {
                              updateCartLineQty(line.product.product_id, val);
                            }
                          }}
                          aria-label={`${line.product.name} quantity`}
                          className="w-14 h-8 text-center font-mono tabular-nums text-xs font-semibold border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-brand-primary"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            updateCartLineQty(line.product.product_id, line.qty + step)
                          }
                          aria-label={`Increase ${line.product.name} quantity`}
                          className="w-8 h-8 flex items-center justify-center rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700"
                        >
                          <Plus className="w-3 h-3" />
                        </button>

                        {isWeightCapable ? (
                          <select
                            value={line.unit}
                            onChange={(e) =>
                              updateCartLineUnit(
                                line.product.product_id,
                                e.target.value as UnitType
                              )
                            }
                            aria-label={`Unit for ${line.product.name}`}
                            className="h-8 px-1.5 text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg text-slate-700"
                          >
                            <option value="kg">kg</option>
                            <option value="g">g</option>
                          </select>
                        ) : (
                          <span className="px-1 text-[11px] text-slate-500">{line.unit}</span>
                        )}
                      </div>

                      <div className="flex items-center gap-1">
                        {isWeightCapable && (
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
                            aria-label={`Open weight pad for ${line.product.name}`}
                            className="h-8 px-2 inline-flex items-center gap-1 text-[11px] font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
                          >
                            <Scale className="w-3 h-3" aria-hidden="true" />
                            Pad
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() =>
                            setEditingDiscountProductId(
                              isEditingDisc ? null : line.product.product_id
                            )
                          }
                          className={`h-8 px-2 inline-flex items-center gap-1 text-[11px] font-medium rounded-lg border transition-colors ${
                            line.item_discount_amount > 0 || isEditingDisc
                              ? 'border-brand-primary bg-brand-soft text-brand-primary'
                              : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          <Percent className="w-3 h-3" aria-hidden="true" />
                          Disc
                        </button>

                        <button
                          type="button"
                          onClick={() => removeFromCart(line.product.product_id)}
                          aria-label={`Remove ${line.product.name}`}
                          className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {isEditingDisc && (
                      <div className="flex items-center gap-2 pt-1 bg-slate-50 p-2 rounded-lg border border-slate-200">
                        <span className="text-xs text-slate-600 shrink-0">Item Disc:</span>
                        <select
                          value={rawLine.item_discount_type}
                          onChange={(e) =>
                            updateCartLineDiscount(
                              line.product.product_id,
                              e.target.value as 'flat' | 'percent',
                              rawLine.item_discount_value
                            )
                          }
                          aria-label="Item discount type"
                          className="h-8 px-2 text-xs bg-white border border-slate-200 rounded"
                        >
                          <option value="flat">₹ Flat</option>
                          <option value="percent">% Off</option>
                        </select>
                        <input
                          type="number"
                          min="0"
                          step="1"
                          value={rawLine.item_discount_value}
                          onChange={(e) =>
                            updateCartLineDiscount(
                              line.product.product_id,
                              rawLine.item_discount_type,
                              parseFloat(e.target.value) || 0
                            )
                          }
                          aria-label="Item discount value"
                          className="w-20 h-8 px-2 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded"
                        />
                        <button
                          type="button"
                          onClick={() => setEditingDiscountProductId(null)}
                          className="ml-auto text-xs font-medium text-brand-primary px-2 py-1"
                        >
                          Done
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Bottom Payment & Charge Console (Petpooja Tender Strip + Square Charge Button) */}
          <div className="p-3.5 border-t border-slate-200 bg-slate-50/90 rounded-b-xl space-y-2.5 shrink-0">
            {/* Bill-level Discount */}
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-600">Bill Discount</span>
              <div className="flex items-center gap-1.5">
                <select
                  value={billDiscountType}
                  onChange={(e) =>
                    setBillDiscountType(e.target.value as 'flat' | 'percent')
                  }
                  disabled={cartLines.length === 0}
                  aria-label="Bill discount type"
                  className="h-7 px-2 text-xs bg-white border border-slate-200 rounded-md text-slate-700"
                >
                  <option value="flat">₹ Flat</option>
                  <option value="percent">% Off</option>
                </select>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={billDiscountValue || ''}
                  placeholder="0"
                  disabled={cartLines.length === 0}
                  onChange={(e) =>
                    setBillDiscountValue(Math.max(0, parseFloat(e.target.value) || 0))
                  }
                  aria-label="Bill discount value"
                  className="w-18 h-7 px-2 text-right font-mono tabular-nums text-xs bg-white border border-slate-200 rounded-md"
                />
              </div>
            </div>

            {/* Totals Breakdown */}
            <div className="space-y-1 text-xs pt-2 border-t border-slate-200/80">
              <div className="flex justify-between text-slate-600">
                <span>
                  Subtotal ({outlet.settings.tax_inclusive ? 'Incl.' : 'Excl.'} GST)
                </span>
                <span className="font-mono tabular-nums">
                  {formatInr(cartTotals.gross_subtotal)}
                </span>
              </div>
              {cartTotals.item_discount_total + cartTotals.bill_discount_amount > 0 && (
                <div className="flex justify-between text-brand-primary">
                  <span>Discounts</span>
                  <span className="font-mono tabular-nums">
                    -{formatInr(cartTotals.item_discount_total + cartTotals.bill_discount_amount)}
                  </span>
                </div>
              )}
              {(cartTotals.cgst_total > 0 || cartTotals.sgst_total > 0) && (
                <div className="flex justify-between text-slate-600">
                  <span>CGST + SGST</span>
                  <span className="font-mono tabular-nums">
                    {formatInr(cartTotals.cgst_total + cartTotals.sgst_total)}
                  </span>
                </div>
              )}
              <div className="flex justify-between items-baseline pt-1.5 border-t border-slate-200 text-sm font-bold text-slate-900">
                <span>Grand Total</span>
                <span className="text-xl font-mono tabular-nums text-brand-primary">
                  {formatInr(cartTotals.grand_total)}
                </span>
              </div>
            </div>

            {/* Petpooja-style Quick Tender Mode Selector */}
            <div
              role="group"
              aria-label="Payment method"
              className="grid grid-cols-4 gap-1.5"
            >
              {(
                [
                  { id: 'upi', label: 'UPI', icon: <QrCode className="w-3.5 h-3.5" aria-hidden="true" /> },
                  { id: 'cash', label: 'Cash', icon: <Banknote className="w-3.5 h-3.5" aria-hidden="true" /> },
                  { id: 'card', label: 'Card', icon: <CreditCard className="w-3.5 h-3.5" aria-hidden="true" /> },
                  { id: 'split', label: 'Split', icon: <Split className="w-3.5 h-3.5" aria-hidden="true" /> },
                ] as const
              ).map((opt) => {
                const active = selectedTender === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSelectedTender(opt.id)}
                    className={`flex items-center justify-center gap-1 py-2 px-1.5 rounded-lg border text-xs font-semibold transition-colors min-h-[36px] ${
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

            {/* Square-Style Charge Button */}
            <button
              type="button"
              disabled={cartLines.length === 0 || cartTotals.grand_total <= 0}
              onClick={() => setCheckoutOpen(true)}
              className="w-full py-3.5 px-4 rounded-xl bg-brand-primary disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed font-bold text-sm transition-colors min-h-[50px] flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
            >
              <span>Charge</span>
              <span className="font-mono tabular-nums">
                {formatInr(cartTotals.grand_total)}
              </span>
              <span className="opacity-90">· {tenderLabel}</span>
            </button>
          </div>
        </aside>
      </div>

      {/* Vertical-gated Quick Weight/Price Pad Modal */}
      {weightPadTarget && weightUnitsEnabled && (
        <QuickWeightPadModal
          product={weightPadTarget.product}
          initialQty={weightPadTarget.initialQty}
          initialUnit={weightPadTarget.initialUnit}
          initialPrepNote={weightPadTarget.initialPrepNote}
          isEditingExisting={weightPadTarget.editingExisting}
          onClose={() => setWeightPadTarget(null)}
          onConfirm={(qty, unit, prepNote) => {
            upsertWeightCartLine(
              weightPadTarget.product,
              qty,
              unit,
              prepNote,
              'replace'
            );
            setWeightPadTarget(null);
          }}
        />
      )}

      {checkoutOpen && (
        <CheckoutModal
          grandTotal={cartTotals.grand_total}
          initialTenderMode={selectedTender}
          onClose={() => setCheckoutOpen(false)}
          onOrderCompleted={(createdOrder) => {
            setCheckoutOpen(false);
            onOpenReceipt(createdOrder);
          }}
        />
      )}
    </div>
  );
};
