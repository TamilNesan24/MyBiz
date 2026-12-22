import {
  BotRule,
  Category,
  Customer,
  EnquiryStatus,
  GstRate,
  KhataTransaction,
  KhataTxType,
  OfferBroadcast,
  Order,
  OrderItem,
  OrderReturnRecord,
  OrderReturnType,
  Outlet,
  OutletProfile,
  OutletSettings,
  OutletSnapshot,
  OutletTerminal,
  Payment,
  PaymentMode,
  ReturnedItemDetail,
  ExchangeReplacementDetail,
  Product,
  SafeTerminalStaff,
  SalesEnquiry,
  ShiftReconciliation,
  SocialChannel,
  SocialIntegrationConfig,
  StockEntryReason,
  StockEntryType,
  StockLogEntry,
  SubscriptionPlan,
  SubscriptionStatus,
  Tenant,
  TenantContextScope,
  TerminalModule,
  TerminalResolution,
  UiConfig,
  UnitType,
  User,
  UserRole,
} from '../types/pos';

export interface CreateOrderInput {
  scope: TenantContextScope;
  cashier_id: string;
  cashier_name: string;
  customer_id?: string;
  customer_name?: string;
  customer_phone?: string;
  subtotal: number;
  item_discount_total: number;
  bill_discount: number;
  taxable_total: number;
  cgst_total: number;
  sgst_total: number;
  grand_total: number;
  items: Omit<OrderItem, 'order_item_id' | 'order_id' | 'tenant_id' | 'outlet_id'>[];
  payments: Omit<Payment, 'payment_id' | 'order_id' | 'tenant_id' | 'outlet_id' | 'paid_at'>[];
}

export interface RecordOrderReturnInput {
  scope: TenantContextScope;
  order_id: string;
  type: OrderReturnType;
  processed_by_name: string;
  reason: string;
  payment_mode: PaymentMode;
  returned_items: ReturnedItemDetail[];
  return_total: number;
  replacement_item?: ExchangeReplacementDetail;
  net_adjustment: number;
}

export interface UpsertCustomerInput {
  scope: TenantContextScope;
  name: string;
  phone: string;
  opening_khata_balance?: number;
  notes?: string;
}

export interface RecordKhataInput {
  scope: TenantContextScope;
  customer_id: string;
  type: KhataTxType;
  amount: number;
  note?: string;
  recorded_by_name: string;
}

export interface SaveProductInput {
  scope: TenantContextScope;
  product_id?: string;
  category_id: string;
  sku?: string;
  name: string;
  unit: UnitType;
  price_inr: number;
  gst_rate?: GstRate;
  stock_qty?: number;
  low_stock_threshold?: number;
  prep_note?: string;
  image_url?: string;
  is_active: boolean;
}

export interface SaveCategoryInput {
  scope: TenantContextScope;
  name: string;
}

export interface UpdateOutletDetailsInput {
  scope: TenantContextScope;
  name: string;
  address: string;
  phone: string;
  gstin: string;
  settings: OutletSettings;
  ui_config: UiConfig;
}

export interface SaveReconciliationInput {
  scope: TenantContextScope;
  closed_by_user_id: string;
  closed_by_name: string;
  opening_float: number;
  expected_cash: number;
  counted_cash: number;
  variance: number;
  upi_total: number;
  card_total: number;
  completed_order_count: number;
  voided_order_count: number;
  notes?: string;
}

export interface LogStockEntryInput {
  scope: TenantContextScope;
  product_id: string;
  entry_type: StockEntryType;
  reason: StockEntryReason;
  qty: number;
  notes?: string;
  logged_by_name: string;
}

export interface SaveSocialConfigInput {
  scope: TenantContextScope;
  is_whatsapp_connected: boolean;
  whatsapp_number: string;
  whatsapp_display_name: string;
  instagram_handle?: string;
  facebook_page?: string;
  auto_reply_enabled: boolean;
  send_bill_receipt_on_wa: boolean;
  welcome_bot_message: string;
  away_bot_message: string;
}

export interface SaveBotRuleInput {
  scope: TenantContextScope;
  rule_id?: string;
  trigger_keyword: string;
  channel: 'whatsapp' | 'instagram' | 'all';
  reply_template: string;
  is_active: boolean;
}

export interface SendOfferBroadcastInput {
  scope: TenantContextScope;
  title: string;
  channel: 'whatsapp' | 'instagram' | 'both';
  audience: 'all_customers' | 'khata_members' | 'recent_buyers';
  message_body: string;
  discount_code?: string;
  valid_until: string;
  recipient_count: number;
  sent_by_name: string;
}

export interface CreateSalesEnquiryInput {
  scope: TenantContextScope;
  customer_name: string;
  phone_or_handle: string;
  channel: SocialChannel;
  message: string;
  requested_items_summary?: string;
  estimated_value_inr: number;
  bot_replied?: boolean;
  last_reply_text?: string;
}

export interface UpdateSalesEnquiryInput {
  scope: TenantContextScope;
  enquiry_id: string;
  status: EnquiryStatus;
  reply_text?: string;
}

export interface SaveOutletTerminalInput {
  scope: TenantContextScope;
  terminal_label: string;
  is_enabled: boolean;
  require_pin: boolean;
  device_whitelist_enabled: boolean;
  allowed_modules: TerminalModule[];
}

