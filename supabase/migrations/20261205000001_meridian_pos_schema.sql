-- Meridian POS: Multi-Tenant & Outlet PostgreSQL Schema (Supabase)
-- Strict tenant_id + outlet_id isolation with composite foreign keys and fractional weight precision.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Tenants (Client Organizations)
CREATE TABLE IF NOT EXISTS public.tenants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9-]+$'),
  name text NOT NULL,
  legal_name text NOT NULL DEFAULT '',
  primary_contact_email text NOT NULL DEFAULT '',
  gstin text NOT NULL DEFAULT '',
  ui_config jsonb NOT NULL DEFAULT '{
    "primaryColor": "#0f766e",
    "accentColor": "#059669",
    "logoUrl": null,
    "brandBadgeText": "",
    "showSidebarBadges": true,
    "defaultBillingMode": "pos_grid"
  }'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Outlets (Storefronts / Branches belonging to a Tenant)
CREATE TABLE IF NOT EXISTS public.outlets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  code text NOT NULL,
  name text NOT NULL,
  profile text NOT NULL CHECK (profile IN ('retail_weight', 'restaurant', 'general_retail')),
  address text NOT NULL DEFAULT '',
  phone text NOT NULL DEFAULT '',
  gstin text NOT NULL DEFAULT '',
  settings jsonb NOT NULL DEFAULT '{
    "enable_weight_units": false,
    "enable_wastage_log": false,
    "enable_kot": false,
    "enable_tables": false,
    "receipt_width": "80mm",
    "default_gst_rate": 5,
    "tax_inclusive": false,
    "receipt_footer_note": ""
  }'::jsonb,
  ui_config jsonb NOT NULL DEFAULT '{
    "primaryColor": "#0f766e",
    "accentColor": "#059669",
    "logoUrl": null,
    "brandBadgeText": "",
    "showSidebarBadges": true,
    "defaultBillingMode": "pos_grid"
  }'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, tenant_id),
  UNIQUE (tenant_id, code)
);

CREATE INDEX IF NOT EXISTS idx_outlets_tenant_id
  ON public.outlets (tenant_id);

-- 3. Staff Profiles (Linked 1:1 to Supabase auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  default_outlet_id uuid,
  authorized_outlet_ids uuid[] DEFAULT NULL,
  full_name text NOT NULL,
  role text NOT NULL CHECK (role IN ('owner', 'manager', 'cashier')),
  terminal_pin_hash text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_profiles_default_outlet_tenant
    FOREIGN KEY (default_outlet_id, tenant_id)
    REFERENCES public.outlets(id, tenant_id)
    ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_profiles_tenant_outlet
  ON public.profiles (tenant_id, default_outlet_id);

-- 4. Categories (Strictly scoped to tenant_id + outlet_id)
CREATE TABLE IF NOT EXISTS public.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  outlet_id uuid NOT NULL,
  name text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_categories_outlet
    FOREIGN KEY (outlet_id, tenant_id)
    REFERENCES public.outlets(id, tenant_id)
    ON DELETE CASCADE,
  UNIQUE (id, tenant_id, outlet_id)
);

CREATE INDEX IF NOT EXISTS idx_categories_tenant_outlet_sort
  ON public.categories (tenant_id, outlet_id, sort_order);

-- 5. Products (Supports fractional weights via numeric(12,3) and CGST/SGST slabs)
CREATE TABLE IF NOT EXISTS public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  outlet_id uuid NOT NULL,
  category_id uuid NOT NULL,
  sku text NOT NULL,
  name text NOT NULL,
  sell_unit text NOT NULL CHECK (
    sell_unit IN ('kg', 'g', 'piece', 'dozen', 'pack', 'pcs', 'plate', 'portion', 'glass')
  ),
  is_weight_item boolean NOT NULL DEFAULT false,
  price_inr numeric(12,2) NOT NULL CHECK (price_inr >= 0),
  cgst_rate numeric(5,2) NOT NULL DEFAULT 0 CHECK (cgst_rate >= 0),
  sgst_rate numeric(5,2) NOT NULL DEFAULT 0 CHECK (sgst_rate >= 0),
  gst_rate numeric(5,2) GENERATED ALWAYS AS (cgst_rate + sgst_rate) STORED,
  stock_qty numeric(12,3) NOT NULL DEFAULT 0 CHECK (stock_qty >= 0),
  low_stock_threshold numeric(12,3) NOT NULL DEFAULT 0 CHECK (low_stock_threshold >= 0),
  wastage_qty_today numeric(12,3) NOT NULL DEFAULT 0 CHECK (wastage_qty_today >= 0),
  prep_note text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_products_outlet
    FOREIGN KEY (outlet_id, tenant_id)
    REFERENCES public.outlets(id, tenant_id)
    ON DELETE CASCADE,
  CONSTRAINT fk_products_category
    FOREIGN KEY (category_id, tenant_id, outlet_id)
    REFERENCES public.categories(id, tenant_id, outlet_id)
    ON DELETE RESTRICT,
  UNIQUE (id, tenant_id, outlet_id),
  UNIQUE (tenant_id, outlet_id, sku)
);

