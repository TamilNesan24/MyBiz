-- Meridian POS: Row-Level Security (RLS) Policies & Atomic Transactional RPCs
-- Strictly scopes every read and write to the authenticated user's tenant_id and authorized outlets.

-- ============================================================================
-- 1. Helper Functions for RLS & Claims Resolution
-- ============================================================================

CREATE OR REPLACE FUNCTION public.current_tenant_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    NULLIF(auth.jwt() -> 'app_metadata' ->> 'tenant_id', '')::uuid,
    (SELECT p.tenant_id FROM public.profiles p WHERE p.id = auth.uid() LIMIT 1)
  );
$$;

CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    NULLIF(auth.jwt() -> 'app_metadata' ->> 'role', ''),
    (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid() LIMIT 1)
  );
$$;

CREATE OR REPLACE FUNCTION public.has_outlet_access(target_outlet_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    JOIN public.outlets o
      ON o.id = target_outlet_id
     AND o.tenant_id = p.tenant_id
    WHERE p.id = auth.uid()
      AND p.tenant_id = public.current_tenant_id()
      AND (
        p.role = 'owner'
        OR p.authorized_outlet_ids IS NULL
        OR p.default_outlet_id = target_outlet_id
        OR target_outlet_id = ANY (p.authorized_outlet_ids)
      )
  );
$$;

-- ============================================================================
-- 2. Enable & Force RLS Across Every Table
-- ============================================================================

ALTER TABLE public.tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenants FORCE ROW LEVEL SECURITY;

ALTER TABLE public.outlets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.outlets FORCE ROW LEVEL SECURITY;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles FORCE ROW LEVEL SECURITY;

ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories FORCE ROW LEVEL SECURITY;

ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products FORCE ROW LEVEL SECURITY;

ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers FORCE ROW LEVEL SECURITY;

ALTER TABLE public.khata_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.khata_transactions FORCE ROW LEVEL SECURITY;

ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders FORCE ROW LEVEL SECURITY;

ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items FORCE ROW LEVEL SECURITY;

ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments FORCE ROW LEVEL SECURITY;

ALTER TABLE public.wastage_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wastage_logs FORCE ROW LEVEL SECURITY;

ALTER TABLE public.shift_closures ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shift_closures FORCE ROW LEVEL SECURITY;

-- ============================================================================
-- 3. RLS Policies
-- ============================================================================

-- Tenants: users can read their own tenant; only owners can update tenant branding/details
DROP POLICY IF EXISTS tenants_select_own ON public.tenants;
CREATE POLICY tenants_select_own ON public.tenants
  FOR SELECT
  USING (id = public.current_tenant_id());

DROP POLICY IF EXISTS tenants_update_owner ON public.tenants;
CREATE POLICY tenants_update_owner ON public.tenants
  FOR UPDATE
  USING (id = public.current_tenant_id() AND public.current_user_role() = 'owner')
  WITH CHECK (id = public.current_tenant_id() AND public.current_user_role() = 'owner');

-- Outlets: users can read authorized outlets in their tenant; owners/managers can update
DROP POLICY IF EXISTS outlets_select_authorized ON public.outlets;
CREATE POLICY outlets_select_authorized ON public.outlets
  FOR SELECT
  USING (tenant_id = public.current_tenant_id() AND public.has_outlet_access(id));

DROP POLICY IF EXISTS outlets_update_manager ON public.outlets;
CREATE POLICY outlets_update_manager ON public.outlets
  FOR UPDATE
  USING (
    tenant_id = public.current_tenant_id()
    AND public.has_outlet_access(id)
    AND public.current_user_role() IN ('owner', 'manager')
  )
  WITH CHECK (
    tenant_id = public.current_tenant_id()
    AND public.has_outlet_access(id)
    AND public.current_user_role() IN ('owner', 'manager')
  );

-- Profiles: users can view profiles within their tenant; only owners can manage staff roles
DROP POLICY IF EXISTS profiles_select_tenant ON public.profiles;
CREATE POLICY profiles_select_tenant ON public.profiles
  FOR SELECT
  USING (tenant_id = public.current_tenant_id());

