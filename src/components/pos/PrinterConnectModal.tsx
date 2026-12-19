import React, { useState } from 'react';
import {
  Bluetooth,
  CheckCircle2,
  Printer,
  X,
} from 'lucide-react';
import { usePos } from '../../context/PosContext';
import { usePrinter } from '../../context/PrinterContext';
import { ReceiptWidth } from '../../types/pos';

interface PrinterConnectModalProps {
  onClose: () => void;
}

export const PrinterConnectModal: React.FC<PrinterConnectModalProps> = ({ onClose }) => {
  const { snapshot, showToast } = usePos();
  const {
    mode,
    isSupported,
    isConnected,
    deviceName,
    paperWidth,
    setPaperWidth,
    autoPrintEnabled,
    setAutoPrintEnabled,
    isPrinting,
    error,
    lastPrintedSlip,
    connectBluetoothPrinter,
    connectDemoPrinter,
    disconnectPrinter,
    printTestSlip,
  } = usePrinter();

  const [testMessage, setTestMessage] = useState<string | null>(null);

  const outletName = snapshot?.outlet.name ?? 'Hanifa Bhai — Fresh Fruits & Vegetables';

  const handleTestPrint = async () => {
    setTestMessage(null);
    const res = await printTestSlip(outletName);
    if (res.ok) {
      setTestMessage(res.message);
      showToast('success', res.message);
    } else {
      showToast('error', res.message);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="printer-connect-title"
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 backdrop-blur-[2px] p-4"
    >
      <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Printer className="w-5 h-5 text-emerald-400 shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h2 id="printer-connect-title" className="text-base font-bold">
                Receipt Printer
              </h2>
              <p className="text-xs text-slate-300">
                Print bills automatically as soon as payment finishes
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 min-h-[38px] min-w-[38px] flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          {error && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs font-medium text-amber-900 leading-relaxed"
            >
              {error}
            </div>
          )}

          {testMessage && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800">
              {testMessage}
            </div>
          )}

          {/* Connection Status Card */}
          {isConnected ? (
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700">
                  <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  {mode === 'bluetooth'
                    ? deviceName || 'Bluetooth Printer Connected'
                    : 'Test Printer Active'}
                </span>
                <span className="text-xs font-mono font-semibold text-slate-500">
                  {paperWidth}
                </span>
              </div>

              <label className="flex items-center justify-between gap-3 pt-2 border-t border-slate-200 cursor-pointer">
                <div>
                  <span className="block text-xs font-bold text-slate-800">
                    Auto-print when bill finishes
                  </span>
                  <span className="block text-[11px] text-slate-500">
                    Prints immediately after tapping Pay
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={autoPrintEnabled}
                  onChange={(e) => setAutoPrintEnabled(e.target.checked)}
                  className="w-4 h-4 accent-[#15803D]"
                />
              </label>

              <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-200">
                <span className="text-xs font-semibold text-slate-700">Paper Size</span>
                <div className="inline-flex bg-white border border-slate-200 rounded-lg p-0.5">
                  {(['58mm', '80mm'] as ReceiptWidth[]).map((size) => (
                    <button
                      key={size}
                      type="button"
                      onClick={() => setPaperWidth(size)}
                      className={`px-3 py-1 rounded-md text-xs font-mono font-bold transition-colors ${
                        paperWidth === size
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {size}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                disabled={isPrinting}
                onClick={() => void handleTestPrint()}
                className="w-full py-2.5 px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-xs font-bold text-slate-900 min-h-[42px] inline-flex items-center justify-center gap-1.5"
              >
                <Printer className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" />
                {isPrinting ? 'Printing...' : 'Send Test Print'}
              </button>
            </div>
          ) : (
            <div className="bg-slate-50 border border-dashed border-slate-300 rounded-2xl p-4 text-center space-y-1">
              <p className="text-sm font-bold text-slate-800">No printer connected</p>
              <p className="text-xs text-slate-500">
                Pair your Bluetooth thermal printer to print every bill automatically once paid.
              </p>
            </div>
          )}

          {/* Last Auto-Printed Slip Preview */}
          {lastPrintedSlip && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-slate-500 font-semibold">
                <span>
                  Last Printed: {lastPrintedSlip.title} ({lastPrintedSlip.paperWidth})
                </span>
                <span>{lastPrintedSlip.printedAt}</span>
              </div>
              <pre className="p-3 bg-white border border-slate-200 rounded-xl text-[10px] leading-relaxed font-mono text-slate-800 overflow-x-auto max-h-40 whitespace-pre">
                {lastPrintedSlip.text}
              </pre>
            </div>
          )}

          {/* Primary Actions */}
          <div className="space-y-2.5">
            {mode !== 'bluetooth' && (
              <button
                type="button"
                onClick={() => void connectBluetoothPrinter()}
                className="w-full py-3.5 px-4 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white font-bold text-sm min-h-[50px] flex items-center justify-center gap-2 transition-colors"
              >
                <Bluetooth className="w-4 h-4" aria-hidden="true" />
                Connect Bluetooth Printer
              </button>
            )}

            {mode !== 'demo' && (
              <button
                type="button"
                onClick={connectDemoPrinter}
                className="w-full py-3 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-900 font-bold text-sm min-h-[46px] flex items-center justify-center gap-2"
              >
                <Printer className="w-4 h-4 text-slate-600" aria-hidden="true" />
                Try Test Printer (no machine needed)
              </button>
            )}

            {!isSupported && (
              <p className="text-[11px] text-slate-500 text-center leading-relaxed">
                Note: Real Bluetooth thermal printers (BLE) require Google Chrome or Microsoft Edge on a normal HTTPS tab. Older Bluetooth Classic or USB printers can still print via the normal Print Receipt button.
              </p>
            )}

            {isConnected && (
              <button
                type="button"
                onClick={disconnectPrinter}
                className="w-full py-2.5 px-4 rounded-xl text-sm font-semibold text-red-600 hover:bg-red-50 min-h-[42px]"
              >
                Disconnect Printer
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
