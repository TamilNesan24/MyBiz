import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Banknote,
  Bookmark,
  Check,
  CreditCard,
  Flame,
  Lock,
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
  PaymentMode,
  Product,
  UnitType,
} from '../../types/pos';
import {
  calculateCartTotals,
  formatInr,
  formatQty,
  isWeightUnit,
  roundPaise,
} from '../../utils/currency';
import { ProductThumbnail } from '../../data/productVisuals';
import { SimpleItemModal } from '../items/SimpleItemModal';
import { QuickWeightPadModal } from '../verticals/retailWeight/QuickWeightPadModal';
import { PrinterConnectModal } from './PrinterConnectModal';
import { ScaleConnectModal } from './ScaleConnectModal';

interface PosBillingViewProps {
  onOpenReceipt: (order: Order) => void;
  focusSearchTick?: number;
}

type BillingStep = 'select' | 'billing';
type TenderSelection = 'upi' | 'cash' | 'card' | 'split';

const TENDER_ORDER: TenderSelection[] = ['upi', 'cash', 'card', 'split'];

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
    isMutating,
    setSelectedCustomer,
    setBillDiscountType,
    setBillDiscountValue,
    upsertWeightCartLine,
    updateCartLineQty,
    removeFromCart,
    clearCart,
    completeOrder,
    markOrderDelivered,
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
  const proceedButtonRef = useRef<HTMLButtonElement>(null);
  const cashInputRef = useRef<HTMLInputElement>(null);
  const splitCashInputRef = useRef<HTMLInputElement>(null);
  const finishButtonRef = useRef<HTMLButtonElement>(null);

  // Separate two-step navigation: 1. Select Items -> 2. Proceed to Billing & Pay
  const [step, setStep] = useState<BillingStep>('select');

  // Item Selection State
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [heldBills, setHeldBills] = useState<HeldBillRecord[]>([]);
  const [heldDrawerOpen, setHeldDrawerOpen] = useState(false);
  const [scaleModalOpen, setScaleModalOpen] = useState(false);
  const [printerModalOpen, setPrinterModalOpen] = useState(false);
  const [quickEditMode, setQuickEditMode] = useState(false);
  const [itemModalTarget, setItemModalTarget] = useState<Product | 'new' | null>(null);

  // Weigh & Add Modal State
  const [weightPadTarget, setWeightPadTarget] = useState<{
    product: Product;
    editingExisting: boolean;
    initialQty?: number;
    initialUnit?: UnitType;
    initialPrepNote?: string;
  } | null>(null);

  // Step 2: Optional Customer / Discount / Table
  const [showCustomerBox, setShowCustomerBox] = useState(false);
  const [showDiscountBox, setShowDiscountBox] = useState(false);
  const [tableNumber, setTableNumber] = useState('');
  const [phoneInput, setPhoneInput] = useState('');
  const [customerSearching, setCustomerSearching] = useState(false);
  const [showNewCustomerForm, setShowNewCustomerForm] = useState(false);
  const [newCustomerName, setNewCustomerName] = useState('');

  // Step 2: Direct Payment Controls
  const [tenderMode, setTenderMode] = useState<TenderSelection>('upi');
  const [cashTendered, setCashTendered] = useState<string>('');
  const [splitCash, setSplitCash] = useState<string>('');
  const [splitUpi, setSplitUpi] = useState<string>('');
  const [upiReference, setUpiReference] = useState<string>('');
  const [cardReference, setCardReference] = useState<string>('');

  useEffect(() => {
    setStep('select');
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
      .slice(0, 8)
      .map(([pid]) => pid);
    if (ranked.length > 0) return new Set(ranked);
    return new Set(
      products
        .filter((p) => p.is_active)
        .slice(0, 8)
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

  // Keep payment defaults synced with grand total whenever entering billing step
  useEffect(() => {
    if (step === 'billing') {
      setCashTendered(String(cartTotals.grand_total));
      const half = Math.floor(cartTotals.grand_total / 2);
      setSplitCash(String(half));
      setSplitUpi(String(roundPaise(cartTotals.grand_total - half)));
    }
  }, [cartTotals.grand_total, step]);

  // Auto-focus appropriate payment control inside Step 2 (Billing & Pay)
  useEffect(() => {
    if (step !== 'billing' || weightPadTarget || scaleModalOpen || printerModalOpen) {
      return;
    }
    const id = window.setTimeout(() => {
      if (tenderMode === 'cash') {
        cashInputRef.current?.focus();
        cashInputRef.current?.select();
      } else if (tenderMode === 'split') {
        splitCashInputRef.current?.focus();
        splitCashInputRef.current?.select();
      } else {
        finishButtonRef.current?.focus();
      }
    }, 0);
    return () => window.clearTimeout(id);
  }, [printerModalOpen, scaleModalOpen, step, tenderMode, weightPadTarget]);

  // Focus Search after closing a receipt
  useEffect(() => {
    if (focusSearchTick > 0) {
      setStep('select');
      window.setTimeout(() => searchInputRef.current?.focus(), 0);
    }
  }, [focusSearchTick]);

  // Automatically return to Step 1 if cart is emptied while in Step 2
  useEffect(() => {
    if (step === 'billing' && cartLines.length === 0) {
      setStep('select');
    }
  }, [cartLines.length, step]);

  const weightUnitsEnabled = Boolean(outlet?.settings.enable_weight_units);
  const isRestaurant = outlet?.profile === 'restaurant';
  const activeProductCount = products.filter((p) => p.is_active).length;

  const parsedCash = parseFloat(cashTendered) || 0;
  const cashChangeDue = useMemo(() => {
    if (tenderMode !== 'cash') return 0;
    return Math.max(0, roundPaise(parsedCash - cartTotals.grand_total));
  }, [cartTotals.grand_total, parsedCash, tenderMode]);

  const splitCashNum = Math.max(0, parseFloat(splitCash) || 0);
  const splitUpiNum = Math.max(0, parseFloat(splitUpi) || 0);
  const splitTotal = roundPaise(splitCashNum + splitUpiNum);
  const splitRemaining = roundPaise(cartTotals.grand_total - splitTotal);

  const canCompletePayment = useMemo(() => {
    if (isMutating || cartLines.length === 0 || cartTotals.grand_total <= 0) return false;
    if (tenderMode === 'cash') return parsedCash >= cartTotals.grand_total;
    if (tenderMode === 'split') {
      return Math.abs(splitRemaining) < 0.01 && splitCashNum > 0 && splitUpiNum > 0;
    }
    return true;
  }, [
    cartLines.length,
    cartTotals.grand_total,
    isMutating,
    parsedCash,
    splitCashNum,
    splitRemaining,
    splitUpiNum,
    tenderMode,
  ]);

  const quickCashNotes = useMemo(() => {
    const exact = cartTotals.grand_total;
    const candidates = [50, 100, 200, 500, 1000, 2000].filter((n) => n > exact);
    return [exact, ...candidates.slice(0, 4)];
  }, [cartTotals.grand_total]);

  const handleGoToBilling = () => {
    if (cartLines.length === 0 || cartTotals.grand_total <= 0) {
      showToast('info', 'Select at least one item first.');
      return;
    }
    setStep('billing');
  };

  // Global keyboard shortcuts for both steps
  useEffect(() => {
    const anyModalOpen =
      Boolean(weightPadTarget) ||
      scaleModalOpen ||
      printerModalOpen ||
      Boolean(itemModalTarget);
    if (anyModalOpen) return;

    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      const inInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

      if (step === 'select') {
        const canProceed = cartLines.length > 0 && cartTotals.grand_total > 0;
        if ((e.key === 'F9' || ((e.ctrlKey || e.metaKey) && e.key === 'Enter')) && canProceed) {
          e.preventDefault();
          setStep('billing');
          return;
        }
        if (e.key === '/' && !inInput) {
          e.preventDefault();
          searchInputRef.current?.focus();
          searchInputRef.current?.select();
          return;
        }
      } else {
        // Step 2: Billing & Pay
        if (e.key === 'Escape' && !inInput) {
          e.preventDefault();
          setStep('select');
          window.setTimeout(() => searchInputRef.current?.focus(), 0);
          return;
        }
        if (['F1', 'F2', 'F3', 'F4'].includes(e.key)) {
          e.preventDefault();
          setTenderMode(TENDER_ORDER[Number(e.key.slice(1)) - 1]);
          return;
        }
        if (e.altKey && ['1', '2', '3', '4'].includes(e.key)) {
          e.preventDefault();
          setTenderMode(TENDER_ORDER[Number(e.key) - 1]);
          return;
        }
        if (!inInput && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
          e.preventDefault();
          const idx = TENDER_ORDER.indexOf(tenderMode);
          const nextIdx =
            e.key === 'ArrowRight'
              ? (idx + 1) % TENDER_ORDER.length
              : (idx - 1 + TENDER_ORDER.length) % TENDER_ORDER.length;
          setTenderMode(TENDER_ORDER[nextIdx]);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    cartLines.length,
    cartTotals.grand_total,
    itemModalTarget,
    printerModalOpen,
    scaleModalOpen,
    step,
    tenderMode,
    weightPadTarget,
  ]);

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

  const handleSplitCashChange = (val: string) => {
    setSplitCash(val);
    const num = Math.max(0, parseFloat(val) || 0);
    setSplitUpi(String(Math.max(0, roundPaise(cartTotals.grand_total - num))));
  };

  const handleCompletePayment = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!canCompletePayment) return;

    const grandTotal = cartTotals.grand_total;
    const payments: { mode: PaymentMode; amount: number; reference?: string }[] = [];

    if (tenderMode === 'cash') {
      payments.push({ mode: 'cash', amount: grandTotal });
    } else if (tenderMode === 'upi') {
      payments.push({
        mode: 'upi',
        amount: grandTotal,
        reference: upiReference.trim() || `UPI-${Date.now().toString().slice(-6)}`,
      });
    } else if (tenderMode === 'card') {
      payments.push({
        mode: 'card',
        amount: grandTotal,
        reference: cardReference.trim() || `CARD-${Date.now().toString().slice(-4)}`,
      });
    } else {
      payments.push({ mode: 'cash', amount: roundPaise(splitCashNum) });
      payments.push({
        mode: 'upi',
        amount: roundPaise(splitUpiNum),
        reference: upiReference.trim() || `UPI-${Date.now().toString().slice(-6)}`,
      });
    }

    try {
      const createdOrder = await completeOrder(payments);
      setUpiReference('');
      setCardReference('');
      setStep('select');

      if (outlet && printer.isConnected && printer.autoPrintEnabled) {
        void printer.printOrderReceipt(createdOrder, outlet).then((res) => {
          if (res.ok) {
            void markOrderDelivered(createdOrder.order_id, 'print');
            showToast('success', res.message);
          } else {
            showToast('error', res.message);
          }
        });
      }

      onOpenReceipt(createdOrder);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to complete bill.';
      showToast('error', msg);
    }
  };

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
    setStep('select');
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
    setStep('billing');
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
    if (unit === 'kg') return 0.5;
    if (unit === 'g') return 100;
    return 1;
  };

  if (!outlet) return null;

  const hasTax = cartTotals.cgst_total > 0 || cartTotals.sgst_total > 0;
  const totalDiscount = cartTotals.item_discount_total + cartTotals.bill_discount_amount;

  return (
    <div className="max-w-[1680px] mx-auto px-3 sm:px-5 py-4 space-y-4 pb-28">
      {/* Clear Two-Step Navigation Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-2.5 sm:p-3 flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Billing steps"
          className="inline-flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl border border-slate-200"
        >
          <button
            type="button"
            role="tab"
            aria-selected={step === 'select'}
            onClick={() => setStep('select')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold min-h-[42px] whitespace-nowrap transition-colors ${
              step === 'select'
                ? 'bg-slate-900 text-white shadow-sm'
                : 'text-slate-700 hover:bg-white/80'
            }`}
          >
            <span
              className={`w-5 h-5 rounded-full text-[11px] font-mono font-bold flex items-center justify-center ${
                step === 'select'
                  ? 'bg-brand-primary'
                  : cartLines.length > 0
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-300 text-slate-700'
              }`}
            >
              {cartLines.length > 0 && step === 'billing' ? (
                <Check className="w-3 h-3" aria-hidden="true" />
              ) : (
                '1'
              )}
            </span>
            <span>Select Items</span>
            {cartLines.length > 0 && (
              <span
                className={`font-mono text-xs px-1.5 py-0.5 rounded ${
                  step === 'select' ? 'bg-white/15 text-white' : 'bg-slate-200 text-slate-800'
                }`}
              >
                {cartLines.length}
              </span>
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={step === 'billing'}
            disabled={cartLines.length === 0}
            onClick={handleGoToBilling}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold min-h-[42px] whitespace-nowrap transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${
              step === 'billing'
                ? 'bg-brand-primary shadow-sm'
                : 'text-slate-700 hover:bg-white/80'
            }`}
          >
            <span
              className={`w-5 h-5 rounded-full text-[11px] font-mono font-bold flex items-center justify-center ${
                step === 'billing' ? 'bg-black/20 text-white' : 'bg-slate-300 text-slate-700'
              }`}
            >
              2
            </span>
            <span>Billing &amp; Pay</span>
            {cartLines.length > 0 && (
              <span className="font-mono tabular-nums text-xs">
                {formatInr(cartTotals.grand_total)}
              </span>
            )}
          </button>
        </div>

        {/* Hardware & Utility Controls */}
        <div className="flex flex-wrap items-center gap-2 relative">
          {weightUnitsEnabled && (
            <button
              type="button"
              onClick={() => setScaleModalOpen(true)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs sm:text-sm font-bold min-h-[42px] whitespace-nowrap transition-colors ${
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
                  {scale.liveWeightKg !== null
                    ? `${scale.liveWeightKg.toFixed(3)} kg`
                    : 'Scale Ready'}
                </span>
              ) : (
                <span>Connect Scale</span>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => setPrinterModalOpen(true)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs sm:text-sm font-bold min-h-[42px] whitespace-nowrap transition-colors ${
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

          {outletHeldBills.length > 0 && (
            <button
              type="button"
              onClick={() => setHeldDrawerOpen((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs sm:text-sm font-bold min-h-[42px] whitespace-nowrap"
            >
              <Bookmark className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Held ({outletHeldBills.length})</span>
            </button>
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

      {/* ========================= STEP 1: SELECT ITEMS ========================= */}
      {step === 'select' && (
        <div className="space-y-4">
          {/* Search + Owner Quick Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[220px] max-w-xl">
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
                    ? 'Search tomato, apple, onion, banana... (press /)'
                    : 'Search item name... (press /)'
                }
                aria-label="Search items"
                className="w-full pl-10 pr-9 py-2.5 bg-white border border-slate-300 rounded-xl text-sm sm:text-base text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-brand-primary min-h-[46px]"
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

            {appMode === 'owner_portal' && (
              <div className="flex items-center gap-2">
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
              </div>
            )}
          </div>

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
              className={`px-4 py-2 rounded-xl text-sm font-semibold whitespace-nowrap shrink-0 min-h-[40px] ${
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
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold whitespace-nowrap shrink-0 min-h-[40px] ${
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
                className={`px-4 py-2 rounded-xl text-sm font-semibold whitespace-nowrap shrink-0 min-h-[40px] ${
                  effectiveCategoryId === cat.category_id
                    ? 'bg-slate-900 text-white'
                    : 'bg-white border border-slate-200 text-slate-700'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>

          {/* Spacious Full-Width Item Selection Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <aside
              aria-label="Item groups"
              className="hidden lg:flex lg:col-span-2 bg-white border border-slate-200 rounded-2xl overflow-hidden flex-col lg:sticky lg:top-20 lg:max-h-[calc(100vh-11rem)]"
            >
              <div className="px-4 py-3 border-b border-slate-200 text-xs font-bold text-slate-500">
                Groups
              </div>
              <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
                <button
                  type="button"
                  onClick={() => setSelectedCategoryId('all')}
                  className={`w-full px-4 py-3 text-left flex items-center justify-between gap-2 text-sm font-bold transition-colors min-h-[48px] ${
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
                  className={`w-full px-4 py-3 text-left flex items-center justify-between gap-2 text-sm font-bold transition-colors min-h-[48px] ${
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
                      className={`w-full px-4 py-3 text-left flex items-center justify-between gap-2 text-sm font-semibold transition-colors min-h-[48px] ${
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

            <section
              aria-label="Tap an item to add"
              className="lg:col-span-10"
            >
              {filteredProducts.length === 0 ? (
                <div className="bg-white py-16 px-4 text-center space-y-3 border border-dashed border-slate-300 rounded-2xl">
                  <p className="text-base font-bold text-slate-800">
                    No items match your search
                  </p>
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
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
                  {filteredProducts.map((product: Product) => {
                    const inCart = cartLineMap.get(product.product_id);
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
                        <button
                          type="button"
                          onClick={() => handleProductTap(product)}
                          className="flex-1 w-full text-left flex flex-col focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-slate-400"
                        >
                          <div className="relative w-full">
                            <ProductThumbnail
                              product={product}
                              fallbackMode="typographic_box"
                              className="w-full h-32 sm:h-36 border-b border-slate-100"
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
          </div>

          {/* Sticky Bottom Proceed to Billing Bar */}
          {cartLines.length > 0 && (
            <div className="fixed bottom-4 left-4 right-4 lg:left-[268px] z-30 flex justify-center pointer-events-none">
              <div className="pointer-events-auto w-full max-w-3xl bg-slate-900 text-white rounded-2xl shadow-2xl border border-slate-700 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
                    <ShoppingBag className="w-5 h-5 text-white" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold">
                        {cartLines.length} {cartLines.length === 1 ? 'item' : 'items'} selected
                      </span>
                      <span className="text-lg font-mono font-bold tabular-nums text-emerald-300">
                        {formatInr(cartTotals.grand_total)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 truncate max-w-[360px]">
                      {cartLines
                        .map((l) => `${l.product.name} (${formatQty(l.qty, l.unit)})`)
                        .join(', ')}
                    </p>
                  </div>
                </div>

                <button
                  ref={proceedButtonRef}
                  type="button"
                  onClick={handleGoToBilling}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-brand-primary font-bold text-sm sm:text-base min-h-[48px] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  <span>Proceed to Billing</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  <span className="font-mono text-xs opacity-80 hidden sm:inline">↵</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================= STEP 2: BILLING & PAY ========================= */}
      {step === 'billing' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left: Full Itemized Customer Bill */}
          <section className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col">
            <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setStep('select');
                    window.setTimeout(() => searchInputRef.current?.focus(), 0);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 hover:bg-slate-50 text-xs font-bold text-slate-800 min-h-[40px]"
                >
                  <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                  Add More Items
                  <span className="font-mono text-[10px] opacity-60 ml-0.5">Esc</span>
                </button>
                <div>
                  <h2 className="text-base font-bold text-slate-900">Customer Bill</h2>
                  <p className="text-xs text-slate-500">
                    {cartLines.length} {cartLines.length === 1 ? 'item' : 'items'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {isRestaurant && (
                  <input
                    type="text"
                    value={tableNumber}
                    onChange={(e) => setTableNumber(e.target.value)}
                    placeholder="Table #"
                    aria-label="Table number"
                    className="w-24 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs min-h-[38px]"
                  />
                )}
                <button
                  type="button"
                  onClick={handleSaveForLater}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 min-h-[38px]"
                >
                  <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                  Hold
                </button>
                <button
                  type="button"
                  onClick={clearCart}
                  className="px-3 py-2 rounded-xl text-xs font-semibold text-red-600 hover:bg-red-50 min-h-[38px]"
                >
                  Clear
                </button>
              </div>
            </div>

            {/* Items Table */}
            <div className="divide-y divide-slate-100">
              {cartTotals.lines.map((line) => {
                const isWeightCapable = isWeightUnit(line.unit);
                const qtyStep = getStepForUnit(line.unit);
                return (
                  <div
                    key={line.product.product_id}
                    className="p-4 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <ProductThumbnail
                        product={line.product}
                        fallbackMode="typographic_box"
                        className="w-12 h-12 rounded-xl border border-slate-200 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="text-sm sm:text-base font-bold text-slate-900 truncate">
                          {line.product.name}
                        </div>
                        <div className="text-xs text-slate-500 font-mono tabular-nums">
                          {formatInr(line.product.price_inr)}/{line.product.unit} ×{' '}
                          <span className="font-bold text-slate-800">
                            {formatQty(line.qty, line.unit)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      {scale.isConnected ? (
                        <span className="inline-flex items-center gap-1 px-2.5 h-9 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-mono font-bold tabular-nums text-emerald-900">
                          <Lock className="w-3 h-3 text-emerald-700 shrink-0" aria-hidden="true" />
                          {formatQty(line.qty, line.unit)}
                        </span>
                      ) : (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              updateCartLineQty(line.product.product_id, line.qty - qtyStep)
                            }
                            aria-label={`Less ${line.product.name}`}
                            className="w-9 h-9 flex items-center justify-center rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800"
                          >
                            <Minus className="w-4 h-4" />
                          </button>
                          <span className="min-w-[54px] text-center text-xs font-bold font-mono tabular-nums text-slate-900">
                            {formatQty(line.qty, line.unit)}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              updateCartLineQty(line.product.product_id, line.qty + qtyStep)
                            }
                            aria-label={`More ${line.product.name}`}
                            className="w-9 h-9 flex items-center justify-center rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          setWeightPadTarget({
                            product: line.product,
                            editingExisting: true,
                            initialQty: scale.isConnected ? undefined : line.qty,
                            initialUnit: scale.isConnected ? undefined : line.unit,
                            initialPrepNote: line.prep_note,
                          })
                        }
                        className="h-9 px-2.5 inline-flex items-center gap-1 text-xs font-semibold rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
                      >
                        <Scale className="w-3.5 h-3.5" aria-hidden="true" />
                        {scale.isConnected ? 'Re-weigh' : isWeightCapable ? 'Weight' : 'Edit'}
                      </button>

                      <div className="min-w-[82px] text-right text-base font-bold font-mono tabular-nums text-slate-900">
                        {formatInr(line.line_total)}
                      </div>

                      <button
                        type="button"
                        onClick={() => removeFromCart(line.product.product_id)}
                        aria-label={`Remove ${line.product.name}`}
                        className="w-9 h-9 flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Optional Customer & Discount Footer */}
            <div className="p-4 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
              {selectedCustomer ? (
                <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-white border border-slate-200 rounded-xl">
                  <UserCheck className="w-4 h-4 text-brand-primary shrink-0" aria-hidden="true" />
                  <span className="text-xs font-bold text-slate-900">
                    {selectedCustomer.name}
                  </span>
                  <span className="text-xs font-mono text-slate-500">
                    {selectedCustomer.phone}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedCustomer(null)}
                    aria-label="Remove customer"
                    className="p-0.5 text-slate-400 hover:text-slate-700"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : !showCustomerBox ? (
                <button
                  type="button"
                  onClick={() => setShowCustomerBox(true)}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 hover:text-slate-900"
                >
                  <Phone className="w-3.5 h-3.5" aria-hidden="true" />
                  + Customer phone (for WhatsApp bill)
                </button>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <form onSubmit={handleCustomerLookup} className="flex items-center gap-1.5">
                    <input
                      type="tel"
                      value={phoneInput}
                      onChange={(e) => {
                        setPhoneInput(e.target.value);
                        if (showNewCustomerForm) setShowNewCustomerForm(false);
                      }}
                      placeholder="Phone number"
                      aria-label="Customer phone number"
                      className="w-40 px-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs min-h-[36px]"
                    />
                    <button
                      type="submit"
                      disabled={customerSearching || !phoneInput.trim()}
                      className="px-3 py-1.5 bg-slate-900 text-white text-xs font-bold rounded-xl min-h-[36px] disabled:opacity-50"
                    >
                      Find
                    </button>
                  </form>
                  {showNewCustomerForm && (
                    <form onSubmit={handleCreateCustomer} className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={newCustomerName}
                        onChange={(e) => setNewCustomerName(e.target.value)}
                        placeholder="Customer name"
                        className="w-36 px-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs min-h-[36px]"
                      />
                      <button
                        type="submit"
                        className="inline-flex items-center gap-1 px-3 py-1.5 bg-brand-primary text-xs font-bold rounded-xl min-h-[36px]"
                      >
                        <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                        Save
                      </button>
                    </form>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowCustomerBox(false)}
                    aria-label="Close customer box"
                    className="p-1 text-slate-400 hover:text-slate-700"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {!showDiscountBox && totalDiscount === 0 ? (
                <button
                  type="button"
                  onClick={() => setShowDiscountBox(true)}
                  className="text-xs font-bold text-slate-700 hover:text-slate-900"
                >
                  + Add Discount
                </button>
              ) : (
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-semibold text-slate-700">Discount</span>
                  <select
                    value={billDiscountType}
                    onChange={(e) =>
                      setBillDiscountType(e.target.value as 'flat' | 'percent')
                    }
                    aria-label="Discount type"
                    className="h-9 px-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-800"
                  >
                    <option value="flat">₹</option>
                    <option value="percent">%</option>
                  </select>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="any"
                    value={billDiscountValue || ''}
                    placeholder="0"
                    onChange={(e) =>
                      setBillDiscountValue(Math.max(0, parseFloat(e.target.value) || 0))
                    }
                    aria-label="Discount amount"
                    className="w-20 h-9 px-2 text-right font-mono tabular-nums text-sm bg-white border border-slate-300 rounded-lg"
                  />
                </div>
              )}
            </div>
          </section>

          {/* Right: Direct Payment & Print Panel */}
          <form
            noValidate
            onSubmit={(e) => void handleCompletePayment(e)}
            className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl overflow-hidden lg:sticky lg:top-20"
          >
            <div className="px-5 py-4 bg-slate-900 text-white">
              <div className="text-xs text-slate-300">Amount to Collect</div>
              <div className="text-3xl font-bold font-mono tabular-nums mt-0.5">
                {formatInr(cartTotals.grand_total)}
              </div>
              {(totalDiscount > 0 || hasTax) && (
                <div className="flex flex-wrap gap-3 text-xs text-slate-300 mt-1.5 font-mono tabular-nums">
                  {totalDiscount > 0 && <span>Disc: -{formatInr(totalDiscount)}</span>}
                  {hasTax && (
                    <span>GST: {formatInr(cartTotals.cgst_total + cartTotals.sgst_total)}</span>
                  )}
                </div>
              )}
            </div>

            <div className="p-5 space-y-5">
              {/* Payment Mode Buttons */}
              <div className="space-y-2">
                <div className="text-xs font-bold text-slate-600">
                  Payment Mode (F1–F4)
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {(
                    [
                      { id: 'upi', label: 'UPI', keyHint: 'F1', icon: <QrCode className="w-4 h-4" /> },
                      { id: 'cash', label: 'Cash', keyHint: 'F2', icon: <Banknote className="w-4 h-4" /> },
                      { id: 'card', label: 'Card', keyHint: 'F3', icon: <CreditCard className="w-4 h-4" /> },
                      { id: 'split', label: 'Split', keyHint: 'F4', icon: <Split className="w-4 h-4" /> },
                    ] as const
                  ).map((opt) => {
                    const active = tenderMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setTenderMode(opt.id)}
                        className={`flex flex-col items-center justify-center gap-1 py-3 px-2 rounded-xl border text-xs font-bold transition-colors min-h-[68px] ${
                          active
                            ? 'bg-brand-soft border-brand-primary text-brand-primary'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {opt.icon}
                        <span>{opt.label}</span>
                        <span className="text-[10px] font-mono opacity-60">{opt.keyHint}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Mode-Specific Controls */}
              {tenderMode === 'cash' && (
                <div className="space-y-3">
                  <label className="block space-y-1.5">
                    <span className="text-sm font-semibold text-slate-800">
                      Cash Given by Customer (₹)
                    </span>
                    <input
                      ref={cashInputRef}
                      type="number"
                      inputMode="decimal"
                      min="0"
                      step="any"
                      value={cashTendered}
                      onChange={(e) => setCashTendered(e.target.value)}
                      className="w-full px-3.5 py-3 text-2xl font-mono tabular-nums font-bold border-2 border-slate-300 rounded-xl focus:outline-none focus:border-brand-primary"
                    />
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {quickCashNotes.map((amt, idx) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => {
                          setCashTendered(String(amt));
                          cashInputRef.current?.focus();
                        }}
                        className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-mono tabular-nums font-bold text-slate-800 min-h-[38px]"
                      >
                        {idx === 0 ? `Exact (${formatInr(amt)})` : formatInr(amt)}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-sm">
                    <span className="font-semibold text-slate-700">Return Change</span>
                    <span className="text-xl font-mono tabular-nums font-bold text-emerald-700">
                      {formatInr(cashChangeDue)}
                    </span>
                  </div>
                  {parsedCash < cartTotals.grand_total && (
                    <p className="text-xs font-semibold text-red-600">
                      Short by {formatInr(roundPaise(cartTotals.grand_total - parsedCash))}
                    </p>
                  )}
                </div>
              )}

              {tenderMode === 'upi' && (
                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-slate-700">
                    GPay / PhonePe Note (optional)
                  </span>
                  <input
                    type="text"
                    value={upiReference}
                    onChange={(e) => setUpiReference(e.target.value)}
                    placeholder="Optional reference number"
                    className="w-full px-3.5 py-2.5 text-sm font-mono border border-slate-300 rounded-xl focus:outline-none focus:border-brand-primary"
                  />
                </label>
              )}

              {tenderMode === 'card' && (
                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-slate-700">
                    Card Note (optional)
                  </span>
                  <input
                    type="text"
                    value={cardReference}
                    onChange={(e) => setCardReference(e.target.value)}
                    placeholder="Optional last 4 digits"
                    className="w-full px-3.5 py-2.5 text-sm font-mono border border-slate-300 rounded-xl focus:outline-none focus:border-brand-primary"
                  />
                </label>
              )}

              {tenderMode === 'split' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <label className="block space-y-1">
                      <span className="text-xs font-semibold text-slate-700">Cash (₹)</span>
                      <input
                        ref={splitCashInputRef}
                        type="number"
                        inputMode="decimal"
                        min="0"
                        step="any"
                        value={splitCash}
                        onChange={(e) => handleSplitCashChange(e.target.value)}
                        className="w-full px-3 py-2.5 text-lg font-mono tabular-nums font-bold border border-slate-300 rounded-xl focus:outline-none focus:border-brand-primary"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-xs font-semibold text-slate-700">UPI (₹)</span>
                      <input
                        type="number"
                        inputMode="decimal"
                        min="0"
                        step="any"
                        value={splitUpi}
                        onChange={(e) => setSplitUpi(e.target.value)}
                        className="w-full px-3 py-2.5 text-lg font-mono tabular-nums font-bold border border-slate-300 rounded-xl focus:outline-none focus:border-brand-primary"
                      />
                    </label>
                  </div>
                  <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-100">
                    <span className="text-slate-600">Allocated Total</span>
                    <span
                      className={`font-mono tabular-nums font-bold ${
                        Math.abs(splitRemaining) < 0.01 ? 'text-emerald-700' : 'text-red-600'
                      }`}
                    >
                      {formatInr(splitTotal)} / {formatInr(cartTotals.grand_total)}
                    </span>
                  </div>
                </div>
              )}

              <button
                ref={finishButtonRef}
                type="submit"
                disabled={!canCompletePayment}
                className="w-full py-4 px-4 rounded-xl bg-brand-primary disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed text-base font-bold min-h-[56px] flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-1"
              >
                <Printer className="w-5 h-5" aria-hidden="true" />
                {isMutating ? (
                  'Saving Bill...'
                ) : (
                  <>
                    <span>Finish &amp; Print / WhatsApp Bill</span>
                    <span className="font-mono text-xs opacity-80 ml-1">↵</span>
                  </>
                )}
              </button>

              <p className="text-[11px] text-slate-500 text-center">
                Automatically saves to today’s date under <strong>Sales &amp; Bills</strong>.
              </p>
            </div>
          </form>
        </div>
      )}

      {/* Weigh & Add Popup */}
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
              if (step === 'select' && cartLines.length > 0) {
                proceedButtonRef.current?.focus();
              } else if (step === 'select') {
                searchInputRef.current?.focus();
              }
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
            window.setTimeout(() => {
              if (step === 'select') {
                proceedButtonRef.current?.focus();
              } else if (tenderMode === 'cash') {
                cashInputRef.current?.focus();
              } else {
                finishButtonRef.current?.focus();
              }
            }, 0);
          }}
        />
      )}

      {scaleModalOpen && <ScaleConnectModal onClose={() => setScaleModalOpen(false)} />}

      {printerModalOpen && (
        <PrinterConnectModal onClose={() => setPrinterModalOpen(false)} />
      )}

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
    </div>
  );
};