DROP POLICY IF EXISTS profiles_update_self_or_owner ON public.profiles;
CREATE POLICY profiles_update_self_or_owner ON public.profiles
  FOR UPDATE
  USING (
    tenant_id = public.current_tenant_id()
    AND (id = auth.uid() OR public.current_user_role() = 'owner')
  )
  WITH CHECK (
    tenant_id = public.current_tenant_id()
    AND (id = auth.uid() OR public.current_user_role() = 'owner')
  );

-- Categories
DROP POLICY IF EXISTS categories_tenant_outlet_all ON public.categories;
CREATE POLICY categories_tenant_outlet_all ON public.categories
  FOR ALL
  USING (tenant_id = public.current_tenant_id() AND public.has_outlet_access(outlet_id))
  WITH CHECK (tenant_id = public.current_tenant_id() AND public.has_outlet_access(outlet_id));

-- Products
DROP POLICY IF EXISTS products_tenant_outlet_select ON public.products;
CREATE POLICY products_tenant_outlet_select ON public.products
  FOR SELECT
  USING (tenant_id = public.current_tenant_id() AND public.has_outlet_access(outlet_id));

DROP POLICY IF EXISTS products_tenant_outlet_write ON public.products;
CREATE POLICY products_tenant_outlet_write ON public.products
  FOR INSERT
  WITH CHECK (
    tenant_id = public.current_tenant_id()
    AND public.has_outlet_access(outlet_id)
    AND public.current_user_role() IN ('owner', 'manager')
  );

DROP POLICY IF EXISTS products_tenant_outlet_update ON public.products;
CREATE POLICY products_tenant_outlet_update ON public.products
  FOR UPDATE
  USING (tenant_id = public.current_tenant_id() AND public.has_outlet_access(outlet_id))
  WITH CHECK (tenant_id = public.current_tenant_id() AND public.has_outlet_access(outlet_id));

-- Customers
DROP POLICY IF EXISTS customers_tenant_outlet_all ON public.customers;
CREATE POLICY customers_tenant_outlet_all ON public.customers
  FOR ALL
  USING (tenant_id = public.current_tenant_id() AND public.has_outlet_access(outlet_id))
  WITH CHECK (tenant_id = public.current_tenant_id() AND public.has_outlet_access(outlet_id));

-- Khata Transactions
DROP POLICY IF EXISTS khata_tenant_outlet_all ON public.khata_transactions;
CREATE POLICY khata_tenant_outlet_all ON public.khata_transactions
  FOR ALL
  USING (tenant_id = public.current_tenant_id() AND public.has_outlet_access(outlet_id))
  WITH CHECK (tenant_id = public.current_tenant_id() AND public.has_outlet_access(outlet_id));

-- Orders
DROP POLICY IF EXISTS orders_tenant_outlet_all ON public.orders;
CREATE POLICY orders_tenant_outlet_all ON public.orders
  FOR ALL
  USING (tenant_id = public.current_tenant_id() AND public.has_outlet_access(outlet_id))
  WITH CHECK (tenant_id = public.current_tenant_id() AND public.has_outlet_access(outlet_id));

-- Order Items
DROP POLICY IF EXISTS order_items_tenant_outlet_all ON public.order_items;
CREATE POLICY order_items_tenant_outlet_all ON public.order_items
  FOR ALL
  USING (tenant_id = public.current_tenant_id() AND public.has_outlet_access(outlet_id))
  WITH CHECK (tenant_id = public.current_tenant_id() AND public.has_outlet_access(outlet_id));

-- Payments
DROP POLICY IF EXISTS payments_tenant_outlet_all ON public.payments;
CREATE POLICY payments_tenant_outlet_all ON public.payments
  FOR ALL
  USING (tenant_id = public.current_tenant_id() AND public.has_outlet_access(outlet_id))
  WITH CHECK (tenant_id = public.current_tenant_id() AND public.has_outlet_access(outlet_id));

-- Wastage & Stock Movement Logs
DROP POLICY IF EXISTS wastage_logs_tenant_outlet_all ON public.wastage_logs;
CREATE POLICY wastage_logs_tenant_outlet_all ON public.wastage_logs
  FOR ALL
  USING (tenant_id = public.current_tenant_id() AND public.has_outlet_access(outlet_id))
  WITH CHECK (tenant_id = public.current_tenant_id() AND public.has_outlet_access(outlet_id));

