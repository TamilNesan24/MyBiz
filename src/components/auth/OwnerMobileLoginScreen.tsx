import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Phone,
  Plus,
  Store,
} from 'lucide-react';
import { usePos } from '../../context/PosContext';
import { OutletProfile, SubscriptionPlan } from '../../types/pos';

const DEMO_OWNER_PHONE = '9840944649';
const DEMO_OWNER_NAME = 'Subaer';
const DEMO_OWNER_CODE = '4649';
const SHOW_SUBSCRIPTION_SIGNUP = false;

function formatIndianMobile(digits: string): string {
  const clean = digits.replace(/\D/g, '').slice(0, 10);
  if (clean.length <= 5) return clean;
  return `${clean.slice(0, 5)} ${clean.slice(5)}`;
}

const SHOP_TYPE_OPTIONS: { value: OutletProfile; label: string; helper: string }[] = [
  {
    value: 'retail_weight',
    label: 'Fruits, Veg & Meat',
    helper: 'Weight scale billing (kg / g)',
  },
  {
    value: 'general_retail',
    label: 'Grocery / General Shop',
    helper: 'Fast piece & pack billing',
  },
  {
    value: 'restaurant',
    label: 'Food / Tea / Bakery',
    helper: 'Quick counter billing',
  },
];

export const OwnerMobileLoginScreen: React.FC = () => {
  const { lookupOwnerByPhone, signInOwner, createTenantWithOutlet } = usePos();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [step, setStep] = useState<'phone' | 'code'>('phone');
  const [phoneDigits, setPhoneDigits] = useState<string>('');
  const [codeDigits, setCodeDigits] = useState<string>('');
  const [matchedOwner, setMatchedOwner] = useState<{
    ownerName: string;
    businessName: string;
    outletCount: number;
    expectedDemoCode?: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState<boolean>(false);

  // New shop onboarding fields
  const [regBusinessName, setRegBusinessName] = useState('');
  const [regOwnerName, setRegOwnerName] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regPin, setRegPin] = useState('1234');
  const [regAddress, setRegAddress] = useState('');
  const [regProfile, setRegProfile] = useState<OutletProfile>('retail_weight');
  const [regPlan, setRegPlan] = useState<SubscriptionPlan>('premium');

  const handleRequestCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = phoneDigits.replace(/\D/g, '');
    if (cleaned.length !== 10) {
      setError('Please enter your 10-digit mobile number.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const match = await lookupOwnerByPhone(cleaned);
      if (!match) {
        setError(
          SHOW_SUBSCRIPTION_SIGNUP
            ? `Mobile number ${cleaned} is not linked to any shop yet. Tap "New Shop? Register" below to start a 7-day trial, or use ${DEMO_OWNER_PHONE} (${DEMO_OWNER_NAME}).`
            : `Mobile number ${cleaned} is not registered yet. For ${DEMO_OWNER_NAME} (Hanifa Bhai shops), use ${DEMO_OWNER_PHONE}.`
        );
        return;
      }
      setMatchedOwner({
        ownerName: match.ownerName,
        businessName: match.tenant.name,
        outletCount: match.outletCount,
        expectedDemoCode: match.tenant.owner_pin || DEMO_OWNER_CODE,
      });
      setCodeDigits('');
      setStep('code');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to check mobile number.');
    } finally {
      setSubmitting(false);
    }
  };

  const submitCode = async (candidateCode: string) => {
    const cleanedCode = candidateCode.replace(/\D/g, '').slice(0, 4);
    if (cleanedCode.length !== 4 || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      await signInOwner(phoneDigits, cleanedCode);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
      setCodeDigits('');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (codeDigits.length !== 4) {
      setError('Please enter the 4-digit code.');
      return;
    }
    void submitCode(codeDigits);
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPhone = regPhone.replace(/\D/g, '').slice(-10);
    const cleanPin = regPin.replace(/\D/g, '').slice(0, 4);
    if (!regBusinessName.trim()) {
      setError('Please enter your shop name.');
      return;
    }
    if (!regOwnerName.trim()) {
      setError('Please enter the owner name.');
      return;
    }
    if (cleanPhone.length !== 10) {
      setError('Please enter a valid 10-digit mobile number.');
      return;
    }
    if (cleanPin.length !== 4) {
      setError('Please set a 4-digit sign-in code.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await createTenantWithOutlet(
        {
          business_name: regBusinessName.trim(),
          owner_name: regOwnerName.trim(),
          owner_phone: cleanPhone,
          owner_pin: cleanPin,
          shop_name: regBusinessName.trim(),
          shop_address: regAddress.trim(),
          profile: regProfile,
          plan: regPlan,
          primary_color: regProfile === 'retail_weight' ? '#15803D' : '#0F766E',
        },
        { signInAsOwner: true }
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create shop account.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden">
        {/* Brand Banner */}
        <div className="px-6 py-6 bg-slate-900 text-white text-center space-y-2.5">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#15803D] flex items-center justify-center shadow-sm">
            <Store className="w-7 h-7 text-white" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-white">MyBiz Shop Billing</h1>
            <p className="text-sm text-slate-300 mt-0.5">
              Fast visual billing for shops · Sign in with mobile
            </p>
          </div>
        </div>

        {/* Mode Tabs (hidden temporarily during demo period) */}
        {SHOW_SUBSCRIPTION_SIGNUP && (
          <div className="grid grid-cols-2 border-b border-slate-200 bg-slate-50 text-xs font-bold">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`py-3 min-h-[44px] transition-colors ${
                mode === 'login'
                  ? 'bg-white text-slate-900 border-b-2 border-[#15803D]'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Owner Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`py-3 min-h-[44px] inline-flex items-center justify-center gap-1 transition-colors ${
                mode === 'register'
                  ? 'bg-white text-slate-900 border-b-2 border-[#15803D]'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              New Shop (7-Day Trial)
            </button>
          </div>
        )}

        {/* Body */}
        <div className="p-6 space-y-5">
          {mode === 'register' ? (
            <form onSubmit={handleRegisterSubmit} className="space-y-4">
              <div className="text-center space-y-1">
                <h2 className="text-lg font-bold text-slate-900">Start Your Shop</h2>
                <p className="text-xs text-slate-600">
                  Link your mobile number to create your own shop billing workspace
                </p>
              </div>

              {error && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-medium text-red-700"
                >
                  {error}
                </div>
              )}

              <div className="space-y-3">
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-slate-800">Shop Name *</span>
                  <input
                    type="text"
                    required
                    value={regBusinessName}
                    onChange={(e) => setRegBusinessName(e.target.value)}
                    placeholder="e.g., Selvam Fresh Vegetables"
                    className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:bg-white focus:border-[#15803D] min-h-[44px]"
                  />
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-xs font-bold text-slate-800">Owner Name *</span>
                    <input
                      type="text"
                      required
                      value={regOwnerName}
                      onChange={(e) => setRegOwnerName(e.target.value)}
                      placeholder="Your name"
                      className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:bg-white focus:border-[#15803D] min-h-[44px]"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs font-bold text-slate-800">Mobile Number *</span>
                    <input
                      type="tel"
                      inputMode="numeric"
                      required
                      maxLength={10}
                      value={regPhone}
                      onChange={(e) =>
                        setRegPhone(e.target.value.replace(/\D/g, '').slice(0, 10))
                      }
                      placeholder="98XXXXXXXX"
                      className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:bg-white focus:border-[#15803D] min-h-[44px]"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-xs font-bold text-slate-800">4-Digit Login Code *</span>
                    <input
                      type="tel"
                      inputMode="numeric"
                      required
                      maxLength={4}
                      value={regPin}
                      onChange={(e) =>
                        setRegPin(e.target.value.replace(/\D/g, '').slice(0, 4))
                      }
                      placeholder="1234"
                      className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:bg-white focus:border-[#15803D] min-h-[44px]"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs font-bold text-slate-800">Starting Plan</span>
                    <select
                      value={regPlan}
                      onChange={(e) => setRegPlan(e.target.value as SubscriptionPlan)}
                      className="w-full px-3 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:bg-white focus:border-[#15803D] min-h-[44px]"
                    >
                      <option value="starter">Starter · ₹499/mo</option>
                      <option value="premium">Premium · ₹1,499/mo</option>
                    </select>
                  </label>
                </div>

                <label className="block space-y-1">
                  <span className="text-xs font-bold text-slate-800">Shop Area / Address</span>
                  <input
                    type="text"
                    value={regAddress}
                    onChange={(e) => setRegAddress(e.target.value)}
                    placeholder="Street & area (printed on receipts)"
                    className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:bg-white focus:border-[#15803D] min-h-[44px]"
                  />
                </label>

                <fieldset className="space-y-1.5">
                  <legend className="text-xs font-bold text-slate-800">Shop Type</legend>
                  <div className="grid grid-cols-1 gap-1.5">
                    {SHOP_TYPE_OPTIONS.map((opt) => (
                      <label
                        key={opt.value}
                        className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border cursor-pointer text-xs transition-colors ${
                          regProfile === opt.value
                            ? 'border-[#15803D] bg-emerald-50 text-slate-900 font-semibold'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <input
                            type="radio"
                            name="shop_type"
                            value={opt.value}
                            checked={regProfile === opt.value}
                            onChange={() => setRegProfile(opt.value)}
                            className="accent-[#15803D]"
                          />
                          <span className="font-bold">{opt.label}</span>
                        </span>
                        <span className="text-[11px] text-slate-500">{opt.helper}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3.5 px-4 rounded-xl bg-[#15803D] hover:bg-[#166534] disabled:bg-slate-300 text-white font-bold text-base min-h-[52px] transition-colors"
              >
                {submitting ? 'Creating Shop...' : 'Start Free 7-Day Trial'}
              </button>
            </form>
          ) : step === 'phone' ? (
            <form onSubmit={handleRequestCode} className="space-y-4">
              <div className="text-center space-y-1">
                <h2 className="text-lg font-bold text-slate-900">Owner Sign In</h2>
                <p className="text-sm text-slate-600">
                  Enter your registered mobile number to open your shops
                </p>
              </div>

              {error && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-medium text-red-700"
                >
                  {error}
                </div>
              )}

              <label className="block space-y-1.5">
                <span className="text-sm font-bold text-slate-800">Mobile Number</span>
                <div className="flex items-center bg-slate-50 border-2 border-slate-300 rounded-xl overflow-hidden focus-within:bg-white focus-within:border-[#15803D]">
                  <span className="px-3.5 py-3 text-base font-bold font-mono text-slate-600 border-r border-slate-200 bg-slate-100 select-none">
                    +91
                  </span>
                  <input
                    type="tel"
                    inputMode="numeric"
                    autoFocus
                    maxLength={10}
                    value={phoneDigits}
                    onChange={(e) => {
                      const onlyDigits = e.target.value.replace(/\D/g, '').slice(0, 10);
                      setPhoneDigits(onlyDigits);
                      if (error) setError(null);
                    }}
                    placeholder="9840944649"
                    aria-label="10-digit mobile number"
                    className="flex-1 px-4 py-3 text-xl font-bold font-mono tabular-nums tracking-wide text-slate-900 bg-transparent focus:outline-none min-h-[54px]"
                  />
                </div>
              </label>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3.5 px-4 rounded-xl bg-[#15803D] hover:bg-[#166534] disabled:bg-slate-300 text-white font-bold text-base min-h-[54px] flex items-center justify-center gap-2 transition-colors"
              >
                <span>{submitting ? 'Checking...' : 'Continue'}</span>
                <ArrowRight className="w-5 h-5" aria-hidden="true" />
              </button>

              {/* Demo Owner Helper */}
              <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs text-slate-500">Hanifa Bhai Demo Owner</div>
                  <div className="text-sm font-bold text-slate-900">
                    {DEMO_OWNER_NAME} ·{' '}
                    <span className="font-mono tabular-nums">{DEMO_OWNER_PHONE}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPhoneDigits(DEMO_OWNER_PHONE);
                    setError(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-800 whitespace-nowrap shrink-0 min-h-[38px]"
                >
                  <Phone className="w-3.5 h-3.5" aria-hidden="true" />
                  Fill Number
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleVerifySubmit} className="space-y-4">
              <div className="text-center space-y-1">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#15803D]">
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  <span>
                    {matchedOwner?.ownerName} · {matchedOwner?.businessName} (
                    {matchedOwner?.outletCount}{' '}
                    {matchedOwner?.outletCount === 1 ? 'shop' : 'shops'})
                  </span>
                </div>
                <h2 className="text-lg font-bold text-slate-900">Enter 4-Digit Code</h2>
                <p className="text-sm text-slate-600">
                  Mobile:{' '}
                  <span className="font-mono font-bold text-slate-900">
                    +91 {formatIndianMobile(phoneDigits)}
                  </span>
                </p>
              </div>

              {error && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-medium text-red-700"
                >
                  {error}
                </div>
              )}

              <label className="block space-y-1.5">
                <span className="sr-only">4-digit verification code</span>
                <input
                  type="tel"
                  inputMode="numeric"
                  autoFocus
                  maxLength={4}
                  value={codeDigits}
                  onChange={(e) => {
                    const onlyDigits = e.target.value.replace(/\D/g, '').slice(0, 4);
                    setCodeDigits(onlyDigits);
                    if (error) setError(null);
                    if (onlyDigits.length === 4) {
                      void submitCode(onlyDigits);
                    }
                  }}
                  placeholder="• • • •"
                  aria-label="4-digit verification code"
                  className="w-full px-4 py-3.5 text-center text-3xl font-bold font-mono tabular-nums tracking-[0.5em] text-slate-900 bg-slate-50 border-2 border-slate-300 rounded-xl focus:outline-none focus:bg-white focus:border-[#15803D] min-h-[64px]"
                />
              </label>

              <button
                type="submit"
                disabled={submitting || codeDigits.length !== 4}
                className="w-full py-3.5 px-4 rounded-xl bg-[#15803D] hover:bg-[#166534] disabled:bg-slate-300 disabled:text-slate-500 text-white font-bold text-base min-h-[54px] transition-colors"
              >
                {submitting ? 'Signing In...' : 'Sign In'}
              </button>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setStep('phone');
                    setCodeDigits('');
                    setError(null);
                  }}
                  className="inline-flex items-center gap-1 font-semibold text-slate-600 hover:text-slate-900"
                >
                  <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  Change Number
                </button>

                <span className="text-slate-500">
                  Demo code:{' '}
                  <button
                    type="button"
                    onClick={() => {
                      const code = matchedOwner?.expectedDemoCode || DEMO_OWNER_CODE;
                      setCodeDigits(code);
                      void submitCode(code);
                    }}
                    className="font-mono font-bold text-slate-900 hover:text-[#15803D] underline"
                  >
                    {matchedOwner?.expectedDemoCode || DEMO_OWNER_CODE}
                  </button>
                </span>
              </div>
            </form>
          )}
        </div>
      </div>

      <p className="mt-5 text-xs text-slate-500 text-center max-w-sm">
        Staff billing counters use each shop&apos;s direct POS link (device lock paused for demo).
      </p>
    </div>
  );
};
