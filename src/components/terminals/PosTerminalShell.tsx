import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Info,
  LogOut,
  ShieldCheck,
  Store,
  X,
} from 'lucide-react';
import { usePos } from '../../context/PosContext';
import { Order } from '../../types/pos';
import { PosBillingView } from '../pos/PosBillingView';
import { ReceiptModal } from '../receipt/ReceiptModal';
import { TerminalPinLockScreen } from './TerminalPinLockScreen';

export const PosTerminalShell: React.FC = () => {
  const {
    snapshot,
    activeUser,
    terminalAuthStatus,
    terminalResolution,
    signOutOwner,
    isLoading,
    error,
    toast,
    dismissToast,
  } = usePos();

  const [receiptOrder, setReceiptOrder] = useState<Order | null>(null);
  const [focusSearchTick, setFocusSearchTick] = useState(0);

  if (terminalAuthStatus !== 'unlocked') {
    if (
      terminalAuthStatus === 'loading' ||
      (isLoading && terminalAuthStatus !== 'paused' && terminalAuthStatus !== 'invalid_link') ||
      (activeUser?.role === 'owner' && terminalAuthStatus === 'key_required')
    ) {
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
          <div className="text-center space-y-2">
            <div className="w-10 h-10 mx-auto rounded-xl bg-slate-900 flex items-center justify-center">
              <Store className="w-5 h-5 text-white" aria-hidden="true" />
            </div>
            <p className="text-sm font-semibold text-slate-700">Opening billing screen...</p>
          </div>
        </div>
      );
    }
    return (
      <>
        <TerminalPinLockScreen />
        {toast && (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-4 right-4 z-50 max-w-sm bg-slate-900 text-white px-4 py-3 rounded-xl shadow-xl border border-slate-700 flex items-center gap-3 text-xs font-medium"
          >
            {toast.type === 'success' && (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
            )}
            {toast.type === 'error' && (
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0" aria-hidden="true" />
            )}
            {toast.type === 'info' && (
              <Info className="w-4 h-4 text-sky-400 shrink-0" aria-hidden="true" />
            )}
            <span className="flex-1">{toast.message}</span>
            <button
              type="button"
              onClick={dismissToast}
              aria-label="Dismiss notification"
              className="text-slate-400 hover:text-white p-1"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Locked Single-Device POS Register Header */}
      <header className="sticky top-0 z-30 bg-slate-900 text-white border-b border-slate-800 shrink-0">
        <div className="max-w-[1680px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          {/* Zone 1: Locked Shop Identity */}
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 bg-brand-primary"
              aria-hidden="true"
            >
              <Store className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-white truncate">
                {snapshot?.outlet.name ?? terminalResolution?.outlet?.name}
              </div>
              <div className="text-[11px] text-slate-400 truncate">
                Billing Screen
              </div>
            </div>
          </div>

          {/* Zone 2: Whitelisted Device Marker */}
          <div className="hidden sm:flex items-center gap-2 text-xs text-slate-300">
            <ShieldCheck
              className={`w-4 h-4 shrink-0 ${
                terminalResolution?.terminal?.device_whitelist_enabled
                  ? 'text-emerald-400'
                  : 'text-amber-400'
              }`}
              aria-hidden="true"
            />
            <span className="truncate max-w-[240px]">
              {terminalResolution?.terminal?.device_whitelist_enabled
                ? terminalResolution?.terminal?.whitelisted_device?.label ??
                  'Approved Shop Computer'
                : 'Demo Mode · Open on any device'}
            </span>
          </div>

          {/* Zone 3: Signed-in Owner Info, Admin Portal & Sign Out */}
          <div className="flex items-center gap-2.5 shrink-0">
            {activeUser && (
              <div className="hidden md:block text-right pr-1">
                <div className="text-xs font-semibold text-white">{activeUser.name}</div>
                <div className="text-[11px] capitalize text-slate-400">{activeUser.role}</div>
              </div>
            )}

            <a
              href="/"
              title="Back to Admin Portal"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-100 min-h-[38px] whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-slate-300" aria-hidden="true" />
              Admin
            </a>

            <button
              type="button"
              onClick={signOutOwner}
              title="Sign out"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-100 min-h-[38px] whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5 text-slate-300" aria-hidden="true" />
              Sign Out
            </button>
          </div>
        </div>
      </header>

      {/* Non-blocking Toast Banner */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 right-4 z-50 max-w-sm bg-slate-900 text-white px-4 py-3 rounded-xl shadow-xl border border-slate-700 flex items-center gap-3 text-xs font-medium"
        >
          {toast.type === 'success' && (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
          )}
          {toast.type === 'error' && (
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0" aria-hidden="true" />
          )}
          {toast.type === 'info' && (
            <Info className="w-4 h-4 text-sky-400 shrink-0" aria-hidden="true" />
          )}
          <span className="flex-1">{toast.message}</span>
          <button
            type="button"
            onClick={dismissToast}
            aria-label="Dismiss notification"
            className="text-slate-400 hover:text-white p-1"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Strictly POS Billing Only */}
      <main className="flex-1 min-w-0">
        {error ? (
          <div className="max-w-lg mx-auto mt-16 p-6 bg-white border border-red-200 rounded-xl text-center space-y-2">
            <h2 className="text-base font-bold text-red-700">Failed to load shop terminal</h2>
            <p className="text-xs text-slate-600">{error}</p>
          </div>
        ) : isLoading && !snapshot ? (
          <div className="max-w-[1600px] mx-auto px-4 sm:px-6 py-6 space-y-4">
            <div className="h-12 bg-slate-200/70 rounded-lg animate-pulse" />
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-8 h-[460px] bg-slate-200/60 rounded-xl animate-pulse" />
              <div className="lg:col-span-4 h-[460px] bg-slate-200/60 rounded-xl animate-pulse" />
            </div>
          </div>
        ) : (
          <PosBillingView
            onOpenReceipt={(order) => setReceiptOrder(order)}
            focusSearchTick={focusSearchTick}
          />
        )}
      </main>

      {/* Thermal Receipt Preview Modal */}
      {receiptOrder && snapshot && (
        <ReceiptModal
          order={receiptOrder}
          outlet={snapshot.outlet}
          onClose={() => {
            setReceiptOrder(null);
            setFocusSearchTick((t) => t + 1);
          }}
        />
      )}
    </div>
  );
};