export interface SaveStaffMemberInput {
  scope: TenantContextScope;
  user_id?: string;
  name: string;
  role: UserRole;
  terminal_pin: string;
  is_active: boolean;
}

export interface RequestDeviceWhitelistInput {
  outlet_slug: string;
  device_id: string;
  label: string;
  browser_summary: string;
}

export interface ApproveWhitelistedDeviceInput {
  scope: TenantContextScope;
  device_id: string;
  label: string;
  browser_summary: string;
}

export interface VerifyTerminalPinInput {
  outlet_slug: string;
  access_token: string;
  pin: string;
  user_id?: string;
  device_id?: string;
}

export interface CreateTenantWithOutletInput {
  business_name: string;
  owner_name: string;
  owner_phone: string;
  owner_pin: string;
  shop_name: string;
  shop_address: string;
  profile: OutletProfile;
  plan: SubscriptionPlan;
  primary_color?: string;
  email?: string;
}

export interface CreateOutletForTenantInput {
  tenant_id: string;
  shop_name: string;
  shop_address: string;
  phone: string;
  profile: OutletProfile;
  primary_color?: string;
}

export interface UpdateTenantSubscriptionInput {
  tenant_id: string;
  plan: SubscriptionPlan;
  status?: SubscriptionStatus;
  renews_at?: string;
}

/**
 * Backend-agnostic async repository contract.
 * Every operation enforces tenant_id + outlet_id isolation so swapping
 * LocalStoragePosRepository for a SupabasePosRepository requires zero UI changes.
 */
export interface PosRepository {
  listTenantsAndOutlets(): Promise<{ tenants: Tenant[]; outlets: Outlet[] }>;
  getOutletSnapshot(scope: TenantContextScope): Promise<OutletSnapshot>;
  lookupCustomerByPhone(scope: TenantContextScope, phone: string): Promise<Customer | null>;
  upsertCustomer(input: UpsertCustomerInput): Promise<Customer>;
  recordKhataTransaction(input: RecordKhataInput): Promise<KhataTransaction>;
  saveProduct(input: SaveProductInput): Promise<Product>;
  deleteProduct?(scope: TenantContextScope, productId: string): Promise<void>;
  createCategory?(input: SaveCategoryInput): Promise<Category>;
  createOrder(input: CreateOrderInput): Promise<Order>;
  voidOrder(scope: TenantContextScope, orderId: string, reason: string): Promise<Order>;
  recordOrderDelivery?(
    scope: TenantContextScope,
    orderId: string,
    channel: 'print' | 'whatsapp'
  ): Promise<Order>;
  recordOrderReturn?(input: RecordOrderReturnInput): Promise<Order>;
  updateOutletConfig(input: UpdateOutletDetailsInput): Promise<Outlet>;
  saveShiftReconciliation(input: SaveReconciliationInput): Promise<ShiftReconciliation>;
  logStockEntry(input: LogStockEntryInput): Promise<StockLogEntry>;
  updateTenantPlan?(tenantId: string, plan: SubscriptionPlan): Promise<Tenant>;
  updateTenantSubscription?(input: UpdateTenantSubscriptionInput): Promise<Tenant>;
  createTenantWithOutlet?(
    input: CreateTenantWithOutletInput
  ): Promise<{ tenant: Tenant; outlet: Outlet; terminal: OutletTerminal }>;
  createOutletForTenant?(
    input: CreateOutletForTenantInput
  ): Promise<{ outlet: Outlet; terminal: OutletTerminal }>;
  saveSocialConfig?(input: SaveSocialConfigInput): Promise<SocialIntegrationConfig>;
  saveBotRule?(input: SaveBotRuleInput): Promise<BotRule>;
  sendOfferBroadcast?(input: SendOfferBroadcastInput): Promise<OfferBroadcast>;
  createSalesEnquiry?(input: CreateSalesEnquiryInput): Promise<SalesEnquiry>;
  updateSalesEnquiry?(input: UpdateSalesEnquiryInput): Promise<SalesEnquiry>;

  // Owner-managed per-shop POS terminal endpoint, single-device whitelist & cashier PINs
  listTenantTerminals?(
    tenantId: string
  ): Promise<{ terminals: OutletTerminal[]; staff: User[] }>;
  saveOutletTerminal?(input: SaveOutletTerminalInput): Promise<OutletTerminal>;
  rotateTerminalToken?(scope: TenantContextScope): Promise<OutletTerminal>;
  saveStaffMember?(input: SaveStaffMemberInput): Promise<User>;
  approveWhitelistedDevice?(
    input: ApproveWhitelistedDeviceInput
  ): Promise<OutletTerminal>;
  revokeWhitelistedDevice?(scope: TenantContextScope): Promise<OutletTerminal>;
  dismissDeviceRequest?(
    scope: TenantContextScope,
    deviceId: string
  ): Promise<OutletTerminal>;
  resolvePosTerminal?(
    outletSlug: string,
    deviceId?: string
  ): Promise<TerminalResolution>;
  requestDeviceWhitelist?(
    input: RequestDeviceWhitelistInput
  ): Promise<TerminalResolution>;
  verifyTerminalAccessKey?(
    outletSlug: string,
    accessKey: string,
    deviceId?: string
  ): Promise<TerminalResolution>;
  verifyTerminalPin?(input: VerifyTerminalPinInput): Promise<SafeTerminalStaff>;

  resetDemoData(): Promise<void>;
}