CREATE INDEX IF NOT EXISTS idx_products_tenant_outlet_active
  ON public.products (tenant_id, outlet_id, is_active);

CREATE INDEX IF NOT EXISTS idx_products_tenant_outlet_category
  ON public.products (tenant_id, outlet_id, category_id);

-- 6. Customers / Parties (with Khata balance)
CREATE TABLE IF NOT EXISTS public.customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  outlet_id uuid NOT NULL,
  name text NOT NULL,
  phone text NOT NULL,
  loyalty_points integer NOT NULL DEFAULT 0 CHECK (loyalty_points >= 0),
  khata_balance numeric(12,2) NOT NULL DEFAULT 0 CHECK (khata_balance >= 0),
  notes text,
  last_visit_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_customers_outlet
    FOREIGN KEY (outlet_id, tenant_id)
    REFERENCES public.outlets(id, tenant_id)
    ON DELETE CASCADE,
  UNIQUE (id, tenant_id, outlet_id),
  UNIQUE (tenant_id, outlet_id, phone)
);

CREATE INDEX IF NOT EXISTS idx_customers_tenant_outlet_phone
  ON public.customers (tenant_id, outlet_id, phone);

-- 7. Khata Ledger Transactions
CREATE TABLE IF NOT EXISTS public.khata_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  outlet_id uuid NOT NULL,
  customer_id uuid NOT NULL,
  type text NOT NULL CHECK (type IN ('credit_given', 'payment_received')),
  amount numeric(12,2) NOT NULL CHECK (amount > 0),
  note text,
  recorded_by_user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  recorded_by_name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_khata_customer
    FOREIGN KEY (customer_id, tenant_id, outlet_id)
    REFERENCES public.customers(id, tenant_id, outlet_id)
    ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_khata_tenant_outlet_created
  ON public.khata_transactions (tenant_id, outlet_id, created_at DESC);

-- 8. Orders
CREATE TABLE IF NOT EXISTS public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number text NOT NULL,
  tenant_id uuid NOT NULL,
  outlet_id uuid NOT NULL,
  cashier_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  cashier_name text NOT NULL,
  customer_id uuid,
  customer_name text,
  customer_phone text,
  status text NOT NULL DEFAULT 'completed' CHECK (status IN ('completed', 'voided')),
  void_reason text,
  voided_at timestamptz,
  subtotal numeric(12,2) NOT NULL CHECK (subtotal >= 0),
  item_discount_total numeric(12,2) NOT NULL DEFAULT 0 CHECK (item_discount_total >= 0),
  bill_discount numeric(12,2) NOT NULL DEFAULT 0 CHECK (bill_discount >= 0),
  taxable_total numeric(12,2) NOT NULL CHECK (taxable_total >= 0),
  cgst_total numeric(12,2) NOT NULL DEFAULT 0 CHECK (cgst_total >= 0),
  sgst_total numeric(12,2) NOT NULL DEFAULT 0 CHECK (sgst_total >= 0),
  grand_total numeric(12,2) NOT NULL CHECK (grand_total >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_orders_outlet
    FOREIGN KEY (outlet_id, tenant_id)
    REFERENCES public.outlets(id, tenant_id)
    ON DELETE CASCADE,
  CONSTRAINT fk_orders_customer
    FOREIGN KEY (customer_id, tenant_id, outlet_id)
    REFERENCES public.customers(id, tenant_id, outlet_id)
    ON DELETE SET NULL,
  UNIQUE (id, tenant_id, outlet_id),
  UNIQUE (tenant_id, outlet_id, order_number)
);

