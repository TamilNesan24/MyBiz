import { createSeedDatabase, PosDatabaseState } from '../data/seedData';
import {
  BotRule,
  Category,
  Customer,
  KhataTransaction,
  OfferBroadcast,
  Order,
  OrderItem,
  Outlet,
  OutletSnapshot,
  OutletTerminal,
  Payment,
  Product,
  SafeTerminalStaff,
  SalesEnquiry,
  ShiftReconciliation,
  SocialIntegrationConfig,
  StockLogEntry,
  SubscriptionPlan,
  Tenant,
  TenantContextScope,
  TerminalResolution,
  User,
  WhitelistedDevice,
} from '../types/pos';
import { roundPaise, roundWeight } from '../utils/currency';
import {
  ApproveWhitelistedDeviceInput,
  CreateOrderInput,
  CreateOutletForTenantInput,
  CreateSalesEnquiryInput,
  CreateTenantWithOutletInput,
  LogStockEntryInput,
  PosRepository,
  RecordKhataInput,
  RecordOrderReturnInput,
  RequestDeviceWhitelistInput,
  SaveBotRuleInput,
  SaveCategoryInput,
  SaveOutletTerminalInput,
  SaveProductInput,
  SaveReconciliationInput,
  SaveSocialConfigInput,
  SaveStaffMemberInput,
  SendOfferBroadcastInput,
  UpdateOutletDetailsInput,
  UpdateSalesEnquiryInput,
  UpdateTenantSubscriptionInput,
  UpsertCustomerInput,
  VerifyTerminalPinInput,
} from './posRepository';

const STORAGE_KEY = 'mybiz_pos_db_v4';

function generateId(prefix: string): string {
  const rand = Math.random().toString(36).substring(2, 7);
  return `${prefix}_${Date.now()}_${rand}`;
}

function generateTerminalToken(): string {
  const arr = new Uint32Array(1);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(arr);
  } else {
    arr[0] = Math.floor(Math.random() * 900000);
  }
  const sixDigit = 100000 + (arr[0] % 900000);
  return String(sixDigit);
}

function assertScopeMatch(
  record: { tenant_id: string; outlet_id: string },
  scope: TenantContextScope,
  entityName: string
): void {
  if (record.tenant_id !== scope.tenant_id || record.outlet_id !== scope.outlet_id) {
    throw new Error(
      `Tenant/Outlet isolation violation on ${entityName}: expected (${scope.tenant_id}, ${scope.outlet_id}), got (${record.tenant_id}, ${record.outlet_id})`
    );
  }
}

