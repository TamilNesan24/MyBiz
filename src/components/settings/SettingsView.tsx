import React, { useEffect, useState } from 'react';
import { Crown, Palette, RotateCcw, Save, ShieldCheck, Sliders } from 'lucide-react';
import { usePos } from '../../context/PosContext';
import { activeDataProvider } from '../../repositories';
import {
  BillingMode,
  GstRate,
  OutletSettings,
  ReceiptWidth,
  SubscriptionPlan,
  UiConfig,
} from '../../types/pos';

const BRAND_SWATCHES: { name: string; primary: string; accent: string }[] = [
  { name: 'Deep Teal', primary: '#0f766e', accent: '#059669' },
  { name: 'Butcher Crimson', primary: '#9f1239', accent: '#e11d48' },
  { name: 'Kitchen Saffron', primary: '#b45309', accent: '#d97706' },
  { name: 'Royal Indigo', primary: '#3730a3', accent: '#4f46e5' },
  { name: 'Graphite Slate', primary: '#1e293b', accent: '#334155' },
];

export const SettingsView: React.FC = () => {
  const { snapshot, updateOutletConfig, updateTenantPlan, resetDemoData, isMutating } = usePos();

  const outlet = snapshot?.outlet;
  const tenant = snapshot?.tenant;

  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [gstin, setGstin] = useState('');
  const [settings, setSettings] = useState<OutletSettings>({
    enable_weight_units: false,
    enable_wastage_log: false,
    enable_kot: false,
    enable_tables: false,
    receipt_width: '80mm',
    default_gst_rate: 5,
    tax_inclusive: false,
    receipt_footer_note: '',
  });
  const [uiConfig, setUiConfig] = useState<UiConfig>({
    primaryColor: '#0f766e',
    accentColor: '#059669',
    brandBadgeText: '',
    showSidebarBadges: true,
    defaultBillingMode: 'pos_grid',
  });
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    if (!outlet) return;
    setName(outlet.name);
    setAddress(outlet.address);
    setPhone(outlet.phone);
    setGstin(outlet.gstin);
    setSettings(outlet.settings);
    setUiConfig(outlet.ui_config);
    setConfirmReset(false);
  }, [outlet]);

  if (!outlet || !tenant) return null;

  const toggleFlag = (
    key: 'enable_weight_units' | 'enable_wastage_log' | 'enable_kot' | 'enable_tables'
  ) => {
    setSettings((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateOutletConfig({
      name,
      address,
      phone,
      gstin,
      settings,
      ui_config: uiConfig,
    });
  };

  const featureFlags: {
    key: 'enable_weight_units' | 'enable_wastage_log' | 'enable_kot' | 'enable_tables';
    title: string;
    scopeHint: string;
    description: string;
  }[] = [
    {
      key: 'enable_weight_units',
      title: 'Weight Units & Scale Mode',
      scopeHint: 'retail_weight',
      description:
        'Enables kg/g unit switching and decimal quick-weight presets inside the POS cart.',
    },
    {
      key: 'enable_wastage_log',
      title: 'Daily Wastage & Shrinkage Hook',
      scopeHint: 'retail_weight',
      description:
        'Surfaces spoilage/trimming wastage alerts on the Dashboard and enables wastage module slot.',
    },
    {
      key: 'enable_kot',
      title: 'Kitchen Order Ticket (KOT) Routing',
      scopeHint: 'restaurant',
      description:
        'Activates the KOT kitchen routing hook boundary for food preparation printers.',
    },
    {
      key: 'enable_tables',
      title: 'Dine-In Table Floorplan Hook',
      scopeHint: 'restaurant',
      description:
        'Activates the table assignment and active cover extension slot for restaurant service.',
    },
  ];

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500">
            {tenant.name} · Tenant ID <span className="font-mono">{tenant.tenant_id}</span> · Outlet ID{' '}
            <span className="font-mono">{outlet.outlet_id}</span>
          </p>
          <h1 className="text-2xl font-bold text-slate-900 mt-0.5">
            Outlet Settings & Module Manager
          </h1>
        </div>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        {/* Outlet & Tax Configuration */}
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <Sliders className="w-4 h-4 text-slate-700" aria-hidden="true" />
            <h2 className="text-base font-bold text-slate-900">
              Receipt Header & GST Configuration
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700">Outlet Display Name</span>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700">GSTIN</span>
              <input
                type="text"
                required
                value={gstin}
                onChange={(e) => setGstin(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono uppercase border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700">Outlet Phone</span>
              <input
                type="text"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700">Outlet Address</span>
              <input
                type="text"
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-100">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700">
                Default Thermal Paper Width
              </span>
              <select
                value={settings.receipt_width}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    receipt_width: e.target.value as ReceiptWidth,
                  }))
                }
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
              >
                <option value="80mm">80mm Standard Roll</option>
                <option value="58mm">58mm Compact Roll</option>
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700">
                Outlet Default GST Slab
              </span>
              <select
                value={settings.default_gst_rate}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    default_gst_rate: Number(e.target.value) as GstRate,
                  }))
                }
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
              >
                <option value={0}>0% (Exempt / Fresh)</option>
                <option value={5}>5% (2.5% CGST + 2.5% SGST)</option>
                <option value={12}>12% (6% CGST + 6% SGST)</option>
                <option value={18}>18% (9% CGST + 9% SGST)</option>
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700">
                Tax Pricing Mode
              </span>
              <select
                value={settings.tax_inclusive ? 'inclusive' : 'exclusive'}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    tax_inclusive: e.target.value === 'inclusive',
                  }))
                }
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
              >
                <option value="exclusive">Tax Exclusive (Add GST on top)</option>
                <option value="inclusive">Tax Inclusive (MRP includes GST)</option>
              </select>
            </label>
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-700">
              Receipt Footer Note
            </span>
            <input
              type="text"
              value={settings.receipt_footer_note}
              onChange={(e) =>
                setSettings((prev) => ({
                  ...prev,
                  receipt_footer_note: e.target.value,
                }))
              }
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
            />
          </label>
        </section>

        {/* Tenant & Outlet Branding / UI Config */}
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Palette className="w-4 h-4 text-brand-primary" aria-hidden="true" />
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Tenant Theme &amp; Workspace Preferences
                </h2>
                <p className="text-xs text-slate-500">
                  Config-driven branding applied dynamically across sidebar, billing buttons, and totals.
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <span className="text-xs font-medium text-slate-700 block">
              Curated Brand Color Presets
            </span>
            <div className="flex flex-wrap gap-2">
              {BRAND_SWATCHES.map((swatch) => {
                const selected =
                  uiConfig.primaryColor.toLowerCase() === swatch.primary.toLowerCase();
                return (
                  <button
                    key={swatch.primary}
                    type="button"
                    onClick={() =>
                      setUiConfig((prev) => ({
                        ...prev,
                        primaryColor: swatch.primary,
                        accentColor: swatch.accent,
                      }))
                    }
                    className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-medium min-h-[38px] transition-colors ${
                      selected
                        ? 'bg-brand-soft border-brand-primary text-slate-900 font-semibold'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span
                      className="w-3.5 h-3.5 rounded-sm shrink-0 border border-black/10"
                      style={{ backgroundColor: swatch.primary }}
                      aria-hidden="true"
                    />
                    <span>{swatch.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700">Primary Brand Color</span>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={uiConfig.primaryColor}
                  onChange={(e) =>
                    setUiConfig((prev) => ({ ...prev, primaryColor: e.target.value }))
                  }
                  className="h-10 w-12 rounded-lg border border-slate-300 bg-white p-1 cursor-pointer shrink-0"
                />
                <input
                  type="text"
                  value={uiConfig.primaryColor}
                  onChange={(e) =>
                    setUiConfig((prev) => ({ ...prev, primaryColor: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-xs font-mono uppercase border border-slate-300 rounded-lg focus:outline-none focus:border-slate-500"
                />
              </div>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700">Accent Color</span>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={uiConfig.accentColor}
                  onChange={(e) =>
                    setUiConfig((prev) => ({ ...prev, accentColor: e.target.value }))
                  }
                  className="h-10 w-12 rounded-lg border border-slate-300 bg-white p-1 cursor-pointer shrink-0"
                />
                <input
                  type="text"
                  value={uiConfig.accentColor}
                  onChange={(e) =>
                    setUiConfig((prev) => ({ ...prev, accentColor: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-xs font-mono uppercase border border-slate-300 rounded-lg focus:outline-none focus:border-slate-500"
                />
              </div>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700">Sidebar Brand Label</span>
              <input
                type="text"
                value={uiConfig.brandBadgeText}
                onChange={(e) =>
                  setUiConfig((prev) => ({ ...prev, brandBadgeText: e.target.value }))
                }
                placeholder="e.g. FreshHarvest"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-500"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700">Default Billing Layout</span>
              <select
                value={uiConfig.defaultBillingMode}
                onChange={(e) =>
                  setUiConfig((prev) => ({
                    ...prev,
                    defaultBillingMode: e.target.value as BillingMode,
                  }))
                }
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-slate-500"
              >
                <option value="pos_grid">POS Card Grid (Touch)</option>
                <option value="quick_invoice">Quick Invoice List (Compact)</option>
              </select>
            </label>
          </div>

          <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-4">
            <div>
              <div className="text-sm font-semibold text-slate-900">
                Show Sidebar Counter Badges
              </div>
              <p className="text-xs text-slate-500">
                Displays live cart line count, low-stock alerts, and party count inside the left sidebar.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={uiConfig.showSidebarBadges}
              aria-label="Show Sidebar Counter Badges"
              onClick={() =>
                setUiConfig((prev) => ({
                  ...prev,
                  showSidebarBadges: !prev.showSidebarBadges,
                }))
              }
              className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-150 ${
                uiConfig.showSidebarBadges ? 'bg-brand-primary' : 'bg-slate-300'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow transition duration-150 ${
                  uiConfig.showSidebarBadges ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </section>

        {/* Outlet Feature Flags & Module Manager */}
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Outlet Feature Flags &amp; Vertical Hooks
              </h2>
              <p className="text-xs text-slate-500">
                Flags are isolated per outlet ({outlet.profile}) and persist across sessions.
              </p>
            </div>
          </div>

          <div className="divide-y divide-slate-100">
            {featureFlags.map((flag) => {
              const checked = settings[flag.key];
              return (
                <div
                  key={flag.key}
                  className="py-3.5 flex items-center justify-between gap-4"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900">
                        {flag.title}
                      </span>
                      <span className="text-xs font-mono text-slate-400">
                        · {flag.scopeHint}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500">{flag.description}</p>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={checked}
                    aria-label={flag.title}
                    onClick={() => toggleFlag(flag.key)}
                    className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-500 ${
                      checked ? 'bg-brand-primary' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow transition duration-150 ${
                        checked ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              );
            })}
          </div>

          <div className="pt-3 flex items-center justify-end">
            <button
              type="submit"
              disabled={isMutating}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-brand-primary text-sm font-semibold min-h-[44px]"
            >
              <Save className="w-4 h-4" aria-hidden="true" />
              {isMutating ? 'Saving...' : 'Save Outlet Configuration'}
            </button>
          </div>
        </section>
      </form>

      {/* MyBiz Tenant Subscription Plan Tier */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Crown className="w-4 h-4 text-brand-primary" aria-hidden="true" />
              MyBiz Subscription Plan ({tenant.name})
            </div>
            <p className="text-xs text-slate-500">
              Switch between Starter (core POS &amp; Khata) and Premium (WhatsApp &amp; Instagram Bot, Offer Broadcasts &amp; WA Receipts).
            </p>
          </div>

          <div
            role="group"
            aria-label="Subscription plan tier"
            className="inline-flex p-1 bg-slate-100 rounded-lg border border-slate-200"
          >
            {(
              [
                { id: 'starter', label: 'Starter (Core POS)' },
                { id: 'premium', label: 'Premium (Social + Bot)' },
              ] as { id: SubscriptionPlan; label: string }[]
            ).map((option) => {
              const active = (tenant.plan ?? 'starter') === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  disabled={isMutating}
                  onClick={() => void updateTenantPlan(option.id)}
                  className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors min-h-[38px] whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Isolation & Demo Data Maintenance */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <ShieldCheck className="w-4 h-4 text-brand-primary" aria-hidden="true" />
            Multi-Tenant Persistence Boundary
          </div>
          <p className="text-xs text-slate-500">
            Active storage adapter:{' '}
            {activeDataProvider === 'supabase'
              ? 'Supabase PostgreSQL + Row-Level Security (RLS)'
              : 'Async localStorage Repository (switchable to Supabase via VITE_DATA_PROVIDER)'}
          </p>
        </div>

        {activeDataProvider === 'localstorage' && (!confirmReset ? (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 min-h-[40px]"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            Reset Demo Seed Data
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-red-700">
              Restore original multi-tenant seed?
            </span>
            <button
              type="button"
              onClick={() => setConfirmReset(false)}
              className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 min-h-[36px]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isMutating}
              onClick={() => void resetDemoData()}
              className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold min-h-[36px]"
            >
              Confirm Reset
            </button>
          </div>
        ))}
      </section>
    </div>
  );
};
