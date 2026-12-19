import React, { useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  Scale,
  Usb,
  X,
} from 'lucide-react';
import { useScale } from '../../context/ScaleContext';
import { COMMON_BAUD_RATES, DEMO_WEIGHT_PRESETS_KG } from '../../utils/weighingScale';

interface ScaleConnectModalProps {
  onClose: () => void;
}

export const ScaleConnectModal: React.FC<ScaleConnectModalProps> = ({ onClose }) => {
  const {
    mode,
    isSupported,
    isConnected,
    baudRate,
    setBaudRate,
    autoFillEnabled,
    setAutoFillEnabled,
    liveWeightKg,
    isStable,
    error,
    connectRealScale,
    connectDemoScale,
    simulateDemoWeight,
    disconnectScale,
  } = useScale();

  const [showAdvanced, setShowAdvanced] = useState(false);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="scale-connect-title"
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 backdrop-blur-[2px] p-4"
    >
      <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Scale className="w-5 h-5 text-emerald-400 shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h2 id="scale-connect-title" className="text-base font-bold">
                Weighing Machine
              </h2>
              <p className="text-xs text-slate-300">
                Read weight automatically into every bill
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

        <div className="p-5 space-y-4">
          {error && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs font-medium text-amber-900 leading-relaxed"
            >
              {error}
            </div>
          )}

          {/* Live Readout when connected */}
          {isConnected ? (
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700">
                  <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  {mode === 'serial' ? 'USB Scale Connected' : 'Test Scale Active'}
                </span>
                <span className="text-xs font-semibold text-slate-500">
                  {isStable ? 'Stable' : 'Weighing...'}
                </span>
              </div>

              <div className="text-center py-2">
                <div className="text-4xl font-bold font-mono tabular-nums text-slate-900">
                  {(liveWeightKg ?? 0).toFixed(3)}{' '}
                  <span className="text-lg font-sans font-semibold text-slate-500">kg</span>
                </div>
                <div className="text-xs text-slate-500 mt-1">
                  {Math.round((liveWeightKg ?? 0) * 1000)} grams
                </div>
              </div>

              {mode === 'demo' && (
                <div className="space-y-2 pt-2 border-t border-slate-200">
                  <div className="text-[11px] font-semibold text-slate-500 text-center">
                    Tap a sample weight to test live reading:
                  </div>
                  <div className="flex flex-wrap justify-center gap-1.5">
                    {DEMO_WEIGHT_PRESETS_KG.slice(0, 5).map((kg) => (
                      <button
                        key={kg}
                        type="button"
                        onClick={() => simulateDemoWeight(kg)}
                        className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-xs font-mono font-bold text-slate-800"
                      >
                        {kg < 1 ? `${Math.round(kg * 1000)}g` : `${kg}kg`}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => simulateDemoWeight()}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold"
                    >
                      <RefreshCw className="w-3 h-3" aria-hidden="true" />
                      Random
                    </button>
                  </div>
                </div>
              )}

              <label className="flex items-center justify-between gap-3 pt-2 border-t border-slate-200 cursor-pointer">
                <span className="text-xs font-semibold text-slate-700">
                  Auto-fill weight when adding items
                </span>
                <input
                  type="checkbox"
                  checked={autoFillEnabled}
                  onChange={(e) => setAutoFillEnabled(e.target.checked)}
                  className="w-4 h-4 accent-[#15803D]"
                />
              </label>
            </div>
          ) : (
            <div className="bg-slate-50 border border-dashed border-slate-300 rounded-2xl p-4 text-center space-y-1">
              <p className="text-sm font-bold text-slate-800">No scale connected</p>
              <p className="text-xs text-slate-500">
                Plug in your USB or serial weighing machine to fill weights automatically.
              </p>
            </div>
          )}

          {/* Primary Actions */}
          <div className="space-y-2.5">
            {mode !== 'serial' && (
              <button
                type="button"
                onClick={() => void connectRealScale()}
                className="w-full py-3.5 px-4 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white font-bold text-sm min-h-[50px] flex items-center justify-center gap-2 transition-colors"
              >
                <Usb className="w-4 h-4" aria-hidden="true" />
                Connect USB Scale
              </button>
            )}

            {mode !== 'demo' && (
              <button
                type="button"
                onClick={connectDemoScale}
                className="w-full py-3 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-900 font-bold text-sm min-h-[46px] flex items-center justify-center gap-2"
              >
                <Scale className="w-4 h-4 text-slate-600" aria-hidden="true" />
                Try Test Scale (no machine needed)
              </button>
            )}

            {!isSupported && (
              <p className="text-[11px] text-slate-500 text-center leading-relaxed">
                Note: Real USB scales require Google Chrome or Microsoft Edge opened in a normal desktop tab (HTTPS). You can still try Test Scale right here.
              </p>
            )}

            {isConnected && (
              <button
                type="button"
                onClick={() => void disconnectScale()}
                className="w-full py-2.5 px-4 rounded-xl text-sm font-semibold text-red-600 hover:bg-red-50 min-h-[42px]"
              >
                Disconnect Scale
              </button>
            )}
          </div>

          {/* Quiet Advanced Speed Option */}
          <div className="pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setShowAdvanced((prev) => !prev)}
              className="w-full flex items-center justify-between text-xs font-semibold text-slate-500 hover:text-slate-800 py-1"
            >
              <span>Scale Speed Setting (Baud Rate: {baudRate})</span>
              {showAdvanced ? (
                <ChevronUp className="w-4 h-4" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-4 h-4" aria-hidden="true" />
              )}
            </button>

            {showAdvanced && (
              <div className="mt-2 space-y-1.5">
                <p className="text-[11px] text-slate-500">
                  Most shop scales (Essae, Eagle, Sansui, Contech) use <strong>9600</strong>.
                </p>
                <div className="grid grid-cols-5 gap-1.5">
                  {COMMON_BAUD_RATES.map((rate) => (
                    <button
                      key={rate}
                      type="button"
                      onClick={() => setBaudRate(rate)}
                      className={`py-1.5 rounded-lg text-xs font-mono font-bold border ${
                        baudRate === rate
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {rate}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
