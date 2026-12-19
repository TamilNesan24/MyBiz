import React, { useEffect, useMemo, useState } from 'react';
import { Delete, IndianRupee, RefreshCw, Scale, X } from 'lucide-react';
import { useScale } from '../../../context/ScaleContext';
import { Product, UnitType } from '../../../types/pos';
import {
  formatInr,
  getUnitPriceMultiplier,
  isWeightUnit,
  roundPaise,
  roundWeight,
} from '../../../utils/currency';

interface QuickWeightPadModalProps {
  product: Product;
  initialQty?: number;
  initialUnit?: UnitType;
  initialPrepNote?: string;
  isEditingExisting?: boolean;
  onOpenScaleSettings?: () => void;
  onClose: () => void;
  onConfirm: (qty: number, unit: UnitType, prepNote?: string) => void;
}

type PadMode = 'weight' | 'rupees';

const WEIGHT_PRESETS: { label: string; qty: number; unit: 'kg' | 'g' }[] = [
  { label: '100g', qty: 100, unit: 'g' },
  { label: '250g', qty: 250, unit: 'g' },
  { label: '500g', qty: 500, unit: 'g' },
  { label: '1kg', qty: 1, unit: 'kg' },
  { label: '2kg', qty: 2, unit: 'kg' },
];

const RUPEE_PRESETS = [50, 100, 200, 500] as const;