function delay(ms = 30): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class LocalStoragePosRepository implements PosRepository {
  private readDb(): PosDatabaseState {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const seed = createSeedDatabase();
        this.writeDb(seed);
        return seed;
      }
      const parsed = JSON.parse(raw) as PosDatabaseState;
      if (
        !parsed ||
        ![4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18].includes(parsed.version) ||
        !Array.isArray(parsed.tenants) ||
        !Array.isArray(parsed.outlets) ||
        !Array.isArray(parsed.khata_transactions)
      ) {
        const seed = createSeedDatabase();
        this.writeDb(seed);
        return seed;
      }
      if (parsed.version < 12) {
        const seed = createSeedDatabase();
        const seedTenantPlanMap = new Map(
          seed.tenants.map((t) => [t.tenant_id, t.plan ?? 'starter'])
        );
        parsed.outlets = parsed.outlets.map((o) =>
          o.outlet_id === 'outlet_hb_meat'
            ? {
                ...o,
                bannerUrl: '/assets/aistudio/2_22cb1e9e.png',
              }
            : o
        );
        parsed.tenants = parsed.tenants.map((t) => ({
          ...t,
          plan: t.plan ?? seedTenantPlanMap.get(t.tenant_id) ?? 'starter',
        }));
        if (!Array.isArray(parsed.social_configs)) {
          parsed.social_configs = seed.social_configs;
        }
        if (!Array.isArray(parsed.bot_rules)) {
          parsed.bot_rules = seed.bot_rules;
        }
        if (!Array.isArray(parsed.offer_broadcasts)) {
          parsed.offer_broadcasts = seed.offer_broadcasts;
        }
        if (!Array.isArray(parsed.sales_enquiries)) {
          parsed.sales_enquiries = seed.sales_enquiries;
        }

        const existingUserIds = new Set(parsed.users.map((u) => u.user_id));
        parsed.users = parsed.users.map((u) => ({
          ...u,
          is_active: u.is_active ?? true,
        }));
        for (const seedUser of seed.users) {
          if (!existingUserIds.has(seedUser.user_id)) {
            parsed.users.push(seedUser);
          }
        }

        const seedTermByOutlet = new Map(
          seed.outlet_terminals.map((t) => [t.outlet_id, t])
        );
        const existingTerms = Array.isArray(parsed.outlet_terminals)
          ? parsed.outlet_terminals.map((t) => ({
              ...t,
              access_token: /^\d{6}$/.test(t.access_token)
                ? t.access_token
                : (seedTermByOutlet.get(t.outlet_id)?.access_token ??
                  generateTerminalToken()),
            }))
          : [];
        const termOutletIds = new Set(existingTerms.map((t) => t.outlet_id));
        for (const seedTerm of seed.outlet_terminals) {
          if (!termOutletIds.has(seedTerm.outlet_id)) {
            existingTerms.push(seedTerm);
          }
        }
        parsed.outlet_terminals = existingTerms;

        parsed.version = 12;
        this.writeDb(parsed);
      }
      if (parsed.version < 16) {
        const seed = createSeedDatabase();
        const seedImageById = new Map(
          seed.products
            .filter((p) => Boolean(p.image_url))
            .map((p) => [p.product_id, p.image_url])
        );
        parsed.products = parsed.products.map((p) => ({
          ...p,
          image_url: p.image_url ?? seedImageById.get(p.product_id),
        }));
        parsed.outlets = [...parsed.outlets].sort((a, b) => {
          if (a.outlet_id === 'outlet_hb_fruit') return -1;
          if (b.outlet_id === 'outlet_hb_fruit') return 1;
          return 0;
        });
        parsed.outlets = parsed.outlets.map((o) => {
          if (o.outlet_id === 'outlet_hb_fruit') {
            return {
              ...o,
              code: 'HB-FV-01',
              settings: { ...o.settings, enable_wastage_log: false },
              ui_config: {
                ...o.ui_config,
                primaryColor: '#15803D',
                accentColor: '#16A34A',
                brandBadgeText: 'Hanifa Fresh',
              },
            };
          }
          if (o.outlet_id === 'outlet_hb_meat') {
            return {
              ...o,
              code: 'HB-MT-02',
              settings: { ...o.settings, enable_wastage_log: false },
            };
          }
          return o;
        });
        parsed.outlet_terminals = (parsed.outlet_terminals ?? seed.outlet_terminals)
          .map((t) => ({
            ...t,
            device_whitelist_enabled: t.device_whitelist_enabled ?? true,
            whitelisted_device: t.whitelisted_device ?? null,
            pending_device_requests: Array.isArray(t.pending_device_requests)
              ? t.pending_device_requests
              : [],
            allowed_modules: ['pos' as const],
          }))
          .sort((a, b) => {
            if (a.outlet_id === 'outlet_hb_fruit') return -1;
            if (b.outlet_id === 'outlet_hb_fruit') return 1;
            return 0;
          });
        parsed.version = 16;
        this.writeDb(parsed);
      }
      if (parsed.version < 17) {
        parsed.tenants = parsed.tenants.map((t) =>
          t.tenant_id === 'tenant_hanifabhai'
            ? { ...t, owner_name: 'Subaer', owner_phone: '9840944649' }
            : t
        );
        parsed.users = parsed.users.map((u) =>
          u.user_id === 'usr_hb_meat_01'
            ? { ...u, name: 'Subaer', role: 'owner', phone: '9840944649' }
            : u
        );
        const hasFruitOwner = parsed.users.some(
          (u) => u.outlet_id === 'outlet_hb_fruit' && u.role === 'owner'
        );
        if (!hasFruitOwner) {
          parsed.users.unshift({
            user_id: 'usr_hb_fruit_00',
            tenant_id: 'tenant_hanifabhai',
            outlet_id: 'outlet_hb_fruit',
            name: 'Subaer',
            role: 'owner',
            phone: '9840944649',
            terminal_pin: '4649',
            is_active: true,
          });
        }
        parsed.version = 17;
        this.writeDb(parsed);
      }
      if (parsed.version < 18) {
        const seed = createSeedDatabase();
        const seedTenantById = new Map(seed.tenants.map((t) => [t.tenant_id, t]));
        parsed.tenants = parsed.tenants.map((t) => {
          const seedT = seedTenantById.get(t.tenant_id);
          return {
            ...t,
            owner_name: t.owner_name ?? seedT?.owner_name,
            owner_phone: t.owner_phone ?? seedT?.owner_phone,
            owner_pin: t.owner_pin ?? seedT?.owner_pin ?? '4649',
            subscription_status: t.subscription_status ?? seedT?.subscription_status ?? 'trial',
            subscription_renews_at:
              t.subscription_renews_at ?? seedT?.subscription_renews_at,
          };
        });
        // Demo period: temporarily disable device/IP lock restriction on terminals
        parsed.outlet_terminals = (parsed.outlet_terminals ?? seed.outlet_terminals).map(
          (t) => ({
            ...t,
            device_whitelist_enabled: false,
          })
        );
        parsed.version = 18;
        this.writeDb(parsed);
      }
      return parsed;
    } catch {
      const seed = createSeedDatabase();
      this.writeDb(seed);
      return seed;
    }
  }

  private writeDb(db: PosDatabaseState): void {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  }

  async listTenantsAndOutlets(): Promise<{ tenants: Tenant[]; outlets: Outlet[] }> {
    await delay(20);
    const db = this.readDb();
    return {
      tenants: db.tenants,
      outlets: db.outlets,
    };
  }

  async getOutletSnapshot(scope: TenantContextScope): Promise<OutletSnapshot> {
    await delay(35);
    const db = this.readDb();

    const tenant = db.tenants.find((t) => t.tenant_id === scope.tenant_id);
    if (!tenant) {
      throw new Error(`Tenant not found: ${scope.tenant_id}`);
    }

    const outlet = db.outlets.find(
      (o) => o.outlet_id === scope.outlet_id && o.tenant_id === scope.tenant_id
    );
    if (!outlet) {
      throw new Error(`Outlet ${scope.outlet_id} not found for tenant ${scope.tenant_id}`);
    }

    const matchesScope = (r: { tenant_id: string; outlet_id: string }) =>
      r.tenant_id === scope.tenant_id && r.outlet_id === scope.outlet_id;

    return {
      tenant,
      outlet,
      users: db.users.filter(matchesScope),
      categories: db.categories
        .filter(matchesScope)
        .sort((a, b) => a.sort_order - b.sort_order),
      products: db.products.filter(matchesScope),
      customers: db.customers.filter(matchesScope),
      khata_transactions: db.khata_transactions
        .filter(matchesScope)
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()),
      orders: db.orders
        .filter(matchesScope)
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()),
      reconciliations: db.reconciliations
        .filter(matchesScope)
        .sort((a, b) => new Date(b.closed_at).getTime() - new Date(a.closed_at).getTime()),
      stock_logs: db.stock_logs
        .filter(matchesScope)
        .sort((a, b) => new Date(b.logged_at).getTime() - new Date(a.logged_at).getTime()),
      social_config: db.social_configs.find(matchesScope) ?? null,
      bot_rules: db.bot_rules.filter(matchesScope),
      offer_broadcasts: db.offer_broadcasts
        .filter(matchesScope)
        .sort((a, b) => new Date(b.sent_at).getTime() - new Date(a.sent_at).getTime()),
      sales_enquiries: db.sales_enquiries
        .filter(matchesScope)
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()),
      terminal: db.outlet_terminals.find(matchesScope) ?? null,
    };
  }

  async lookupCustomerByPhone(
    scope: TenantContextScope,
    phone: string
  ): Promise<Customer | null> {
    await delay(25);
    const normalized = phone.replace(/\D/g, '').trim();
    if (!normalized) return null;

    const db = this.readDb();
    const found = db.customers.find(
      (c) =>
        c.tenant_id === scope.tenant_id &&
        c.outlet_id === scope.outlet_id &&
        c.phone.replace(/\D/g, '').includes(normalized)
    );
    return found ?? null;
  }

  async upsertCustomer(input: UpsertCustomerInput): Promise<Customer> {
    await delay(25);
    const db = this.readDb();
    const cleanedPhone = input.phone.replace(/\D/g, '').trim();
    const existingIdx = db.customers.findIndex(
      (c) =>
        c.tenant_id === input.scope.tenant_id &&
        c.outlet_id === input.scope.outlet_id &&
        c.phone.replace(/\D/g, '') === cleanedPhone
    );

    if (existingIdx >= 0) {
      const updated: Customer = {
        ...db.customers[existingIdx],
        name: input.name.trim() || db.customers[existingIdx].name,
        notes: input.notes !== undefined ? input.notes.trim() : db.customers[existingIdx].notes,
        last_visit_at: new Date().toISOString(),
      };
      db.customers[existingIdx] = updated;
      this.writeDb(db);
      return updated;
    }

    const openingBalance = Math.max(0, roundPaise(input.opening_khata_balance ?? 0));
    const created: Customer = {
      customer_id: generateId('cus'),
      tenant_id: input.scope.tenant_id,
      outlet_id: input.scope.outlet_id,
      name: input.name.trim(),
      phone: cleanedPhone,
      loyalty_points: 0,
      khata_balance: openingBalance,
      notes: input.notes?.trim() || undefined,
      last_visit_at: new Date().toISOString(),
    };
    db.customers.push(created);

    if (openingBalance > 0) {
      db.khata_transactions.unshift({
        tx_id: generateId('kh'),
        tenant_id: input.scope.tenant_id,
        outlet_id: input.scope.outlet_id,
        customer_id: created.customer_id,
        type: 'credit_given',
        amount: openingBalance,
        note: 'Opening Khata balance',
        recorded_by_name: 'Staff',
        created_at: new Date().toISOString(),
      });
    }

    this.writeDb(db);
    return created;
  }

  async recordKhataTransaction(input: RecordKhataInput): Promise<KhataTransaction> {
    await delay(35);
    const db = this.readDb();
    const customer = db.customers.find((c) => c.customer_id === input.customer_id);
    if (!customer) {
      throw new Error('Customer party not found.');
    }
    assertScopeMatch(customer, input.scope, 'Customer');

    const safeAmount = Math.max(0, roundPaise(input.amount));
    if (safeAmount <= 0) {
      throw new Error('Amount must be greater than zero.');
    }

    if (input.type === 'credit_given') {
      customer.khata_balance = roundPaise(customer.khata_balance + safeAmount);
    } else {
      customer.khata_balance = Math.max(0, roundPaise(customer.khata_balance - safeAmount));
    }

    const tx: KhataTransaction = {
      tx_id: generateId('kh'),
      tenant_id: input.scope.tenant_id,
      outlet_id: input.scope.outlet_id,
      customer_id: customer.customer_id,
      type: input.type,
      amount: safeAmount,
      note: input.note?.trim() || undefined,
      recorded_by_name: input.recorded_by_name,
      created_at: new Date().toISOString(),
    };

    db.khata_transactions.unshift(tx);
    this.writeDb(db);
    return tx;
  }

  async saveProduct(input: SaveProductInput): Promise<Product> {
    await delay(35);
    const db = this.readDb();

    if (input.product_id) {
      const idx = db.products.findIndex((p) => p.product_id === input.product_id);
      if (idx < 0) {
        throw new Error('Product not found.');
      }
      assertScopeMatch(db.products[idx], input.scope, 'Product');

      const updated: Product = {
        ...db.products[idx],
        category_id: input.category_id,
        sku: input.sku?.trim().toUpperCase() || db.products[idx].sku,
        name: input.name.trim(),
        unit: input.unit,
        price_inr: Math.max(0, roundPaise(input.price_inr)),
        gst_rate: input.gst_rate ?? db.products[idx].gst_rate ?? 0,
        stock_qty: Math.max(0, roundWeight(input.stock_qty ?? db.products[idx].stock_qty ?? 0)),
        low_stock_threshold: Math.max(
          0,
          roundWeight(input.low_stock_threshold ?? db.products[idx].low_stock_threshold ?? 0)
        ),
        prep_note: input.prep_note?.trim() || undefined,
        image_url:
          input.image_url !== undefined
            ? input.image_url.trim()
            : db.products[idx].image_url,
        is_active: input.is_active,
      };
      db.products[idx] = updated;
      this.writeDb(db);
      return updated;
    }

    const cleanCode = input.name
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '')
      .slice(0, 4) || 'ITEM';
    const autoSku =
      input.sku?.trim().toUpperCase() ||
      `${cleanCode}-${String(db.products.length + 1).padStart(2, '0')}`;

    const created: Product = {
      product_id: generateId('prd'),
      tenant_id: input.scope.tenant_id,
      outlet_id: input.scope.outlet_id,
      category_id: input.category_id,
      sku: autoSku,
      name: input.name.trim(),
      unit: input.unit,
      price_inr: Math.max(0, roundPaise(input.price_inr)),
      gst_rate: input.gst_rate ?? 0,
      stock_qty: Math.max(0, roundWeight(input.stock_qty ?? 0)),
      low_stock_threshold: Math.max(0, roundWeight(input.low_stock_threshold ?? 0)),
      wastage_qty_today: 0,
      prep_note: input.prep_note?.trim() || undefined,
      image_url: input.image_url?.trim() || undefined,
      is_active: input.is_active,
    };
    db.products.unshift(created);
    this.writeDb(db);
    return created;
  }

  async deleteProduct(scope: TenantContextScope, productId: string): Promise<void> {
    await delay(30);
    const db = this.readDb();
    const idx = db.products.findIndex((p) => p.product_id === productId);
    if (idx < 0) return;
    assertScopeMatch(db.products[idx], scope, 'Product');
    db.products.splice(idx, 1);
    this.writeDb(db);
  }

  async createCategory(input: SaveCategoryInput): Promise<Category> {
    await delay(25);
    const db = this.readDb();
    const cleanName = input.name.trim();
    if (!cleanName) {
      throw new Error('Enter a group name.');
    }
    const existing = db.categories.find(
      (c) =>
        c.tenant_id === input.scope.tenant_id &&
        c.outlet_id === input.scope.outlet_id &&
        c.name.toLowerCase() === cleanName.toLowerCase()
    );
    if (existing) {
      return existing;
    }
    const scopedCats = db.categories.filter(
      (c) => c.tenant_id === input.scope.tenant_id && c.outlet_id === input.scope.outlet_id
    );
    const created: Category = {
      category_id: generateId('cat'),
      tenant_id: input.scope.tenant_id,
      outlet_id: input.scope.outlet_id,
      name: cleanName,
      sort_order: scopedCats.length + 1,
    };
    db.categories.push(created);
    this.writeDb(db);
    return created;
  }

  async createOrder(input: CreateOrderInput): Promise<Order> {
    await delay(45);
    const db = this.readDb();

    const outlet = db.outlets.find(
      (o) => o.outlet_id === input.scope.outlet_id && o.tenant_id === input.scope.tenant_id
    );
    if (!outlet) {
      throw new Error('Active outlet not found.');
    }

    const now = new Date().toISOString();
    const orderId = generateId('ord');

    const outletOrders = db.orders.filter(
      (o) => o.tenant_id === input.scope.tenant_id && o.outlet_id === input.scope.outlet_id
    );
    const prefix = outlet.code.split('-')[1] || 'POS';
    const seq = String(outletOrders.length + 101).padStart(4, '0');
    const orderNumber = `${prefix}-${new Date().getFullYear()}-${seq}`;

    const orderItems: OrderItem[] = input.items.map((item) => {
      const product = db.products.find((p) => p.product_id === item.product_id);
      if (product) {
        assertScopeMatch(product, input.scope, 'Product');
        // Inventory is handled manually by the shop owner, so billing never decrements or blocks on stock.
      }
      return {
        ...item,
        order_item_id: generateId('oi'),
        order_id: orderId,
        tenant_id: input.scope.tenant_id,
        outlet_id: input.scope.outlet_id,
      };
    });

    const payments: Payment[] = input.payments.map((p) => ({
      ...p,
      payment_id: generateId('pay'),
      order_id: orderId,
      tenant_id: input.scope.tenant_id,
      outlet_id: input.scope.outlet_id,
      paid_at: now,
    }));

    if (input.customer_id) {
      const cust = db.customers.find((c) => c.customer_id === input.customer_id);
      if (cust) {
        assertScopeMatch(cust, input.scope, 'Customer');
        cust.loyalty_points += Math.floor(input.grand_total / 100);
        cust.last_visit_at = now;
      }
    }

    const newOrder: Order = {
      order_id: orderId,
      order_number: orderNumber,
      tenant_id: input.scope.tenant_id,
      outlet_id: input.scope.outlet_id,
      cashier_id: input.cashier_id,
      cashier_name: input.cashier_name,
      customer_id: input.customer_id,
      customer_name: input.customer_name,
      customer_phone: input.customer_phone,
      status: 'completed',
      subtotal: input.subtotal,
      item_discount_total: input.item_discount_total,
      bill_discount: input.bill_discount,
      taxable_total: input.taxable_total,
      cgst_total: input.cgst_total,
      sgst_total: input.sgst_total,
      grand_total: input.grand_total,
      created_at: now,
      sale_date: (() => {
        const d = new Date(now);
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${y}-${m}-${day}`;
      })(),
      items: orderItems,
      payments,
    };

    db.orders.unshift(newOrder);
    this.writeDb(db);
    return newOrder;
  }

  async voidOrder(scope: TenantContextScope, orderId: string, reason: string): Promise<Order> {
    await delay(40);
    const db = this.readDb();
    const order = db.orders.find((o) => o.order_id === orderId);
    if (!order) {
      throw new Error('Order not found.');
    }
    assertScopeMatch(order, scope, 'Order');

    if (order.status === 'voided') {
      return order;
    }

    order.status = 'voided';
    order.void_reason = reason.trim() || 'Cancelled bill';
    order.voided_at = new Date().toISOString();

    this.writeDb(db);
    return order;
  }

  async recordOrderDelivery(
    scope: TenantContextScope,
    orderId: string,
    channel: 'print' | 'whatsapp'
  ): Promise<Order> {
    await delay(20);
    const db = this.readDb();
    const order = db.orders.find((o) => o.order_id === orderId);
    if (!order) {
      throw new Error('Order not found.');
    }
    assertScopeMatch(order, scope, 'Order');
    const now = new Date().toISOString();
    if (!order.sale_date) {
      const d = new Date(order.created_at);
      order.sale_date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }
    if (channel === 'print') {
      order.printed_at = now;
      order.print_count = (order.print_count ?? 0) + 1;
    } else {
      order.whatsapp_shared_at = now;
    }
    this.writeDb(db);
    return order;
  }

  async recordOrderReturn(input: RecordOrderReturnInput): Promise<Order> {
    await delay(30);
    const db = this.readDb();
    const order = db.orders.find((o) => o.order_id === input.order_id);
    if (!order) {
      throw new Error('Bill not found.');
    }
    assertScopeMatch(order, input.scope, 'Order');
    if (order.status !== 'completed') {
      throw new Error('Cancelled bills cannot be refunded or exchanged.');
    }

    const elapsedMs = Date.now() - new Date(order.created_at).getTime();
    if (elapsedMs > 24 * 60 * 60 * 1000) {
      throw new Error('The 24-hour refund/exchange window has closed for this bill.');
    }

    const existingReturns = order.returns ?? [];
    for (const ret of input.returned_items) {
      const origLine = order.items.find((i) => i.order_item_id === ret.order_item_id);
      if (!origLine) {
        throw new Error(`Item "${ret.product_name}" was not found on this bill.`);
      }
      const alreadyReturned = existingReturns.reduce((sum, r) => {
        const match = r.returned_items.find(
          (ri) => ri.order_item_id === ret.order_item_id
        );
        return sum + (match ? match.qty : 0);
      }, 0);
      if (ret.qty <= 0 || ret.qty > Number((origLine.qty - alreadyReturned).toFixed(3)) + 0.0001) {
        throw new Error(`Invalid return quantity for ${ret.product_name}.`);
      }
    }

    const now = new Date();
    const returnDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
      2,
      '0'
    )}-${String(now.getDate()).padStart(2, '0')}`;

    const record = {
      return_id: generateId('ret'),
      order_id: order.order_id,
      type: input.type,
      return_date: returnDate,
      created_at: now.toISOString(),
      processed_by_name: input.processed_by_name,
      reason: input.reason.trim() || (input.type === 'exchange' ? 'Exchange' : 'Refund'),
      payment_mode: input.payment_mode,
      returned_items: input.returned_items,
      return_total: input.return_total,
      replacement_item: input.replacement_item,
      net_adjustment: input.net_adjustment,
    };

    order.returns = [...existingReturns, record];
    this.writeDb(db);
    return order;
  }

  async updateOutletConfig(input: UpdateOutletDetailsInput): Promise<Outlet> {
    await delay(35);
    const db = this.readDb();
    const outletIdx = db.outlets.findIndex(
      (o) => o.outlet_id === input.scope.outlet_id && o.tenant_id === input.scope.tenant_id
    );
    if (outletIdx < 0) {
      throw new Error('Outlet not found.');
    }

    const updated: Outlet = {
      ...db.outlets[outletIdx],
      name: input.name.trim(),
      address: input.address.trim(),
      phone: input.phone.trim(),
      gstin: input.gstin.trim().toUpperCase(),
      settings: { ...input.settings },
      ui_config: { ...input.ui_config },
    };
    db.outlets[outletIdx] = updated;

    // Also update tenant default ui_config if desired so tenant branding reflects edits
    const tenantIdx = db.tenants.findIndex((t) => t.tenant_id === input.scope.tenant_id);
    if (tenantIdx >= 0) {
      db.tenants[tenantIdx] = {
        ...db.tenants[tenantIdx],
        ui_config: { ...input.ui_config },
      };
    }

    this.writeDb(db);
    return updated;
  }

  async saveShiftReconciliation(
    input: SaveReconciliationInput
  ): Promise<ShiftReconciliation> {
    await delay(40);
    const db = this.readDb();
    const now = new Date().toISOString();
    const record: ShiftReconciliation = {
      reconciliation_id: generateId('rec'),
      tenant_id: input.scope.tenant_id,
      outlet_id: input.scope.outlet_id,
      closed_by_user_id: input.closed_by_user_id,
      closed_by_name: input.closed_by_name,
      shift_date: now.slice(0, 10),
      opening_float: input.opening_float,
      expected_cash: input.expected_cash,
      counted_cash: input.counted_cash,
      variance: input.variance,
      upi_total: input.upi_total,
      card_total: input.card_total,
      completed_order_count: input.completed_order_count,
      voided_order_count: input.voided_order_count,
      notes: input.notes?.trim() || undefined,
      closed_at: now,
    };
    db.reconciliations.unshift(record);
    this.writeDb(db);
    return record;
  }

  async logStockEntry(input: LogStockEntryInput): Promise<StockLogEntry> {
    await delay(35);
    const db = this.readDb();

    const outlet = db.outlets.find(
      (o) => o.outlet_id === input.scope.outlet_id && o.tenant_id === input.scope.tenant_id
    );
    if (!outlet) {
      throw new Error('Active outlet not found.');
    }
    if (!outlet.settings.enable_wastage_log) {
      throw new Error('Stock & Wastage log is disabled for this outlet.');
    }

    const product = db.products.find((p) => p.product_id === input.product_id);
    if (!product) {
      throw new Error('Product not found.');
    }
    assertScopeMatch(product, input.scope, 'Product');

    const safeQty = Math.max(0, roundWeight(input.qty));
    let qtyDelta = 0;

    if (input.entry_type === 'opening_stock') {
      qtyDelta = roundWeight(safeQty - product.stock_qty);
      product.stock_qty = safeQty;
    } else if (input.entry_type === 'supplier_arrival') {
      qtyDelta = safeQty;
      product.stock_qty = roundWeight(product.stock_qty + safeQty);
    } else {
      const actualLoss = Math.min(product.stock_qty, safeQty);
      qtyDelta = roundWeight(-actualLoss);
      product.stock_qty = Math.max(0, roundWeight(product.stock_qty - safeQty));
      product.wastage_qty_today = roundWeight(product.wastage_qty_today + safeQty);
    }

    const entry: StockLogEntry = {
      log_id: generateId('stk'),
      tenant_id: input.scope.tenant_id,
      outlet_id: input.scope.outlet_id,
      product_id: product.product_id,
      product_name: product.name,
      sku: product.sku,
      unit: product.unit,
      entry_type: input.entry_type,
      reason: input.reason,
      qty_delta: qtyDelta,
      resulting_stock: product.stock_qty,
      notes: input.notes?.trim() || undefined,
      logged_by_name: input.logged_by_name,
      logged_at: new Date().toISOString(),
    };

    db.stock_logs.unshift(entry);
    this.writeDb(db);
    return entry;
  }

  async updateTenantPlan(tenantId: string, plan: SubscriptionPlan): Promise<Tenant> {
    await delay(30);
    const db = this.readDb();
    const idx = db.tenants.findIndex((t) => t.tenant_id === tenantId);
    if (idx < 0) {
      throw new Error(`Tenant not found: ${tenantId}`);
    }
    const updated: Tenant = {
      ...db.tenants[idx],
      plan,
    };
    db.tenants[idx] = updated;
    this.writeDb(db);
    return updated;
  }

  async saveSocialConfig(input: SaveSocialConfigInput): Promise<SocialIntegrationConfig> {
    await delay(30);
    const db = this.readDb();
    const idx = db.social_configs.findIndex(
      (c) =>
        c.tenant_id === input.scope.tenant_id && c.outlet_id === input.scope.outlet_id
    );
    const record: SocialIntegrationConfig = {
      tenant_id: input.scope.tenant_id,
      outlet_id: input.scope.outlet_id,
      is_whatsapp_connected: input.is_whatsapp_connected,
      whatsapp_number: input.whatsapp_number.trim(),
      whatsapp_display_name: input.whatsapp_display_name.trim(),
      instagram_handle: input.instagram_handle?.trim() || undefined,
      facebook_page: input.facebook_page?.trim() || undefined,
      auto_reply_enabled: input.auto_reply_enabled,
      send_bill_receipt_on_wa: input.send_bill_receipt_on_wa,
      welcome_bot_message: input.welcome_bot_message.trim(),
      away_bot_message: input.away_bot_message.trim(),
      updated_at: new Date().toISOString(),
    };
    if (idx >= 0) {
      db.social_configs[idx] = record;
    } else {
      db.social_configs.push(record);
    }
    this.writeDb(db);
    return record;
  }

  async saveBotRule(input: SaveBotRuleInput): Promise<BotRule> {
    await delay(30);
    const db = this.readDb();
    if (input.rule_id) {
      const idx = db.bot_rules.findIndex((r) => r.rule_id === input.rule_id);
      if (idx < 0) {
        throw new Error('Bot rule not found.');
      }
      assertScopeMatch(db.bot_rules[idx], input.scope, 'BotRule');
      const updated: BotRule = {
        ...db.bot_rules[idx],
        trigger_keyword: input.trigger_keyword.trim(),
        channel: input.channel,
        reply_template: input.reply_template.trim(),
        is_active: input.is_active,
      };
      db.bot_rules[idx] = updated;
      this.writeDb(db);
      return updated;
    }

    const created: BotRule = {
      rule_id: generateId('bot'),
      tenant_id: input.scope.tenant_id,
      outlet_id: input.scope.outlet_id,
      trigger_keyword: input.trigger_keyword.trim(),
      channel: input.channel,
      reply_template: input.reply_template.trim(),
      is_active: input.is_active,
      hits_today: 0,
    };
    db.bot_rules.unshift(created);
    this.writeDb(db);
    return created;
  }

  async sendOfferBroadcast(input: SendOfferBroadcastInput): Promise<OfferBroadcast> {
    await delay(40);
    const db = this.readDb();
    const created: OfferBroadcast = {
      broadcast_id: generateId('brd'),
      tenant_id: input.scope.tenant_id,
      outlet_id: input.scope.outlet_id,
      title: input.title.trim(),
      channel: input.channel,
      audience: input.audience,
      message_body: input.message_body.trim(),
      discount_code: input.discount_code?.trim().toUpperCase() || undefined,
      valid_until: input.valid_until,
      recipient_count: input.recipient_count,
      sent_by_name: input.sent_by_name,
      sent_at: new Date().toISOString(),
    };
    db.offer_broadcasts.unshift(created);
    this.writeDb(db);
    return created;
  }

  async createSalesEnquiry(input: CreateSalesEnquiryInput): Promise<SalesEnquiry> {
    await delay(30);
    const db = this.readDb();
    const now = new Date().toISOString();

    // Match any active bot rule for auto-reply simulation
    const msgLower = input.message.toLowerCase();
    const matchingRule = db.bot_rules.find((r) => {
      if (
        r.tenant_id !== input.scope.tenant_id ||
        r.outlet_id !== input.scope.outlet_id ||
        !r.is_active
      ) {
        return false;
      }
      if (r.channel !== 'all' && r.channel !== input.channel) {
        return false;
      }
      return r.trigger_keyword
        .split(',')
        .map((k) => k.trim().toLowerCase())
        .some((kw) => kw && msgLower.includes(kw));
    });

    if (matchingRule) {
      matchingRule.hits_today += 1;
    }

    const config = db.social_configs.find(
      (c) =>
        c.tenant_id === input.scope.tenant_id && c.outlet_id === input.scope.outlet_id
    );
    const autoReplied =
      input.bot_replied ?? Boolean(config?.auto_reply_enabled || matchingRule);
    const replyText =
      input.last_reply_text?.trim() ||
      matchingRule?.reply_template ||
      (config?.auto_reply_enabled ? config.welcome_bot_message : undefined);

    const created: SalesEnquiry = {
      enquiry_id: generateId('enq'),
      tenant_id: input.scope.tenant_id,
      outlet_id: input.scope.outlet_id,
      customer_name: input.customer_name.trim(),
      phone_or_handle: input.phone_or_handle.trim(),
      channel: input.channel,
      message: input.message.trim(),
      requested_items_summary: input.requested_items_summary?.trim() || undefined,
      estimated_value_inr: Math.max(0, roundPaise(input.estimated_value_inr)),
      status: autoReplied && matchingRule ? 'quoted' : 'new',
      bot_replied: autoReplied,
      last_reply_text: replyText,
      created_at: now,
      updated_at: now,
    };

    db.sales_enquiries.unshift(created);
    this.writeDb(db);
    return created;
  }

  async updateSalesEnquiry(input: UpdateSalesEnquiryInput): Promise<SalesEnquiry> {
    await delay(25);
    const db = this.readDb();
    const idx = db.sales_enquiries.findIndex((e) => e.enquiry_id === input.enquiry_id);
    if (idx < 0) {
      throw new Error('Sales enquiry not found.');
    }
    assertScopeMatch(db.sales_enquiries[idx], input.scope, 'SalesEnquiry');
    const updated: SalesEnquiry = {
      ...db.sales_enquiries[idx],
      status: input.status,
      last_reply_text:
        input.reply_text !== undefined
          ? input.reply_text.trim()
          : db.sales_enquiries[idx].last_reply_text,
      updated_at: new Date().toISOString(),
    };
    db.sales_enquiries[idx] = updated;
    this.writeDb(db);
    return updated;
  }

  async listTenantTerminals(
    tenantId: string
  ): Promise<{ terminals: OutletTerminal[]; staff: User[] }> {
    await delay(20);
    const db = this.readDb();
    return {
      terminals: db.outlet_terminals.filter((t) => t.tenant_id === tenantId),
      staff: db.users
        .filter((u) => u.tenant_id === tenantId)
        .map((u) => ({ ...u, is_active: u.is_active ?? true })),
    };
  }

  async saveOutletTerminal(input: SaveOutletTerminalInput): Promise<OutletTerminal> {
    await delay(30);
    const db = this.readDb();
    const outlet = db.outlets.find(
      (o) =>
        o.tenant_id === input.scope.tenant_id && o.outlet_id === input.scope.outlet_id
    );
    if (!outlet) {
      throw new Error('Outlet not found for terminal update.');
    }

    const idx = db.outlet_terminals.findIndex(
      (t) =>
        t.tenant_id === input.scope.tenant_id && t.outlet_id === input.scope.outlet_id
    );
    const allowedModules: OutletTerminal['allowed_modules'] = ['pos'];

    if (idx >= 0) {
      const updated: OutletTerminal = {
        ...db.outlet_terminals[idx],
        terminal_label: input.terminal_label.trim() || db.outlet_terminals[idx].terminal_label,
        is_enabled: input.is_enabled,
        require_pin: input.require_pin,
        device_whitelist_enabled: input.device_whitelist_enabled,
        allowed_modules: allowedModules,
      };
      db.outlet_terminals[idx] = updated;
      this.writeDb(db);
      return updated;
    }

    const slug = outlet.code.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const created: OutletTerminal = {
      terminal_id: generateId('term'),
      tenant_id: input.scope.tenant_id,
      outlet_id: input.scope.outlet_id,
      outlet_slug: slug,
      terminal_label: input.terminal_label.trim() || `${outlet.name} Counter`,
      access_token: generateTerminalToken(),
      is_enabled: input.is_enabled,
      require_pin: input.require_pin,
      device_whitelist_enabled: input.device_whitelist_enabled,
      whitelisted_device: null,
      pending_device_requests: [],
      allowed_modules: allowedModules,
      last_rotated_at: new Date().toISOString(),
      created_at: new Date().toISOString(),
    };
    db.outlet_terminals.push(created);
    this.writeDb(db);
    return created;
  }

  async rotateTerminalToken(scope: TenantContextScope): Promise<OutletTerminal> {
    await delay(30);
    const db = this.readDb();
    const idx = db.outlet_terminals.findIndex(
      (t) => t.tenant_id === scope.tenant_id && t.outlet_id === scope.outlet_id
    );
    if (idx < 0) {
      throw new Error('Terminal endpoint not found for this outlet.');
    }
    const current = db.outlet_terminals[idx];
    const updated: OutletTerminal = {
      ...current,
      access_token: generateTerminalToken(),
      last_rotated_at: new Date().toISOString(),
    };
    db.outlet_terminals[idx] = updated;
    this.writeDb(db);
    return updated;
  }

  async saveStaffMember(input: SaveStaffMemberInput): Promise<User> {
    await delay(30);
    const cleanPin = input.terminal_pin.trim();
    if (!/^\d{4}$/.test(cleanPin)) {
      throw new Error('Cashier terminal PIN must be exactly 4 digits.');
    }
    const cleanName = input.name.trim();
    if (!cleanName) {
      throw new Error('Staff name is required.');
    }

    const db = this.readDb();
    if (input.user_id) {
      const idx = db.users.findIndex((u) => u.user_id === input.user_id);
      if (idx < 0) {
        throw new Error('Staff member not found.');
      }
      assertScopeMatch(db.users[idx], input.scope, 'User');
      const updated: User = {
        ...db.users[idx],
        name: cleanName,
        role: input.role,
        terminal_pin: cleanPin,
        is_active: input.is_active,
      };
      db.users[idx] = updated;
      this.writeDb(db);
      return updated;
    }

    const created: User = {
      user_id: generateId('usr'),
      tenant_id: input.scope.tenant_id,
      outlet_id: input.scope.outlet_id,
      name: cleanName,
      role: input.role,
      terminal_pin: cleanPin,
      is_active: input.is_active,
    };
    db.users.push(created);
    this.writeDb(db);
    return created;
  }

  async approveWhitelistedDevice(
    input: ApproveWhitelistedDeviceInput
  ): Promise<OutletTerminal> {
    await delay(30);
    const cleanDeviceId = input.device_id.trim().toUpperCase();
    if (!/^MBZ-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(cleanDeviceId)) {
      throw new Error('Device ID must follow the format MBZ-XXXX-XXXX-XXXX.');
    }
    const db = this.readDb();
    const idx = db.outlet_terminals.findIndex(
      (t) => t.tenant_id === input.scope.tenant_id && t.outlet_id === input.scope.outlet_id
    );
    if (idx < 0) {
      throw new Error('Terminal endpoint not found for this shop.');
    }
    const now = new Date().toISOString();
    const current = db.outlet_terminals[idx];
    const approvedDevice: WhitelistedDevice = {
      device_id: cleanDeviceId,
      label: input.label.trim() || 'Shop Counter Computer',
      browser_summary: input.browser_summary.trim() || 'Authorized Workstation',
      status: 'approved',
      registered_at: now,
      approved_at: now,
      last_seen_at: now,
    };
    // Strictly replace any prior device so only ONE computer can ever operate this POS.
    const updated: OutletTerminal = {
      ...current,
      device_whitelist_enabled: true,
      whitelisted_device: approvedDevice,
      pending_device_requests: (current.pending_device_requests ?? []).filter(
        (d) => d.device_id.toUpperCase() !== cleanDeviceId
      ),
    };
    db.outlet_terminals[idx] = updated;
    this.writeDb(db);
    return updated;
  }

  async revokeWhitelistedDevice(scope: TenantContextScope): Promise<OutletTerminal> {
    await delay(25);
    const db = this.readDb();
    const idx = db.outlet_terminals.findIndex(
      (t) => t.tenant_id === scope.tenant_id && t.outlet_id === scope.outlet_id
    );
    if (idx < 0) {
      throw new Error('Terminal endpoint not found for this shop.');
    }
    const updated: OutletTerminal = {
      ...db.outlet_terminals[idx],
      whitelisted_device: null,
    };
    db.outlet_terminals[idx] = updated;
    this.writeDb(db);
    return updated;
  }

  async dismissDeviceRequest(
    scope: TenantContextScope,
    deviceId: string
  ): Promise<OutletTerminal> {
    await delay(20);
    const db = this.readDb();
    const idx = db.outlet_terminals.findIndex(
      (t) => t.tenant_id === scope.tenant_id && t.outlet_id === scope.outlet_id
    );
    if (idx < 0) {
      throw new Error('Terminal endpoint not found for this shop.');
    }
    const cleanId = deviceId.trim().toUpperCase();
    const current = db.outlet_terminals[idx];
    const updated: OutletTerminal = {
      ...current,
      pending_device_requests: (current.pending_device_requests ?? []).filter(
        (d) => d.device_id.toUpperCase() !== cleanId
      ),
    };
    db.outlet_terminals[idx] = updated;
    this.writeDb(db);
    return updated;
  }

  async resolvePosTerminal(
    outletSlug: string,
    deviceId?: string
  ): Promise<TerminalResolution> {
    await delay(25);
    const cleanSlug = outletSlug.trim().toLowerCase();
    if (!cleanSlug) {
      return { status: 'invalid_link' };
    }

    const db = this.readDb();
    const termIdx = db.outlet_terminals.findIndex(
      (t) => t.outlet_slug.toLowerCase() === cleanSlug
    );

    if (termIdx < 0) {
      return { status: 'invalid_link' };
    }

    const terminal = db.outlet_terminals[termIdx];
    const tenant = db.tenants.find((t) => t.tenant_id === terminal.tenant_id);
    const outlet = db.outlets.find(
      (o) => o.tenant_id === terminal.tenant_id && o.outlet_id === terminal.outlet_id
    );

    if (!tenant || !outlet) {
      return { status: 'invalid_link' };
    }

    const { access_token: _redacted, ...safeTerminal } = terminal;

    if (!terminal.is_enabled) {
      return {
        status: 'paused',
        tenant,
        outlet,
        terminal: safeTerminal,
      };
    }

    const cleanDeviceId = deviceId?.trim().toUpperCase();
    if (terminal.device_whitelist_enabled) {
      const bound = terminal.whitelisted_device;
      const isApprovedMatch =
        bound &&
        bound.status === 'approved' &&
        Boolean(cleanDeviceId) &&
        bound.device_id.toUpperCase() === cleanDeviceId;

      if (!isApprovedMatch) {
        const isPending = Boolean(
          cleanDeviceId &&
            (terminal.pending_device_requests ?? []).some(
              (req) => req.device_id.toUpperCase() === cleanDeviceId
            )
        );
        return {
          status: 'device_blocked',
          device_block_reason: isPending
            ? 'pending_approval'
            : bound
              ? 'different_device_bound'
              : 'no_device_approved',
          current_device_id: cleanDeviceId,
          bound_device_label: bound?.label,
          tenant,
          outlet,
          terminal: safeTerminal,
        };
      }

      db.outlet_terminals[termIdx] = {
        ...terminal,
        whitelisted_device: {
          ...bound,
          last_seen_at: new Date().toISOString(),
        },
      };
      this.writeDb(db);
    }

    return {
      status: 'key_required',
      tenant,
      outlet,
      terminal: safeTerminal,
      current_device_id: cleanDeviceId,
    };
  }

  async requestDeviceWhitelist(
    input: RequestDeviceWhitelistInput
  ): Promise<TerminalResolution> {
    await delay(30);
    const cleanSlug = input.outlet_slug.trim().toLowerCase();
    const cleanDeviceId = input.device_id.trim().toUpperCase();
    if (!/^MBZ-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(cleanDeviceId)) {
      throw new Error('Invalid device identifier.');
    }

    const db = this.readDb();
    const termIdx = db.outlet_terminals.findIndex(
      (t) => t.outlet_slug.toLowerCase() === cleanSlug
    );
    if (termIdx < 0) {
      throw new Error('Shop POS endpoint not found.');
    }

    const terminal = db.outlet_terminals[termIdx];
    const now = new Date().toISOString();
    const existingPending = terminal.pending_device_requests ?? [];
    const nextPending: WhitelistedDevice[] = [
      {
        device_id: cleanDeviceId,
        label: input.label.trim() || 'Shop Counter PC',
        browser_summary: input.browser_summary.trim() || 'Browser Workstation',
        status: 'pending',
        registered_at: now,
        last_seen_at: now,
      },
      ...existingPending.filter((d) => d.device_id.toUpperCase() !== cleanDeviceId),
    ];

    db.outlet_terminals[termIdx] = {
      ...terminal,
      pending_device_requests: nextPending,
    };
    this.writeDb(db);
    return this.resolvePosTerminal(cleanSlug, cleanDeviceId);
  }

  async verifyTerminalAccessKey(
    outletSlug: string,
    accessKey: string,
    deviceId?: string
  ): Promise<TerminalResolution> {
    await delay(35);
    const cleanSlug = outletSlug.trim().toLowerCase();
    const cleanKey = accessKey.trim();
    if (!/^\d{6}$/.test(cleanKey)) {
      throw new Error('Enter a valid 6-digit shop access key.');
    }

    const db = this.readDb();
    const termIdx = db.outlet_terminals.findIndex(
      (t) =>
        t.outlet_slug.toLowerCase() === cleanSlug && t.access_token === cleanKey
    );

    if (termIdx < 0) {
      throw new Error('Incorrect 6-digit access key for this shop POS link.');
    }

    const terminal = db.outlet_terminals[termIdx];
    if (!terminal.is_enabled) {
      throw new Error('This shop POS terminal is currently paused by the owner.');
    }

    if (terminal.device_whitelist_enabled) {
      const bound = terminal.whitelisted_device;
      if (
        !bound ||
        bound.status !== 'approved' ||
        !deviceId ||
        bound.device_id.toUpperCase() !== deviceId.trim().toUpperCase()
      ) {
        throw new Error('This computer is not whitelisted for this POS terminal.');
      }
    }

    const tenant = db.tenants.find((t) => t.tenant_id === terminal.tenant_id);
    const outlet = db.outlets.find(
      (o) => o.tenant_id === terminal.tenant_id && o.outlet_id === terminal.outlet_id
    );

    if (!tenant || !outlet) {
      throw new Error('Shop configuration not found.');
    }

    const { access_token: _redacted, ...safeTerminal } = terminal;
    const staff: SafeTerminalStaff[] = db.users
      .filter(
        (u) =>
          u.tenant_id === terminal.tenant_id &&
          (u.outlet_id === terminal.outlet_id || u.role === 'owner') &&
          (u.is_active ?? true)
      )
      .map((u) => ({
        user_id: u.user_id,
        tenant_id: u.tenant_id,
        outlet_id: terminal.outlet_id,
        name: u.name,
        role: u.role,
        is_active: u.is_active ?? true,
      }));

    if (!terminal.require_pin && staff.length > 0) {
      db.outlet_terminals[termIdx] = {
        ...terminal,
        last_used_at: new Date().toISOString(),
        last_cashier_name: staff[0].name,
      };
      this.writeDb(db);
    }

    return {
      status: 'pin_locked',
      tenant,
      outlet,
      terminal: safeTerminal,
      staff,
    };
  }

  async verifyTerminalPin(input: VerifyTerminalPinInput): Promise<SafeTerminalStaff> {
    await delay(40);
    const cleanPin = input.pin.trim();
    if (!/^\d{4}$/.test(cleanPin)) {
      throw new Error('Enter a valid 4-digit cashier PIN.');
    }

    const db = this.readDb();
    const termIdx = db.outlet_terminals.findIndex(
      (t) =>
        t.outlet_slug.toLowerCase() === input.outlet_slug.trim().toLowerCase() &&
        t.access_token === input.access_token.trim()
    );
    if (termIdx < 0) {
      throw new Error('Terminal link is invalid or has been revoked by the owner.');
    }

    const terminal = db.outlet_terminals[termIdx];
    if (!terminal.is_enabled) {
      throw new Error('This shop POS terminal is currently paused by the owner.');
    }

    if (terminal.device_whitelist_enabled) {
      const bound = terminal.whitelisted_device;
      if (
        !bound ||
        bound.status !== 'approved' ||
        !input.device_id ||
        bound.device_id.toUpperCase() !== input.device_id.trim().toUpperCase()
      ) {
        throw new Error('This computer is not whitelisted for this POS terminal.');
      }
    }

    const matchedUser = db.users.find(
      (u) =>
        u.tenant_id === terminal.tenant_id &&
        (u.outlet_id === terminal.outlet_id || u.role === 'owner') &&
        (u.is_active ?? true) &&
        (!input.user_id || u.user_id === input.user_id) &&
        u.terminal_pin === cleanPin
    );

    if (!matchedUser) {
      throw new Error('Incorrect 4-digit PIN for this shop terminal.');
    }

    db.outlet_terminals[termIdx] = {
      ...terminal,
      last_used_at: new Date().toISOString(),
      last_cashier_name: matchedUser.name,
      whitelisted_device: terminal.whitelisted_device
        ? {
            ...terminal.whitelisted_device,
            last_seen_at: new Date().toISOString(),
          }
        : null,
    };
    this.writeDb(db);

    return {
      user_id: matchedUser.user_id,
      tenant_id: matchedUser.tenant_id,
      outlet_id: terminal.outlet_id,
      name: matchedUser.name,
      role: matchedUser.role,
      is_active: matchedUser.is_active ?? true,
    };
  }

  async updateTenantSubscription(input: UpdateTenantSubscriptionInput): Promise<Tenant> {
    await delay(25);
    const db = this.readDb();
    const idx = db.tenants.findIndex((t) => t.tenant_id === input.tenant_id);
    if (idx < 0) {
      throw new Error('Business account not found.');
    }
    const updated: Tenant = {
      ...db.tenants[idx],
      plan: input.plan,
      subscription_status: input.status ?? db.tenants[idx].subscription_status ?? 'active',
      subscription_renews_at:
        input.renews_at ?? db.tenants[idx].subscription_renews_at,
    };
    db.tenants[idx] = updated;
    this.writeDb(db);
    return updated;
  }

  async createTenantWithOutlet(
    input: CreateTenantWithOutletInput
  ): Promise<{ tenant: Tenant; outlet: Outlet; terminal: OutletTerminal }> {
    await delay(40);
    const cleanPhone = input.owner_phone.replace(/\D/g, '').slice(-10);
    const cleanPin = input.owner_pin.replace(/\D/g, '').slice(0, 4);
    const businessName = input.business_name.trim();
    const ownerName = input.owner_name.trim();
    const shopName = input.shop_name.trim() || businessName;

    if (!businessName) throw new Error('Business name is required.');
    if (!ownerName) throw new Error('Owner name is required.');
    if (cleanPhone.length !== 10) {
      throw new Error('Please enter a valid 10-digit mobile number.');
    }
    if (cleanPin.length !== 4) {
      throw new Error('Please set a 4-digit sign-in code.');
    }

    const db = this.readDb();
    const phoneTaken = db.tenants.some(
      (t) => (t.owner_phone ?? '').replace(/\D/g, '').slice(-10) === cleanPhone
    );
    if (phoneTaken) {
      throw new Error(
        `Mobile number ${cleanPhone} is already registered. Sign in with it to add another branch.`
      );
    }

    const now = new Date();
    const trialEnds = new Date(now);
    trialEnds.setDate(trialEnds.getDate() + 7);

    const slugBase =
      businessName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '')
        .slice(0, 14) || 'shop';
    const tenantSlug = db.tenants.some((t) => t.slug === slugBase)
      ? `${slugBase}${Math.floor(10 + Math.random() * 89)}`
      : slugBase;
    const tenantId = generateId('tenant');
    const primaryColor = input.primary_color || '#15803D';

    const tenant: Tenant = {
      tenant_id: tenantId,
      slug: tenantSlug,
      name: businessName,
      legal_name: businessName,
      owner_name: ownerName,
      owner_phone: cleanPhone,
      owner_pin: cleanPin,
      primary_contact_email: input.email?.trim() || `${tenantSlug}@mybiz.in`,
      plan: input.plan,
      subscription_status: 'trial',
      subscription_renews_at: trialEnds.toISOString(),
      ui_config: {
        primaryColor,
        accentColor: '#16A34A',
        brandBadgeText: businessName,
        showSidebarBadges: true,
        defaultBillingMode: 'pos_grid',
      },
      created_at: now.toISOString(),
    };

    db.tenants.push(tenant);
    this.writeDb(db);

    const { outlet, terminal } = await this.createOutletForTenant({
      tenant_id: tenantId,
      shop_name: shopName,
      shop_address: input.shop_address.trim(),
      phone: cleanPhone,
      profile: input.profile,
      primary_color: primaryColor,
    });

    return { tenant, outlet, terminal };
  }

  async createOutletForTenant(
    input: CreateOutletForTenantInput
  ): Promise<{ outlet: Outlet; terminal: OutletTerminal }> {
    await delay(35);
    const db = this.readDb();
    const tenant = db.tenants.find((t) => t.tenant_id === input.tenant_id);
    if (!tenant) {
      throw new Error('Business account not found.');
    }

    const shopName = input.shop_name.trim();
    if (!shopName) throw new Error('Shop name is required.');

    const existingCount = db.outlets.filter(
      (o) => o.tenant_id === tenant.tenant_id
    ).length;
    const shortPrefix =
      tenant.slug.replace(/[^a-z0-9]/gi, '').slice(0, 3).toUpperCase() || 'SHP';
    const seq = String(existingCount + 1).padStart(2, '0');
    const code = `${shortPrefix}-S${seq}`;
    const baseOutletSlug = `${shortPrefix.toLowerCase()}-s${seq}`;
    const outletSlug = db.outlet_terminals.some(
      (t) => t.outlet_slug.toLowerCase() === baseOutletSlug
    )
      ? `${baseOutletSlug}-${Math.floor(10 + Math.random() * 89)}`
      : baseOutletSlug;

    const outletId = generateId('outlet');
    const primaryColor = input.primary_color || tenant.ui_config.primaryColor || '#15803D';
    const isWeight = input.profile === 'retail_weight';
    const isRestaurant = input.profile === 'restaurant';
    const nowIso = new Date().toISOString();

    const outlet: Outlet = {
      outlet_id: outletId,
      tenant_id: tenant.tenant_id,
      name: shopName,
      code,
      profile: input.profile,
      tagline: isWeight
        ? 'Fresh daily weighing & billing'
        : isRestaurant
          ? 'Fast counter & takeaway billing'
          : 'Simple retail billing',
      address: input.shop_address.trim() || 'Shop Address',
      phone: input.phone.trim() || tenant.owner_phone || '',
      gstin: tenant.gstin || '',
      settings: {
        enable_weight_units: isWeight,
        enable_wastage_log: false,
        enable_kot: isRestaurant,
        enable_tables: false,
        receipt_width: '80mm',
        default_gst_rate: 0,
        tax_inclusive: true,
        receipt_footer_note: `Thank you for shopping at ${shopName}!`,
      },
      ui_config: {
        ...tenant.ui_config,
        primaryColor,
        brandBadgeText: shopName,
      },
    };

    const ownerUser: User = {
      user_id: generateId('usr_owner'),
      tenant_id: tenant.tenant_id,
      outlet_id: outletId,
      name: tenant.owner_name || 'Owner',
      role: 'owner',
      phone: tenant.owner_phone,
      terminal_pin: tenant.owner_pin || '4649',
      is_active: true,
    };

    const defaultCategories = isWeight
      ? ['Fresh Vegetables', 'Fresh Fruits', 'Daily Greens']
      : isRestaurant
        ? ['Main Dishes', 'Snacks & Sides', 'Drinks']
        : ['Popular Items', 'Essentials'];

    const createdCategories: Category[] = defaultCategories.map((name, idx) => ({
      category_id: generateId('cat'),
      tenant_id: tenant.tenant_id,
      outlet_id: outletId,
      name,
      sort_order: idx + 1,
    }));

    const terminal: OutletTerminal = {
      terminal_id: generateId('term'),
      tenant_id: tenant.tenant_id,
      outlet_id: outletId,
      outlet_slug: outletSlug,
      terminal_label: `${shopName} Counter`,
      access_token: generateTerminalToken(),
      is_enabled: true,
      require_pin: true,
      // Demo period: temporarily allow any computer/IP until owner enables 1-PC lock
      device_whitelist_enabled: false,
      whitelisted_device: null,
      pending_device_requests: [],
      allowed_modules: ['pos'],
      last_rotated_at: nowIso,
      created_at: nowIso,
    };

    db.outlets.push(outlet);
    db.users.push(ownerUser);
    db.categories.push(...createdCategories);
    db.outlet_terminals.push(terminal);
    db.social_configs.push({
      tenant_id: tenant.tenant_id,
      outlet_id: outletId,
      is_whatsapp_connected: false,
      whatsapp_number: input.phone.trim() || tenant.owner_phone || '',
      whatsapp_display_name: shopName,
      auto_reply_enabled: false,
      send_bill_receipt_on_wa: true,
      welcome_bot_message: `Welcome to ${shopName}! Message us for today’s rates.`,
      away_bot_message: `Thanks for messaging ${shopName}. We’ll reply shortly.`,
      updated_at: nowIso,
    });

    this.writeDb(db);
    return { outlet, terminal };
  }

  async resetDemoData(): Promise<void> {
    await delay(35);
    const seed = createSeedDatabase();
    this.writeDb(seed);
  }
}

export const posRepository: PosRepository = new LocalStoragePosRepository();