CREATE INDEX IF NOT EXISTS idx_orders_tenant_outlet_created
  ON public.orders (tenant_id, outlet_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_orders_tenant_outlet_status
  ON public.orders (tenant_id, outlet_id, status);

-- 9. Order Line Items (Preserves measured fractional weight + unit rate snapshot)
CREATE TABLE IF NOT EXISTS public.order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL,
  tenant_id uuid NOT NULL,
  outlet_id uuid NOT NULL,
  product_id uuid NOT NULL,
  sku text NOT NULL,
  product_name text NOT NULL,
  qty numeric(12,3) NOT NULL CHECK (qty > 0),
  sell_unit text NOT NULL CHECK (
    sell_unit IN ('kg', 'g', 'piece', 'dozen', 'pack', 'pcs', 'plate', 'portion', 'glass')
  ),
  unit_price numeric(12,2) NOT NULL CHECK (unit_price >= 0),
  base_unit text,
  base_unit_price numeric(12,2),
  prep_note text,
  discount_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  cgst_rate numeric(5,2) NOT NULL DEFAULT 0 CHECK (cgst_rate >= 0),
  sgst_rate numeric(5,2) NOT NULL DEFAULT 0 CHECK (sgst_rate >= 0),
  gst_rate numeric(5,2) GENERATED ALWAYS AS (cgst_rate + sgst_rate) STORED,
  taxable_amount numeric(12,2) NOT NULL CHECK (taxable_amount >= 0),
  cgst_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (cgst_amount >= 0),
  sgst_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (sgst_amount >= 0),
  line_total numeric(12,2) NOT NULL CHECK (line_total >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_order_items_order
    FOREIGN KEY (order_id, tenant_id, outlet_id)
    REFERENCES public.orders(id, tenant_id, outlet_id)
    ON DELETE CASCADE,
  CONSTRAINT fk_order_items_product
    FOREIGN KEY (product_id, tenant_id, outlet_id)
    REFERENCES public.products(id, tenant_id, outlet_id)
    ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_order_items_tenant_outlet_order
  ON public.order_items (tenant_id, outlet_id, order_id);

-- 10. Payments (Supports split tender across Cash, UPI, Card)
CREATE TABLE IF NOT EXISTS public.payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL,
  tenant_id uuid NOT NULL,
  outlet_id uuid NOT NULL,
  mode text NOT NULL CHECK (mode IN ('cash', 'upi', 'card')),
  amount numeric(12,2) NOT NULL CHECK (amount > 0),
  reference text,
  paid_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_payments_order
    FOREIGN KEY (order_id, tenant_id, outlet_id)
    REFERENCES public.orders(id, tenant_id, outlet_id)
    ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_payments_tenant_outlet_order
  ON public.payments (tenant_id, outlet_id, order_id);

-- 11. Wastage & Perishable Stock Movement Logs
CREATE TABLE IF NOT EXISTS public.wastage_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  outlet_id uuid NOT NULL,
  product_id uuid NOT NULL,
  product_name text NOT NULL,
  sku text NOT NULL,
  sell_unit text NOT NULL,
  entry_type text NOT NULL CHECK (entry_type IN ('opening_stock', 'supplier_arrival', 'wastage')),
  reason text NOT NULL,
  qty_delta numeric(12,3) NOT NULL,
  resulting_stock numeric(12,3) NOT NULL CHECK (resulting_stock >= 0),
  notes text,
  logged_by_user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  logged_by_name text NOT NULL,
  logged_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_wastage_logs_product
    FOREIGN KEY (product_id, tenant_id, outlet_id)
    REFERENCES public.products(id, tenant_id, outlet_id)
    ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_wastage_logs_tenant_outlet_logged
  ON public.wastage_logs (tenant_id, outlet_id, logged_at DESC);

-- 12. Shift Closures / End-of-Day Cash Reconciliations
CREATE TABLE IF NOT EXISTS public.shift_closures (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  outlet_id uuid NOT NULL,
  closed_by_user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  closed_by_name text NOT NULL,
  shift_date date NOT NULL DEFAULT CURRENT_DATE,
  opening_float numeric(12,2) NOT NULL DEFAULT 0,
  expected_cash numeric(12,2) NOT NULL DEFAULT 0,
  counted_cash numeric(12,2) NOT NULL DEFAULT 0,
  variance numeric(12,2) NOT NULL DEFAULT 0,
  upi_total numeric(12,2) NOT NULL DEFAULT 0,
  card_total numeric(12,2) NOT NULL DEFAULT 0,
  completed_order_count integer NOT NULL DEFAULT 0,
  voided_order_count integer NOT NULL DEFAULT 0,
  notes text,
  closed_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_shift_closures_outlet
    FOREIGN KEY (outlet_id, tenant_id)
    REFERENCES public.outlets(id, tenant_id)
    ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_shift_closures_tenant_outlet_closed
  ON public.shift_closures (tenant_id, outlet_id, closed_at DESC);

-- Updated-at trigger helper
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_products_updated_at ON public.products;
CREATE TRIGGER trg_products_updated_at
  BEFORE UPDATE ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
