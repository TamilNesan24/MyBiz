import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { OwnerMobileLoginScreen } from './components/auth/OwnerMobileLoginScreen';
import { Header } from './components/Header';
import { SimpleItemsView } from './components/items/SimpleItemsView';
import { Sidebar } from './components/layout/Sidebar';
import { PosBillingView } from './components/pos/PosBillingView';
import { ReceiptModal } from './components/receipt/ReceiptModal';
import { DailySalesView } from './components/sales/DailySalesView';
import { ShopsAndPlanView } from './components/shops/ShopsAndPlanView';
import { SocialHubView } from './components/social/SocialHubView';
import { PosTerminalShell } from './components/terminals/PosTerminalShell';
import { ShopTerminalsAdminView } from './components/terminals/ShopTerminalsAdminView';
import { PosProvider, usePos } from './context/PosContext';
import { PrinterProvider } from './context/PrinterContext';
import { ScaleProvider } from './context/ScaleContext';
import { Order } from './types/pos';

const PosWorkspace: React.FC = () => {
  const {
    appMode,
    ownerSession,
    snapshot,
    activeView,
    isLoading,
    error,
    toast,
    dismissToast,
    pendingSwitch,
    confirmPendingSwitch,
    cancelPendingSwitch,
  } = usePos();

  const [receiptOrder, setReceiptOrder] = useState<Order | null>(null);
  const [focusSearchTick, setFocusSearchTick] = useState(0);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  // Owner mobile-number login gate (also protects /{shopid}/pos directly during demo period)
  if (!ownerSession) {
    return <OwnerMobileLoginScreen />;
  }

  // Dedicated Counter Screen when opened via /{shopid}/pos
  if (appMode === 'pos_terminal') {
    return <PosTerminalShell />;
  }

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      <Sidebar
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <Header onOpenMobileSidebar={() => setMobileSidebarOpen(true)} />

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

        {/* Main Admin Portal Content Viewport */}
        <main className="flex-1 min-w-0">
          {error ? (
            <div className="max-w-lg mx-auto mt-16 p-6 bg-white border border-red-200 rounded-xl text-center space-y-2">
              <h2 className="text-base font-bold text-red-700">Failed to load admin workspace</h2>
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
                <PosBillingView
                  onOpenReceipt={(order) => setReceiptOrder(order)}
                  focusSearchTick={focusSearchTick}
                />
              )}
              {activeView === 'sales' && (
                <DailySalesView onOpenReceipt={(order) => setReceiptOrder(order)} />
              )}
              {activeView === 'items' && <SimpleItemsView />}
              {activeView === 'social' && <SocialHubView />}
              {activeView === 'terminals' && <ShopTerminalsAdminView />}
              {activeView === 'shops' && <ShopsAndPlanView />}
            </>
          )}
        </main>
      </div>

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

      {/* Outlet Switch Guard Modal when Cart has Items */}
      {pendingSwitch && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="switch-guard-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
        >
          <div className="w-full max-w-md bg-white rounded-xl border border-slate-200 shadow-2xl p-5 space-y-4">
            <div>
              <h2 id="switch-guard-title" className="text-base font-bold text-slate-900">
                Switch shop and clear current cart?
              </h2>
              <p className="text-xs text-slate-600 mt-1">
                Switching to <span className="font-semibold">{pendingSwitch.outlet_name}</span>{' '}
                will discard the active items in your current bill to keep shop carts isolated.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={cancelPendingSwitch}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50 min-h-[40px]"
              >
                Keep Current Bill
              </button>
              <button
                type="button"
                onClick={confirmPendingSwitch}
                className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold min-h-[40px]"
              >
                Discard &amp; Switch
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default function App() {
  return (
    <PosProvider>
      <ScaleProvider>
        <PrinterProvider>
          <PosWorkspace />
        </PrinterProvider>
      </ScaleProvider>
    </PosProvider>
  );
}