export const QuickWeightPadModal: React.FC<QuickWeightPadModalProps> = ({
  product,
  initialQty,
  initialUnit,
  initialPrepNote,
  isEditingExisting = false,
  onOpenScaleSettings,
  onClose,
  onConfirm,
}) => {
  const scale = useScale();

  const isProductWeight = isWeightUnit(product.unit);

  const defaultUnit: UnitType = isProductWeight
    ? initialUnit === 'g' || initialUnit === 'kg'
      ? initialUnit
      : product.unit === 'g'
        ? 'g'
        : 'kg'
    : initialUnit ?? product.unit;

  // Always start at 1 kg (or 1 unit for piece/dozen/pack items)
  const defaultQty = initialQty ?? (defaultUnit === 'g' ? 1000 : 1);

  const [padMode, setPadMode] = useState<PadMode>('weight');
  const [selectedUnit, setSelectedUnit] = useState<UnitType>(defaultUnit);
  const [weightInput, setWeightInput] = useState<string>(String(defaultQty));
  const [rupeeInput, setRupeeInput] = useState<string>('100');
  const [followLiveScale, setFollowLiveScale] = useState<boolean>(
    isProductWeight && scale.isConnected && scale.autoFillEnabled && !isEditingExisting
  );
  const [prepNote, setPrepNote] = useState<string>(
    initialPrepNote ?? product.prep_note ?? ''
  );

  // Sync live reading from connected weighing scale automatically
  useEffect(() => {
    if (
      !scale.isConnected ||
      !followLiveScale ||
      padMode !== 'weight' ||
      scale.liveWeightKg === null ||
      scale.liveWeightKg <= 0
    ) {
      return;
    }
    if (selectedUnit === 'g') {
      setWeightInput(String(Math.round(scale.liveWeightKg * 1000)));
    } else {
      setWeightInput(String(roundWeight(scale.liveWeightKg)));
    }
  }, [followLiveScale, padMode, scale.isConnected, scale.liveWeightKg, selectedUnit]);

  const applyLiveScaleWeight = () => {
    if (scale.liveWeightKg === null || scale.liveWeightKg <= 0) return;
    setPadMode('weight');
    setFollowLiveScale(true);
    if (selectedUnit === 'g') {
      setWeightInput(String(Math.round(scale.liveWeightKg * 1000)));
    } else {
      setWeightInput(String(roundWeight(scale.liveWeightKg)));
    }
  };

  // Price per kg and per g regardless of product.unit ('kg' or 'g')
  const pricePerKg = useMemo(() => {
    return product.unit === 'g' ? roundPaise(product.price_inr * 1000) : product.price_inr;
  }, [product.price_inr, product.unit]);

  const pricePerGram = useMemo(() => {
    return product.unit === 'g' ? product.price_inr : product.price_inr / 1000;
  }, [product.price_inr, product.unit]);

  const computed = useMemo(() => {
    if (padMode === 'weight') {
      const parsed = Math.max(0, parseFloat(weightInput) || 0);
      const multiplier = getUnitPriceMultiplier(product.unit, selectedUnit);
      const totalInr = roundPaise(product.price_inr * multiplier * parsed);
      const weightKg = selectedUnit === 'kg' ? parsed : roundWeight(parsed / 1000);
      const weightGrams = selectedUnit === 'g' ? Math.round(parsed) : Math.round(parsed * 1000);

      return {
        qty: roundWeight(parsed),
        unit: selectedUnit,
        weightKg,
        weightGrams,
        totalInr,
      };
    }

    // Target Rupee mode ("₹100 worth")
    const targetRs = Math.max(0, parseFloat(rupeeInput) || 0);
    if (!isProductWeight) {
      const qtyExact = product.price_inr > 0 ? roundWeight(targetRs / product.price_inr) : 0;
      return {
        qty: qtyExact,
        unit: product.unit,
        weightKg: qtyExact,
        weightGrams: 0,
        totalInr: roundPaise(product.price_inr * qtyExact),
      };
    }

    const kgExact = pricePerKg > 0 ? roundWeight(targetRs / pricePerKg) : 0;
    const gramsExact = Math.round(kgExact * 1000);

    if (product.unit === 'g' || kgExact < 1) {
      return {
        qty: gramsExact,
        unit: 'g' as UnitType,
        weightKg: kgExact,
        weightGrams: gramsExact,
        totalInr: roundPaise(pricePerGram * gramsExact),
      };
    }

    return {
      qty: kgExact,
      unit: 'kg' as UnitType,
      weightKg: kgExact,
      weightGrams: gramsExact,
      totalInr: roundPaise(pricePerKg * kgExact),
    };
  }, [isProductWeight, padMode, pricePerGram, pricePerKg, product.price_inr, product.unit, rupeeInput, selectedUnit, weightInput]);

  const handleModeSwitch = (nextMode: PadMode) => {
    if (nextMode === padMode) return;
    if (nextMode === 'rupees') {
      if (computed.totalInr > 0) {
        setRupeeInput(String(Math.round(computed.totalInr)));
      }
      setPadMode('rupees');
    } else {
      if (computed.weightKg > 0) {
        if (selectedUnit === 'g') {
          setWeightInput(String(computed.weightGrams));
        } else {
          setWeightInput(String(computed.weightKg));
        }
      }
      setPadMode('weight');
    }
  };

  const handlePresetWeight = (presetQty: number, presetUnit: 'kg' | 'g') => {
    setFollowLiveScale(false);
    setPadMode('weight');
    setSelectedUnit(presetUnit);
    setWeightInput(String(presetQty));
  };

  const handlePresetRupee = (rs: number) => {
    setFollowLiveScale(false);
    setPadMode('rupees');
    setRupeeInput(String(rs));
  };

  const handleUnitToggle = (nextUnit: 'kg' | 'g') => {
    if (nextUnit === selectedUnit) return;
    const currentVal = parseFloat(weightInput) || 0;
    if (nextUnit === 'g') {
      setWeightInput(String(Math.round(currentVal * 1000)));
    } else {
      setWeightInput(String(roundWeight(currentVal / 1000)));
    }
    setSelectedUnit(nextUnit);
  };

  const handleKeypadPress = (key: string) => {
    setFollowLiveScale(false);
    const setter = padMode === 'weight' ? setWeightInput : setRupeeInput;
    setter((prev) => {
      if (key === 'backspace') {
        return prev.length <= 1 ? '' : prev.slice(0, -1);
      }
      if (key === '.') {
        if (prev.includes('.')) return prev;
        return prev === '' ? '0.' : `${prev}.`;
      }
      if (prev === '0') return key;
      return `${prev}${key}`;
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (computed.qty <= 0) return;
    onConfirm(
      computed.qty,
      computed.unit,
      prepNote.trim() ? prepNote.trim() : undefined
    );
  };

  const isValid = computed.qty > 0 && computed.totalInr > 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="weight-pad-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 backdrop-blur-[2px] p-4"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-lg bg-white rounded-xl border border-slate-200 shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-4 bg-slate-900 text-white flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs text-slate-300 font-medium">
              <Scale className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>How much?</span>
            </div>
            <h2 id="weight-pad-title" className="text-lg font-bold truncate mt-0.5">
              {product.name}
            </h2>
            <p className="text-sm text-slate-200 font-mono tabular-nums mt-0.5">
              {isProductWeight
                ? `Price: ${formatInr(pricePerKg)} / kg${product.unit === 'g' ? ` (${formatInr(product.price_inr)}/g)` : ''}`
                : `Price: ${formatInr(product.price_inr)} / ${product.unit}`}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close weight pad"
            className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 shrink-0 min-h-[40px] min-w-[40px] flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Live Weighing Scale Strip */}
          {scale.isConnected ? (
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-emerald-800">
                  {scale.mode === 'serial' ? 'Live USB Scale' : 'Test Scale'} ·{' '}
                  {scale.isStable ? 'Stable' : 'Weighing...'}
                </div>
                <div className="text-lg font-bold font-mono tabular-nums text-emerald-950">
                  {(scale.liveWeightKg ?? 0).toFixed(3)} kg
                  <span className="text-xs font-sans font-medium text-emerald-700 ml-1.5">
                    ({Math.round((scale.liveWeightKg ?? 0) * 1000)}g)
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {scale.mode === 'demo' && (
                  <button
                    type="button"
                    onClick={() => {
                      setFollowLiveScale(true);
                      scale.simulateDemoWeight();
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-emerald-300 hover:bg-emerald-100 text-xs font-bold text-emerald-900 min-h-[34px]"
                  >
                    <RefreshCw className="w-3 h-3" aria-hidden="true" />
                    New Weight
                  </button>
                )}
                <button
                  type="button"
                  onClick={applyLiveScaleWeight}
                  className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold min-h-[34px]"
                >
                  {followLiveScale ? 'Reading Live' : 'Use Scale'}
                </button>
              </div>
            </div>
          ) : (
            onOpenScaleSettings && (
              <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-xs text-slate-600">
                  Have a weighing machine connected?
                </span>
                <button
                  type="button"
                  onClick={onOpenScaleSettings}
                  className="text-xs font-bold text-[#15803D] hover:underline whitespace-nowrap shrink-0"
                >
                  Connect Scale
                </button>
              </div>
            )
          )}

          {/* Instant Large-Touch Mode Switcher: Weight (kg / g) vs Rupee Amount (₹) */}
          <div
            role="tablist"
            aria-label="Weight or rupee entry mode"
            className="grid grid-cols-2 gap-2 bg-slate-100 p-1.5 rounded-xl border border-slate-200"
          >
            <button
              type="button"
              role="tab"
              aria-selected={padMode === 'weight'}
              onClick={() => handleModeSwitch('weight')}
              className={`py-2.5 px-3 rounded-lg text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 min-h-[48px] transition-colors whitespace-nowrap ${
                padMode === 'weight'
                  ? 'bg-brand-primary shadow-sm'
                  : 'text-slate-700 hover:bg-white/70'
              }`}
            >
              <Scale className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>By Weight (kg / g)</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={padMode === 'rupees'}
              onClick={() => handleModeSwitch('rupees')}
              className={`py-2.5 px-3 rounded-lg text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 min-h-[48px] transition-colors whitespace-nowrap ${
                padMode === 'rupees'
                  ? 'bg-brand-primary shadow-sm'
                  : 'text-slate-700 hover:bg-white/70'
              }`}
            >
              <IndianRupee className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>By Money (₹)</span>
            </button>
          </div>

          {/* Preset Bar + Entry Control */}
          {padMode === 'weight' ? (
            <div className="space-y-3">
              {isProductWeight ? (
                <div className="grid grid-cols-5 gap-2">
                  {WEIGHT_PRESETS.map((preset) => {
                    const isSelected =
                      selectedUnit === preset.unit &&
                      parseFloat(weightInput) === preset.qty;
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => handlePresetWeight(preset.qty, preset.unit)}
                        className={`py-2.5 px-2 rounded-lg border text-xs font-mono font-bold tabular-nums min-h-[46px] transition-colors ${
                          isSelected
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="grid grid-cols-5 gap-2">
                  {[1, 2, 3, 5, 10].map((presetQty) => {
                    const isSelected = parseFloat(weightInput) === presetQty;
                    return (
                      <button
                        key={presetQty}
                        type="button"
                        onClick={() => {
                          setFollowLiveScale(false);
                          setPadMode('weight');
                          setWeightInput(String(presetQty));
                        }}
                        className={`py-2.5 px-2 rounded-lg border text-xs font-mono font-bold tabular-nums min-h-[46px] transition-colors ${
                          isSelected
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {presetQty} {product.unit}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <input
                    type="number"
                    min="0"
                    step={selectedUnit === 'kg' ? '0.01' : '1'}
                    value={weightInput}
                    onChange={(e) => {
                      setFollowLiveScale(false);
                      setWeightInput(e.target.value);
                    }}
                    aria-label="Enter custom weight or quantity"
                    className="w-full px-3.5 py-2.5 text-xl font-mono tabular-nums font-bold border border-slate-300 rounded-lg focus:outline-none focus:border-brand-primary min-h-[50px]"
                  />
                </div>
                {isProductWeight ? (
                  <div className="inline-flex bg-slate-100 p-1 rounded-lg border border-slate-200 shrink-0">
                    {(['kg', 'g'] as const).map((unitOpt) => (
                      <button
                        key={unitOpt}
                        type="button"
                        onClick={() => handleUnitToggle(unitOpt)}
                        className={`px-4 py-2 rounded-md text-xs font-mono font-bold min-h-[42px] ${
                          selectedUnit === unitOpt
                            ? 'bg-brand-primary'
                            : 'text-slate-700 hover:bg-slate-200/70'
                        }`}
                      >
                        {unitOpt}
                      </button>
                    ))}
                  </div>
                ) : (
                  <span className="px-4 py-2.5 rounded-lg bg-slate-100 border border-slate-200 text-xs font-bold text-slate-700 whitespace-nowrap shrink-0 min-h-[50px] flex items-center">
                    {product.unit}
                  </span>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-4 gap-2">
                {RUPEE_PRESETS.map((rs) => {
                  const isSelected = parseFloat(rupeeInput) === rs;
                  return (
                    <button
                      key={rs}
                      type="button"
                      onClick={() => handlePresetRupee(rs)}
                      className={`py-2.5 px-2 rounded-lg text-sm font-mono font-bold tabular-nums border min-h-[46px] transition-colors ${
                        isSelected
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      ₹{rs}
                    </button>
                  );
                })}
              </div>

              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-lg font-mono font-bold text-slate-500">
                  ₹
                </span>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={rupeeInput}
                  onChange={(e) => setRupeeInput(e.target.value)}
                  aria-label="Enter target rupee amount"
                  className="w-full pl-8 pr-4 py-2.5 text-xl font-mono tabular-nums font-bold border border-slate-300 rounded-lg focus:outline-none focus:border-brand-primary min-h-[50px]"
                />
              </div>
            </div>
          )}

          {/* Touch Numeric Keypad */}
          <div className="grid grid-cols-4 gap-2">
            {['1', '2', '3', 'backspace', '4', '5', '6', '.', '7', '8', '9', '0'].map((key) => {
              if (key === 'backspace') {
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handleKeypadPress('backspace')}
                    aria-label="Backspace"
                    className="py-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center min-h-[46px]"
                  >
                    <Delete className="w-4 h-4" />
                  </button>
                );
              }
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleKeypadPress(key)}
                  className="py-2.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-sm font-mono font-bold text-slate-900 min-h-[46px] active:bg-slate-200"
                >
                  {key}
                </button>
              );
            })}
          </div>

          {/* Short Note */}
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-700">
              Short Note (optional)
            </span>
            <input
              type="text"
              value={prepNote}
              onChange={(e) => setPrepNote(e.target.value)}
              placeholder="e.g. Ripe, medium size"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-brand-primary min-h-[40px]"
            />
          </label>

          {/* Live Calculation Summary Bar */}
          <div className="bg-brand-soft border border-brand-soft rounded-xl p-3.5 grid grid-cols-3 items-center gap-2">
            <div className="space-y-0.5">
              <div className="text-[11px] text-slate-600">Rate</div>
              <div className="text-xs font-mono font-bold tabular-nums text-slate-900">
                {isProductWeight
                  ? `${formatInr(pricePerKg)}/kg`
                  : `${formatInr(product.price_inr)}/${product.unit}`}
              </div>
            </div>
            <div className="space-y-0.5 text-center">
              <div className="text-[11px] text-slate-600">
                {isProductWeight ? 'Weight' : 'Qty'}
              </div>
              <div className="text-xs sm:text-sm font-mono font-bold tabular-nums text-slate-900">
                {isProductWeight ? (
                  <>
                    {computed.weightKg} kg{' '}
                    <span className="text-[11px] font-normal text-slate-600">
                      ({computed.weightGrams}g)
                    </span>
                  </>
                ) : (
                  `${computed.qty} ${computed.unit}`
                )}
              </div>
            </div>
            <div className="text-right space-y-0.5">
              <div className="text-[11px] text-slate-600">Amount</div>
              <div className="text-lg font-mono font-bold tabular-nums text-brand-primary">
                {formatInr(computed.totalInr)}
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-3 px-4 rounded-xl border border-slate-300 text-slate-700 font-semibold text-sm hover:bg-slate-50 min-h-[48px]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!isValid}
              className="flex-[2] py-3 px-4 rounded-xl bg-brand-primary disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed text-sm font-bold min-h-[48px]"
            >
              {isEditingExisting ? 'Update Item' : 'Add to Bill'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
