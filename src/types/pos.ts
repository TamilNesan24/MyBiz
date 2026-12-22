export type OutletProfile = 'retail_weight' | 'restaurant' | 'general_retail';

export type ReceiptWidth = '80mm' | '58mm';

export type UserRole = 'owner' | 'admin' | 'manager' | 'cashier';

export type UnitType =
  | 'kg'
  | 'g'
  | 'piece'
  | 'dozen'
  | 'pack'
  | 'pcs'
  | 'plate'
  | 'portion'
  | 'glass';

export type GstRate = 0 | 5 | 12 | 18;

export type OrderStatus = 'completed' | 'voided';

export type PaymentMode = 'cash' | 'upi' | 'card';

export type AppView = 'pos' | 'sales' | 'items' | 'social' | 'terminals' | 'shops';

export type TerminalModule = 'pos';

export type AppMode = 'owner_portal' | 'pos_terminal';

export type TerminalAuthStatus =
  | 'loading'
  | 'invalid_link'
  | 'paused'
  | 'device_blocked'
  | 'key_required'
  | 'pin_locked'
  | 'unlocked';

export type SubscriptionPlan = 'starter' | 'premium';

export type SubscriptionStatus = 'trial' | 'active' | 'expired';

export type SocialChannel = 'whatsapp' | 'instagram' | 'facebook';

export type EnquiryStatus = 'new' | 'quoted' | 'converted' | 'closed';

export type BillingMode = 'pos_grid' | 'quick_invoice';

export type StockEntryType = 'opening_stock' | 'supplier_arrival' | 'wastage';

export type StockEntryReason =
  | 'Opening Balance'
  | 'Supplier Delivery'
  | 'Spoiled'
  | 'Trimming Loss'
  | 'Damaged';

export type KhataTxType = 'credit_given' | 'payment_received';

export interface UiConfig {
  primaryColor: string;
  accentColor: string;
  logoUrl?: string | null;
  brandBadgeText: string;
  showSidebarBadges: boolean;
  defaultBillingMode: BillingMode;
}

export interface Tenant {
  tenant_id: string;
  slug: string;
  name: string;
  legal_name: string;
  owner_name?: string;
  owner_phone?: string;
  owner_pin?: string;
  primary_contact_email: string;
  gstin?: string;
  plan?: SubscriptionPlan;
  subscription_status?: SubscriptionStatus;
  subscription_renews_at?: string;
  ui_config: UiConfig;
  created_at: string;
}

export interface OwnerSession {
  tenant_id: string;
  owner_name: string;
  owner_phone: string;
  signed_in_at: string;
}

export interface OutletSettings {
  enable_weight_units: boolean;
  enable_wastage_log: boolean;
  enable_kot: boolean;
  enable_tables: boolean;
  receipt_width: ReceiptWidth;
  default_gst_rate: GstRate;
  tax_inclusive: boolean;
  receipt_footer_note: string;
}

export interface Outlet {
  outlet_id: string;
  tenant_id: string;
  name: string;
  code: string;
  profile: OutletProfile;
  tagline?: string;
  bannerUrl?: string;
  secondaryBannerUrl?: string;
  address: string;
  phone: string;
  gstin: string;
  settings: OutletSettings;
  ui_config: UiConfig;
}

export interface User {
  user_id: string;
  tenant_id: string;
  outlet_id: string;
  name: string;
  role: UserRole;
  phone?: string;
  terminal_pin: string;
  is_active?: boolean;
}

export interface SafeTerminalStaff {
  user_id: string;
  tenant_id: string;
  outlet_id: string;
  name: string;
  role: UserRole;
  is_active: boolean;
}

export type WhitelistedDeviceStatus = 'approved' | 'pending' | 'revoked';

export interface WhitelistedDevice {
  device_id: string;
  label: string;
  browser_summary: string;
  status: WhitelistedDeviceStatus;
  registered_at: string;
  approved_at?: string;
  last_seen_at?: string;
}

