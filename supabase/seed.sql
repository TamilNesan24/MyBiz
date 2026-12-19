-- MyBiz POS: Multi-Tenant Demo Seed for Supabase
-- Run after applying migrations 001 & 002.

INSERT INTO public.tenants (id, slug, name, legal_name, primary_contact_email, gstin, ui_config)
VALUES
  (
    '00000000-0000-4000-8000-000000000001',
    'hanifabhai',
    'Hanifa Bhai',
    'Hanifa Bhai Meat & Fresh Produce Co.',
    'orders@hanifabhai.in',
    '33AABCH7412N1Z4',
    '{
      "primaryColor": "#B91C1C",
      "accentColor": "#16A34A",
      "logoUrl": null,
      "brandBadgeText": "Hanifa Bhai",
      "showSidebarBadges": true,
      "defaultBillingMode": "pos_grid"
    }'::jsonb
  ),
  (
    '11111111-1111-4111-8111-111111111101',
    'freshharvest',
    'FreshHarvest Enterprises',
    'FreshHarvest Retail & Foods Pvt. Ltd.',
    'ops@freshharvest.in',
    '29AABCF4821K1Z5',
    '{
      "primaryColor": "#0F766E",
      "accentColor": "#059669",
      "logoUrl": null,
      "brandBadgeText": "FreshHarvest Retail",
      "showSidebarBadges": true,
      "defaultBillingMode": "pos_grid"
    }'::jsonb
  ),
  (
    '22222222-2222-4222-8222-222222222201',
    'spiceroute',
    'SpiceRoute Kitchen',
    'SpiceRoute Hospitality LLP',
    'billing@spiceroutekitchen.in',
    '33AAECS9104M1Z9',
    '{
      "primaryColor": "#B45309",
      "accentColor": "#D97706",
      "logoUrl": null,
      "brandBadgeText": "SpiceRoute Dining",
      "showSidebarBadges": true,
      "defaultBillingMode": "pos_grid"
    }'::jsonb
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.outlets (id, tenant_id, code, name, profile, address, phone, gstin, settings, ui_config)
VALUES
  (
    '00000000-0000-4000-8000-000000000201',
    '00000000-0000-4000-8000-000000000001',
    'HB-MT-01',
    'Hanifa Bhai — Meat Shop',
    'retail_weight',
    'No.104/2, Kanagadhurga Complex, Ground Floor, Gangaiamman Kovil Street, Vadapalani, Chennai - 600 026.',
    '9840944649 / 6379499020',
    '33AABCH7412N1Z4',
    '{
      "enable_weight_units": true,
      "enable_wastage_log": true,
      "enable_kot": false,
      "enable_tables": false,
      "receipt_width": "80mm",
      "default_gst_rate": 0,
      "tax_inclusive": false,
      "receipt_footer_note": "100% Halal Fresh Cut Meat · Vadapalani · Ph: 9840944649 / 6379499020"
    }'::jsonb,
    '{
      "primaryColor": "#B91C1C",
      "accentColor": "#16A34A",
      "logoUrl": null,
      "brandBadgeText": "Hanifa Bhai Meat",
      "showSidebarBadges": true,
      "defaultBillingMode": "pos_grid"
    }'::jsonb
  ),
  (
    '00000000-0000-4000-8000-000000000202',
    '00000000-0000-4000-8000-000000000001',
    'HB-FV-02',
    'Hanifa Bhai — Fresh Fruits & Vegetables',
    'retail_weight',
    '#14/41, Gangaiamman Kovil Street, Kodambakkam, Chennai - 600 024.',
    '9840944649 / 6379499020',
    '33AABCH7412N1Z4',
    '{
      "enable_weight_units": true,
      "enable_wastage_log": true,
      "enable_kot": false,
      "enable_tables": false,
      "receipt_width": "80mm",
      "default_gst_rate": 0,
      "tax_inclusive": false,
      "receipt_footer_note": "Healthy & Fresh Fruits & Vegetables · Kodambakkam · Ph: 9840944649 / 6379499020"
    }'::jsonb,
    '{
      "primaryColor": "#15803D",
      "accentColor": "#DC2626",
      "logoUrl": null,
      "brandBadgeText": "Hanifa Bhai Produce",
      "showSidebarBadges": true,
      "defaultBillingMode": "pos_grid"
    }'::jsonb
  ),
  (
    '11111111-1111-4111-8111-111111111201',
    '11111111-1111-4111-8111-111111111101',
    'FH-FRT-01',
    'FreshHarvest — Fruit Shop',
    'retail_weight',
    '42, 100 Feet Road, Indiranagar, Bengaluru 560038',
    '+91 80 4123 8810',
    '29AABCF4821K1Z5',
    '{
      "enable_weight_units": true,
      "enable_wastage_log": true,
      "enable_kot": false,
      "enable_tables": false,
      "receipt_width": "80mm",
      "default_gst_rate": 0,
      "tax_inclusive": false,
      "receipt_footer_note": "Fresh produce packed daily. Exchange within 12 hrs with bill."
    }'::jsonb,
    '{
      "primaryColor": "#0F766E",
      "accentColor": "#059669",
      "logoUrl": null,
      "brandBadgeText": "FreshHarvest Produce",
      "showSidebarBadges": true,
      "defaultBillingMode": "pos_grid"
    }'::jsonb
  ),
  (
    '11111111-1111-4111-8111-111111111202',
    '11111111-1111-4111-8111-111111111101',
    'FH-BTC-02',
    'FreshHarvest — Butcher Shop',
    'retail_weight',
    '18, 4th Block, Koramangala, Bengaluru 560034',
    '+91 80 4199 2245',
    '29AABCF4821K1Z5',
    '{
      "enable_weight_units": true,
      "enable_wastage_log": true,
      "enable_kot": false,
      "enable_tables": false,
      "receipt_width": "80mm",
      "default_gst_rate": 5,
      "tax_inclusive": false,
      "receipt_footer_note": "Chilled & hygienically cut to order. Keep refrigerated below 4°C."
    }'::jsonb,
    '{
      "primaryColor": "#9F1239",
      "accentColor": "#E11D48",
      "logoUrl": null,
      "brandBadgeText": "FreshHarvest Meats",
      "showSidebarBadges": true,
      "defaultBillingMode": "pos_grid"
    }'::jsonb
  ),
  (
    '22222222-2222-4222-8222-222222222202',
    '22222222-2222-4222-8222-222222222201',
    'SR-DIN-01',
    'SpiceRoute Kitchen — Restaurant',
    'restaurant',
    '74, North Usman Road, T. Nagar, Chennai 600017',
    '+91 44 2815 6602',
    '33AAECS9104M1Z9',
    '{
      "enable_weight_units": false,
      "enable_wastage_log": false,
      "enable_kot": true,
      "enable_tables": true,
      "receipt_width": "80mm",
      "default_gst_rate": 5,
      "tax_inclusive": false,
      "receipt_footer_note": "Thank you for dining with SpiceRoute Kitchen. Visit us again!"
    }'::jsonb,
    '{
      "primaryColor": "#B45309",
      "accentColor": "#D97706",
      "logoUrl": null,
      "brandBadgeText": "SpiceRoute Dining",
      "showSidebarBadges": true,
      "defaultBillingMode": "pos_grid"
    }'::jsonb
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.categories (id, tenant_id, outlet_id, name, sort_order)
VALUES
  ('00000000-0000-4000-8000-000000000301', '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000201', 'Broiler & Country Chicken', 1),
  ('00000000-0000-4000-8000-000000000302', '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000201', 'Mutton & Goat Cuts', 2),
  ('00000000-0000-4000-8000-000000000303', '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000202', 'Fresh Fruits', 1),
  ('00000000-0000-4000-8000-000000000304', '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000202', 'Daily Vegetables', 2),
  ('11111111-1111-4111-8111-111111111301', '11111111-1111-4111-8111-111111111101', '11111111-1111-4111-8111-111111111201', 'Tropical & Seasonal', 1),
  ('11111111-1111-4111-8111-111111111302', '11111111-1111-4111-8111-111111111101', '11111111-1111-4111-8111-111111111201', 'Apples & Melons', 2),
  ('11111111-1111-4111-8111-111111111303', '11111111-1111-4111-8111-111111111101', '11111111-1111-4111-8111-111111111202', 'Poultry & Offal', 1),
  ('11111111-1111-4111-8111-111111111304', '11111111-1111-4111-8111-111111111101', '11111111-1111-4111-8111-111111111202', 'Mutton & Lamb', 2),
  ('22222222-2222-4222-8222-222222222301', '22222222-2222-4222-8222-222222222201', '22222222-2222-4222-8222-222222222202', 'Starters & Kebabs', 1),
  ('22222222-2222-4222-8222-222222222302', '22222222-2222-4222-8222-222222222201', '22222222-2222-4222-8222-222222222202', 'Curries & Biryani', 2)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.products (
  id, tenant_id, outlet_id, category_id, sku, name, sell_unit, is_weight_item,
  price_inr, cgst_rate, sgst_rate, stock_qty, low_stock_threshold, wastage_qty_today, prep_note, is_active
)
VALUES
  (
    '00000000-0000-4000-8000-000000000401',
    '00000000-0000-4000-8000-000000000001',
    '00000000-0000-4000-8000-000000000201',
    '00000000-0000-4000-8000-000000000301',
    'HBM-CHK-01', 'Broiler Chicken Curry Cut', 'kg', true,
    240.00, 0.00, 0.00, 48.500, 12.000, 1.100, 'Medium pieces · Skinless · 100% Halal', true
  ),
  (
    '00000000-0000-4000-8000-000000000402',
    '00000000-0000-4000-8000-000000000001',
    '00000000-0000-4000-8000-000000000201',
    '00000000-0000-4000-8000-000000000302',
    'HBM-MUT-04', 'Fresh Goat Mutton Curry Cut', 'kg', true,
    880.00, 0.00, 0.00, 14.000, 8.000, 0.700, 'Tender shoulder & ribs · 100% Halal', true
  ),
  (
    '00000000-0000-4000-8000-000000000403',
    '00000000-0000-4000-8000-000000000001',
    '00000000-0000-4000-8000-000000000202',
    '00000000-0000-4000-8000-000000000303',
    'HBF-APL-01', 'Shimla Royal Apples', 'kg', true,
    220.00, 0.00, 0.00, 32.000, 10.000, 0.600, 'Crisp sweet grade', true
  ),
  (
    '00000000-0000-4000-8000-000000000404',
    '00000000-0000-4000-8000-000000000001',
    '00000000-0000-4000-8000-000000000202',
    '00000000-0000-4000-8000-000000000304',
    'HBF-TOM-06', 'Nattu Country Tomatoes', 'kg', true,
    48.00, 0.00, 0.00, 54.000, 15.000, 1.500, NULL, true
  ),
  (
    '11111111-1111-4111-8111-111111111401',
    '11111111-1111-4111-8111-111111111101',
    '11111111-1111-4111-8111-111111111201',
    '11111111-1111-4111-8111-111111111301',
    'FRT-MNG-01', 'Alphonso Mangoes (Ratnagiri)', 'kg', true,
    180.00, 0.00, 0.00, 28.500, 8.000, 1.200, 'Ripe table grade', true
  ),
  (
    '11111111-1111-4111-8111-111111111402',
    '11111111-1111-4111-8111-111111111101',
    '11111111-1111-4111-8111-111111111201',
    '11111111-1111-4111-8111-111111111301',
    'FRT-BAN-02', 'Yelakki Bananas', 'dozen', false,
    72.00, 0.00, 0.00, 34.000, 10.000, 2.000, NULL, true
  ),
  (
    '11111111-1111-4111-8111-111111111403',
    '11111111-1111-4111-8111-111111111101',
    '11111111-1111-4111-8111-111111111202',
    '11111111-1111-4111-8111-111111111303',
    'BTC-CHK-01', 'Chicken Curry Cut', 'kg', true,
    260.00, 0.00, 0.00, 36.500, 12.000, 0.800, 'Medium pieces, Skinless', true
  ),
  (
    '11111111-1111-4111-8111-111111111404',
    '11111111-1111-4111-8111-111111111101',
    '11111111-1111-4111-8111-111111111202',
    '11111111-1111-4111-8111-111111111304',
    'BTC-MUT-04', 'Mutton Curry Cut', 'kg', true,
    860.00, 0.00, 0.00, 7.500, 10.000, 0.500, 'Medium bone-in pieces', true
  ),
  (
    '22222222-2222-4222-8222-222222222401',
    '22222222-2222-4222-8222-222222222201',
    '22222222-2222-4222-8222-222222222202',
    '22222222-2222-4222-8222-222222222301',
    'SR-STR-01', 'Smoked Paneer Tikka Platter', 'plate', false,
    320.00, 2.50, 2.50, 30.000, 6.000, 0.000, NULL, true
  ),
  (
    '22222222-2222-4222-8222-222222222402',
    '22222222-2222-4222-8222-222222222201',
    '22222222-2222-4222-8222-222222222202',
    '22222222-2222-4222-8222-222222222302',
    'SR-MNS-04', 'Hyderabadi Chicken Dum Biryani', 'portion', false,
    390.00, 2.50, 2.50, 4.000, 6.000, 0.000, NULL, true
  )
ON CONFLICT (id) DO NOTHING;
