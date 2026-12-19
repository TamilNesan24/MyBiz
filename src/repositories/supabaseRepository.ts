import { getSupabaseClient } from '../lib/supabaseClient';
import {
  Category,
  Customer,
  GstRate,
  KhataTransaction,
  Order,
  OrderItem,
  Outlet,
  OutletProfile,
  OutletSettings,
  OutletSnapshot,
  OutletTerminal,
  Payment,
  Product,
  SafeTerminalStaff,
  ShiftReconciliation,
  StockEntryReason,
  StockEntryType,
  StockLogEntry,
  Tenant,
  TenantContextScope,
  TerminalResolution,
  UiConfig,
  UnitType,
  User,
  UserRole,
} from '../types/pos';
import { roundPaise, roundWeight } from '../utils/currency';
import {
  CreateOrderInput,
  LogStockEntryInput,
  PosRepository,
  RecordKhataInput,
  SaveProductInput,
  SaveReconciliationInput,
  UpdateOutletDetailsInput,
  UpsertCustomerInput,
  VerifyTerminalPinInput,
} from './posRepository';

interface DbTenantRow {
  id: string;
  slug: string;
  name: string;
  legal_name: string;
  primary_contact_email: string;
  gstin: string;
  ui_config: UiConfig;
  created_at: string;
}

interface DbOutletRow {
  id: string;
  tenant_id: string;
  code: string;
  name: string;
  profile: OutletProfile;
  address: string;
  phone: string;
  gstin: string;
  settings: OutletSettings;
  ui_config: UiConfig;
}

interface DbProfileRow {
  id: string;
  tenant_id: string;
  default_outlet_id: string | null;
  full_name: string;
  role: UserRole;
}

interface DbCategoryRow {
  id: string;
  tenant_id: string;
  outlet_id: string;
  name: string;
  sort_order: number;
}

interface DbProductRow {
  id: string;
  tenant_id: string;
  outlet_id: string;
  category_id: string;
  sku: string;
  name: string;
  sell_unit: UnitType;
  is_weight_item: boolean;
  price_inr: number | string;
  cgst_rate: number | string;
  sgst_rate: number | string;
  gst_rate: number | string;
  stock_qty: number | string;
  low_stock_threshold: number | string;
  wastage_qty_today: number | string;
  prep_note: string | null;
  is_active: boolean;
}

interface DbCustomerRow {
  id: string;
  tenant_id: string;
  outlet_id: string;
  name: string;
  phone: string;
  loyalty_points: number;
  khata_balance: number | string;
  notes: string | null;
  last_visit_at: string | null;
}

interface DbKhataRow {
  id: string;
  tenant_id: string;
  outlet_id: string;
  customer_id: string;
  type: 'credit_given' | 'payment_received';
  amount: number | string;
  note: string | null;
  recorded_by_name: string;
  created_at: string;
}

interface DbOrderItemRow {
  id: string;
  order_id: string;
  tenant_id: string;
  outlet_id: string;
  product_id: string;
  sku: string;
  product_name: string;
  qty: number | string;
  sell_unit: UnitType;
  unit_price: number | string;
  base_unit: UnitType | null;
  base_unit_price: number | string | null;
  prep_note: string | null;
  discount_amount: number | string;
  gst_rate: number | string;
  taxable_amount: number | string;
  cgst_amount: number | string;
  sgst_amount: number | string;
  line_total: number | string;
}

interface DbPaymentRow {
  id: string;
  order_id: string;
  tenant_id: string;
  outlet_id: string;
  mode: 'cash' | 'upi' | 'card';
  amount: number | string;
  reference: string | null;
  paid_at: string;
}

