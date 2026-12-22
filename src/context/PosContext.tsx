import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { posRepository } from '../repositories';
import {
  CreateOrderInput,
  CreateOutletForTenantInput,
  CreateSalesEnquiryInput,
  CreateTenantWithOutletInput,
  RecordOrderReturnInput,
  SaveBotRuleInput,
  SaveProductInput,
  SaveReconciliationInput,
  SaveSocialConfigInput,
  SendOfferBroadcastInput,
  UpdateOutletDetailsInput,
  UpdateSalesEnquiryInput,
  UpdateTenantSubscriptionInput,
  UpsertCustomerInput,
} from '../repositories/posRepository';
import {
  AppMode,
  AppView,
  BotRule,
  CartLineInput,
  Category,
  Customer,
  KhataTransaction,
  KhataTxType,
  OfferBroadcast,
  Order,
  Outlet,
  OutletSnapshot,
  OutletTerminal,
  OwnerSession,
  Product,
  SafeTerminalStaff,
  SalesEnquiry,
  ShiftReconciliation,
  SocialIntegrationConfig,
  StockEntryReason,
  StockEntryType,
  StockLogEntry,
  SubscriptionPlan,
  Tenant,
  TenantContextScope,
  TerminalAuthStatus,
  TerminalModule,
  TerminalResolution,
  UnitType,
  User,
} from '../types/pos';
import {
  ApproveWhitelistedDeviceInput,
  SaveOutletTerminalInput,
  SaveStaffMemberInput,
} from '../repositories/posRepository';
import { calculateCartTotals } from '../utils/currency';
import {
  CurrentDeviceIdentity,
  getCurrentDeviceIdentity,
} from '../utils/deviceIdentity';

interface ToastNotification {
  id: number;
  type: 'success' | 'error' | 'info';
  message: string;
}

interface PendingSwitch {
  tenant_id: string;
  outlet_id: string;
  outlet_name: string;
}

function getContrastForeground(hexColor: string): string {
  const clean = hexColor.replace('#', '');
  if (clean.length !== 6) return '#ffffff';
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 0.62 ? '#0f172a' : '#ffffff';
}

interface PosContextValue {
  tenants: Tenant[];
  outlets: Outlet[];
  scope: TenantContextScope;
  snapshot: OutletSnapshot | null;
  activeUser: User | null;
  activeView: AppView;
  setActiveView: (view: AppView) => void;
  isLoading: boolean;
  isMutating: boolean;
  error: string | null;
  toast: ToastNotification | null;
  dismissToast: () => void;
  showToast: (type: ToastNotification['type'], message: string) => void;

  // MyBiz subdomain isolation & tenant routing
  activeSubdomain: string;
  isSubdomainLocked: boolean;
  setIsSubdomainLocked: (locked: boolean) => void;

  // Tenant & outlet switching with cart safety guard
  requestOutletSwitch: (tenantId: string, outletId: string) => void;
  pendingSwitch: PendingSwitch | null;
  confirmPendingSwitch: () => void;
  cancelPendingSwitch: () => void;

  // Cart state (strictly cleared on outlet switch)
  cartLines: CartLineInput[];
  billDiscountType: 'flat' | 'percent';
  billDiscountValue: number;
  selectedCustomer: Customer | null;
  setSelectedCustomer: (customer: Customer | null) => void;
  setBillDiscountType: (type: 'flat' | 'percent') => void;
  setBillDiscountValue: (value: number) => void;
  addToCart: (product: Product, qty?: number) => void;
  upsertWeightCartLine: (
    product: Product,
    qty: number,
    unit: UnitType,
    prepNote?: string,
    mode?: 'add' | 'replace'
  ) => void;
  updateCartLineQty: (productId: string, qty: number) => void;
  updateCartLineUnit: (productId: string, unit: UnitType) => void;
  updateCartLinePrepNote: (productId: string, prepNote: string) => void;
  updateCartLineDiscount: (
    productId: string,
    discountType: 'flat' | 'percent',
    discountValue: number
  ) => void;
  removeFromCart: (productId: string) => void;
  clearCart: () => void;
  repeatOrder: (order: Order) => void;

  // Repository operations
  lookupCustomerByPhone: (phone: string) => Promise<Customer | null>;
  upsertCustomer: (
    name: string,
    phone: string,
    openingKhataBalance?: number,
    notes?: string
  ) => Promise<Customer>;
  recordKhataTransaction: (input: {
    customer_id: string;
    type: KhataTxType;
    amount: number;
    note?: string;
  }) => Promise<KhataTransaction>;
  saveProduct: (input: Omit<SaveProductInput, 'scope'>) => Promise<Product>;
  deleteProduct: (productId: string) => Promise<void>;
  createCategory: (name: string) => Promise<Category>;
  completeOrder: (payments: CreateOrderInput['payments']) => Promise<Order>;
  voidOrder: (orderId: string, reason: string) => Promise<Order>;
  markOrderDelivered: (
    orderId: string,
    channel: 'print' | 'whatsapp'
  ) => Promise<Order | null>;
  recordOrderReturn: (
    input: Omit<RecordOrderReturnInput, 'scope' | 'processed_by_name'>
  ) => Promise<Order>;
  updateOutletConfig: (
    input: Omit<UpdateOutletDetailsInput, 'scope'>
  ) => Promise<Outlet>;
  saveShiftReconciliation: (
    input: Omit<
      SaveReconciliationInput,
      'scope' | 'closed_by_user_id' | 'closed_by_name'
    >
  ) => Promise<ShiftReconciliation>;
  logStockMovement: (input: {
    product_id: string;
    entry_type: StockEntryType;
    reason: StockEntryReason;
    qty: number;
    notes?: string;
  }) => Promise<StockLogEntry>;
  updateTenantPlan: (plan: SubscriptionPlan) => Promise<Tenant>;
  updateTenantSubscription: (
    input: Omit<UpdateTenantSubscriptionInput, 'tenant_id'> & { tenant_id?: string }
  ) => Promise<Tenant>;
  createTenantWithOutlet: (
    input: CreateTenantWithOutletInput,
    options?: { signInAsOwner?: boolean }
  ) => Promise<{ tenant: Tenant; outlet: Outlet; terminal: OutletTerminal }>;
  createOutletForTenant: (
    input: Omit<CreateOutletForTenantInput, 'tenant_id'> & { switchToNew?: boolean }
  ) => Promise<{ outlet: Outlet; terminal: OutletTerminal }>;
  saveSocialConfig: (
    input: Omit<SaveSocialConfigInput, 'scope'>
  ) => Promise<SocialIntegrationConfig>;
  saveBotRule: (input: Omit<SaveBotRuleInput, 'scope'>) => Promise<BotRule>;
  sendOfferBroadcast: (
    input: Omit<SendOfferBroadcastInput, 'scope' | 'sent_by_name'>
  ) => Promise<OfferBroadcast>;
  createSalesEnquiry: (
    input: Omit<CreateSalesEnquiryInput, 'scope'>
  ) => Promise<SalesEnquiry>;
  // Owner Mobile Login Session (Admin Portal only — separate from /{shopid}/pos)
  ownerSession: OwnerSession | null;
  lookupOwnerByPhone: (
    phone: string
  ) => Promise<{ tenant: Tenant; outletCount: number; ownerName: string } | null>;
  signInOwner: (phone: string, otpCode: string) => Promise<OwnerSession>;
  signOutOwner: () => void;

  // Terminal Mode, Single-Device Whitelist & 6-Digit Key / Cashier PIN Lock State
  appMode: AppMode;
  terminalAuthStatus: TerminalAuthStatus;
  terminalRouteParams: { outletSlug: string } | null;
  terminalResolution: TerminalResolution | null;
  unlockedStaff: SafeTerminalStaff | null;
  currentDeviceIdentity: CurrentDeviceIdentity;
  refreshTerminalGate: () => Promise<void>;
  requestCurrentDeviceWhitelist: (label: string) => Promise<void>;
  verifyTerminalKey: (accessKey: string) => Promise<void>;
  unlockTerminalWithPin: (pin: string, userId?: string) => Promise<void>;
  lockTerminal: (requireKeyAgain?: boolean) => void;

