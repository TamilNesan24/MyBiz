import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Info,
  KeyRound,
  Lock,
  Package,
  ReceiptText,
  ShoppingCart,
  Store,
  X,
} from 'lucide-react';
import { usePos } from '../../context/PosContext';
import { Order, TerminalModule } from '../../types/pos';
import { ItemsAndStockView } from '../items/ItemsAndStockView';
import { OrdersAndShiftView } from '../orders/OrdersAndShiftView';
import { PosBillingView } from '../pos/PosBillingView';
import { ReceiptModal } from '../receipt/ReceiptModal';
import { TerminalPinLockScreen } from './TerminalPinLockScreen';

export const PosTerminalShell: React.FC = () => {
  const {
    snapshot,
    activeUser,
    activeView,
    setActiveView,
    cartLines,
    terminalAuthStatus,
    terminalResolution,
    lockTerminal,
    isLoading,
    error,
    toast,
    dismissToast,
  } = usePos();

  const [receiptOrder, setReceiptOrder] = useState<Order | null>(null);

  const allowedModules = useMemo<TerminalModule[]>(() => {
    const mods = terminalResolution?.terminal?.allowed_modules ?? ['pos', 'orders', 'items'];
    return mods.includes('pos') ? mods : ['pos', ...mods];
  }, [terminalResolution?.terminal?.allowed_modules]);

  const navTabs: {
    id: TerminalModule;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }[] = useMemo(() => {
    const all: {
      id: TerminalModule;
      label: string;
      icon: React.ReactNode;
      badge?: number;
    }[] = [
      {
        id: 'pos',
        label: 'POS Billing',
        icon: <ShoppingCart className="w-4 h-4 shrink-0" aria-hidden="true" />,
        badge: cartLines.length > 0 ? cartLines.length : undefined,
      },
      {
        id: 'orders',
        label: 'Orders & Shift',
        icon: <ReceiptText className="w-4 h-4 shrink-0" aria-hidden="true" />,
      },
      {
        id: 'items',
        label: 'Stock View',
        icon: <Package className="w-4 h-4 shrink-0" aria-hidden="true" />,
      },
    ];
    return all.filter((item) => allowedModules.includes(item.id));
  }, [allowedModules, cartLines.length]);

  if (terminalAuthStatus !== 'unlocked') {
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
      {/* Locked Counter Header (Square Register / Petpooja Employee Terminal Bar) */}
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
              <div className="text-[11px] font-mono text-slate-400 truncate">
                {snapshot?.outlet.code ?? terminalResolution?.outlet?.code} · Employee Register
              </div>
            </div>
          </div>

          {/* Zone 2: Permitted Terminal Modules */}
          <nav
            aria-label="POS terminal workspace"
            className="flex items-center gap-1 p-1 bg-slate-800 rounded-lg border border-slate-700 overflow-x-auto"
          >
            {navTabs.map((tab) => {
              const active = activeView === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveView(tab.id)}
                  className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 min-h-[34px] transition-colors ${
                    active
                      ? 'bg-brand-primary shadow-sm'
                      : 'text-slate-300 hover:text-white hover:bg-slate-700/70'
                  }`}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                  {tab.badge !== undefined && (
                    <span
                      className={`font-mono tabular-nums text-[11px] px-1.5 py-0.5 rounded ${
                        active ? 'bg-black/25 text-white' : 'bg-slate-700 text-slate-200'
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Signed-in Cashier, Switch Cashier & Lock Device */}
          <div className="flex items-center gap-2.5 shrink-0">
            {activeUser && (
              <div className="hidden md:block text-right pr-1">
                <div className="text-xs font-semibold text-white">
                  {activeUser.name}
                </div>
                <div className="text-[11px] capitalize text-slate-400">
                  {activeUser.role}
                </div>
              </div>
            )}

            {terminalResolution?.terminal?.require_pin !== false && (
              <button
                type="button"
                onClick={() => lockTerminal(false)}
                title="Switch cashier using 4-digit PIN"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-100 min-h-[38px] whitespace-nowrap shrink-0"
              >
                <KeyRound className="w-3.5 h-3.5 text-slate-300" aria-hidden="true" />
                Switch Cashier
              </button>
            )}

            <button
              type="button"
              onClick={() => lockTerminal(true)}
              title="Lock counter terminal back to 6-digit shop key"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-100 min-h-[38px] whitespace-nowrap shrink-0"
            >
              <Lock className="w-3.5 h-3.5 text-slate-300" aria-hidden="true" />
              Lock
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

      {/* Locked Terminal Main Content */}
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
          <>
            {activeView === 'pos' && (
              <PosBillingView onOpenReceipt={(order) => setReceiptOrder(order)} />
            )}
            {activeView === 'orders' && allowedModules.includes('orders') && (
              <OrdersAndShiftView onOpenReceipt={(order) => setReceiptOrder(order)} />
            )}
            {activeView === 'items' && allowedModules.includes('items') && (
              <ItemsAndStockView readOnlyCatalog />
            )}
          </>
        )}
      </main>

      {/* Thermal Receipt Preview Modal */}
      {receiptOrder && snapshot && (
        <ReceiptModal
          order={receiptOrder}
          outlet={snapshot.outlet}
          onClose={() => setReceiptOrder(null)}
        />
      )}
    </div>
  );
};
