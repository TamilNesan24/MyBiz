import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Delete,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Monitor,
  PauseCircle,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Store,
  UserCheck,
} from 'lucide-react';
import { usePos } from '../../context/PosContext';

export const TerminalPinLockScreen: React.FC = () => {
  const {
    terminalAuthStatus,
    terminalResolution,
    currentDeviceIdentity,
    refreshTerminalGate,
    requestCurrentDeviceWhitelist,
    verifyTerminalKey,
    unlockTerminalWithPin,
    lockTerminal,
    isLoading,
    showToast,
  } = usePos();

  const [accessKey, setAccessKey] = useState<string>('');
  const [showKeyDigits, setShowKeyDigits] = useState<boolean>(false);
  const [selectedUserId, setSelectedUserId] = useState<string>('');
  const [pin, setPin] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [failedAttempts, setFailedAttempts] = useState<number>(0);
  const [cooldownUntil, setCooldownUntil] = useState<number>(0);

  // Device Whitelist Gate State
  const [deviceLabelDraft, setDeviceLabelDraft] = useState<string>(
    currentDeviceIdentity.default_label
  );
  const [requestingWhitelist, setRequestingWhitelist] = useState<boolean>(false);
  const [copiedDeviceId, setCopiedDeviceId] = useState<boolean>(false);

  const staff = terminalResolution?.staff ?? [];
  const outlet = terminalResolution?.outlet;
  const tenant = terminalResolution?.tenant;
  const terminal = terminalResolution?.terminal;
  const isDeviceBlocked = terminalAuthStatus === 'device_blocked';
  const isKeyStep = terminalAuthStatus === 'key_required';
  const isPinStep = terminalAuthStatus === 'pin_locked';
  const targetLength = isKeyStep ? 6 : 4;
  const currentCode = isKeyStep ? accessKey : pin;

  useEffect(() => {
    setAuthError(null);
    setFailedAttempts(0);
    setCooldownUntil(0);
    if (isKeyStep) {
      setPin('');
    } else if (isPinStep) {
      setAccessKey('');
    }
  }, [isKeyStep, isPinStep]);

  const submitAccessKey = useCallback(
    async (candidateKey: string) => {
      if (submitting || candidateKey.length !== 6) return;
      const now = Date.now();
      if (now < cooldownUntil) {
        const secs = Math.ceil((cooldownUntil - now) / 1000);
        setAuthError(`Too many wrong attempts. Wait ${secs}s before trying again.`);
        setAccessKey('');
        return;
      }

      setSubmitting(true);
      setAuthError(null);
      try {
        await verifyTerminalKey(candidateKey);
        setFailedAttempts(0);
        setAccessKey('');
      } catch (err) {
        const nextFails = failedAttempts + 1;
        setFailedAttempts(nextFails);
        if (nextFails >= 3) {
          setCooldownUntil(Date.now() + 5000);
          setAuthError('Incorrect 6-digit key (3 attempts). Keypad paused for 5 seconds.');
        } else {
          setAuthError(
            err instanceof Error ? err.message : 'Incorrect 6-digit shop access key.'
          );
        }
        setAccessKey('');
      } finally {
        setSubmitting(false);
      }
    },
    [cooldownUntil, failedAttempts, submitting, verifyTerminalKey]
  );

  const submitPin = useCallback(
    async (candidatePin: string) => {
      if (submitting || candidatePin.length !== 4) return;
      const now = Date.now();
      if (now < cooldownUntil) {
        const secs = Math.ceil((cooldownUntil - now) / 1000);
        setAuthError(`Too many wrong attempts. Wait ${secs}s before trying again.`);
        setPin('');
        return;
      }

      setSubmitting(true);
      setAuthError(null);
      try {
        await unlockTerminalWithPin(candidatePin, selectedUserId || undefined);
        setFailedAttempts(0);
        setPin('');
      } catch (err) {
        const nextFails = failedAttempts + 1;
        setFailedAttempts(nextFails);
        if (nextFails >= 3) {
          setCooldownUntil(Date.now() + 5000);
          setAuthError('Incorrect PIN (3 attempts). Counter keypad paused for 5 seconds.');
        } else {
          setAuthError(err instanceof Error ? err.message : 'Incorrect 4-digit PIN.');
        }
        setPin('');
      } finally {
        setSubmitting(false);
      }
    },
    [cooldownUntil, failedAttempts, selectedUserId, submitting, unlockTerminalWithPin]
  );

  const appendDigit = useCallback(
    (digit: string) => {
      if (submitting || (!isKeyStep && !isPinStep)) return;
      if (Date.now() < cooldownUntil) {
        const secs = Math.ceil((cooldownUntil - Date.now()) / 1000);
        setAuthError(`Wait ${secs}s before retrying.`);
        return;
      }
      setAuthError(null);
      if (isKeyStep) {
        setAccessKey((prev) => {
          if (prev.length >= 6) return prev;
          const next = `${prev}${digit}`;
          if (next.length === 6) {
            window.setTimeout(() => {
              void submitAccessKey(next);
            }, 60);
          }
          return next;
        });
      } else {
        setPin((prev) => {
          if (prev.length >= 4) return prev;
          const next = `${prev}${digit}`;
          if (next.length === 4) {
            window.setTimeout(() => {
              void submitPin(next);
            }, 60);
          }
          return next;
        });
      }
    },
    [cooldownUntil, isKeyStep, isPinStep, submitAccessKey, submitPin, submitting]
  );

  const handleBackspace = useCallback(() => {
    if (submitting) return;
    setAuthError(null);
    if (isKeyStep) {
      setAccessKey((prev) => prev.slice(0, -1));
    } else {
      setPin((prev) => prev.slice(0, -1));
    }
  }, [isKeyStep, submitting]);

  const handleClear = useCallback(() => {
    if (submitting) return;
    setAuthError(null);
    if (isKeyStep) {
      setAccessKey('');
    } else {
      setPin('');
    }
  }, [isKeyStep, submitting]);

  useEffect(() => {
    if (!isKeyStep && !isPinStep) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault();
        appendDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        handleClear();
      } else if (e.key === 'Enter' && currentCode.length === targetLength) {
        e.preventDefault();
        if (isKeyStep) {
          void submitAccessKey(currentCode);
        } else {
          void submitPin(currentCode);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    appendDigit,
    currentCode,
    handleBackspace,
    handleClear,
    isKeyStep,
    isPinStep,
    submitAccessKey,
    submitPin,
    targetLength,
  ]);

  const handleCopyDeviceId = async () => {
    try {
      await navigator.clipboard.writeText(currentDeviceIdentity.device_id);
      setCopiedDeviceId(true);
      showToast('success', 'Copied this computer’s Device ID');
      window.setTimeout(() => setCopiedDeviceId(false), 2000);
    } catch {
      showToast('info', `Device ID: ${currentDeviceIdentity.device_id}`);
    }
  };

  const handleRequestWhitelist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (requestingWhitelist) return;
    setRequestingWhitelist(true);
    setAuthError(null);
    try {
      await requestCurrentDeviceWhitelist(deviceLabelDraft);
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Unable to send whitelist request.'
      );
    } finally {
      setRequestingWhitelist(false);
    }
  };

  if (isLoading && terminalAuthStatus === 'loading') {
    return (
      <div className="min-h-screen bg-slate-900 text-slate-100 flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-slate-800/80 border border-slate-700 rounded-2xl p-8 text-center space-y-3">
          <div className="w-10 h-10 rounded-xl bg-slate-700 animate-pulse mx-auto" />
          <div className="text-sm font-semibold text-white">Verifying Authorized Shop Device...</div>
          <p className="text-xs text-slate-400">
            Checking single-computer whitelist and terminal access gate.
          </p>
        </div>
      </div>
    );
  }

  if (terminalAuthStatus === 'invalid_link') {
    return (
      <div className="min-h-screen bg-slate-900 text-slate-100 flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white text-slate-900 rounded-2xl border border-slate-200 shadow-2xl p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-red-50 text-red-600 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-xl font-bold text-slate-900">
              Shop POS Terminal Not Found
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              This shop counter link does not match an active branch endpoint. Ask the store
              admin to share the correct POS URL from the Admin Portal.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (terminalAuthStatus === 'paused') {
    return (
      <div className="min-h-screen bg-slate-900 text-slate-100 flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white text-slate-900 rounded-2xl border border-slate-200 shadow-2xl p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
            <PauseCircle className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <div className="text-xs font-mono text-slate-500">
              {outlet?.code ?? 'POS'} · {tenant?.name ?? 'MyBiz Store'}
            </div>
            <h1 className="text-xl font-bold text-slate-900">
              {outlet?.name ?? 'Shop Terminal'} is Paused
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              The store owner has temporarily paused billing access on this counter endpoint.
              Please contact the owner to re-enable this terminal.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const requiresPinAfterKey = terminal?.require_pin !== false;
  const blockReason = terminalResolution?.device_block_reason;
  const boundDeviceLabel = terminalResolution?.bound_device_label;

  // Device Not Whitelisted Screen (Strictly 1 Shop Computer Allowed)
  if (isDeviceBlocked) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-4xl bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12">
          {/* Left: Shop Identity & Single-Device Policy */}
          <div className="md:col-span-5 bg-slate-50 border-b md:border-b-0 md:border-r border-slate-200 p-6 sm:p-7 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0 bg-brand-primary"
                  aria-hidden="true"
                >
                  <Store className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-mono text-slate-500 truncate">
                    {outlet?.code} · Single-Device POS
                  </div>
                  <div className="text-sm font-bold text-slate-900 truncate">
                    {tenant?.name}
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                <h1 className="text-xl font-bold text-slate-900 leading-snug">
                  {outlet?.name}
                </h1>
                <p className="text-xs text-slate-500">
                  {terminal?.terminal_label ?? 'Main Counter'} · {outlet?.address}
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2.5 text-xs">
                <div className="flex items-center gap-2 font-semibold text-amber-700">
                  <Monitor className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>1. Computer Whitelist Required</span>
                </div>
                <div className="flex items-center gap-2 text-slate-400">
                  <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>2. Verify 6-Digit Shop Access Key</span>
                </div>
                {requiresPinAfterKey && (
                  <div className="flex items-center gap-2 text-slate-400">
                    <KeyRound className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>3. Enter 4-Digit Cashier PIN</span>
                  </div>
                )}
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200 text-[11px] text-slate-500 space-y-1.5">
              <div className="font-semibold text-slate-700 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-brand-primary" aria-hidden="true" />
                One Computer Policy
              </div>
              <p>
                This POS link operates strictly on 1 whitelisted shop computer at a time.
                Opening the link from another PC or phone is blocked automatically.
              </p>
            </div>
          </div>

          {/* Right: Device ID Card & Whitelist Request Form */}
          <div className="md:col-span-7 p-6 sm:p-8 flex flex-col justify-center">
            <div className="max-w-md mx-auto w-full space-y-5">
              <div className="space-y-1.5">
                <div
                  className={`inline-flex items-center gap-2 text-xs font-semibold ${
                    blockReason === 'pending_approval'
                      ? 'text-amber-700'
                      : 'text-red-700'
                  }`}
                >
                  {blockReason === 'pending_approval' ? (
                    <>
                      <Clock className="w-4 h-4 shrink-0" aria-hidden="true" />
                      Approval Pending in Admin Portal
                    </>
                  ) : (
                    <>
                      <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
                      Device Not Whitelisted
                    </>
                  )}
                </div>
                <h2 className="text-xl font-bold text-slate-900">
                  {blockReason === 'pending_approval'
                    ? 'Waiting for Admin Approval'
                    : blockReason === 'different_device_bound'
                      ? 'Another Computer Is Linked to This POS'
                      : 'Authorize This Shop Computer'}
                </h2>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {blockReason === 'pending_approval'
                    ? 'Your request has been sent to the Admin Portal under POS Device & Access. Once the owner approves this computer, click Check Approval Status below.'
                    : blockReason === 'different_device_bound'
                      ? `Only "${boundDeviceLabel || 'the approved shop computer'}" can currently operate this POS. To move billing to this computer, send a request to the admin (approving it will disconnect the old computer).`
                      : 'No shop computer has been whitelisted yet. Share the Device ID below with the owner or submit a request to whitelist this counter computer.'}
                </p>
              </div>

              {/* This Computer's Unique Device ID */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-700">
                    This Computer&apos;s Device ID
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopyDeviceId()}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-brand-primary hover:opacity-80"
                  >
                    {copiedDeviceId ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        Copy ID
                      </>
                    )}
                  </button>
                </div>
                <div className="font-mono text-base font-bold tracking-wider text-slate-900 select-all">
                  {currentDeviceIdentity.device_id}
                </div>
                <div className="text-[11px] text-slate-500">
                  {currentDeviceIdentity.browser_summary}
                </div>
              </div>

              {authError && (
                <div
                  role="alert"
                  className="flex items-center gap-2 px-3 py-2.5 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-700"
                >
                  <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{authError}</span>
                </div>
              )}

              {blockReason === 'pending_approval' ? (
                <div className="space-y-3">
                  <button
                    type="button"
                    onClick={() => void refreshTerminalGate()}
                    className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-brand-primary text-sm font-semibold min-h-[46px]"
                  >
                    <RefreshCw className="w-4 h-4" aria-hidden="true" />
                    Check Approval Status
                  </button>
                </div>
              ) : (
                <form onSubmit={handleRequestWhitelist} className="space-y-3">
                  <label className="block space-y-1.5">
                    <span className="text-xs font-semibold text-slate-700">
                      Counter Computer Name
                    </span>
                    <input
                      type="text"
                      required
                      value={deviceLabelDraft}
                      onChange={(e) => setDeviceLabelDraft(e.target.value)}
                      placeholder="e.g. Vadapalani Main Counter PC"
                      className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-500"
                    />
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <button
                      type="submit"
                      disabled={requestingWhitelist}
                      className="flex-1 py-3 px-4 rounded-xl bg-brand-primary text-sm font-semibold min-h-[46px] disabled:opacity-50"
                    >
                      {requestingWhitelist
                        ? 'Sending Request...'
                        : 'Request Whitelist Approval'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void refreshTerminalGate()}
                      title="Refresh approval status"
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 min-h-[46px]"
                    >
                      <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                      Refresh
                    </button>
                  </div>
                </form>
              )}

              <div className="text-center pt-1">
                <a
                  href="/"
                  className="text-xs text-slate-500 hover:text-slate-800 underline underline-offset-2"
                >
                  Owner? Open Admin Portal to approve this device
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const digits = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

  return (
    <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4 sm:p-8">
      <div className="w-full max-w-4xl bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12">
        {/* Left: Shop Branch Identity & 3-Step Verification Progress */}
        <div className="md:col-span-5 bg-slate-50 border-b md:border-b-0 md:border-r border-slate-200 p-6 sm:p-7 flex flex-col justify-between gap-6">
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0 bg-brand-primary"
                aria-hidden="true"
              >
                <Store className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-mono text-slate-500 truncate">
                  {outlet?.code} · Counter Endpoint
                </div>
                <div className="text-sm font-bold text-slate-900 truncate">
                  {tenant?.name}
                </div>
              </div>
            </div>

            <div className="space-y-1">
              <h1 className="text-xl font-bold text-slate-900 leading-snug">
                {outlet?.name}
              </h1>
              <p className="text-xs text-slate-500">
                {terminal?.terminal_label ?? 'Main Counter'} · {outlet?.address}
              </p>
            </div>

            {/* Verification Progress */}
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2.5">
              <div className="flex items-center gap-2 text-xs">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                <span className="font-semibold text-emerald-700">
                  1. Computer Whitelisted
                </span>
              </div>

              <div className="flex items-center gap-2 text-xs">
                {isPinStep ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                ) : (
                  <ShieldCheck className="w-4 h-4 text-brand-primary shrink-0" aria-hidden="true" />
                )}
                <span
                  className={
                    isPinStep
                      ? 'font-semibold text-emerald-700'
                      : 'font-semibold text-slate-900'
                  }
                >
                  {isPinStep
                    ? '2. 6-Digit Shop Key Verified'
                    : '2. Verify 6-Digit Shop Access Key'}
                </span>
              </div>

              {requiresPinAfterKey && (
                <div className="flex items-center gap-2 text-xs">
                  <KeyRound
                    className={`w-4 h-4 shrink-0 ${
                      isPinStep ? 'text-brand-primary' : 'text-slate-400'
                    }`}
                    aria-hidden="true"
                  />
                  <span
                    className={
                      isPinStep ? 'font-semibold text-slate-900' : 'text-slate-500'
                    }
                  >
                    3. Enter 4-Digit Cashier PIN
                  </span>
                </div>
              )}
            </div>

            {isPinStep && staff.length > 0 && (
              <div className="space-y-2 pt-1">
                <div className="text-xs font-semibold text-slate-700">
                  Cashier on Shift (Optional)
                </div>
                <div className="space-y-1.5">
                  <button
                    type="button"
                    onClick={() => setSelectedUserId('')}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-lg border text-xs font-medium text-left transition-colors min-h-[40px] ${
                      selectedUserId === ''
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <span>Any Authorized Staff (PIN Only)</span>
                  </button>
                  {staff.map((member) => {
                    const selected = selectedUserId === member.user_id;
                    return (
                      <button
                        key={member.user_id}
                        type="button"
                        onClick={() => setSelectedUserId(member.user_id)}
                        className={`w-full flex items-center justify-between px-3 py-2 rounded-lg border text-xs text-left transition-colors min-h-[40px] ${
                          selected
                            ? 'bg-brand-soft border-brand-primary text-slate-900 font-semibold'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <UserCheck className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                          <span className="truncate">{member.name}</span>
                        </span>
                        <span className="text-[11px] capitalize text-slate-500 shrink-0">
                          {member.role}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-slate-200 text-[11px] text-slate-500 space-y-2">
            {isPinStep && (
              <button
                type="button"
                onClick={() => lockTerminal(true)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900"
              >
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                Re-enter 6-Digit Shop Key
              </button>
            )}
            <div className="font-mono text-[11px] text-slate-600">
              Device: {currentDeviceIdentity.device_id}
            </div>
            <p>POS billing only · Inventory managed manually by the owner.</p>
          </div>
        </div>

        {/* Right: Tactile Numeric Keypad (6-Digit Key Step OR 4-Digit Cashier PIN Step) */}
        <div className="md:col-span-7 p-6 sm:p-8 flex flex-col justify-center">
          <div className="max-w-sm mx-auto w-full space-y-6">
            <div className="text-center space-y-1">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                {isKeyStep ? (
                  <ShieldCheck className="w-4 h-4 text-brand-primary" aria-hidden="true" />
                ) : (
                  <KeyRound className="w-4 h-4 text-brand-primary" aria-hidden="true" />
                )}
                <span>
                  {isKeyStep
                    ? 'Enter 6-Digit Shop Access Key'
                    : 'Enter 4-Digit Cashier PIN'}
                </span>
              </div>
              <p className="text-xs text-slate-500">
                {isKeyStep
                  ? 'Ask the store owner for the 6-digit counter key to unlock billing'
                  : 'Tap digits below or type on keyboard'}
              </p>
            </div>

            {/* Code Indicator Boxes */}
            <div className="space-y-2">
              <div
                className="flex items-center justify-center gap-2.5 sm:gap-3 py-1"
                aria-label={`Entered ${currentCode.length} of ${targetLength} digits`}
              >
                {Array.from({ length: targetLength }).map((_, idx) => {
                  const char = currentCode[idx];
                  const filled = Boolean(char);
                  return (
                    <div
                      key={idx}
                      className={`${
                        isKeyStep ? 'w-11 h-13 sm:w-12 sm:h-14' : 'w-12 h-14'
                      } rounded-xl border-2 flex items-center justify-center transition-colors ${
                        authError
                          ? 'border-red-300 bg-red-50'
                          : filled
                            ? 'border-brand-primary bg-brand-soft'
                            : 'border-slate-200 bg-slate-50'
                      }`}
                    >
                      {isKeyStep && showKeyDigits && filled ? (
                        <span className="text-lg font-bold font-mono tabular-nums text-slate-900">
                          {char}
                        </span>
                      ) : (
                        <span
                          className={`w-3 h-3 rounded-full transition-transform ${
                            filled ? 'bg-slate-900 scale-100' : 'bg-slate-300 scale-75'
                          }`}
                        />
                      )}
                    </div>
                  );
                })}
              </div>

              {isKeyStep && (
                <div className="flex justify-center">
                  <button
                    type="button"
                    onClick={() => setShowKeyDigits((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500 hover:text-slate-800 py-1 px-2"
                  >
                    {showKeyDigits ? (
                      <>
                        <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                        Hide key digits
                      </>
                    ) : (
                      <>
                        <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                        Show key digits
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>

            {authError && (
              <div
                role="alert"
                className="flex items-center gap-2 px-3 py-2.5 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-700"
              >
                <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{authError}</span>
              </div>
            )}

            {/* Numeric Keypad */}
            <div className="max-w-xs mx-auto w-full space-y-4">
              <div className="grid grid-cols-3 gap-2.5">
                {digits.map((d) => (
                  <button
                    key={d}
                    type="button"
                    disabled={submitting}
                    onClick={() => appendDigit(d)}
                    className="h-14 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 active:bg-slate-100 text-xl font-bold font-mono tabular-nums text-slate-900 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 disabled:opacity-50"
                  >
                    {d}
                  </button>
                ))}

                <button
                  type="button"
                  disabled={submitting || currentCode.length === 0}
                  onClick={handleClear}
                  className="h-14 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-600 transition-colors disabled:opacity-40"
                >
                  Clear
                </button>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => appendDigit('0')}
                  className="h-14 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 active:bg-slate-100 text-xl font-bold font-mono tabular-nums text-slate-900 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 disabled:opacity-50"
                >
                  0
                </button>

                <button
                  type="button"
                  disabled={submitting || currentCode.length === 0}
                  onClick={handleBackspace}
                  aria-label="Backspace"
                  className="h-14 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 flex items-center justify-center text-slate-700 transition-colors disabled:opacity-40"
                >
                  <Delete className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>

              <button
                type="button"
                disabled={submitting || currentCode.length !== targetLength}
                onClick={() =>
                  void (isKeyStep
                    ? submitAccessKey(currentCode)
                    : submitPin(currentCode))
                }
                className="w-full py-3 rounded-xl bg-brand-primary text-sm font-semibold min-h-[48px] transition-opacity disabled:opacity-45"
              >
                {submitting
                  ? isKeyStep
                    ? 'Verifying Shop Key...'
                    : 'Unlocking Counter...'
                  : isKeyStep
                    ? requiresPinAfterKey
                      ? 'Verify Key & Continue'
                      : 'Verify Key & Open Billing'
                    : 'Unlock POS Terminal'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