  // Owner-only Shop Terminals, Device Whitelist & Staff Admin Operations
  buildShopTerminalUrl: (
    tenantSlug: string,
    outletSlug: string
  ) => { liveUrl: string; brandedUrl: string };
  listTenantTerminals: () => Promise<{ terminals: OutletTerminal[]; staff: User[] }>;
  saveOutletTerminal: (
    outletId: string,
    input: Omit<SaveOutletTerminalInput, 'scope'>
  ) => Promise<OutletTerminal>;
  rotateTerminalToken: (outletId: string) => Promise<OutletTerminal>;
  approveWhitelistedDevice: (
    outletId: string,
    input: Omit<ApproveWhitelistedDeviceInput, 'scope'>
  ) => Promise<OutletTerminal>;
  revokeWhitelistedDevice: (outletId: string) => Promise<OutletTerminal>;
  dismissDeviceRequest: (
    outletId: string,
    deviceId: string
  ) => Promise<OutletTerminal>;
  saveStaffMember: (
    outletId: string,
    input: Omit<SaveStaffMemberInput, 'scope'>
  ) => Promise<User>;

  updateSalesEnquiry: (
    input: Omit<UpdateSalesEnquiryInput, 'scope'>
  ) => Promise<SalesEnquiry>;
  loadEnquiryIntoPos: (enquiry: SalesEnquiry) => Promise<void>;
  resetDemoData: () => Promise<void>;
}

const PosContext = createContext<PosContextValue | undefined>(undefined);

const TERMINAL_ALLOWED_VIEWS: TerminalModule[] = ['pos'];

function parseTerminalRoute(): { outletSlug: string } | null {
  if (typeof window === 'undefined') return null;
  const shopPosMatch = window.location.pathname.match(/^\/([a-z0-9-]+)\/pos\/?$/i);
  if (shopPosMatch?.[1]) {
    return {
      outletSlug: shopPosMatch[1].toLowerCase(),
    };
  }
  const legacyPosMatch = window.location.pathname.match(/^\/pos\/([a-z0-9-]+)\/?$/i);
  if (legacyPosMatch?.[1]) {
    return {
      outletSlug: legacyPosMatch[1].toLowerCase(),
    };
  }
  const params = new URLSearchParams(window.location.search);
  const terminalParam = params.get('terminal');
  if (terminalParam) {
    return {
      outletSlug: terminalParam.toLowerCase(),
    };
  }
  return null;
}

export function formatMyBizSubdomain(slug?: string): string {
  const cleanSlug = (slug || 'hanifabhai').toLowerCase().replace(/[^a-z0-9-]/g, '');
  return `www.mybiz.pos.${cleanSlug}.in`;
}

function resolveInitialTenantSlug(): string {
  if (typeof window === 'undefined') return 'hanifabhai';
  const hostMatch = window.location.hostname.match(
    /^(?:www\.)?mybiz\.pos\.([a-z0-9-]+)\.in$/i
  );
  if (hostMatch?.[1]) {
    return hostMatch[1].toLowerCase();
  }
  const params = new URLSearchParams(window.location.search);
  const querySlug = params.get('shop') || params.get('tenant');
  if (querySlug && querySlug !== 'all') {
    return querySlug.toLowerCase().replace(/[^a-z0-9-]/g, '') || 'hanifabhai';
  }
  return 'hanifabhai';
}

const DEFAULT_SCOPE: TenantContextScope = {
  tenant_id: 'tenant_hanifabhai',
  outlet_id: 'outlet_hb_fruit',
};

const OWNER_SESSION_KEY = 'mybiz_owner_session_v1';
const DEMO_OWNER_OTP = '4649';
// Demo period: skip 6-digit counter access code & cashier PIN; require owner mobile login instead
const DEMO_DIRECT_COUNTER_AFTER_LOGIN = true;