interface DbOrderRow {
  id: string;
  order_number: string;
  tenant_id: string;
  outlet_id: string;
  cashier_id: string | null;
  cashier_name: string;
  customer_id: string | null;
  customer_name: string | null;
  customer_phone: string | null;
  status: 'completed' | 'voided';
  void_reason: string | null;
  voided_at: string | null;
  subtotal: number | string;
  item_discount_total: number | string;
  bill_discount: number | string;
  taxable_total: number | string;
  cgst_total: number | string;
  sgst_total: number | string;
  grand_total: number | string;
  created_at: string;
  order_items?: DbOrderItemRow[];
  payments?: DbPaymentRow[];
}

interface DbShiftClosureRow {
  id: string;
  tenant_id: string;
  outlet_id: string;
  closed_by_user_id: string | null;
  closed_by_name: string;
  shift_date: string;
  opening_float: number | string;
  expected_cash: number | string;
  counted_cash: number | string;
  variance: number | string;
  upi_total: number | string;
  card_total: number | string;
  completed_order_count: number;
  voided_order_count: number;
  notes: string | null;
  closed_at: string;
}

interface DbWastageLogRow {
  id: string;
  tenant_id: string;
  outlet_id: string;
  product_id: string;
  product_name: string;
  sku: string;
  sell_unit: UnitType;
  entry_type: StockEntryType;
  reason: StockEntryReason;
  qty_delta: number | string;
  resulting_stock: number | string;
  notes: string | null;
  logged_by_name: string;
  logged_at: string;
}

function mapTenant(row: DbTenantRow): Tenant {
  return {
    tenant_id: row.id,
    slug: row.slug,
    name: row.name,
    legal_name: row.legal_name,
    primary_contact_email: row.primary_contact_email,
    gstin: row.gstin,
    ui_config: row.ui_config,
    created_at: row.created_at,
  };
}

function mapOutlet(row: DbOutletRow): Outlet {
  return {
    outlet_id: row.id,
    tenant_id: row.tenant_id,
    name: row.name,
    code: row.code,
    profile: row.profile,
    address: row.address,
    phone: row.phone,
    gstin: row.gstin,
    settings: row.settings,
    ui_config: row.ui_config,
  };
}

function mapCategory(row: DbCategoryRow): Category {
  return {
    category_id: row.id,
    tenant_id: row.tenant_id,
    outlet_id: row.outlet_id,
    name: row.name,
    sort_order: row.sort_order,
  };
}

function mapProduct(row: DbProductRow): Product {
  const gst = Number(row.gst_rate) as GstRate;
  return {
    product_id: row.id,
    tenant_id: row.tenant_id,
    outlet_id: row.outlet_id,
    category_id: row.category_id,
    sku: row.sku,
    name: row.name,
    unit: row.sell_unit,
    sell_unit: row.sell_unit,
    is_weight_item: row.is_weight_item,
    price_inr: Number(row.price_inr),
    gst_rate: gst,
    cgst_rate: Number(row.cgst_rate),
    sgst_rate: Number(row.sgst_rate),
    stock_qty: Number(row.stock_qty),
    low_stock_threshold: Number(row.low_stock_threshold),
    wastage_qty_today: Number(row.wastage_qty_today),
    prep_note: row.prep_note ?? undefined,
    is_active: row.is_active,
  };
}

function mapCustomer(row: DbCustomerRow): Customer {
  return {
    customer_id: row.id,
    tenant_id: row.tenant_id,
    outlet_id: row.outlet_id,
    name: row.name,
    phone: row.phone,
    loyalty_points: row.loyalty_points,
    khata_balance: Number(row.khata_balance),
    notes: row.notes ?? undefined,
    last_visit_at: row.last_visit_at ?? undefined,
  };
}

function mapKhata(row: DbKhataRow): KhataTransaction {
  return {
    tx_id: row.id,
    tenant_id: row.tenant_id,
    outlet_id: row.outlet_id,
    customer_id: row.customer_id,
    type: row.type,
    amount: Number(row.amount),
    note: row.note ?? undefined,
    recorded_by_name: row.recorded_by_name,
    created_at: row.created_at,
  };
}

