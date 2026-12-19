-- MyBiz POS: Single-Device Hardware Whitelisting per Shop Terminal
-- Ensures only ONE approved shop computer can open and operate /{shopid}/pos.

ALTER TABLE public.outlet_terminals
  ADD COLUMN IF NOT EXISTS device_whitelist_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS whitelisted_device_id text,
  ADD COLUMN IF NOT EXISTS whitelisted_device_label text,
  ADD COLUMN IF NOT EXISTS whitelisted_device_summary text,
  ADD COLUMN IF NOT EXISTS whitelisted_approved_at timestamptz,
  ADD COLUMN IF NOT EXISTS whitelisted_last_seen_at timestamptz,
  ADD COLUMN IF NOT EXISTS pending_device_requests jsonb NOT NULL DEFAULT '[]'::jsonb;

-- Restrict allowed_modules to POS billing only for the streamlined manual-inventory release
UPDATE public.outlet_terminals
SET allowed_modules = ARRAY['pos']
WHERE allowed_modules IS DISTINCT FROM ARRAY['pos'];

CREATE OR REPLACE FUNCTION public.resolve_pos_terminal(
  p_outlet_slug text,
  p_device_id text DEFAULT NULL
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
  v_has_pending boolean := false;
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

  IF v_term.device_whitelist_enabled THEN
    IF v_term.whitelisted_device_id IS NULL
       OR p_device_id IS NULL
       OR upper(trim(p_device_id)) <> upper(v_term.whitelisted_device_id) THEN
      SELECT EXISTS (
        SELECT 1
        FROM jsonb_array_elements(COALESCE(v_term.pending_device_requests, '[]'::jsonb)) elem
        WHERE upper(elem->>'device_id') = upper(trim(COALESCE(p_device_id, '')))
      ) INTO v_has_pending;

      RETURN jsonb_build_object(
        'status', 'device_blocked',
        'device_block_reason', CASE
          WHEN v_has_pending THEN 'pending_approval'
          WHEN v_term.whitelisted_device_id IS NULL THEN 'no_device_approved'
          ELSE 'different_device_bound'
        END,
        'current_device_id', p_device_id,
        'bound_device_label', v_term.whitelisted_device_label,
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
          'device_whitelist_enabled', v_term.device_whitelist_enabled,
          'allowed_modules', ARRAY['pos']
        )
      );
    END IF;

    UPDATE public.outlet_terminals
    SET whitelisted_last_seen_at = now()
    WHERE id = v_term.id;
  END IF;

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
      'device_whitelist_enabled', v_term.device_whitelist_enabled,
      'allowed_modules', ARRAY['pos']
    )
  );
END;
$$;