-- Shift Closures
DROP POLICY IF EXISTS shift_closures_tenant_outlet_all ON public.shift_closures;
CREATE POLICY shift_closures_tenant_outlet_all ON public.shift_closures
  FOR ALL
  USING (tenant_id = public.current_tenant_id() AND public.has_outlet_access(outlet_id))
  WITH CHECK (tenant_id = public.current_tenant_id() AND public.has_outlet_access(outlet_id));

-- ============================================================================
-- 4. Atomic Transactional RPCs (SECURITY INVOKER so RLS always executes)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.convert_to_base_stock_qty(
  p_qty numeric,
  p_sell_unit text,
  p_base_unit text
)
RETURNS numeric
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT ROUND(
    CASE
      WHEN p_base_unit = 'kg' AND p_sell_unit = 'g' THEN p_qty * 0.001
      WHEN p_base_unit = 'g' AND p_sell_unit = 'kg' THEN p_qty * 1000.0
      ELSE p_qty
    END,
    3
  );
$$;

CREATE OR REPLACE FUNCTION public.pos_create_order(
  p_tenant_id uuid,
  p_outlet_id uuid,
  p_cashier_id uuid,
  p_cashier_name text,
  p_customer_id uuid,
  p_customer_name text,
  p_customer_phone text,
  p_subtotal numeric,
  p_item_discount_total numeric,
  p_bill_discount numeric,
  p_taxable_total numeric,
  p_cgst_total numeric,
  p_sgst_total numeric,
  p_grand_total numeric,
  p_items jsonb,
  p_payments jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_outlet public.outlets%ROWTYPE;
  v_order_id uuid;
  v_order_count integer;
  v_prefix text;
  v_order_number text;
  v_item jsonb;
  v_payment jsonb;
  v_product public.products%ROWTYPE;
  v_deduction numeric(12,3);
BEGIN
  IF p_tenant_id <> public.current_tenant_id() OR NOT public.has_outlet_access(p_outlet_id) THEN
    RAISE EXCEPTION 'Unauthorized tenant/outlet scope.';
  END IF;

  SELECT * INTO v_outlet
  FROM public.outlets
  WHERE id = p_outlet_id AND tenant_id = p_tenant_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Outlet not found.';
  END IF;

  SELECT COUNT(*) INTO v_order_count
  FROM public.orders
  WHERE tenant_id = p_tenant_id AND outlet_id = p_outlet_id;

  v_prefix := COALESCE(NULLIF(split_part(v_outlet.code, '-', 2), ''), 'POS');
  v_order_number := v_prefix || '-' || to_char(now(), 'YYYY') || '-' || LPAD((v_order_count + 101)::text, 4, '0');

  INSERT INTO public.orders (
    order_number, tenant_id, outlet_id, cashier_id, cashier_name,
    customer_id, customer_name, customer_phone, status,
    subtotal, item_discount_total, bill_discount,
    taxable_total, cgst_total, sgst_total, grand_total
  )
  VALUES (
    v_order_number, p_tenant_id, p_outlet_id, p_cashier_id, p_cashier_name,
    p_customer_id, p_customer_name, p_customer_phone, 'completed',
    p_subtotal, p_item_discount_total, p_bill_discount,
    p_taxable_total, p_cgst_total, p_sgst_total, p_grand_total
  )
  RETURNING id INTO v_order_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    SELECT * INTO v_product
    FROM public.products
    WHERE id = (v_item ->> 'product_id')::uuid
      AND tenant_id = p_tenant_id
      AND outlet_id = p_outlet_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Product % not found in active outlet.', v_item ->> 'product_id';
    END IF;

    v_deduction := public.convert_to_base_stock_qty(
      (v_item ->> 'qty')::numeric,
      v_item ->> 'sell_unit',
      v_product.sell_unit
    );

    UPDATE public.products
    SET stock_qty = GREATEST(0, ROUND(stock_qty - v_deduction, 3))
    WHERE id = v_product.id
      AND tenant_id = p_tenant_id
      AND outlet_id = p_outlet_id;

    INSERT INTO public.order_items (
      order_id, tenant_id, outlet_id, product_id, sku, product_name,
      qty, sell_unit, unit_price, base_unit, base_unit_price, prep_note,
      discount_amount, cgst_rate, sgst_rate,
      taxable_amount, cgst_amount, sgst_amount, line_total
    )
    VALUES (
      v_order_id, p_tenant_id, p_outlet_id, v_product.id,
      v_item ->> 'sku', v_item ->> 'product_name',
      (v_item ->> 'qty')::numeric, v_item ->> 'sell_unit',
      (v_item ->> 'unit_price')::numeric,
      v_item ->> 'base_unit',
      NULLIF(v_item ->> 'base_unit_price', '')::numeric,
      v_item ->> 'prep_note',
      COALESCE((v_item ->> 'discount_amount')::numeric, 0),
      COALESCE((v_item ->> 'cgst_rate')::numeric, v_product.cgst_rate),
      COALESCE((v_item ->> 'sgst_rate')::numeric, v_product.sgst_rate),
      (v_item ->> 'taxable_amount')::numeric,
      (v_item ->> 'cgst_amount')::numeric,
      (v_item ->> 'sgst_amount')::numeric,
      (v_item ->> 'line_total')::numeric
    );
  END LOOP;

  FOR v_payment IN SELECT * FROM jsonb_array_elements(p_payments) LOOP
    INSERT INTO public.payments (
      order_id, tenant_id, outlet_id, mode, amount, reference
    )
    VALUES (
      v_order_id, p_tenant_id, p_outlet_id,
      v_payment ->> 'mode',
      (v_payment ->> 'amount')::numeric,
      v_payment ->> 'reference'
    );
  END LOOP;

  IF p_customer_id IS NOT NULL THEN
    UPDATE public.customers
    SET loyalty_points = loyalty_points + FLOOR(p_grand_total / 100)::integer,
        last_visit_at = now()
    WHERE id = p_customer_id
      AND tenant_id = p_tenant_id
      AND outlet_id = p_outlet_id;
  END IF;

  RETURN v_order_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.pos_void_order(
  p_tenant_id uuid,
  p_outlet_id uuid,
  p_order_id uuid,
  p_reason text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_order public.orders%ROWTYPE;
  v_item record;
  v_restore numeric(12,3);
BEGIN
  IF p_tenant_id <> public.current_tenant_id() OR NOT public.has_outlet_access(p_outlet_id) THEN
    RAISE EXCEPTION 'Unauthorized tenant/outlet scope.';
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id AND tenant_id = p_tenant_id AND outlet_id = p_outlet_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found.';
  END IF;

  IF v_order.status = 'voided' THEN
    RETURN v_order.id;
  END IF;

  UPDATE public.orders
  SET status = 'voided',
      void_reason = COALESCE(NULLIF(trim(p_reason), ''), 'Cashier voided transaction'),
      voided_at = now()
  WHERE id = v_order.id;

  FOR v_item IN
    SELECT oi.product_id, oi.qty, oi.sell_unit, p.sell_unit AS base_unit
    FROM public.order_items oi
    JOIN public.products p
      ON p.id = oi.product_id
     AND p.tenant_id = p_tenant_id
     AND p.outlet_id = p_outlet_id
    WHERE oi.order_id = v_order.id
  LOOP
    v_restore := public.convert_to_base_stock_qty(v_item.qty, v_item.sell_unit, v_item.base_unit);
    UPDATE public.products
    SET stock_qty = ROUND(stock_qty + v_restore, 3)
    WHERE id = v_item.product_id
      AND tenant_id = p_tenant_id
      AND outlet_id = p_outlet_id;
  END LOOP;

  RETURN v_order.id;
END;
$$;

CREATE OR REPLACE FUNCTION public.pos_log_stock_entry(
  p_tenant_id uuid,
  p_outlet_id uuid,
  p_product_id uuid,
  p_entry_type text,
  p_reason text,
  p_qty numeric,
  p_notes text,
  p_logged_by_user_id uuid,
  p_logged_by_name text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_outlet public.outlets%ROWTYPE;
  v_product public.products%ROWTYPE;
  v_safe_qty numeric(12,3);
  v_delta numeric(12,3);
  v_next_stock numeric(12,3);
  v_next_wastage numeric(12,3);
  v_log_id uuid;
BEGIN
  IF p_tenant_id <> public.current_tenant_id() OR NOT public.has_outlet_access(p_outlet_id) THEN
    RAISE EXCEPTION 'Unauthorized tenant/outlet scope.';
  END IF;

  SELECT * INTO v_outlet
  FROM public.outlets
  WHERE id = p_outlet_id AND tenant_id = p_tenant_id;

  IF NOT FOUND OR COALESCE((v_outlet.settings ->> 'enable_wastage_log')::boolean, false) = false THEN
    RAISE EXCEPTION 'Stock & Wastage log is disabled for this outlet.';
  END IF;

  SELECT * INTO v_product
  FROM public.products
  WHERE id = p_product_id AND tenant_id = p_tenant_id AND outlet_id = p_outlet_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Product not found.';
  END IF;

  v_safe_qty := GREATEST(0, ROUND(p_qty, 3));
  v_next_wastage := v_product.wastage_qty_today;

  IF p_entry_type = 'opening_stock' THEN
    v_delta := ROUND(v_safe_qty - v_product.stock_qty, 3);
    v_next_stock := v_safe_qty;
  ELSIF p_entry_type = 'supplier_arrival' THEN
    v_delta := v_safe_qty;
    v_next_stock := ROUND(v_product.stock_qty + v_safe_qty, 3);
  ELSE
    v_delta := ROUND(-LEAST(v_product.stock_qty, v_safe_qty), 3);
    v_next_stock := GREATEST(0, ROUND(v_product.stock_qty - v_safe_qty, 3));
    v_next_wastage := ROUND(v_product.wastage_qty_today + v_safe_qty, 3);
  END IF;

  UPDATE public.products
  SET stock_qty = v_next_stock,
      wastage_qty_today = v_next_wastage
  WHERE id = v_product.id;

  INSERT INTO public.wastage_logs (
    tenant_id, outlet_id, product_id, product_name, sku, sell_unit,
    entry_type, reason, qty_delta, resulting_stock, notes,
    logged_by_user_id, logged_by_name
  )
  VALUES (
    p_tenant_id, p_outlet_id, v_product.id, v_product.name, v_product.sku, v_product.sell_unit,
    p_entry_type, p_reason, v_delta, v_next_stock, NULLIF(trim(p_notes), ''),
    p_logged_by_user_id, p_logged_by_name
  )
  RETURNING id INTO v_log_id;

  RETURN v_log_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.pos_record_khata_transaction(
  p_tenant_id uuid,
  p_outlet_id uuid,
  p_customer_id uuid,
  p_type text,
  p_amount numeric,
  p_note text,
  p_recorded_by_user_id uuid,
  p_recorded_by_name text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_customer public.customers%ROWTYPE;
  v_safe_amount numeric(12,2);
  v_next_balance numeric(12,2);
  v_tx_id uuid;
BEGIN
  IF p_tenant_id <> public.current_tenant_id() OR NOT public.has_outlet_access(p_outlet_id) THEN
    RAISE EXCEPTION 'Unauthorized tenant/outlet scope.';
  END IF;

  v_safe_amount := ROUND(p_amount, 2);
  IF v_safe_amount <= 0 THEN
    RAISE EXCEPTION 'Amount must be greater than zero.';
  END IF;

  SELECT * INTO v_customer
  FROM public.customers
  WHERE id = p_customer_id AND tenant_id = p_tenant_id AND outlet_id = p_outlet_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Customer party not found.';
  END IF;

  IF p_type = 'credit_given' THEN
    v_next_balance := ROUND(v_customer.khata_balance + v_safe_amount, 2);
  ELSE
    v_next_balance := GREATEST(0, ROUND(v_customer.khata_balance - v_safe_amount, 2));
  END IF;

  UPDATE public.customers
  SET khata_balance = v_next_balance
  WHERE id = v_customer.id;

  INSERT INTO public.khata_transactions (
    tenant_id, outlet_id, customer_id, type, amount, note,
    recorded_by_user_id, recorded_by_name
  )
  VALUES (
    p_tenant_id, p_outlet_id, v_customer.id, p_type, v_safe_amount,
    NULLIF(trim(p_note), ''), p_recorded_by_user_id, p_recorded_by_name
  )
  RETURNING id INTO v_tx_id;

  RETURN v_tx_id;
END;
$$;