function mapOrder(row: DbOrderRow): Order {
  const items: OrderItem[] = (row.order_items ?? []).map((item) => ({
    order_item_id: item.id,
    order_id: item.order_id,
    tenant_id: item.tenant_id,
    outlet_id: item.outlet_id,
    product_id: item.product_id,
    sku: item.sku,
    product_name: item.product_name,
    qty: Number(item.qty),
    unit: item.sell_unit,
    unit_price: Number(item.unit_price),
    base_unit: item.base_unit ?? undefined,
    base_unit_price:
      item.base_unit_price !== null ? Number(item.base_unit_price) : undefined,
    prep_note: item.prep_note ?? undefined,
    discount_amount: Number(item.discount_amount),
    gst_rate: Number(item.gst_rate) as GstRate,
    taxable_amount: Number(item.taxable_amount),
    cgst_amount: Number(item.cgst_amount),
    sgst_amount: Number(item.sgst_amount),
    line_total: Number(item.line_total),
  }));

  const payments: Payment[] = (row.payments ?? []).map((p) => ({
    payment_id: p.id,
    order_id: p.order_id,
    tenant_id: p.tenant_id,
    outlet_id: p.outlet_id,
    mode: p.mode,
    amount: Number(p.amount),
    reference: p.reference ?? undefined,
    paid_at: p.paid_at,
  }));

  return {
    order_id: row.id,
    order_number: row.order_number,
    tenant_id: row.tenant_id,
    outlet_id: row.outlet_id,
    cashier_id: row.cashier_id ?? '',
    cashier_name: row.cashier_name,
    customer_id: row.customer_id ?? undefined,
    customer_name: row.customer_name ?? undefined,
    customer_phone: row.customer_phone ?? undefined,
    status: row.status,
    void_reason: row.void_reason ?? undefined,
    voided_at: row.voided_at ?? undefined,
    subtotal: Number(row.subtotal),
    item_discount_total: Number(row.item_discount_total),
    bill_discount: Number(row.bill_discount),
    taxable_total: Number(row.taxable_total),
    cgst_total: Number(row.cgst_total),
    sgst_total: Number(row.sgst_total),
    grand_total: Number(row.grand_total),
    created_at: row.created_at,
    items,
    payments,
  };
}

function mapShiftClosure(row: DbShiftClosureRow): ShiftReconciliation {
  return {
    reconciliation_id: row.id,
    tenant_id: row.tenant_id,
    outlet_id: row.outlet_id,
    closed_by_user_id: row.closed_by_user_id ?? '',
    closed_by_name: row.closed_by_name,
    shift_date: row.shift_date,
    opening_float: Number(row.opening_float),
    expected_cash: Number(row.expected_cash),
    counted_cash: Number(row.counted_cash),
    variance: Number(row.variance),
    upi_total: Number(row.upi_total),
    card_total: Number(row.card_total),
    completed_order_count: row.completed_order_count,
    voided_order_count: row.voided_order_count,
    notes: row.notes ?? undefined,
    closed_at: row.closed_at,
  };
}

function mapWastageLog(row: DbWastageLogRow): StockLogEntry {
  return {
    log_id: row.id,
    tenant_id: row.tenant_id,
    outlet_id: row.outlet_id,
    product_id: row.product_id,
    product_name: row.product_name,
    sku: row.sku,
    unit: row.sell_unit,
    entry_type: row.entry_type,
    reason: row.reason,
    qty_delta: Number(row.qty_delta),
    resulting_stock: Number(row.resulting_stock),
    notes: row.notes ?? undefined,
    logged_by_name: row.logged_by_name,
    logged_at: row.logged_at,
  };
}

function unwrap<T>(data: T | null, error: { message: string } | null, context: string): T {
  if (error) {
    throw new Error(`${context}: ${error.message}`);
  }
  if (data === null) {
    throw new Error(`${context}: Record not found or unauthorized.`);
  }
  return data;
}

