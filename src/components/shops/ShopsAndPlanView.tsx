import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Crown,
  ExternalLink,
  Plus,
  Store,
  X,
} from 'lucide-react';
import { usePos } from '../../context/PosContext';
import { OutletProfile, OutletTerminal, SubscriptionPlan } from '../../types/pos';

const PLAN_OPTIONS: {
  id: SubscriptionPlan;
  name: string;
  price: string;
  summary: string;
  features: string[];
}[] = [
  {
    id: 'starter',
    name: 'Starter',
    price: '₹499 / month',
    summary: 'Simple billing & daily price changes for 1 shop.',
    features: [
      'Fast photo billing screen (weight + piece items)',
      'Add & update daily prices anytime',
      'USB weighing scale reader',
      '58mm & 80mm receipt printing',
    ],
  },
  {
    id: 'premium',
    name: 'Premium',
    price: '₹1,499 / month',
    summary: 'Full package with multiple shops & WhatsApp tools.',
    features: [
      'Everything in Starter',
      'Multiple shop branches under 1 mobile number',
      'Social Media & WhatsApp enquiry tools (Beta)',
      '1-computer lock & staff PIN controls',
    ],
  },
];

const SHOP_TYPE_LABELS: Record<OutletProfile, string> = {
  retail_weight: 'Fruits, Veg & Meat (Weight)',
  general_retail: 'Grocery / General Retail',
  restaurant: 'Food / Tea / Bakery',
};