function readStoredOwnerSession(): OwnerSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(OWNER_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as OwnerSession;
    if (parsed?.tenant_id && parsed?.owner_phone && parsed?.owner_name) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export const PosProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initialTerminalRoute = useMemo(() => parseTerminalRoute(), []);
  const appMode: AppMode = initialTerminalRoute ? 'pos_terminal' : 'owner_portal';

  const [ownerSession, setOwnerSession] = useState<OwnerSession | null>(() =>
    readStoredOwnerSession()
  );
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [outlets, setOutlets] = useState<Outlet[]>([]);
  const [scope, setScope] = useState<TenantContextScope>(DEFAULT_SCOPE);
  const [isSubdomainLocked, setIsSubdomainLocked] = useState<boolean>(true);
  const [initialSlugResolved, setInitialSlugResolved] = useState<boolean>(false);
  const currentDeviceIdentity = useMemo(() => getCurrentDeviceIdentity(), []);
  const [snapshot, setSnapshot] = useState<OutletSnapshot | null>(null);
  const [activeViewState, setActiveViewState] = useState<AppView>('pos');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isMutating, setIsMutating] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastNotification | null>(null);
  const [pendingSwitch, setPendingSwitch] = useState<PendingSwitch | null>(null);

  // Strict Terminal Endpoint Auth State (purely in JS memory)
  const [terminalAuthStatus, setTerminalAuthStatus] = useState<TerminalAuthStatus>(
    appMode === 'pos_terminal' ? 'loading' : 'unlocked'
  );
  const [terminalResolution, setTerminalResolution] = useState<TerminalResolution | null>(null);
  const [verifiedAccessKey, setVerifiedAccessKey] = useState<string>('');
  const [unlockedStaff, setUnlockedStaff] = useState<SafeTerminalStaff | null>(null);

  // Scoped POS Cart State
  const [cartLines, setCartLines] = useState<CartLineInput[]>([]);
  const [billDiscountType, setBillDiscountType] = useState<'flat' | 'percent'>('flat');
  const [billDiscountValue, setBillDiscountValue] = useState<number>(0);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);

  const setActiveView = useCallback(
    (view: AppView) => {
      if (appMode === 'pos_terminal') {
        const allowed = terminalResolution?.terminal?.allowed_modules ?? TERMINAL_ALLOWED_VIEWS;
        if (
          TERMINAL_ALLOWED_VIEWS.includes(view as TerminalModule) &&
          allowed.includes(view as TerminalModule)
        ) {
          setActiveViewState(view);
        } else {
          setActiveViewState('pos');
        }
        return;
      }
      setActiveViewState(view);
    },
    [appMode, terminalResolution?.terminal?.allowed_modules]
  );

  const showToast = useCallback((type: ToastNotification['type'], message: string) => {
    setToast({ id: Date.now(), type, message });
  }, []);

  const dismissToast = useCallback(() => {
    setToast(null);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => {
      setToast(null);
    }, 3600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Apply dynamic per-tenant/outlet ui_config CSS variables cleanly (works even on PIN screen)
  useEffect(() => {
    const uiConfig =
      snapshot?.outlet.ui_config ??
      snapshot?.tenant.ui_config ??
      terminalResolution?.outlet?.ui_config ??
      terminalResolution?.tenant?.ui_config;
    if (!uiConfig) return;
    const root = document.documentElement;
    root.style.setProperty('--brand-primary', uiConfig.primaryColor);
    root.style.setProperty('--brand-accent', uiConfig.accentColor);
    root.style.setProperty('--brand-primary-fg', getContrastForeground(uiConfig.primaryColor));
  }, [
    snapshot?.outlet.ui_config,
    snapshot?.tenant.ui_config,
    terminalResolution?.outlet?.ui_config,
    terminalResolution?.tenant?.ui_config,
  ]);

  const activeSubdomain = useMemo(() => {
    const slug = snapshot?.tenant.slug ?? terminalResolution?.tenant?.slug;
    return formatMyBizSubdomain(slug);
  }, [snapshot?.tenant.slug, terminalResolution?.tenant?.slug]);

  useEffect(() => {
    if (appMode === 'pos_terminal') {
      const outletName =
        snapshot?.outlet.name ?? terminalResolution?.outlet?.name ?? 'Shop Counter';
      document.title = `${outletName} · POS Terminal`;
      return;
    }
    if (!snapshot) return;
    document.title = `MyBiz · ${snapshot.tenant.name} (${activeSubdomain})`;
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.get('shop') !== snapshot.tenant.slug) {
        url.searchParams.set('shop', snapshot.tenant.slug);
        window.history.replaceState({}, '', url.toString());
      }
    } catch {
      // Ignore history errors in restricted iframe sandboxes
    }
  }, [
    activeSubdomain,
    appMode,
    snapshot,
    terminalResolution?.outlet?.name,
  ]);

  const loadSnapshot = useCallback(
    async (targetScope: TenantContextScope) => {
      setIsLoading(true);
      setError(null);
      try {
        const directory = await posRepository.listTenantsAndOutlets();
        setTenants(directory.tenants);
        setOutlets(directory.outlets);

        let resolvedScope = targetScope;

        if (!initialSlugResolved) {
          const sessionTenant = ownerSession
            ? directory.tenants.find((t) => t.tenant_id === ownerSession.tenant_id)
            : undefined;
          const requestedSlug = sessionTenant?.slug ?? resolveInitialTenantSlug();
          const matchedTenant = directory.tenants.find(
            (t) => t.slug.toLowerCase() === requestedSlug.toLowerCase()
          );
          if (matchedTenant) {
            const preferredOutlet =
              directory.outlets.find(
                (o) =>
                  o.tenant_id === matchedTenant.tenant_id &&
                  o.outlet_id === 'outlet_hb_fruit'
              ) ??
              directory.outlets.find((o) => o.tenant_id === matchedTenant.tenant_id);
            if (preferredOutlet) {
              resolvedScope = {
                tenant_id: matchedTenant.tenant_id,
                outlet_id: preferredOutlet.outlet_id,
              };
              if (
                resolvedScope.tenant_id !== targetScope.tenant_id ||
                resolvedScope.outlet_id !== targetScope.outlet_id
              ) {
                setScope(resolvedScope);
              }
            }
          }
          setInitialSlugResolved(true);
        }

        const hasOutlet = directory.outlets.some(
          (o) =>
            o.tenant_id === resolvedScope.tenant_id &&
            o.outlet_id === resolvedScope.outlet_id
        );

        if (!hasOutlet && directory.outlets.length > 0) {
          const fallbackOutlet = directory.outlets[0];
          resolvedScope = {
            tenant_id: fallbackOutlet.tenant_id,
            outlet_id: fallbackOutlet.outlet_id,
          };
          setScope(resolvedScope);
        }

        const outletSnap = await posRepository.getOutletSnapshot(resolvedScope);
        setSnapshot(outletSnap);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to load outlet data.';
        setError(msg);
      } finally {
        setIsLoading(false);
      }
    },
    [initialSlugResolved, ownerSession]
  );

  const resolveTerminalGate = useCallback(async () => {
    if (!initialTerminalRoute) return;
    setIsLoading(true);
    setError(null);
    try {
      if (!posRepository.resolvePosTerminal) {
        setTerminalAuthStatus('invalid_link');
        setTerminalResolution({ status: 'invalid_link' });
        return;
      }
      const res = await posRepository.resolvePosTerminal(
        initialTerminalRoute.outletSlug,
        currentDeviceIdentity.device_id
      );
      setTerminalResolution(res);

      if (res.tenant && res.outlet) {
        const targetScope: TenantContextScope = {
          tenant_id: res.tenant.tenant_id,
          outlet_id: res.outlet.outlet_id,
        };
        setScope(targetScope);

        // Demo period: open counter screen directly after owner mobile login (no 6-digit access code)
        if (
          DEMO_DIRECT_COUNTER_AFTER_LOGIN &&
          res.status !== 'paused' &&
          res.status !== 'invalid_link'
        ) {
          if (ownerSession && ownerSession.tenant_id === res.tenant.tenant_id) {
            const outletSnap = await posRepository.getOutletSnapshot(targetScope);
            setSnapshot(outletSnap);
            setUnlockedStaff({
              user_id: 'usr_owner_session',
              tenant_id: res.tenant.tenant_id,
              outlet_id: res.outlet.outlet_id,
              name: ownerSession.owner_name,
              role: 'owner',
              is_active: true,
            });
            setActiveViewState('pos');
            setTerminalAuthStatus('unlocked');
            return;
          }
          // Wait for owner mobile login instead of prompting for 6-digit code
          setTerminalAuthStatus('key_required');
          return;
        }
      }

      setTerminalAuthStatus(res.status);
    } catch (err) {
      setTerminalAuthStatus('invalid_link');
      setError(err instanceof Error ? err.message : 'Unable to verify POS terminal link.');
    } finally {
      setIsLoading(false);
    }
  }, [currentDeviceIdentity.device_id, initialTerminalRoute, ownerSession]);

  const requestCurrentDeviceWhitelist = useCallback(
    async (label: string) => {
      if (!initialTerminalRoute || !posRepository.requestDeviceWhitelist) {
        throw new Error('Device whitelist request is unavailable.');
      }
      const res = await posRepository.requestDeviceWhitelist({
        outlet_slug: initialTerminalRoute.outletSlug,
        device_id: currentDeviceIdentity.device_id,
        label: label.trim() || currentDeviceIdentity.default_label,
        browser_summary: currentDeviceIdentity.browser_summary,
      });
      setTerminalResolution(res);
      setTerminalAuthStatus(res.status);
      showToast('info', 'Whitelist request sent to the Admin Portal for approval.');
    },
    [
      currentDeviceIdentity.browser_summary,
      currentDeviceIdentity.default_label,
      currentDeviceIdentity.device_id,
      initialTerminalRoute,
      showToast,
    ]
  );

  useEffect(() => {
    if (appMode === 'pos_terminal') {
      void resolveTerminalGate();
    }
  }, [appMode, resolveTerminalGate]);

  useEffect(() => {
    if (appMode !== 'pos_terminal') {
      void loadSnapshot(scope);
    }
  }, [appMode, loadSnapshot, scope]);

  const clearCart = useCallback(() => {
    setCartLines([]);
    setBillDiscountType('flat');
    setBillDiscountValue(0);
    setSelectedCustomer(null);
  }, []);

  const verifyTerminalKey = useCallback(
    async (accessKey: string) => {
      if (!initialTerminalRoute || !posRepository.verifyTerminalAccessKey) {
        throw new Error('Terminal access key verification is unavailable.');
      }
      const cleanKey = accessKey.trim();
      const res = await posRepository.verifyTerminalAccessKey(
        initialTerminalRoute.outletSlug,
        cleanKey,
        currentDeviceIdentity.device_id
      );
      setVerifiedAccessKey(cleanKey);
      setTerminalResolution(res);

      if (res.terminal && res.terminal.require_pin === false) {
        const defaultStaff =
          res.staff?.find((member) => member.role === 'cashier') ?? res.staff?.[0];
        if (!defaultStaff || !res.tenant || !res.outlet) {
          throw new Error(
            'No active staff member is configured for this terminal. Enable Cashier PIN or add staff in the Admin Portal.'
          );
        }
        const targetScope: TenantContextScope = {
          tenant_id: res.tenant.tenant_id,
          outlet_id: res.outlet.outlet_id,
        };
        setUnlockedStaff(defaultStaff);
        setScope(targetScope);
        setActiveViewState('pos');
        setIsLoading(true);
        try {
          const outletSnap = await posRepository.getOutletSnapshot(targetScope);
          setSnapshot(outletSnap);
          setTerminalAuthStatus('unlocked');
          showToast('success', `Unlocked ${res.outlet.name} POS Terminal`);
        } finally {
          setIsLoading(false);
        }
        return;
      }

      setTerminalAuthStatus('pin_locked');
      showToast('success', '6-digit shop key verified. Enter 4-digit cashier PIN.');
    },
    [currentDeviceIdentity.device_id, initialTerminalRoute, showToast]
  );

  const unlockTerminalWithPin = useCallback(
    async (pin: string, userId?: string) => {
      if (!initialTerminalRoute || !verifiedAccessKey || !posRepository.verifyTerminalPin) {
        throw new Error('Verify the 6-digit shop access key first.');
      }
      const staffMember = await posRepository.verifyTerminalPin({
        outlet_slug: initialTerminalRoute.outletSlug,
        access_token: verifiedAccessKey,
        pin,
        user_id: userId,
        device_id: currentDeviceIdentity.device_id,
      });

      const targetScope: TenantContextScope = {
        tenant_id: staffMember.tenant_id,
        outlet_id: staffMember.outlet_id,
      };

      setUnlockedStaff(staffMember);
      setScope(targetScope);
      setActiveViewState('pos');
      setIsLoading(true);
      try {
        const outletSnap = await posRepository.getOutletSnapshot(targetScope);
        setSnapshot(outletSnap);
        setTerminalAuthStatus('unlocked');
        showToast('success', `Signed in as ${staffMember.name}`);
      } finally {
        setIsLoading(false);
      }
    },
    [currentDeviceIdentity.device_id, initialTerminalRoute, showToast, verifiedAccessKey]
  );

  const lockTerminal = useCallback(
    (requireKeyAgain?: boolean) => {
      clearCart();
      setUnlockedStaff(null);
      setSnapshot(null);
      setActiveViewState('pos');
      const needsKey =
        Boolean(requireKeyAgain) || !terminalResolution?.terminal?.require_pin;
      if (needsKey) {
        setVerifiedAccessKey('');
        setTerminalAuthStatus('key_required');
        void resolveTerminalGate();
        showToast('info', 'Terminal locked. Enter 6-digit shop key to resume.');
        return;
      }
      setTerminalAuthStatus('pin_locked');
      showToast('info', 'Terminal locked. Enter 4-digit cashier PIN to resume.');
    },
    [clearCart, resolveTerminalGate, showToast, terminalResolution?.terminal?.require_pin]
  );

  const executeOutletSwitch = useCallback(
    (tenantId: string, outletId: string) => {
      if (appMode === 'pos_terminal') return;
      clearCart();
      setPendingSwitch(null);
      setScope({ tenant_id: tenantId, outlet_id: outletId });
      const targetOutlet = outlets.find((o) => o.outlet_id === outletId);
      if (targetOutlet) {
        showToast('info', `Switched terminal to ${targetOutlet.name}`);
      }
    },
    [appMode, clearCart, outlets, showToast]
  );

  const requestOutletSwitch = useCallback(
    (tenantId: string, outletId: string) => {
      if (appMode === 'pos_terminal') return;
      if (tenantId === scope.tenant_id && outletId === scope.outlet_id) {
        return;
      }
      if (cartLines.length > 0) {
        const targetOutlet = outlets.find((o) => o.outlet_id === outletId);
        setPendingSwitch({
          tenant_id: tenantId,
          outlet_id: outletId,
          outlet_name: targetOutlet?.name ?? 'selected outlet',
        });
        return;
      }
      executeOutletSwitch(tenantId, outletId);
    },
    [appMode, cartLines.length, executeOutletSwitch, outlets, scope.outlet_id, scope.tenant_id]
  );

  const confirmPendingSwitch = useCallback(() => {
    if (!pendingSwitch) return;
    executeOutletSwitch(pendingSwitch.tenant_id, pendingSwitch.outlet_id);
  }, [executeOutletSwitch, pendingSwitch]);

  const cancelPendingSwitch = useCallback(() => {
    setPendingSwitch(null);
  }, []);

  const lookupOwnerByPhone = useCallback(async (rawPhone: string) => {
    const cleanedPhone = rawPhone.replace(/\D/g, '').slice(-10);
    if (cleanedPhone.length !== 10) return null;
    const directory = await posRepository.listTenantsAndOutlets();
    const matchedTenant = directory.tenants.find(
      (t) => (t.owner_phone ?? '').replace(/\D/g, '').slice(-10) === cleanedPhone
    );
    if (!matchedTenant) return null;
    const outletCount = directory.outlets.filter(
      (o) => o.tenant_id === matchedTenant.tenant_id
    ).length;
    return {
      tenant: matchedTenant,
      outletCount,
      ownerName: matchedTenant.owner_name || matchedTenant.name,
    };
  }, []);

  const signInOwner = useCallback(
    async (rawPhone: string, rawOtp: string): Promise<OwnerSession> => {
      const cleanedPhone = rawPhone.replace(/\D/g, '').slice(-10);
      const cleanedOtp = rawOtp.replace(/\D/g, '').trim();

      if (cleanedPhone.length !== 10) {
        throw new Error('Please enter a valid 10-digit mobile number.');
      }

      const directory = await posRepository.listTenantsAndOutlets();
      const matchedTenant = directory.tenants.find(
        (t) => (t.owner_phone ?? '').replace(/\D/g, '').slice(-10) === cleanedPhone
      );

      if (!matchedTenant) {
        throw new Error(
          'This mobile number is not registered yet. Register a new shop below or sign in as Subaer (9840944649).'
        );
      }

      const expectedCode = matchedTenant.owner_pin || DEMO_OWNER_OTP;
      if (cleanedOtp !== expectedCode) {
        throw new Error(`Wrong 4-digit code for ${matchedTenant.owner_name || matchedTenant.name}.`);
      }

      const session: OwnerSession = {
        tenant_id: matchedTenant.tenant_id,
        owner_name: matchedTenant.owner_name || matchedTenant.name,
        owner_phone: cleanedPhone,
        signed_in_at: new Date().toISOString(),
      };

      try {
        window.localStorage.setItem(OWNER_SESSION_KEY, JSON.stringify(session));
      } catch {
        // Ignore storage errors
      }

      setOwnerSession(session);
      setIsSubdomainLocked(true);
      setActiveViewState('pos');
      clearCart();

      const preferredOutlet =
        directory.outlets.find(
          (o) =>
            o.tenant_id === matchedTenant.tenant_id &&
            o.outlet_id === 'outlet_hb_fruit'
        ) ??
        directory.outlets.find((o) => o.tenant_id === matchedTenant.tenant_id);

      if (preferredOutlet) {
        setScope({
          tenant_id: matchedTenant.tenant_id,
          outlet_id: preferredOutlet.outlet_id,
        });
      }

      showToast('success', `Welcome back, ${session.owner_name}`);
      return session;
    },
    [clearCart, showToast]
  );

  const signOutOwner = useCallback(() => {
    try {
      window.localStorage.removeItem(OWNER_SESSION_KEY);
    } catch {
      // Ignore storage errors
    }
    setOwnerSession(null);
    setCartLines([]);
    setSelectedCustomer(null);
    setBillDiscountValue(0);
    setActiveViewState('pos');
    showToast('info', 'Signed out');
  }, [showToast]);

  const activeUser = useMemo<User | null>(() => {
    if (appMode === 'pos_terminal') {
      if (!unlockedStaff) return null;
      return {
        user_id: unlockedStaff.user_id,
        tenant_id: unlockedStaff.tenant_id,
        outlet_id: unlockedStaff.outlet_id,
        name: unlockedStaff.name,
        role: unlockedStaff.role,
        terminal_pin: '',
        is_active: unlockedStaff.is_active,
      };
    }
    if (!snapshot) return null;
    if (ownerSession && snapshot.tenant.tenant_id === ownerSession.tenant_id) {
      const matchingOwner = snapshot.users.find(
        (u) => u.role === 'owner' && u.name.toLowerCase() === ownerSession.owner_name.toLowerCase()
      );
      if (matchingOwner) return matchingOwner;
      return {
        user_id: 'usr_owner_session',
        tenant_id: ownerSession.tenant_id,
        outlet_id: snapshot.outlet.outlet_id,
        name: ownerSession.owner_name,
        role: 'owner',
        phone: ownerSession.owner_phone,
        terminal_pin: '',
        is_active: true,
      };
    }
    if (snapshot.users.length === 0) return null;
    return snapshot.users[0];
  }, [appMode, ownerSession, snapshot, unlockedStaff]);

  const addToCart = useCallback(
    (product: Product, qty?: number) => {
      if (product.tenant_id !== scope.tenant_id || product.outlet_id !== scope.outlet_id) {
        return;
      }
      const defaultQty = qty ?? (product.unit === 'kg' ? 1 : product.unit === 'g' ? 1000 : 1);
      setCartLines((prev) => {
        const existing = prev.find((l) => l.product.product_id === product.product_id);
        if (existing) {
          const step = existing.unit === 'g' ? 250 : existing.unit === 'kg' ? 1 : 1;
          return prev.map((l) =>
            l.product.product_id === product.product_id
              ? { ...l, qty: Number((l.qty + (qty ?? step)).toFixed(3)) }
              : l
          );
        }
        return [
          ...prev,
          {
            product,
            qty: defaultQty,
            unit: product.unit,
            prep_note: product.prep_note,
            item_discount_type: 'flat',
            item_discount_value: 0,
          },
        ];
      });
    },
    [scope.outlet_id, scope.tenant_id]
  );

  const upsertWeightCartLine = useCallback(
    (
      product: Product,
      qty: number,
      unit: UnitType,
      prepNote?: string,
      mode: 'add' | 'replace' = 'replace'
    ) => {
      if (product.tenant_id !== scope.tenant_id || product.outlet_id !== scope.outlet_id) {
        return;
      }
      if (!Number.isFinite(qty) || qty <= 0) return;

      setCartLines((prev) => {
        const existing = prev.find((l) => l.product.product_id === product.product_id);
        if (existing) {
          return prev.map((l) => {
            if (l.product.product_id !== product.product_id) return l;
            let nextQty = qty;
            if (mode === 'add') {
              const existingInTarget =
                l.unit === unit
                  ? l.qty
                  : l.unit === 'kg' && unit === 'g'
                    ? l.qty * 1000
                    : l.unit === 'g' && unit === 'kg'
                      ? l.qty / 1000
                      : l.qty;
              nextQty = Number((existingInTarget + qty).toFixed(3));
            }
            return {
              ...l,
              qty: Number(nextQty.toFixed(3)),
              unit,
              prep_note: prepNote !== undefined ? prepNote : l.prep_note,
            };
          });
        }
        return [
          ...prev,
          {
            product,
            qty: Number(qty.toFixed(3)),
            unit,
            prep_note: prepNote ?? product.prep_note,
            item_discount_type: 'flat',
            item_discount_value: 0,
          },
        ];
      });
    },
    [scope.outlet_id, scope.tenant_id]
  );

  const updateCartLineQty = useCallback((productId: string, qty: number) => {
    if (!Number.isFinite(qty) || qty <= 0) {
      setCartLines((prev) => prev.filter((l) => l.product.product_id !== productId));
      return;
    }
    setCartLines((prev) =>
      prev.map((l) =>
        l.product.product_id === productId
          ? { ...l, qty: Number(qty.toFixed(3)) }
          : l
      )
    );
  }, []);

  const updateCartLineUnit = useCallback((productId: string, unit: UnitType) => {
    setCartLines((prev) =>
      prev.map((l) => {
        if (l.product.product_id !== productId) return l;
        let nextQty = l.qty;
        if (l.unit === 'kg' && unit === 'g') {
          nextQty = Math.round(l.qty * 1000);
        } else if (l.unit === 'g' && unit === 'kg') {
          nextQty = Number((l.qty / 1000).toFixed(3));
        }
        return { ...l, unit, qty: nextQty };
      })
    );
  }, []);

  const updateCartLinePrepNote = useCallback((productId: string, prepNote: string) => {
    setCartLines((prev) =>
      prev.map((l) =>
        l.product.product_id === productId ? { ...l, prep_note: prepNote } : l
      )
    );
  }, []);

  const updateCartLineDiscount = useCallback(
    (productId: string, discountType: 'flat' | 'percent', discountValue: number) => {
      setCartLines((prev) =>
        prev.map((l) =>
          l.product.product_id === productId
            ? {
                ...l,
                item_discount_type: discountType,
                item_discount_value: Math.max(0, discountValue),
              }
            : l
        )
      );
    },
    []
  );

  const removeFromCart = useCallback((productId: string) => {
    setCartLines((prev) => prev.filter((l) => l.product.product_id !== productId));
  }, []);

  const repeatOrder = useCallback(
    (order: Order) => {
      if (!snapshot) return;
      if (order.tenant_id !== scope.tenant_id || order.outlet_id !== scope.outlet_id) {
        return;
      }

      const productMap = new Map(snapshot.products.map((p) => [p.product_id, p]));
      const nextLines: CartLineInput[] = [];
      let skippedCount = 0;

      for (const item of order.items) {
        const product = productMap.get(item.product_id);
        if (!product || !product.is_active) {
          skippedCount += 1;
          continue;
        }
        nextLines.push({
          product,
          qty: item.qty,
          unit: item.unit,
          prep_note: item.prep_note ?? product.prep_note,
          item_discount_type: 'flat',
          item_discount_value: 0,
        });
      }

      if (nextLines.length === 0) {
        showToast('error', `Items from ${order.order_number} are currently unavailable.`);
        return;
      }

      setCartLines(nextLines);
      setBillDiscountType('flat');
      setBillDiscountValue(0);

      if (order.customer_id && !selectedCustomer) {
        const matchedCust = snapshot.customers.find(
          (c) => c.customer_id === order.customer_id
        );
        if (matchedCust) {
          setSelectedCustomer(matchedCust);
        }
      }

      if (skippedCount > 0) {
        showToast(
          'info',
          `Loaded ${nextLines.length} items from ${order.order_number} (${skippedCount} out of stock)`
        );
      } else {
        showToast(
          'success',
          `Repeated ${nextLines.length} ${nextLines.length === 1 ? 'item' : 'items'} from ${order.order_number}`
        );
      }
    },
    [scope.outlet_id, scope.tenant_id, selectedCustomer, showToast, snapshot]
  );

  const lookupCustomerByPhone = useCallback(
    async (phone: string) => {
      return posRepository.lookupCustomerByPhone(scope, phone);
    },
    [scope]
  );

  const upsertCustomer = useCallback(
    async (
      name: string,
      phone: string,
      openingKhataBalance?: number,
      notes?: string
    ) => {
      const payload: UpsertCustomerInput = {
        scope,
        name,
        phone,
        opening_khata_balance: openingKhataBalance,
        notes,
      };
      const customer = await posRepository.upsertCustomer(payload);
      await loadSnapshot(scope);
      return customer;
    },
    [loadSnapshot, scope]
  );

  const recordKhataTransaction = useCallback(
    async (input: {
      customer_id: string;
      type: KhataTxType;
      amount: number;
      note?: string;
    }) => {
      if (!activeUser) {
        throw new Error('Active staff session unavailable.');
      }
      setIsMutating(true);
      try {
        const tx = await posRepository.recordKhataTransaction({
          scope,
          customer_id: input.customer_id,
          type: input.type,
          amount: input.amount,
          note: input.note,
          recorded_by_name: activeUser.name,
        });
        await loadSnapshot(scope);
        showToast(
          'success',
          input.type === 'payment_received'
            ? 'Payment recorded in Khata'
            : 'Credit entry added to Khata'
        );
        return tx;
      } finally {
        setIsMutating(false);
      }
    },
    [activeUser, loadSnapshot, scope, showToast]
  );

  const saveProduct = useCallback(
    async (input: Omit<SaveProductInput, 'scope'>) => {
      setIsMutating(true);
      try {
        const saved = await posRepository.saveProduct({
          ...input,
          scope,
        });
        await loadSnapshot(scope);
        showToast('success', `Saved ${saved.name} — ₹${saved.price_inr}/${saved.unit}`);
        return saved;
      } finally {
        setIsMutating(false);
      }
    },
    [loadSnapshot, scope, showToast]
  );

  const deleteProduct = useCallback(
    async (productId: string) => {
      if (!posRepository.deleteProduct) {
        throw new Error('Deleting items is not supported by the active backend.');
      }
      setIsMutating(true);
      try {
        await posRepository.deleteProduct(scope, productId);
        removeFromCart(productId);
        await loadSnapshot(scope);
        showToast('info', 'Item removed');
      } finally {
        setIsMutating(false);
      }
    },
    [loadSnapshot, removeFromCart, scope, showToast]
  );

  const createCategory = useCallback(
    async (name: string) => {
      if (!posRepository.createCategory) {
        throw new Error('Creating groups is not supported by the active backend.');
      }
      setIsMutating(true);
      try {
        const created = await posRepository.createCategory({ scope, name });
        await loadSnapshot(scope);
        showToast('success', `Added group: ${created.name}`);
        return created;
      } finally {
        setIsMutating(false);
      }
    },
    [loadSnapshot, scope, showToast]
  );

  const completeOrder = useCallback(
    async (payments: CreateOrderInput['payments']) => {
      if (!snapshot || !activeUser) {
        throw new Error('Active outlet or cashier session is unavailable.');
      }
      setIsMutating(true);
      try {
        const totals = calculateCartTotals(
          cartLines,
          billDiscountType,
          billDiscountValue,
          snapshot.outlet.settings.tax_inclusive
        );

        const orderInput: CreateOrderInput = {
          scope,
          cashier_id: activeUser.user_id,
          cashier_name: activeUser.name,
          customer_id: selectedCustomer?.customer_id,
          customer_name: selectedCustomer?.name,
          customer_phone: selectedCustomer?.phone,
          subtotal: totals.gross_subtotal,
          item_discount_total: totals.item_discount_total,
          bill_discount: totals.bill_discount_amount,
          taxable_total: totals.taxable_total,
          cgst_total: totals.cgst_total,
          sgst_total: totals.sgst_total,
          grand_total: totals.grand_total,
          items: totals.lines.map((l) => ({
            product_id: l.product.product_id,
            sku: l.product.sku,
            product_name: l.product.name,
            qty: l.qty,
            unit: l.unit,
            unit_price: l.effective_unit_price,
            base_unit: l.product.unit,
            base_unit_price: l.product.price_inr,
            prep_note: l.prep_note,
            discount_amount: l.item_discount_amount,
            gst_rate: l.product.gst_rate,
            taxable_amount: l.taxable_amount,
            cgst_amount: l.cgst_amount,
            sgst_amount: l.sgst_amount,
            line_total: l.line_total,
          })),
          payments,
        };

        const created = await posRepository.createOrder(orderInput);
        clearCart();
        await loadSnapshot(scope);
        showToast('success', `Bill ${created.order_number} completed`);
        return created;
      } finally {
        setIsMutating(false);
      }
    },
    [
      activeUser,
      billDiscountType,
      billDiscountValue,
      cartLines,
      clearCart,
      loadSnapshot,
      scope,
      selectedCustomer,
      showToast,
      snapshot,
    ]
  );

  const voidOrder = useCallback(
    async (orderId: string, reason: string) => {
      setIsMutating(true);
      try {
        const voided = await posRepository.voidOrder(scope, orderId, reason);
        await loadSnapshot(scope);
        showToast('info', `Bill ${voided.order_number} cancelled`);
        return voided;
      } finally {
        setIsMutating(false);
      }
    },
    [loadSnapshot, scope, showToast]
  );

  const markOrderDelivered = useCallback(
    async (orderId: string, channel: 'print' | 'whatsapp') => {
      if (!posRepository.recordOrderDelivery) return null;
      try {
        const updated = await posRepository.recordOrderDelivery(scope, orderId, channel);
        setSnapshot((prev) =>
          prev
            ? {
                ...prev,
                orders: prev.orders.map((o) =>
                  o.order_id === orderId ? updated : o
                ),
              }
            : prev
        );
        return updated;
      } catch {
        return null;
      }
    },
    [scope]
  );

  const recordOrderReturn = useCallback(
    async (input: Omit<RecordOrderReturnInput, 'scope' | 'processed_by_name'>) => {
      if (!posRepository.recordOrderReturn || !activeUser) {
        throw new Error('Returns are unavailable right now.');
      }
      setIsMutating(true);
      try {
        const updated = await posRepository.recordOrderReturn({
          ...input,
          scope,
          processed_by_name: activeUser.name,
        });
        setSnapshot((prev) =>
          prev
            ? {
                ...prev,
                orders: prev.orders.map((o) =>
                  o.order_id === input.order_id ? updated : o
                ),
              }
            : prev
        );
        showToast(
          'success',
          input.type === 'exchange'
            ? `Exchange saved on ${updated.order_number}`
            : `Refund saved on ${updated.order_number}`
        );
        return updated;
      } finally {
        setIsMutating(false);
      }
    },
    [activeUser, scope, showToast]
  );

  const updateOutletConfig = useCallback(
    async (input: Omit<UpdateOutletDetailsInput, 'scope'>) => {
      setIsMutating(true);
      try {
        const updated = await posRepository.updateOutletConfig({
          ...input,
          scope,
        });
        await loadSnapshot(scope);
        showToast('success', 'Outlet settings & branding saved');
        return updated;
      } finally {
        setIsMutating(false);
      }
    },
    [loadSnapshot, scope, showToast]
  );

  const saveShiftReconciliation = useCallback(
    async (
      input: Omit<
        SaveReconciliationInput,
        'scope' | 'closed_by_user_id' | 'closed_by_name'
      >
    ) => {
      if (!activeUser) {
        throw new Error('Active cashier unavailable.');
      }
      setIsMutating(true);
      try {
        const rec = await posRepository.saveShiftReconciliation({
          ...input,
          scope,
          closed_by_user_id: activeUser.user_id,
          closed_by_name: activeUser.name,
        });
        await loadSnapshot(scope);
        showToast('success', 'Shift cash reconciliation recorded');
        return rec;
      } finally {
        setIsMutating(false);
      }
    },
    [activeUser, loadSnapshot, scope, showToast]
  );

  const logStockMovement = useCallback(
    async (input: {
      product_id: string;
      entry_type: StockEntryType;
      reason: StockEntryReason;
      qty: number;
      notes?: string;
    }) => {
      if (!activeUser) {
        throw new Error('Active staff user unavailable.');
      }
      setIsMutating(true);
      try {
        const entry = await posRepository.logStockEntry({
          scope,
          product_id: input.product_id,
          entry_type: input.entry_type,
          reason: input.reason,
          qty: input.qty,
          notes: input.notes,
          logged_by_name: activeUser.name,
        });
        await loadSnapshot(scope);
        showToast('success', `Recorded ${input.reason} for ${entry.product_name}`);
        return entry;
      } finally {
        setIsMutating(false);
      }
    },
    [activeUser, loadSnapshot, scope, showToast]
  );

  const updateTenantPlan = useCallback(
    async (plan: SubscriptionPlan) => {
      if (!posRepository.updateTenantPlan) {
        throw new Error('Subscription plan updates are not configured for this storage provider.');
      }
      setIsMutating(true);
      try {
        const updated = await posRepository.updateTenantPlan(scope.tenant_id, plan);
        await loadSnapshot(scope);
        showToast(
          'success',
          plan === 'premium'
            ? 'Activated MyBiz Premium (WhatsApp & Social Hub unlocked)'
            : 'Switched tenant to MyBiz Starter Plan'
        );
        return updated;
      } finally {
        setIsMutating(false);
      }
    },
    [loadSnapshot, scope, showToast]
  );

  const saveSocialConfig = useCallback(
    async (input: Omit<SaveSocialConfigInput, 'scope'>) => {
      if (!posRepository.saveSocialConfig) {
        throw new Error('Social hub configuration is not supported in the active repository.');
      }
      setIsMutating(true);
      try {
        const saved = await posRepository.saveSocialConfig({ ...input, scope });
        await loadSnapshot(scope);
        showToast('success', 'WhatsApp & Social channel settings saved');
        return saved;
      } finally {
        setIsMutating(false);
      }
    },
    [loadSnapshot, scope, showToast]
  );

  const saveBotRule = useCallback(
    async (input: Omit<SaveBotRuleInput, 'scope'>) => {
      if (!posRepository.saveBotRule) {
        throw new Error('Bot rule management is not supported in the active repository.');
      }
      setIsMutating(true);
      try {
        const saved = await posRepository.saveBotRule({ ...input, scope });
        await loadSnapshot(scope);
        showToast('success', `Saved auto-reply rule for "${saved.trigger_keyword}"`);
        return saved;
      } finally {
        setIsMutating(false);
      }
    },
    [loadSnapshot, scope, showToast]
  );

  const sendOfferBroadcast = useCallback(
    async (input: Omit<SendOfferBroadcastInput, 'scope' | 'sent_by_name'>) => {
      if (!posRepository.sendOfferBroadcast) {
        throw new Error('Offer broadcast is not supported in the active repository.');
      }
      if (!activeUser) {
        throw new Error('Active staff session unavailable.');
      }
      setIsMutating(true);
      try {
        const broadcast = await posRepository.sendOfferBroadcast({
          ...input,
          scope,
          sent_by_name: activeUser.name,
        });
        await loadSnapshot(scope);
        showToast(
          'success',
          `Broadcast sent to ${broadcast.recipient_count} recipients`
        );
        return broadcast;
      } finally {
        setIsMutating(false);
      }
    },
    [activeUser, loadSnapshot, scope, showToast]
  );

  const createSalesEnquiry = useCallback(
    async (input: Omit<CreateSalesEnquiryInput, 'scope'>) => {
      if (!posRepository.createSalesEnquiry) {
        throw new Error('Sales enquiries are not supported in the active repository.');
      }
      setIsMutating(true);
      try {
        const created = await posRepository.createSalesEnquiry({ ...input, scope });
        await loadSnapshot(scope);
        showToast(
          'info',
          created.bot_replied
            ? `Enquiry from ${created.customer_name} received & auto-replied by bot`
            : `New enquiry logged from ${created.customer_name}`
        );
        return created;
      } finally {
        setIsMutating(false);
      }
    },
    [loadSnapshot, scope, showToast]
  );

  const updateSalesEnquiry = useCallback(
    async (input: Omit<UpdateSalesEnquiryInput, 'scope'>) => {
      if (!posRepository.updateSalesEnquiry) {
        throw new Error('Sales enquiry updates are not supported in the active repository.');
      }
      setIsMutating(true);
      try {
        const updated = await posRepository.updateSalesEnquiry({ ...input, scope });
        await loadSnapshot(scope);
        showToast('success', `Enquiry marked as ${updated.status}`);
        return updated;
      } finally {
        setIsMutating(false);
      }
    },
    [loadSnapshot, scope, showToast]
  );

  const loadEnquiryIntoPos = useCallback(
    async (enquiry: SalesEnquiry) => {
      if (!snapshot) return;
      const cleanedDigits = enquiry.phone_or_handle.replace(/\D/g, '');
      if (cleanedDigits.length >= 7) {
        const customer = await upsertCustomer(
          enquiry.customer_name,
          cleanedDigits,
          0,
          `${enquiry.channel.toUpperCase()} enquiry`
        );
        setSelectedCustomer(customer);
      }

      const textLower = `${enquiry.message} ${enquiry.requested_items_summary ?? ''}`.toLowerCase();
      const matchedProducts = snapshot.products.filter((p) => {
        if (!p.is_active) return false;
        const keywords = p.name
          .toLowerCase()
          .split(/[^a-z0-9]+/)
          .filter((w) => w.length >= 4);
        return keywords.some((kw) => textLower.includes(kw));
      });

      if (matchedProducts.length > 0) {
        for (const prod of matchedProducts.slice(0, 3)) {
          addToCart(prod);
        }
      }

      if (posRepository.updateSalesEnquiry && enquiry.status !== 'converted') {
        await posRepository.updateSalesEnquiry({
          scope,
          enquiry_id: enquiry.enquiry_id,
          status: 'converted',
          reply_text: 'Loaded into POS billing counter.',
        });
        await loadSnapshot(scope);
      }

      setActiveViewState('pos');
      showToast(
        'success',
        matchedProducts.length > 0
          ? `Loaded ${enquiry.customer_name}'s enquiry into POS bill`
          : `Opened POS terminal for ${enquiry.customer_name}`
      );
    },
    [addToCart, loadSnapshot, scope, showToast, snapshot, upsertCustomer]
  );

  const buildShopTerminalUrl = useCallback(
    (tenantSlug: string, outletSlug: string) => {
      const origin =
        typeof window !== 'undefined' ? window.location.origin : 'https://mybiz.pos.in';
      return {
        liveUrl: `${origin}/${outletSlug}/pos`,
        brandedUrl: `https://${formatMyBizSubdomain(tenantSlug)}/${outletSlug}/pos`,
      };
    },
    []
  );

  const listTenantTerminals = useCallback(async () => {
    if (appMode === 'pos_terminal') {
      throw new Error('Terminal directory is restricted to the Owner Admin Portal.');
    }
    if (!posRepository.listTenantTerminals) {
      return { terminals: [], staff: [] };
    }
    return posRepository.listTenantTerminals(scope.tenant_id);
  }, [appMode, scope.tenant_id]);

  const saveOutletTerminal = useCallback(
    async (
      outletId: string,
      input: Omit<SaveOutletTerminalInput, 'scope'>
    ) => {
      if (appMode === 'pos_terminal') {
        throw new Error('Terminal settings can only be modified from the Owner Admin Portal.');
      }
      if (!posRepository.saveOutletTerminal) {
        throw new Error('Terminal configuration is not supported by the active repository.');
      }
      setIsMutating(true);
      try {
        const saved = await posRepository.saveOutletTerminal({
          ...input,
          scope: { tenant_id: scope.tenant_id, outlet_id: outletId },
        });
        if (outletId === scope.outlet_id) {
          await loadSnapshot(scope);
        }
        showToast(
          'success',
          saved.is_enabled
            ? `${saved.terminal_label} endpoint saved & active`
            : `${saved.terminal_label} endpoint paused`
        );
        return saved;
      } finally {
        setIsMutating(false);
      }
    },
    [appMode, loadSnapshot, scope, showToast]
  );

  const rotateTerminalToken = useCallback(
    async (outletId: string) => {
      if (appMode === 'pos_terminal') {
        throw new Error('Only the store owner can rotate terminal links.');
      }
      if (!posRepository.rotateTerminalToken) {
        throw new Error('Key rotation is not supported by the active repository.');
      }
      setIsMutating(true);
      try {
        const rotated = await posRepository.rotateTerminalToken({
          tenant_id: scope.tenant_id,
          outlet_id: outletId,
        });
        if (outletId === scope.outlet_id) {
          await loadSnapshot(scope);
        }
        showToast(
          'info',
          `Generated a new POS link for ${rotated.terminal_label}. Previous links are now revoked.`
        );
        return rotated;
      } finally {
        setIsMutating(false);
      }
    },
    [appMode, loadSnapshot, scope, showToast]
  );

  const approveWhitelistedDevice = useCallback(
    async (
      outletId: string,
      input: Omit<ApproveWhitelistedDeviceInput, 'scope'>
    ) => {
      if (appMode === 'pos_terminal') {
        throw new Error('Device whitelisting is restricted to the Admin Portal.');
      }
      if (!posRepository.approveWhitelistedDevice) {
        throw new Error('Device whitelisting is not supported by the active repository.');
      }
      setIsMutating(true);
      try {
        const updated = await posRepository.approveWhitelistedDevice({
          ...input,
          scope: { tenant_id: scope.tenant_id, outlet_id: outletId },
        });
        if (outletId === scope.outlet_id) {
          await loadSnapshot(scope);
        }
        showToast(
          'success',
          `${updated.whitelisted_device?.label ?? 'Computer'} is now the only whitelisted POS device.`
        );
        return updated;
      } finally {
        setIsMutating(false);
      }
    },
    [appMode, loadSnapshot, scope, showToast]
  );

  const revokeWhitelistedDevice = useCallback(
    async (outletId: string) => {
      if (appMode === 'pos_terminal') {
        throw new Error('Only the store admin can revoke whitelisted devices.');
      }
      if (!posRepository.revokeWhitelistedDevice) {
        throw new Error('Device revocation is not supported by the active repository.');
      }
      setIsMutating(true);
      try {
        const updated = await posRepository.revokeWhitelistedDevice({
          tenant_id: scope.tenant_id,
          outlet_id: outletId,
        });
        if (outletId === scope.outlet_id) {
          await loadSnapshot(scope);
        }
        showToast(
          'info',
          'Whitelisted computer revoked. This POS link is locked until a device is approved.'
        );
        return updated;
      } finally {
        setIsMutating(false);
      }
    },
    [appMode, loadSnapshot, scope, showToast]
  );

  const dismissDeviceRequest = useCallback(
    async (outletId: string, deviceId: string) => {
      if (appMode === 'pos_terminal') {
        throw new Error('Device requests can only be managed from the Admin Portal.');
      }
      if (!posRepository.dismissDeviceRequest) {
        throw new Error('Device request management is not supported.');
      }
      setIsMutating(true);
      try {
        const updated = await posRepository.dismissDeviceRequest(
          { tenant_id: scope.tenant_id, outlet_id: outletId },
          deviceId
        );
        if (outletId === scope.outlet_id) {
          await loadSnapshot(scope);
        }
        showToast('info', 'Dismissed device whitelist request.');
        return updated;
      } finally {
        setIsMutating(false);
      }
    },
    [appMode, loadSnapshot, scope, showToast]
  );

  const saveStaffMember = useCallback(
    async (
      outletId: string,
      input: Omit<SaveStaffMemberInput, 'scope'>
    ) => {
      if (appMode === 'pos_terminal') {
        throw new Error('Staff PIN management is restricted to the Admin Portal.');
      }
      if (!posRepository.saveStaffMember) {
        throw new Error('Staff PIN management is not supported by the active repository.');
      }
      setIsMutating(true);
      try {
        const saved = await posRepository.saveStaffMember({
          ...input,
          scope: { tenant_id: scope.tenant_id, outlet_id: outletId },
        });
        if (outletId === scope.outlet_id) {
          await loadSnapshot(scope);
        }
        showToast('success', `Saved cashier PIN for ${saved.name}`);
        return saved;
      } finally {
        setIsMutating(false);
      }
    },
    [appMode, loadSnapshot, scope, showToast]
  );

  const updateTenantSubscription = useCallback(
    async (
      input: Omit<UpdateTenantSubscriptionInput, 'tenant_id'> & { tenant_id?: string }
    ) => {
      const targetTenantId = input.tenant_id ?? scope.tenant_id;
      setIsMutating(true);
      try {
        let updated: Tenant;
        if (posRepository.updateTenantSubscription) {
          updated = await posRepository.updateTenantSubscription({
            ...input,
            tenant_id: targetTenantId,
          });
        } else if (posRepository.updateTenantPlan) {
          updated = await posRepository.updateTenantPlan(targetTenantId, input.plan);
        } else {
          throw new Error('Subscription updates are not available.');
        }
        await loadSnapshot(scope);
        showToast(
          'success',
          `Plan updated to ${updated.plan === 'premium' ? 'Premium' : 'Starter'}`
        );
        return updated;
      } finally {
        setIsMutating(false);
      }
    },
    [loadSnapshot, scope, showToast]
  );

  const createTenantWithOutlet = useCallback(
    async (
      input: CreateTenantWithOutletInput,
      options?: { signInAsOwner?: boolean }
    ) => {
      if (!posRepository.createTenantWithOutlet) {
        throw new Error('Multi-shop onboarding is not supported by this database yet.');
      }
      setIsMutating(true);
      try {
        const created = await posRepository.createTenantWithOutlet(input);
        const directory = await posRepository.listTenantsAndOutlets();
        setTenants(directory.tenants);
        setOutlets(directory.outlets);

        if (options?.signInAsOwner) {
          const session: OwnerSession = {
            tenant_id: created.tenant.tenant_id,
            owner_name: created.tenant.owner_name || created.tenant.name,
            owner_phone: created.tenant.owner_phone || input.owner_phone.replace(/\D/g, '').slice(-10),
            signed_in_at: new Date().toISOString(),
          };
          try {
            window.localStorage.setItem(OWNER_SESSION_KEY, JSON.stringify(session));
          } catch {
            // Ignore storage errors
          }
          setOwnerSession(session);
          setIsSubdomainLocked(true);
          clearCart();
          setActiveViewState('items');
          setScope({
            tenant_id: created.tenant.tenant_id,
            outlet_id: created.outlet.outlet_id,
          });
        }

        showToast('success', `${created.tenant.name} is ready!`);
        return created;
      } finally {
        setIsMutating(false);
      }
    },
    [clearCart, showToast]
  );

  const createOutletForTenant = useCallback(
    async (
      input: Omit<CreateOutletForTenantInput, 'tenant_id'> & { switchToNew?: boolean }
    ) => {
      if (!posRepository.createOutletForTenant) {
        throw new Error('Adding new branches is not supported by this database yet.');
      }
      setIsMutating(true);
      try {
        const created = await posRepository.createOutletForTenant({
          tenant_id: scope.tenant_id,
          shop_name: input.shop_name,
          shop_address: input.shop_address,
          phone: input.phone,
          profile: input.profile,
          primary_color: input.primary_color,
        });
        const nextScope: TenantContextScope = input.switchToNew
          ? { tenant_id: scope.tenant_id, outlet_id: created.outlet.outlet_id }
          : scope;
        if (input.switchToNew) {
          clearCart();
          setScope(nextScope);
        }
        await loadSnapshot(nextScope);
        showToast('success', `Added shop: ${created.outlet.name}`);
        return created;
      } finally {
        setIsMutating(false);
      }
    },
    [clearCart, loadSnapshot, scope, showToast]
  );

  const resetDemoData = useCallback(async () => {
    setIsMutating(true);
    try {
      await posRepository.resetDemoData();
      clearCart();
      setScope(DEFAULT_SCOPE);
      await loadSnapshot(DEFAULT_SCOPE);
      showToast('info', 'Demo database reset to initial multi-tenant seed');
    } finally {
      setIsMutating(false);
    }
  }, [clearCart, loadSnapshot, showToast]);

  const value: PosContextValue = {
    tenants,
    outlets,
    scope,
    snapshot,
    activeUser,
    activeView: activeViewState,
    setActiveView,
    isLoading,
    isMutating,
    error,
    toast,
    dismissToast,
    showToast,
    activeSubdomain,
    isSubdomainLocked,
    setIsSubdomainLocked,
    requestOutletSwitch,
    pendingSwitch,
    confirmPendingSwitch,
    cancelPendingSwitch,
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
    updateCartLinePrepNote,
    updateCartLineDiscount,
    removeFromCart,
    clearCart,
    repeatOrder,
    lookupCustomerByPhone,
    upsertCustomer,
    recordKhataTransaction,
    saveProduct,
    deleteProduct,
    createCategory,
    completeOrder,
    voidOrder,
    markOrderDelivered,
    recordOrderReturn,
    updateOutletConfig,
    saveShiftReconciliation,
    logStockMovement,
    updateTenantPlan,
    updateTenantSubscription,
    createTenantWithOutlet,
    createOutletForTenant,
    saveSocialConfig,
    saveBotRule,
    sendOfferBroadcast,
    createSalesEnquiry,
    updateSalesEnquiry,
    loadEnquiryIntoPos,
    appMode,
    ownerSession,
    lookupOwnerByPhone,
    signInOwner,
    signOutOwner,
    terminalAuthStatus,
    terminalRouteParams: initialTerminalRoute,
    terminalResolution,
    unlockedStaff,
    currentDeviceIdentity,
    refreshTerminalGate: resolveTerminalGate,
    requestCurrentDeviceWhitelist,
    verifyTerminalKey,
    unlockTerminalWithPin,
    lockTerminal,
    buildShopTerminalUrl,
    listTenantTerminals,
    saveOutletTerminal,
    rotateTerminalToken,
    approveWhitelistedDevice,
    revokeWhitelistedDevice,
    dismissDeviceRequest,
    saveStaffMember,
    resetDemoData,
  };

  return <PosContext.Provider value={value}>{children}</PosContext.Provider>;
};

export function usePos(): PosContextValue {
  const ctx = useContext(PosContext);
  if (!ctx) {
    throw new Error('usePos must be used within a PosProvider');
  }
  return ctx;
}