export interface OutletTerminal {
  terminal_id: string;
  tenant_id: string;
  outlet_id: string;
  outlet_slug: string;
  terminal_label: string;
  access_token: string;
  is_enabled: boolean;
  require_pin: boolean;
  device_whitelist_enabled: boolean;
  whitelisted_device: WhitelistedDevice | null;
  pending_device_requests: WhitelistedDevice[];
  allowed_modules: TerminalModule[];
  last_rotated_at: string;
  last_used_at?: string;
  last_cashier_name?: string;
  created_at: string;
}

export interface TerminalResolution {
  status: 'invalid_link' | 'paused' | 'device_blocked' | 'key_required' | 'pin_locked';
  tenant?: Tenant;
  outlet?: Outlet;
  terminal?: Omit<OutletTerminal, 'access_token'>;
  staff?: SafeTerminalStaff[];
  device_block_reason?: 'no_device_approved' | 'different_device_bound' | 'pending_approval';
  current_device_id?: string;
  bound_device_label?: string;
}

export interface Category {
  category_id: string;
  tenant_id: string;
  outlet_id: string;
  name: string;
  sort_order: number;
}

export interface Product {
  product_id: string;
  tenant_id: string;
  outlet_id: string;
  category_id: string;
  sku: string;
  name: string;
  unit: UnitType;
  sell_unit?: UnitType;
  is_weight_item?: boolean;
  price_inr: number;
  gst_rate: GstRate;
  cgst_rate?: number;
  sgst_rate?: number;
  stock_qty: number;
  low_stock_threshold: number;
  wastage_qty_today: number;
  prep_note?: string;
  image_url?: string;
  is_active: boolean;
}

export interface Customer {
  customer_id: string;
  tenant_id: string;
  outlet_id: string;
  name: string;
  phone: string;
  loyalty_points: number;
  khata_balance: number;
  notes?: string;
  last_visit_at?: string;
}

export interface KhataTransaction {
  tx_id: string;
  tenant_id: string;
  outlet_id: string;
  customer_id: string;
  type: KhataTxType;
  amount: number;
  note?: string;
  recorded_by_name: string;
  created_at: string;
}

export interface OrderItem {
  order_item_id: string;
  order_id: string;
  tenant_id: string;
  outlet_id: string;
  product_id: string;
  sku: string;
  product_name: string;
  qty: number;
  unit: UnitType;
  unit_price: number;
  base_unit?: UnitType;
  base_unit_price?: number;
  prep_note?: string;
  discount_amount: number;
  gst_rate: GstRate;
  taxable_amount: number;
  cgst_amount: number;
  sgst_amount: number;
  line_total: number;
}

export interface Payment {
  payment_id: string;
  order_id: string;
  tenant_id: string;
  outlet_id: string;
  mode: PaymentMode;
  amount: number;
  reference?: string;
  paid_at: string;
}

export interface Order {
  order_id: string;
  order_number: string;
  tenant_id: string;
  outlet_id: string;
  cashier_id: string;
  cashier_name: string;
  customer_id?: string;
  customer_name?: string;
  customer_phone?: string;
  status: OrderStatus;
  void_reason?: string;
  voided_at?: string;
  subtotal: number;
  item_discount_total: number;
  bill_discount: number;
  taxable_total: number;
  cgst_total: number;
  sgst_total: number;
  grand_total: number;
  created_at: string;
  sale_date?: string;
  printed_at?: string;
  print_count?: number;
  whatsapp_shared_at?: string;
  returns?: OrderReturnRecord[];
  items: OrderItem[];
  payments: Payment[];
}

export type OrderReturnType = 'refund' | 'exchange';

export interface ReturnedItemDetail {
  order_item_id: string;
  product_id: string;
  product_name: string;
  unit: UnitType;
  qty: number;
  refund_amount: number;
}

export interface ExchangeReplacementDetail {
  product_id: string;
  product_name: string;
  unit: UnitType;
  qty: number;
  unit_price: number;
  total_amount: number;
}

