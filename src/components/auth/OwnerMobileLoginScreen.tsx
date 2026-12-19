import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, Phone, Store } from 'lucide-react';
import { usePos } from '../../context/PosContext';

const DEMO_OWNER_PHONE = '9840944649';
const DEMO_OWNER_NAME = 'Subaer';
const DEMO_OWNER_CODE = '4649';

function formatIndianMobile(digits: string): string {
  const clean = digits.replace(/\D/g, '').slice(0, 10);
  if (clean.length <= 5) return clean;
  return `${clean.slice(0, 5)} ${clean.slice(5)}`;
}

export const OwnerMobileLoginScreen: React.FC = () => {
  const { signInOwner } = usePos();

  const [step, setStep] = useState<'phone' | 'code'>('phone');
  const [phoneDigits, setPhoneDigits] = useState<string>('');
  const [codeDigits, setCodeDigits] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState<boolean>(false);

  const handleRequestCode = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = phoneDigits.replace(/\D/g, '');
    if (cleaned.length !== 10) {
      setError('Please enter your 10-digit mobile number.');
      return;
    }
    if (cleaned !== DEMO_OWNER_PHONE) {
      setError(
        `This number is not registered yet. For ${DEMO_OWNER_NAME} (Hanifa Bhai shops), use ${DEMO_OWNER_PHONE}.`
      );
      return;
    }
    setError(null);
    setCodeDigits('');
    setStep('code');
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

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden">
        {/* Top Shop Identity Banner */}
        <div className="px-6 py-6 bg-slate-900 text-white text-center space-y-2.5">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#15803D] flex items-center justify-center shadow-sm">
            <Store className="w-7 h-7 text-white" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-white">
              Hanifa Bhai Shops
            </h1>
            <p className="text-sm text-slate-300 mt-0.5">
              Fresh Fruits &amp; Vegetables · Meat Shop
            </p>
          </div>
        </div>

        {/* Sign-In Form Body */}
        <div className="p-6 space-y-5">
          {step === 'phone' ? (
            <form onSubmit={handleRequestCode} className="space-y-4">
              <div className="text-center space-y-1">
                <h2 className="text-lg font-bold text-slate-900">Owner Sign In</h2>
                <p className="text-sm text-slate-600">
                  Enter your mobile number to open billing &amp; prices
                </p>
              </div>

              {error && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-red-50 border border-red-200 text-sm font-medium text-red-700"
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
                className="w-full py-3.5 px-4 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white font-bold text-base min-h-[54px] flex items-center justify-center gap-2 transition-colors"
              >
                <span>Get Code</span>
                <ArrowRight className="w-5 h-5" aria-hidden="true" />
              </button>

              {/* Simple Owner Account Helper */}
              <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs text-slate-500">Registered Owner</div>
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
                  <span>Welcome, {DEMO_OWNER_NAME}</span>
                </div>
                <h2 className="text-lg font-bold text-slate-900">Enter 4-Digit Code</h2>
                <p className="text-sm text-slate-600">
                  Sent to{' '}
                  <span className="font-mono font-bold text-slate-900">
                    +91 {formatIndianMobile(phoneDigits)}
                  </span>
                </p>
              </div>

              {error && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-red-50 border border-red-200 text-sm font-medium text-red-700"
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
                  Preview code:{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setCodeDigits(DEMO_OWNER_CODE);
                      void submitCode(DEMO_OWNER_CODE);
                    }}
                    className="font-mono font-bold text-slate-900 hover:text-[#15803D] underline"
                  >
                    {DEMO_OWNER_CODE}
                  </button>
                </span>
              </div>
            </form>
          )}
        </div>
      </div>

      <p className="mt-5 text-xs text-slate-500 text-center max-w-sm">
        Staff billing computers use the separate locked shop counter link.
      </p>
    </div>
  );
};
