-- MyBiz POS: Unique Shareable Per-Shop POS Terminal Endpoints & 6-Digit Access Key Auth
-- Enables Owner-managed /{shopid}/pos links with 6-digit access key verification and optional 4-digit cashier PIN.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Extend staff profiles with active flag so owners can enable/disable counter cashiers
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;

-- 2. Unique Terminal Endpoint Registry (Strictly 1 unique endpoint per shop outlet)
CREATE TABLE IF NOT EXISTS public.outlet_terminals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  outlet_id uuid NOT NULL,
  outlet_slug text NOT NULL UNIQUE CHECK (outlet_slug ~ '^[a-z0-9-]+$'),
  terminal_label text NOT NULL DEFAULT 'Main Counter',
  access_token_hash text NOT NULL,
  is_enabled boolean NOT NULL DEFAULT true,
  require_pin boolean NOT NULL DEFAULT true,
  allowed_modules text[] NOT NULL DEFAULT ARRAY['pos', 'orders', 'items'],
  last_rotated_at timestamptz NOT NULL DEFAULT now(),
  last_used_at timestamptz,
  last_cashier_name text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_outlet_terminals_outlet
    FOREIGN KEY (outlet_id, tenant_id)
    REFERENCES public.outlets(id, tenant_id)
    ON DELETE CASCADE,
  UNIQUE (tenant_id, outlet_id)
);

CREATE INDEX IF NOT EXISTS idx_outlet_terminals_tenant_outlet
  ON public.outlet_terminals (tenant_id, outlet_id);

-- 3. Enable & Force RLS
ALTER TABLE public.outlet_terminals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.outlet_terminals FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS outlet_terminals_select_admin ON public.outlet_terminals;
CREATE POLICY outlet_terminals_select_admin ON public.outlet_terminals
  FOR SELECT
  USING (
    tenant_id = public.current_tenant_id()
    AND public.has_outlet_access(outlet_id)
    AND public.current_user_role() IN ('owner', 'manager')
  );

DROP POLICY IF EXISTS outlet_terminals_owner_manage ON public.outlet_terminals;
CREATE POLICY outlet_terminals_owner_manage ON public.outlet_terminals
  FOR ALL
  USING (
    tenant_id = public.current_tenant_id()
    AND public.current_user_role() = 'owner'
  )
  WITH CHECK (
    tenant_id = public.current_tenant_id()
    AND public.current_user_role() = 'owner'
  );