export interface OrderReturnRecord {
  return_id: string;
  order_id: string;
  type: OrderReturnType;
  return_date: string;
  created_at: string;
  processed_by_name: string;
  reason: string;
  payment_mode: PaymentMode;
  returned_items: ReturnedItemDetail[];
  return_total: number;
  replacement_item?: ExchangeReplacementDetail;
  // Positive = customer paid extra on exchange; Negative = refunded to customer
  net_adjustment: number;
}

export interface ShiftReconciliation {
  reconciliation_id: string;
  tenant_id: string;
  outlet_id: string;
  closed_by_user_id: string;
  closed_by_name: string;
  shift_date: string;
  opening_float: number;
  expected_cash: number;
  counted_cash: number;
  variance: number;
  upi_total: number;
  card_total: number;
  completed_order_count: number;
  voided_order_count: number;
  notes?: string;
  closed_at: string;
}

export interface StockLogEntry {
  log_id: string;
  tenant_id: string;
  outlet_id: string;
  product_id: string;
  product_name: string;
  sku: string;
  unit: UnitType;
  entry_type: StockEntryType;
  reason: StockEntryReason;
  qty_delta: number;
  resulting_stock: number;
  notes?: string;
  logged_by_name: string;
  logged_at: string;
}

export interface TenantContextScope {
  tenant_id: string;
  outlet_id: string;
}

export interface CartLineInput {
  product: Product;
  qty: number;
  unit: UnitType;
  prep_note?: string;
  item_discount_type: 'flat' | 'percent';
  item_discount_value: number;
}

export interface ComputedCartLine {
  product: Product;
  qty: number;
  unit: UnitType;
  prep_note?: string;
  effective_unit_price: number;
  gross_amount: number;
  item_discount_amount: number;
  allocated_bill_discount: number;
  taxable_amount: number;
  cgst_amount: number;
  sgst_amount: number;
  line_total: number;
}

export interface CartTotals {
  lines: ComputedCartLine[];
  gross_subtotal: number;
  item_discount_total: number;
  bill_discount_amount: number;
  taxable_total: number;
  cgst_total: number;
  sgst_total: number;
  grand_total: number;
}

export interface SocialIntegrationConfig {
  tenant_id: string;
  outlet_id: string;
  is_whatsapp_connected: boolean;
  whatsapp_number: string;
  whatsapp_display_name: string;
  instagram_handle?: string;
  facebook_page?: string;
  auto_reply_enabled: boolean;
  send_bill_receipt_on_wa: boolean;
  welcome_bot_message: string;
  away_bot_message: string;
  updated_at: string;
}

export interface BotRule {
  rule_id: string;
  tenant_id: string;
  outlet_id: string;
  trigger_keyword: string;
  channel: 'whatsapp' | 'instagram' | 'all';
  reply_template: string;
  is_active: boolean;
  hits_today: number;
}

export interface OfferBroadcast {
  broadcast_id: string;
  tenant_id: string;
  outlet_id: string;
  title: string;
  channel: 'whatsapp' | 'instagram' | 'both';
  audience: 'all_customers' | 'khata_members' | 'recent_buyers';
  message_body: string;
  discount_code?: string;
  valid_until: string;
  recipient_count: number;
  sent_by_name: string;
  sent_at: string;
}

export interface SalesEnquiry {
  enquiry_id: string;
  tenant_id: string;
  outlet_id: string;
  customer_name: string;
  phone_or_handle: string;
  channel: SocialChannel;
  message: string;
  requested_items_summary?: string;
  estimated_value_inr: number;
  status: EnquiryStatus;
  bot_replied: boolean;
  last_reply_text?: string;
  created_at: string;
  updated_at: string;
}

export interface OutletSnapshot {
  tenant: Tenant;
  outlet: Outlet;
  users: User[];
  categories: Category[];
  products: Product[];
  customers: Customer[];
  khata_transactions: KhataTransaction[];
  orders: Order[];
  reconciliations: ShiftReconciliation[];
  stock_logs: StockLogEntry[];
  social_config?: SocialIntegrationConfig | null;
  bot_rules: BotRule[];
  offer_broadcasts: OfferBroadcast[];
  sales_enquiries: SalesEnquiry[];
  terminal?: OutletTerminal | null;
}