export const ShopsAndPlanView: React.FC = () => {
  const {
    snapshot,
    outlets,
    activeUser,
    isMutating,
    setActiveView,
    requestOutletSwitch,
    listTenantTerminals,
    updateTenantSubscription,
    createOutletForTenant,
    createTenantWithOutlet,
  } = usePos();

  const tenant = snapshot?.tenant;
  const activeOutlet = snapshot?.outlet;

  const [terminals, setTerminals] = useState<OutletTerminal[]>([]);
  const [branchModalOpen, setBranchModalOpen] = useState(false);
  const [onboardModalOpen, setOnboardModalOpen] = useState(false);

  // Add branch form state
  const [branchName, setBranchName] = useState('');
  const [branchAddress, setBranchAddress] = useState('');
  const [branchPhone, setBranchPhone] = useState(tenant?.owner_phone || '');
  const [branchProfile, setBranchProfile] = useState<OutletProfile>('retail_weight');
  const [branchError, setBranchError] = useState<string | null>(null);

  // Onboard new business form state (for MyBiz scaling across customers)
  const [bizName, setBizName] = useState('');
  const [bizOwner, setBizOwner] = useState('');
  const [bizPhone, setBizPhone] = useState('');
  const [bizPin, setBizPin] = useState('1234');
  const [bizAddress, setBizAddress] = useState('');
  const [bizProfile, setBizProfile] = useState<OutletProfile>('retail_weight');
  const [bizPlan, setBizPlan] = useState<SubscriptionPlan>('starter');
  const [bizError, setBizError] = useState<string | null>(null);

  useEffect(() => {
    if (!tenant) return;
    let active = true;
    void listTenantTerminals()
      .then((res) => {
        if (active) setTerminals(res.terminals);
      })
      .catch(() => {
        // Ignore directory fetch error here
      });
    return () => {
      active = false;
    };
  }, [listTenantTerminals, outlets.length, tenant]);

  const ownerShops = useMemo(() => {
    if (!tenant) return [];
    return outlets.filter((o) => o.tenant_id === tenant.tenant_id);
  }, [outlets, tenant]);

  const terminalByOutlet = useMemo(() => {
    return new Map(terminals.map((t) => [t.outlet_id, t]));
  }, [terminals]);

  if (!tenant) return null;

  const currentPlan: SubscriptionPlan = tenant.plan ?? 'starter';
  const status = tenant.subscription_status ?? 'trial';
  const renewsLabel = tenant.subscription_renews_at
    ? new Date(tenant.subscription_renews_at).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : 'Not scheduled';

  const handlePlanChange = async (plan: SubscriptionPlan) => {
    if (plan === currentPlan || isMutating) return;
    await updateTenantSubscription({
      plan,
      status: status === 'expired' ? 'active' : status,
    });
  };

  const handleAddBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!branchName.trim()) {
      setBranchError('Please enter the new shop name.');
      return;
    }
    setBranchError(null);
    try {
      await createOutletForTenant({
        shop_name: branchName.trim(),
        shop_address: branchAddress.trim(),
        phone: branchPhone.trim() || tenant.owner_phone || '',
        profile: branchProfile,
        primary_color: branchProfile === 'retail_weight' ? '#15803D' : '#0F766E',
        switchToNew: false,
      });
      setBranchName('');
      setBranchAddress('');
      setBranchModalOpen(false);
    } catch (err) {
      setBranchError(err instanceof Error ? err.message : 'Unable to add branch.');
    }
  };

  const handleOnboardBusiness = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPhone = bizPhone.replace(/\D/g, '').slice(-10);
    const cleanPin = bizPin.replace(/\D/g, '').slice(0, 4);
    if (!bizName.trim() || !bizOwner.trim()) {
      setBizError('Shop name and owner name are required.');
      return;
    }
    if (cleanPhone.length !== 10) {
      setBizError('Enter a valid 10-digit mobile number.');
      return;
    }
    if (cleanPin.length !== 4) {
      setBizError('Enter a 4-digit login code.');
      return;
    }
    setBizError(null);
    try {
      await createTenantWithOutlet(
        {
          business_name: bizName.trim(),
          owner_name: bizOwner.trim(),
          owner_phone: cleanPhone,
          owner_pin: cleanPin,
          shop_name: bizName.trim(),
          shop_address: bizAddress.trim(),
          profile: bizProfile,
          plan: bizPlan,
          primary_color: bizProfile === 'retail_weight' ? '#15803D' : '#0F766E',
        },
        { signInAsOwner: false }
      );
      setBizName('');
      setBizOwner('');
      setBizPhone('');
      setBizAddress('');
      setOnboardModalOpen(false);
    } catch (err) {
      setBizError(err instanceof Error ? err.message : 'Unable to onboard business.');
    }
  };

  return (
    <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs text-slate-500">
            Linked Mobile:{' '}
            <span className="font-mono font-bold text-slate-800">
              {tenant.owner_phone || activeUser?.phone || 'Not linked'}
            </span>
            {' · '}
            Owner: <span className="font-semibold text-slate-800">{tenant.owner_name || activeUser?.name}</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900">
            Shops &amp; Subscription Plan
          </h1>
          <p className="text-sm text-slate-600">
            Manage every shop linked to your mobile number, switch plans, or add a new customer
            business.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setBranchError(null);
              setBranchPhone(tenant.owner_phone || '');
              setBranchModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-brand-primary text-xs font-bold min-h-[42px] whitespace-nowrap"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            Add New Branch
          </button>

          <button
            type="button"
            onClick={() => {
              setBizError(null);
              setOnboardModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800 min-h-[42px] whitespace-nowrap"
          >
            <Store className="w-4 h-4 text-slate-600" aria-hidden="true" />
            Onboard New Customer
          </button>
        </div>
      </div>

      {/* Linked Branches List */}
      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Your Linked Shops ({ownerShops.length})
            </h2>
            <p className="text-xs text-slate-500">
              All branches under {tenant.name} — tap Open Billing to switch shops
            </p>
          </div>
        </div>

        <div className="divide-y divide-slate-100">
          {ownerShops.map((shop) => {
            const isActive = shop.outlet_id === activeOutlet?.outlet_id;
            const term = terminalByOutlet.get(shop.outlet_id);
            return (
              <div
                key={shop.outlet_id}
                className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <span
                    className="w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0"
                    style={{ backgroundColor: shop.ui_config.primaryColor }}
                    aria-hidden="true"
                  >
                    <Store className="w-5 h-5" />
                  </span>
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-slate-900 truncate">
                        {shop.name}
                      </span>
                      <span className="font-mono text-[11px] font-semibold text-slate-500">
                        {shop.code}
                      </span>
                      {isActive && (
                        <span className="text-xs font-bold text-[#15803D]">· Active Now</span>
                      )}
                    </div>
                    <div className="text-xs text-slate-600 truncate">
                      {SHOP_TYPE_LABELS[shop.profile]} · {shop.address || 'Address not set'}
                    </div>
                    {term && (
                      <div className="text-[11px] font-mono text-slate-500">
                        POS Link: /{term.outlet_slug}/pos
                        {!term.device_whitelist_enabled ? ' · Demo: Open on any device' : ' · 1-PC Lock On'}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {term && (
                    <a
                      href={`/${term.outlet_slug}/pos`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 min-h-[38px] whitespace-nowrap"
                    >
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                      POS Screen
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      if (!isActive) requestOutletSwitch(shop.tenant_id, shop.outlet_id);
                      setActiveView('pos');
                    }}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold min-h-[38px] whitespace-nowrap ${
                      isActive
                        ? 'bg-slate-100 text-slate-800 hover:bg-slate-200'
                        : 'bg-slate-900 text-white hover:bg-slate-800'
                    }`}
                  >
                    {isActive ? 'Open Billing' : 'Switch & Bill'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Subscription Plan Section */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-1.5">
              <Crown className="w-4 h-4 text-amber-600" aria-hidden="true" />
              Subscription Status
            </h2>
            <p className="text-xs text-slate-600">
              {status === 'trial'
                ? `7-Day Demo Trial active · Trial ends ${renewsLabel}`
                : status === 'active'
                  ? `Active subscription · Next billing ${renewsLabel}`
                  : 'Subscription expired — renew to keep billing active'}
            </p>
          </div>
          <span
            className={`text-xs font-bold px-3 py-1 rounded-lg ${
              status === 'trial'
                ? 'bg-amber-50 text-amber-800 border border-amber-200'
                : status === 'active'
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : 'bg-red-50 text-red-700 border border-red-200'
            }`}
          >
            {status === 'trial' ? 'Demo Trial' : status === 'active' ? 'Active Plan' : 'Expired'}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {PLAN_OPTIONS.map((plan) => {
            const isSelected = currentPlan === plan.id;
            return (
              <div
                key={plan.id}
                className={`rounded-2xl border p-5 flex flex-col justify-between gap-4 bg-white ${
                  isSelected ? 'border-[#15803D] ring-1 ring-[#15803D]/20' : 'border-slate-200'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-lg font-bold text-slate-900">{plan.name}</h3>
                      <p className="text-xs text-slate-600 mt-0.5">{plan.summary}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-base font-bold font-mono tabular-nums text-slate-900">
                        {plan.price}
                      </div>
                      {isSelected && (
                        <div className="inline-flex items-center gap-1 text-[11px] font-bold text-[#15803D]">
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          Current Plan
                        </div>
                      )}
                    </div>
                  </div>

                  <ul className="space-y-1.5 text-xs text-slate-700 pt-1">
                    {plan.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2">
                        <Check className="w-3.5 h-3.5 text-[#15803D] shrink-0 mt-0.5" aria-hidden="true" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  disabled={isSelected || isMutating}
                  onClick={() => void handlePlanChange(plan.id)}
                  className={`w-full py-2.5 px-4 rounded-xl text-xs font-bold min-h-[42px] transition-colors ${
                    isSelected
                      ? 'bg-emerald-50 text-[#15803D] cursor-default'
                      : 'bg-slate-900 hover:bg-slate-800 text-white'
                  }`}
                >
                  {isSelected ? 'Selected' : `Switch to ${plan.name}`}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Add Branch Modal */}
      {branchModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-branch-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
        >
          <form
            onSubmit={handleAddBranch}
            className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <div className="text-xs text-slate-500">{tenant.name}</div>
                <h2 id="add-branch-title" className="text-base font-bold text-slate-900">
                  Add New Shop Branch
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setBranchModalOpen(false)}
                aria-label="Close modal"
                className="p-2 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3.5">
              {branchError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
                  {branchError}
                </div>
              )}

              <label className="block space-y-1">
                <span className="text-xs font-bold text-slate-800">Shop / Branch Name *</span>
                <input
                  type="text"
                  required
                  value={branchName}
                  onChange={(e) => setBranchName(e.target.value)}
                  placeholder="e.g., Hanifa Bhai — Anna Nagar Vegetables"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-[#15803D] min-h-[44px]"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-bold text-slate-800">Shop Type</span>
                <select
                  value={branchProfile}
                  onChange={(e) => setBranchProfile(e.target.value as OutletProfile)}
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-[#15803D] min-h-[44px]"
                >
                  <option value="retail_weight">Fruits, Veg &amp; Meat (Weight)</option>
                  <option value="general_retail">Grocery / General Retail</option>
                  <option value="restaurant">Food / Tea / Bakery</option>
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-bold text-slate-800">Phone Number</span>
                <input
                  type="tel"
                  value={branchPhone}
                  onChange={(e) => setBranchPhone(e.target.value)}
                  placeholder="9840944649"
                  className="w-full px-3.5 py-2.5 text-sm font-mono border border-slate-300 rounded-xl focus:outline-none focus:border-[#15803D] min-h-[44px]"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-bold text-slate-800">Shop Address</span>
                <input
                  type="text"
                  value={branchAddress}
                  onChange={(e) => setBranchAddress(e.target.value)}
                  placeholder="Street, area & pincode"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-[#15803D] min-h-[44px]"
                />
              </label>
            </div>

            <div className="px-5 py-4 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setBranchModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 min-h-[40px]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isMutating}
                className="px-4 py-2 rounded-xl bg-brand-primary text-xs font-bold min-h-[40px]"
              >
                {isMutating ? 'Adding...' : 'Create Branch'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Onboard New Customer Business Modal */}
      {onboardModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="onboard-biz-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
        >
          <form
            onSubmit={handleOnboardBusiness}
            className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <div className="text-xs text-slate-500">MyBiz Multi-Shop Onboarding</div>
                <h2 id="onboard-biz-title" className="text-base font-bold text-slate-900">
                  Register New Shop Customer
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setOnboardModalOpen(false)}
                aria-label="Close modal"
                className="p-2 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3">
              {bizError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
                  {bizError}
                </div>
              )}

              <label className="block space-y-1">
                <span className="text-xs font-bold text-slate-800">Business / Shop Name *</span>
                <input
                  type="text"
                  required
                  value={bizName}
                  onChange={(e) => setBizName(e.target.value)}
                  placeholder="e.g., Murugan Fruit Stall"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-[#15803D] min-h-[44px]"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-slate-800">Owner Name *</span>
                  <input
                    type="text"
                    required
                    value={bizOwner}
                    onChange={(e) => setBizOwner(e.target.value)}
                    placeholder="Owner name"
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-[#15803D] min-h-[44px]"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-bold text-slate-800">Mobile Number *</span>
                  <input
                    type="tel"
                    inputMode="numeric"
                    required
                    maxLength={10}
                    value={bizPhone}
                    onChange={(e) => setBizPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    placeholder="98XXXXXXXX"
                    className="w-full px-3.5 py-2.5 text-sm font-mono border border-slate-300 rounded-xl focus:outline-none focus:border-[#15803D] min-h-[44px]"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-slate-800">4-Digit Login Code *</span>
                  <input
                    type="tel"
                    inputMode="numeric"
                    required
                    maxLength={4}
                    value={bizPin}
                    onChange={(e) => setBizPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    className="w-full px-3.5 py-2.5 text-sm font-mono border border-slate-300 rounded-xl focus:outline-none focus:border-[#15803D] min-h-[44px]"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-bold text-slate-800">Plan</span>
                  <select
                    value={bizPlan}
                    onChange={(e) => setBizPlan(e.target.value as SubscriptionPlan)}
                    className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-[#15803D] min-h-[44px]"
                  >
                    <option value="starter">Starter (₹499/mo)</option>
                    <option value="premium">Premium (₹1,499/mo)</option>
                  </select>
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-bold text-slate-800">Shop Type</span>
                <select
                  value={bizProfile}
                  onChange={(e) => setBizProfile(e.target.value as OutletProfile)}
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-[#15803D] min-h-[44px]"
                >
                  <option value="retail_weight">Fruits, Veg &amp; Meat (Weight)</option>
                  <option value="general_retail">Grocery / General Retail</option>
                  <option value="restaurant">Food / Tea / Bakery</option>
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-bold text-slate-800">Area / Address</span>
                <input
                  type="text"
                  value={bizAddress}
                  onChange={(e) => setBizAddress(e.target.value)}
                  placeholder="Optional"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-[#15803D] min-h-[44px]"
                />
              </label>
            </div>

            <div className="px-5 py-4 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setOnboardModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 min-h-[40px]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isMutating}
                className="px-4 py-2 rounded-xl bg-brand-primary text-xs font-bold min-h-[40px]"
              >
                {isMutating ? 'Creating...' : 'Create Customer Shop'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