-- 4. Terminal Boot, 6-Digit Key Verification & 4-Digit Cashier PIN RPCs
CREATE OR REPLACE FUNCTION public.resolve_pos_terminal(
  p_outlet_slug text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_term public.outlet_terminals%ROWTYPE;
  v_outlet public.outlets%ROWTYPE;
  v_tenant public.tenants%ROWTYPE;
BEGIN
  IF p_outlet_slug IS NULL OR length(trim(p_outlet_slug)) = 0 THEN
    RETURN jsonb_build_object('status', 'invalid_link');
  END IF;

  SELECT * INTO v_term
  FROM public.outlet_terminals
  WHERE lower(outlet_slug) = lower(trim(p_outlet_slug))
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'invalid_link');
  END IF;

  SELECT * INTO v_outlet
  FROM public.outlets
  WHERE id = v_term.outlet_id AND tenant_id = v_term.tenant_id;

  SELECT * INTO v_tenant
  FROM public.tenants
  WHERE id = v_term.tenant_id;

  IF NOT v_term.is_enabled THEN
    RETURN jsonb_build_object(
      'status', 'paused',
      'tenant', to_jsonb(v_tenant),
      'outlet', to_jsonb(v_outlet)
    );
  END IF;

  -- Before 6-digit key entry, return minimal shop branding only (zero staff or data leak)
  RETURN jsonb_build_object(
    'status', 'key_required',
    'tenant', to_jsonb(v_tenant),
    'outlet', to_jsonb(v_outlet),
    'terminal', jsonb_build_object(
      'terminal_id', v_term.id,
      'tenant_id', v_term.tenant_id,
      'outlet_id', v_term.outlet_id,
      'outlet_slug', v_term.outlet_slug,
      'terminal_label', v_term.terminal_label,
      'is_enabled', v_term.is_enabled,
      'require_pin', v_term.require_pin,
      'allowed_modules', v_term.allowed_modules
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.verify_terminal_access_key(
  p_outlet_slug text,
  p_access_key text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_term public.outlet_terminals%ROWTYPE;
  v_outlet public.outlets%ROWTYPE;
  v_tenant public.tenants%ROWTYPE;
  v_key_hash text;
  v_staff jsonb;
BEGIN
  IF p_access_key IS NULL OR p_access_key !~ '^\d{6}$' THEN
    RAISE EXCEPTION 'Enter a valid 6-digit terminal access key.';
  END IF;

  v_key_hash := encode(digest(trim(p_access_key), 'sha256'), 'hex');

  SELECT * INTO v_term
  FROM public.outlet_terminals
  WHERE lower(outlet_slug) = lower(trim(p_outlet_slug))
    AND access_token_hash = v_key_hash
    AND is_enabled = true
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Incorrect 6-digit access key for this shop POS link.';
  END IF;

  SELECT * INTO v_outlet
  FROM public.outlets
  WHERE id = v_term.outlet_id AND tenant_id = v_term.tenant_id;

  SELECT * INTO v_tenant
  FROM public.tenants
  WHERE id = v_term.tenant_id;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'user_id', p.id,
        'tenant_id', p.tenant_id,
        'outlet_id', v_outlet.id,
        'name', p.full_name,
        'role', p.role,
        'is_active', p.is_active
      )
      ORDER BY p.full_name
    ),
    '[]'::jsonb
  )
  INTO v_staff
  FROM public.profiles p
  WHERE p.tenant_id = v_term.tenant_id
    AND p.is_active = true
    AND (
      p.role = 'owner'
      OR p.default_outlet_id = v_term.outlet_id
      OR v_term.outlet_id = ANY (COALESCE(p.authorized_outlet_ids, ARRAY[]::uuid[]))
    );

  RETURN jsonb_build_object(
    'status', 'pin_locked',
    'tenant', to_jsonb(v_tenant),
    'outlet', to_jsonb(v_outlet),
    'terminal', jsonb_build_object(
      'terminal_id', v_term.id,
      'tenant_id', v_term.tenant_id,
      'outlet_id', v_term.outlet_id,
      'outlet_slug', v_term.outlet_slug,
      'terminal_label', v_term.terminal_label,
      'is_enabled', v_term.is_enabled,
      'require_pin', v_term.require_pin,
      'allowed_modules', v_term.allowed_modules
    ),
    'staff', v_staff
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.verify_terminal_pin(
  p_outlet_slug text,
  p_access_token text,
  p_pin text,
  p_user_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_term public.outlet_terminals%ROWTYPE;
  v_token_hash text;
  v_pin_hash text;
  v_profile public.profiles%ROWTYPE;
BEGIN
  IF p_pin IS NULL OR p_pin !~ '^\d{4}$' THEN
    RAISE EXCEPTION 'Invalid 4-digit PIN format.';
  END IF;

  v_token_hash := encode(digest(trim(p_access_token), 'sha256'), 'hex');
  v_pin_hash := encode(digest(trim(p_pin), 'sha256'), 'hex');

  SELECT * INTO v_term
  FROM public.outlet_terminals
  WHERE lower(outlet_slug) = lower(trim(p_outlet_slug))
    AND access_token_hash = v_token_hash
    AND is_enabled = true
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Terminal key is invalid or paused by the store owner.';
  END IF;

  SELECT * INTO v_profile
  FROM public.profiles p
  WHERE p.tenant_id = v_term.tenant_id
    AND p.is_active = true
    AND p.terminal_pin_hash = v_pin_hash
    AND (p_user_id IS NULL OR p.id = p_user_id)
    AND (
      p.role = 'owner'
      OR p.default_outlet_id = v_term.outlet_id
      OR v_term.outlet_id = ANY (COALESCE(p.authorized_outlet_ids, ARRAY[]::uuid[]))
    )
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Incorrect 4-digit cashier PIN.';
  END IF;

  UPDATE public.outlet_terminals
  SET last_used_at = now(),
      last_cashier_name = v_profile.full_name
  WHERE id = v_term.id;

  RETURN jsonb_build_object(
    'user_id', v_profile.id,
    'tenant_id', v_profile.tenant_id,
    'outlet_id', v_term.outlet_id,
    'name', v_profile.full_name,
    'role', v_profile.role,
    'is_active', v_profile.is_active
  );
END;
$$;