export class SupabasePosRepository implements PosRepository {
  private async getAuthenticatedUserId(): Promise<string> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) {
      throw new Error('Authentication required. Please sign in to access tenant POS data.');
    }
    return data.user.id;
  }

  async listTenantsAndOutlets(): Promise<{ tenants: Tenant[]; outlets: Outlet[] }> {
    const supabase = getSupabaseClient();
    await this.getAuthenticatedUserId();

    const [tenantsRes, outletsRes] = await Promise.all([
      supabase.from('tenants').select('*').order('created_at', { ascending: true }),
      supabase.from('outlets').select('*').order('created_at', { ascending: true }),
    ]);

    const tenants = unwrap(tenantsRes.data as DbTenantRow[] | null, tenantsRes.error, 'Load tenants');
    const outlets = unwrap(outletsRes.data as DbOutletRow[] | null, outletsRes.error, 'Load outlets');

    return {
      tenants: tenants.map(mapTenant),
      outlets: outlets.map(mapOutlet),
    };
  }

  async getOutletSnapshot(scope: TenantContextScope): Promise<OutletSnapshot> {
    const supabase = getSupabaseClient();
    await this.getAuthenticatedUserId();

    const [
      tenantRes,
      outletRes,
      profilesRes,
      categoriesRes,
      productsRes,
      customersRes,
      khataRes,
      ordersRes,
      closuresRes,
      logsRes,
    ] = await Promise.all([
      supabase.from('tenants').select('*').eq('id', scope.tenant_id).single(),
      supabase
        .from('outlets')
        .select('*')
        .eq('id', scope.outlet_id)
        .eq('tenant_id', scope.tenant_id)
        .single(),
      supabase.from('profiles').select('id, tenant_id, default_outlet_id, full_name, role').eq('tenant_id', scope.tenant_id),
      supabase
        .from('categories')
        .select('*')
        .eq('tenant_id', scope.tenant_id)
        .eq('outlet_id', scope.outlet_id)
        .order('sort_order', { ascending: true }),
      supabase
        .from('products')
        .select('*')
        .eq('tenant_id', scope.tenant_id)
        .eq('outlet_id', scope.outlet_id)
        .order('name', { ascending: true }),
      supabase
        .from('customers')
        .select('*')
        .eq('tenant_id', scope.tenant_id)
        .eq('outlet_id', scope.outlet_id)
        .order('name', { ascending: true }),
      supabase
        .from('khata_transactions')
        .select('*')
        .eq('tenant_id', scope.tenant_id)
        .eq('outlet_id', scope.outlet_id)
        .order('created_at', { ascending: false })
        .limit(100),
      supabase
        .from('orders')
        .select('*, order_items(*), payments(*)')
        .eq('tenant_id', scope.tenant_id)
        .eq('outlet_id', scope.outlet_id)
        .order('created_at', { ascending: false })
        .limit(100),
      supabase
        .from('shift_closures')
        .select('*')
        .eq('tenant_id', scope.tenant_id)
        .eq('outlet_id', scope.outlet_id)
        .order('closed_at', { ascending: false })
        .limit(30),
      supabase
        .from('wastage_logs')
        .select('*')
        .eq('tenant_id', scope.tenant_id)
        .eq('outlet_id', scope.outlet_id)
        .order('logged_at', { ascending: false })
        .limit(100),
    ]);

    const tenant = mapTenant(unwrap(tenantRes.data as DbTenantRow | null, tenantRes.error, 'Load tenant'));
    const outlet = mapOutlet(unwrap(outletRes.data as DbOutletRow | null, outletRes.error, 'Load outlet'));
    const profiles = unwrap(profilesRes.data as DbProfileRow[] | null, profilesRes.error, 'Load staff profiles');

    const users: User[] = profiles.map((p) => ({
      user_id: p.id,
      tenant_id: p.tenant_id,
      outlet_id: p.default_outlet_id ?? scope.outlet_id,
      name: p.full_name,
      role: p.role,
      terminal_pin: '',
    }));

    return {
      tenant,
      outlet,
      users,
      categories: unwrap(categoriesRes.data as DbCategoryRow[] | null, categoriesRes.error, 'Load categories').map(mapCategory),
      products: unwrap(productsRes.data as DbProductRow[] | null, productsRes.error, 'Load products').map(mapProduct),
      customers: unwrap(customersRes.data as DbCustomerRow[] | null, customersRes.error, 'Load customers').map(mapCustomer),
      khata_transactions: unwrap(khataRes.data as DbKhataRow[] | null, khataRes.error, 'Load Khata ledger').map(mapKhata),
      orders: unwrap(ordersRes.data as DbOrderRow[] | null, ordersRes.error, 'Load orders').map(mapOrder),
      reconciliations: unwrap(closuresRes.data as DbShiftClosureRow[] | null, closuresRes.error, 'Load shift closures').map(mapShiftClosure),
      stock_logs: unwrap(logsRes.data as DbWastageLogRow[] | null, logsRes.error, 'Load stock logs').map(mapWastageLog),
      social_config: null,
      bot_rules: [],
      offer_broadcasts: [],
      sales_enquiries: [],
    };
  }

  async lookupCustomerByPhone(
    scope: TenantContextScope,
    phone: string
  ): Promise<Customer | null> {
    const normalized = phone.replace(/\D/g, '').trim();
    if (!normalized) return null;

    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('customers')
      .select('*')
      .eq('tenant_id', scope.tenant_id)
      .eq('outlet_id', scope.outlet_id)
      .ilike('phone', `%${normalized}%`)
      .limit(1)
      .maybeSingle();

    if (error) {
      throw new Error(`Customer lookup failed: ${error.message}`);
    }
    return data ? mapCustomer(data as DbCustomerRow) : null;
  }

  async upsertCustomer(input: UpsertCustomerInput): Promise<Customer> {
    const supabase = getSupabaseClient();
    const userId = await this.getAuthenticatedUserId();
    const cleanedPhone = input.phone.replace(/\D/g, '').trim();

    const { data: existing, error: lookupError } = await supabase
      .from('customers')
      .select('*')
      .eq('tenant_id', input.scope.tenant_id)
      .eq('outlet_id', input.scope.outlet_id)
      .eq('phone', cleanedPhone)
      .maybeSingle();

    if (lookupError) {
      throw new Error(`Customer lookup failed: ${lookupError.message}`);
    }

    if (existing) {
      const existingRow = existing as DbCustomerRow;
      const { data: updated, error: updateErr } = await supabase
        .from('customers')
        .update({
          name: input.name.trim() || existingRow.name,
          notes: input.notes !== undefined ? input.notes.trim() || null : existingRow.notes,
          last_visit_at: new Date().toISOString(),
        })
        .eq('id', existingRow.id)
        .eq('tenant_id', input.scope.tenant_id)
        .eq('outlet_id', input.scope.outlet_id)
        .select('*')
        .single();

      return mapCustomer(unwrap(updated as DbCustomerRow | null, updateErr, 'Update customer'));
    }

    const { data: created, error: insertErr } = await supabase
      .from('customers')
      .insert({
        tenant_id: input.scope.tenant_id,
        outlet_id: input.scope.outlet_id,
        name: input.name.trim(),
        phone: cleanedPhone,
        loyalty_points: 0,
        khata_balance: 0,
        notes: input.notes?.trim() || null,
        last_visit_at: new Date().toISOString(),
      })
      .select('*')
      .single();

    const mapped = mapCustomer(unwrap(created as DbCustomerRow | null, insertErr, 'Create customer'));

    const openingBalance = Math.max(0, roundPaise(input.opening_khata_balance ?? 0));
    if (openingBalance > 0) {
      await supabase.rpc('pos_record_khata_transaction', {
        p_tenant_id: input.scope.tenant_id,
        p_outlet_id: input.scope.outlet_id,
        p_customer_id: mapped.customer_id,
        p_type: 'credit_given',
        p_amount: openingBalance,
        p_note: 'Opening Khata balance',
        p_recorded_by_user_id: userId,
        p_recorded_by_name: 'Staff',
      });
      mapped.khata_balance = openingBalance;
    }

    return mapped;
  }

  async recordKhataTransaction(input: RecordKhataInput): Promise<KhataTransaction> {
    const supabase = getSupabaseClient();
    const userId = await this.getAuthenticatedUserId();

    const { data: txId, error } = await supabase.rpc('pos_record_khata_transaction', {
      p_tenant_id: input.scope.tenant_id,
      p_outlet_id: input.scope.outlet_id,
      p_customer_id: input.customer_id,
      p_type: input.type,
      p_amount: roundPaise(input.amount),
      p_note: input.note?.trim() || null,
      p_recorded_by_user_id: userId,
      p_recorded_by_name: input.recorded_by_name,
    });

    const id = unwrap(txId as string | null, error, 'Record Khata transaction');
    const rowRes = await supabase
      .from('khata_transactions')
      .select('*')
      .eq('id', id)
      .eq('tenant_id', input.scope.tenant_id)
      .eq('outlet_id', input.scope.outlet_id)
      .single();

    return mapKhata(unwrap(rowRes.data as DbKhataRow | null, rowRes.error, 'Fetch Khata transaction'));
  }

  async saveProduct(input: SaveProductInput): Promise<Product> {
    const supabase = getSupabaseClient();
    await this.getAuthenticatedUserId();

    const gstRate = input.gst_rate ?? 0;
    const halfGst = roundPaise(gstRate / 2);
    const cleanCode =
      input.name
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, '')
        .slice(0, 4) || 'ITEM';
    const payload = {
      category_id: input.category_id,
      sku: input.sku?.trim().toUpperCase() || `${cleanCode}-${Date.now().toString().slice(-4)}`,
      name: input.name.trim(),
      sell_unit: input.unit,
      is_weight_item: input.unit === 'kg' || input.unit === 'g',
      price_inr: Math.max(0, roundPaise(input.price_inr)),
      cgst_rate: halfGst,
      sgst_rate: roundPaise(gstRate - halfGst),
      stock_qty: Math.max(0, roundWeight(input.stock_qty ?? 0)),
      low_stock_threshold: Math.max(0, roundWeight(input.low_stock_threshold ?? 0)),
      prep_note: input.prep_note?.trim() || null,
      is_active: input.is_active,
    };

    if (input.product_id) {
      const res = await supabase
        .from('products')
        .update(payload)
        .eq('id', input.product_id)
        .eq('tenant_id', input.scope.tenant_id)
        .eq('outlet_id', input.scope.outlet_id)
        .select('*')
        .single();
      return mapProduct(unwrap(res.data as DbProductRow | null, res.error, 'Update product'));
    }

    const res = await supabase
      .from('products')
      .insert({
        ...payload,
        tenant_id: input.scope.tenant_id,
        outlet_id: input.scope.outlet_id,
      })
      .select('*')
      .single();
    return mapProduct(unwrap(res.data as DbProductRow | null, res.error, 'Create product'));
  }

  async createOrder(input: CreateOrderInput): Promise<Order> {
    const supabase = getSupabaseClient();
    await this.getAuthenticatedUserId();

    const rpcItems = input.items.map((item) => {
      const halfGst = roundPaise(item.gst_rate / 2);
      return {
        product_id: item.product_id,
        sku: item.sku,
        product_name: item.product_name,
        qty: item.qty,
        sell_unit: item.unit,
        unit_price: item.unit_price,
        base_unit: item.base_unit ?? item.unit,
        base_unit_price: item.base_unit_price ?? item.unit_price,
        prep_note: item.prep_note ?? null,
        discount_amount: item.discount_amount,
        cgst_rate: halfGst,
        sgst_rate: roundPaise(item.gst_rate - halfGst),
        taxable_amount: item.taxable_amount,
        cgst_amount: item.cgst_amount,
        sgst_amount: item.sgst_amount,
        line_total: item.line_total,
      };
    });

    const { data: orderId, error } = await supabase.rpc('pos_create_order', {
      p_tenant_id: input.scope.tenant_id,
      p_outlet_id: input.scope.outlet_id,
      p_cashier_id: input.cashier_id || null,
      p_cashier_name: input.cashier_name,
      p_customer_id: input.customer_id ?? null,
      p_customer_name: input.customer_name ?? null,
      p_customer_phone: input.customer_phone ?? null,
      p_subtotal: input.subtotal,
      p_item_discount_total: input.item_discount_total,
      p_bill_discount: input.bill_discount,
      p_taxable_total: input.taxable_total,
      p_cgst_total: input.cgst_total,
      p_sgst_total: input.sgst_total,
      p_grand_total: input.grand_total,
      p_items: rpcItems,
      p_payments: input.payments,
    });

    const createdId = unwrap(orderId as string | null, error, 'Create order');

    const orderRes = await supabase
      .from('orders')
      .select('*, order_items(*), payments(*)')
      .eq('id', createdId)
      .eq('tenant_id', input.scope.tenant_id)
      .eq('outlet_id', input.scope.outlet_id)
      .single();

    return mapOrder(unwrap(orderRes.data as DbOrderRow | null, orderRes.error, 'Fetch created order'));
  }

  async voidOrder(
    scope: TenantContextScope,
    orderId: string,
    reason: string
  ): Promise<Order> {
    const supabase = getSupabaseClient();
    await this.getAuthenticatedUserId();

    const { error } = await supabase.rpc('pos_void_order', {
      p_tenant_id: scope.tenant_id,
      p_outlet_id: scope.outlet_id,
      p_order_id: orderId,
      p_reason: reason,
    });

    if (error) {
      throw new Error(`Void order failed: ${error.message}`);
    }

    const orderRes = await supabase
      .from('orders')
      .select('*, order_items(*), payments(*)')
      .eq('id', orderId)
      .eq('tenant_id', scope.tenant_id)
      .eq('outlet_id', scope.outlet_id)
      .single();

    return mapOrder(unwrap(orderRes.data as DbOrderRow | null, orderRes.error, 'Fetch voided order'));
  }

  async updateOutletConfig(input: UpdateOutletDetailsInput): Promise<Outlet> {
    const supabase = getSupabaseClient();
    await this.getAuthenticatedUserId();

    const outletRes = await supabase
      .from('outlets')
      .update({
        name: input.name.trim(),
        address: input.address.trim(),
        phone: input.phone.trim(),
        gstin: input.gstin.trim().toUpperCase(),
        settings: input.settings,
        ui_config: input.ui_config,
      })
      .eq('id', input.scope.outlet_id)
      .eq('tenant_id', input.scope.tenant_id)
      .select('*')
      .single();

    return mapOutlet(unwrap(outletRes.data as DbOutletRow | null, outletRes.error, 'Update outlet config'));
  }

  async saveShiftReconciliation(
    input: SaveReconciliationInput
  ): Promise<ShiftReconciliation> {
    const supabase = getSupabaseClient();
    await this.getAuthenticatedUserId();

    const res = await supabase
      .from('shift_closures')
      .insert({
        tenant_id: input.scope.tenant_id,
        outlet_id: input.scope.outlet_id,
        closed_by_user_id: input.closed_by_user_id || null,
        closed_by_name: input.closed_by_name,
        shift_date: new Date().toISOString().slice(0, 10),
        opening_float: input.opening_float,
        expected_cash: input.expected_cash,
        counted_cash: input.counted_cash,
        variance: input.variance,
        upi_total: input.upi_total,
        card_total: input.card_total,
        completed_order_count: input.completed_order_count,
        voided_order_count: input.voided_order_count,
        notes: input.notes?.trim() || null,
      })
      .select('*')
      .single();

    return mapShiftClosure(unwrap(res.data as DbShiftClosureRow | null, res.error, 'Save shift closure'));
  }

  async logStockEntry(input: LogStockEntryInput): Promise<StockLogEntry> {
    const supabase = getSupabaseClient();
    const userId = await this.getAuthenticatedUserId();

    const { data: logId, error } = await supabase.rpc('pos_log_stock_entry', {
      p_tenant_id: input.scope.tenant_id,
      p_outlet_id: input.scope.outlet_id,
      p_product_id: input.product_id,
      p_entry_type: input.entry_type,
      p_reason: input.reason,
      p_qty: roundWeight(input.qty),
      p_notes: input.notes?.trim() || null,
      p_logged_by_user_id: userId,
      p_logged_by_name: input.logged_by_name,
    });

    const id = unwrap(logId as string | null, error, 'Log stock entry');

    const rowRes = await supabase
      .from('wastage_logs')
      .select('*')
      .eq('id', id)
      .eq('tenant_id', input.scope.tenant_id)
      .eq('outlet_id', input.scope.outlet_id)
      .single();

    return mapWastageLog(unwrap(rowRes.data as DbWastageLogRow | null, rowRes.error, 'Fetch stock log'));
  }

  async resolvePosTerminal(
    outletSlug: string,
    deviceId?: string
  ): Promise<TerminalResolution> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.rpc('resolve_pos_terminal', {
      p_outlet_slug: outletSlug,
      p_device_id: deviceId ?? null,
    });
    if (error || !data) {
      return { status: 'invalid_link' };
    }
    const res = data as {
      status: 'invalid_link' | 'paused' | 'device_blocked' | 'key_required' | 'pin_locked';
      device_block_reason?: 'no_device_approved' | 'different_device_bound' | 'pending_approval';
      current_device_id?: string;
      bound_device_label?: string;
      tenant?: DbTenantRow;
      outlet?: DbOutletRow;
      terminal?: Omit<OutletTerminal, 'access_token'>;
      staff?: SafeTerminalStaff[];
    };
    return {
      status: res.status,
      device_block_reason: res.device_block_reason,
      current_device_id: res.current_device_id,
      bound_device_label: res.bound_device_label,
      tenant: res.tenant ? mapTenant(res.tenant) : undefined,
      outlet: res.outlet ? mapOutlet(res.outlet) : undefined,
      terminal: res.terminal,
      staff: res.staff,
    };
  }

  async verifyTerminalAccessKey(
    outletSlug: string,
    accessKey: string,
    _deviceId?: string
  ): Promise<TerminalResolution> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.rpc('verify_terminal_access_key', {
      p_outlet_slug: outletSlug,
      p_access_key: accessKey,
    });
    if (error || !data) {
      throw new Error(error?.message || 'Incorrect 6-digit shop access key.');
    }
    const res = data as {
      status: 'invalid_link' | 'paused' | 'device_blocked' | 'key_required' | 'pin_locked';
      tenant?: DbTenantRow;
      outlet?: DbOutletRow;
      terminal?: Omit<OutletTerminal, 'access_token'>;
      staff?: SafeTerminalStaff[];
    };
    return {
      status: res.status,
      tenant: res.tenant ? mapTenant(res.tenant) : undefined,
      outlet: res.outlet ? mapOutlet(res.outlet) : undefined,
      terminal: res.terminal,
      staff: res.staff,
    };
  }

  async verifyTerminalPin(input: VerifyTerminalPinInput): Promise<SafeTerminalStaff> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.rpc('verify_terminal_pin', {
      p_outlet_slug: input.outlet_slug,
      p_access_token: input.access_token,
      p_pin: input.pin,
      p_user_id: input.user_id ?? null,
    });
    if (error || !data) {
      throw new Error(error?.message || 'Incorrect 4-digit PIN.');
    }
    return data as SafeTerminalStaff;
  }

  async resetDemoData(): Promise<void> {
    throw new Error('Demo data reset is only available in LocalStorage mode.');
  }
}
