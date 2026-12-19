import React, { useEffect, useMemo, useRef, useState } from 'react';
import { IndianRupee, RefreshCw, Scale, X } from 'lucide-react';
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

const COUNT_PRESETS = [1, 2, 3, 5, 10] as const;
const RUPEE_PRESETS = [50, 100, 200, 500] as const;

export const QuickWeightPadModal: React.FC<QuickWeightPadModalProps> = ({
  product,
  initialQty,
  initialUnit,
  initialPrepNote,
  isEditingExisting = false,
  onClose,
  onConfirm,
}) => {
  const scale = useScale();
  const weightInputRef = useRef<HTMLInputElement>(null);
  const rupeeInputRef = useRef<HTMLInputElement>(null);

  const isBaseWeight = isWeightUnit(product.unit);

  const defaultUnit: UnitType = initialUnit
    ? initialUnit
    : isBaseWeight
      ? product.unit === 'g'
        ? 'g'
        : 'kg'
      : product.unit;

  // Always start at 1 kg (or 1 unit for piece/dozen/pack items)
  const defaultQty = initialQty ?? (defaultUnit === 'g' ? 1000 : 1);

  const [padMode, setPadMode] = useState<PadMode>('weight');
  const [selectedUnit, setSelectedUnit] = useState<UnitType>(defaultUnit);
  const [weightInput, setWeightInput] = useState<string>(String(defaultQty));
  const [rupeeInput, setRupeeInput] = useState<string>('100');
  const [followLiveScale, setFollowLiveScale] = useState<boolean>(
    isWeightUnit(defaultUnit) &&
      scale.isConnected &&
      scale.autoFillEnabled &&
      !isEditingExisting
  );

  const isSelectedWeight = isWeightUnit(selectedUnit);

  // Unit options: weight items toggle kg | g; non-weight items (like dozen) allow their unit + kg | g
  const unitOptions: UnitType[] = useMemo(() => {
    if (isBaseWeight) return ['kg', 'g'];
    return [product.unit, 'kg', 'g'];
  }, [isBaseWeight, product.unit]);

  // Auto-focus & select input on open and whenever mode changes
  useEffect(() => {
    const id = window.setTimeout(() => {
      const target = padMode === 'weight' ? weightInputRef.current : rupeeInputRef.current;
      target?.focus();
      target?.select();
    }, 0);
    return () => window.clearTimeout(id);
  }, [padMode]);

  // Escape closes the modal from anywhere inside it
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      } else if (e.altKey && e.key.toLowerCase() === 'w') {
        e.preventDefault();
        setPadMode('weight');
      } else if (e.altKey && e.key.toLowerCase() === 'm') {
        e.preventDefault();
        setPadMode('rupees');
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onClose]);

  // Sync live reading from connected weighing scale automatically when in weight units
  useEffect(() => {
    if (
      !scale.isConnected ||
      !followLiveScale ||
      padMode !== 'weight' ||
      !isSelectedWeight ||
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
  }, [
    followLiveScale,
    isSelectedWeight,
    padMode,
    scale.isConnected,
    scale.liveWeightKg,
    selectedUnit,
  ]);

  const focusMainInput = (selectAll = false) => {
    window.setTimeout(() => {
      const target = padMode === 'weight' ? weightInputRef.current : rupeeInputRef.current;
      target?.focus();
      if (selectAll) target?.select();
    }, 0);
  };

  const applyLiveScaleWeight = () => {
    if (scale.liveWeightKg === null || scale.liveWeightKg <= 0) return;
    setPadMode('weight');
    const nextUnit: UnitType = isSelectedWeight ? selectedUnit : 'kg';
    setSelectedUnit(nextUnit);
    setFollowLiveScale(true);
    if (nextUnit === 'g') {
      setWeightInput(String(Math.round(scale.liveWeightKg * 1000)));
    } else {
      setWeightInput(String(roundWeight(scale.liveWeightKg)));
    }
    focusMainInput(false);
  };

  // Price per kg / per g based on product base price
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
      const weightKg =
        selectedUnit === 'kg'
          ? parsed
          : selectedUnit === 'g'
            ? roundWeight(parsed / 1000)
            : parsed;
      const weightGrams =
        selectedUnit === 'g'
          ? Math.round(parsed)
          : selectedUnit === 'kg'
            ? Math.round(parsed * 1000)
            : 0;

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
    if (!isSelectedWeight) {
      const qtyExact = product.price_inr > 0 ? roundWeight(targetRs / product.price_inr) : 0;
      return {
        qty: qtyExact,
        unit: selectedUnit,
        weightKg: qtyExact,
        weightGrams: 0,
        totalInr: roundPaise(product.price_inr * qtyExact),
      };
    }

    const kgExact = pricePerKg > 0 ? roundWeight(targetRs / pricePerKg) : 0;
    const gramsExact = Math.round(kgExact * 1000);

    if (selectedUnit === 'g' || kgExact < 1) {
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
  }, [
    isSelectedWeight,
    padMode,
    pricePerGram,
    pricePerKg,
    product.price_inr,
    product.unit,
    rupeeInput,
    selectedUnit,
    weightInput,
  ]);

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

  const handlePresetWeight = (presetQty: number, presetUnit: UnitType) => {
    setFollowLiveScale(false);
    setPadMode('weight');
    setSelectedUnit(presetUnit);
    setWeightInput(String(presetQty));
    focusMainInput(false);
  };

  const handlePresetRupee = (rs: number) => {
    setFollowLiveScale(false);
    setPadMode('rupees');
    setRupeeInput(String(rs));
    focusMainInput(false);
  };

  const handleUnitToggle = (nextUnit: UnitType) => {
    if (nextUnit === selectedUnit) {
      focusMainInput(false);
      return;
    }
    setFollowLiveScale(false);
    const currentVal = parseFloat(weightInput) || 0;
    if (selectedUnit === 'kg' && nextUnit === 'g') {
      setWeightInput(String(Math.round(currentVal * 1000)));
    } else if (selectedUnit === 'g' && nextUnit === 'kg') {
      setWeightInput(String(roundWeight(currentVal / 1000)));
    } else if (selectedUnit !== 'g' && nextUnit === 'g') {
      setWeightInput(String(Math.round(currentVal * 1000) || 500));
    } else if (selectedUnit === 'g' && nextUnit !== 'kg') {
      setWeightInput(String(roundWeight(currentVal / 1000) || 1));
    }
    setSelectedUnit(nextUnit);
    focusMainInput(false);
  };

  // Allow keyboard shortcuts directly in the quantity input:
  // - k / g switches unit immediately
  // - ArrowUp / ArrowDown adjusts smoothly in decimal steps
  const handleWeightInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const key = e.key.toLowerCase();
    if (key === 'k') {
      e.preventDefault();
      handleUnitToggle('kg');
      return;
    }
    if (key === 'g') {
      e.preventDefault();
      handleUnitToggle('g');
      return;
    }
    if (key === 'arrowup' || key === 'arrowdown') {
      e.preventDefault();
      setFollowLiveScale(false);
      const current = parseFloat(weightInput) || 0;
      const step =
        selectedUnit === 'g'
          ? e.shiftKey
            ? 10
            : 100
          : e.shiftKey
            ? 0.1
            : 0.5;
      const next =
        key === 'arrowup'
          ? roundWeight(current + step)
          : Math.max(0, roundWeight(current - step));
      setWeightInput(String(next));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (computed.qty <= 0) return;
    onConfirm(
      computed.qty,
      computed.unit,
      initialPrepNote?.trim() ? initialPrepNote.trim() : undefined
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
        noValidate
        onSubmit={handleSubmit}
        className="w-full max-w-md bg-white rounded-xl border border-slate-200 shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 id="weight-pad-title" className="text-lg font-bold truncate">
              {product.name}
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 font-mono tabular-nums">
              {formatInr(product.price_inr)} / {product.unit}
              {!isBaseWeight && selectedUnit !== product.unit
                ? ` · Billing as ${selectedUnit}`
                : ''}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close weight pad"
            className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 shrink-0 min-h-[38px] min-w-[38px] flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Live Weighing Scale Strip (only shown when a scale is actually connected) */}
          {scale.isConnected && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-emerald-800">
                  {scale.mode === 'serial' ? 'Live USB Scale' : 'Test Scale'} ·{' '}
                  {scale.isStable ? 'Stable' : 'Weighing...'}
                </div>
                <div className="text-lg font-bold font-mono tabular-nums text-emerald-950">
                  {(scale.liveWeightKg ?? 0).toFixed(3)} kg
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
                    New
                  </button>
                )}
                <button
                  type="button"
                  onClick={applyLiveScaleWeight}
                  className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold min-h-[34px]"
                >
                  {followLiveScale ? 'Live' : 'Use'}
                </button>
              </div>
            </div>
          )}

          {/* Compact Mode Switcher */}
          <div
            role="tablist"
            aria-label="Entry mode"
            className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-xl border border-slate-200"
          >
            <button
              type="button"
              role="tab"
              aria-selected={padMode === 'weight'}
              onClick={() => handleModeSwitch('weight')}
              className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 min-h-[40px] transition-colors whitespace-nowrap ${
                padMode === 'weight'
                  ? 'bg-brand-primary shadow-sm'
                  : 'text-slate-700 hover:bg-white/70'
              }`}
            >
              <Scale className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Weight / Qty</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={padMode === 'rupees'}
              onClick={() => handleModeSwitch('rupees')}
              className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 min-h-[40px] transition-colors whitespace-nowrap ${
                padMode === 'rupees'
                  ? 'bg-brand-primary shadow-sm'
                  : 'text-slate-700 hover:bg-white/70'
              }`}
            >
              <IndianRupee className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Money (₹)</span>
            </button>
          </div>

          {/* Entry Input + Unit Switch + Quick Presets */}
          {padMode === 'weight' ? (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <input
                  ref={weightInputRef}
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="any"
                  value={weightInput}
                  onKeyDown={handleWeightInputKeyDown}
                  onChange={(e) => {
                    setFollowLiveScale(false);
                    setWeightInput(e.target.value);
                  }}
                  aria-label="Enter weight or quantity"
                  className="flex-1 min-w-0 px-3.5 py-2.5 text-2xl font-mono tabular-nums font-bold border-2 border-slate-300 rounded-xl focus:outline-none focus:border-brand-primary min-h-[54px]"
                />

                <div className="inline-flex bg-slate-100 p-1 rounded-xl border border-slate-200 shrink-0">
                  {unitOptions.map((unitOpt) => (
                    <button
                      key={unitOpt}
                      type="button"
                      onClick={() => handleUnitToggle(unitOpt)}
                      className={`px-3 py-2 rounded-lg text-xs font-mono font-bold min-h-[44px] whitespace-nowrap transition-colors ${
                        selectedUnit === unitOpt
                          ? 'bg-brand-primary'
                          : 'text-slate-700 hover:bg-slate-200/70'
                      }`}
                    >
                      {unitOpt}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-5 gap-1.5">
                {isSelectedWeight
                  ? WEIGHT_PRESETS.map((preset) => {
                      const isSelected =
                        selectedUnit === preset.unit &&
                        parseFloat(weightInput) === preset.qty;
                      return (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => handlePresetWeight(preset.qty, preset.unit)}
                          className={`py-2 px-1 rounded-lg border text-xs font-mono font-bold tabular-nums min-h-[42px] transition-colors ${
                            isSelected
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })
                  : COUNT_PRESETS.map((presetQty) => {
                      const isSelected = parseFloat(weightInput) === presetQty;
                      return (
                        <button
                          key={presetQty}
                          type="button"
                          onClick={() => handlePresetWeight(presetQty, selectedUnit)}
                          className={`py-2 px-1 rounded-lg border text-xs font-mono font-bold tabular-nums min-h-[42px] transition-colors ${
                            isSelected
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {presetQty}
                        </button>
                      );
                    })}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xl font-mono font-bold text-slate-500">
                  ₹
                </span>
                <input
                  ref={rupeeInputRef}
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="any"
                  value={rupeeInput}
                  onChange={(e) => setRupeeInput(e.target.value)}
                  aria-label="Enter target rupee amount"
                  className="w-full pl-9 pr-4 py-2.5 text-2xl font-mono tabular-nums font-bold border-2 border-slate-300 rounded-xl focus:outline-none focus:border-brand-primary min-h-[54px]"
                />
              </div>

              <div className="grid grid-cols-4 gap-1.5">
                {RUPEE_PRESETS.map((rs) => {
                  const isSelected = parseFloat(rupeeInput) === rs;
                  return (
                    <button
                      key={rs}
                      type="button"
                      onClick={() => handlePresetRupee(rs)}
                      className={`py-2 px-2 rounded-lg text-sm font-mono font-bold tabular-nums border min-h-[42px] transition-colors ${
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
            </div>
          )}

          {/* Clean Live Summary Bar */}
          <div className="bg-brand-soft border border-brand-soft rounded-xl px-4 py-3 flex items-center justify-between gap-3">
            <div>
              <div className="text-[11px] font-medium text-slate-600">
                {isSelectedWeight ? 'Weight' : 'Quantity'}
              </div>
              <div className="text-sm font-mono font-bold tabular-nums text-slate-900">
                {isSelectedWeight
                  ? `${computed.weightKg} kg (${computed.weightGrams}g)`
                  : `${computed.qty} ${computed.unit}`}
              </div>
            </div>
            <div className="text-right">
              <div className="text-[11px] font-medium text-slate-600">Total</div>
              <div className="text-xl font-mono font-bold tabular-nums text-brand-primary">
                {formatInr(computed.totalInr)}
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-3 px-4 rounded-xl border border-slate-300 text-slate-700 font-semibold text-sm hover:bg-slate-50 min-h-[48px]"
            >
              Cancel <span className="text-[11px] opacity-60 font-mono ml-1">Esc</span>
            </button>
            <button
              type="submit"
              disabled={!isValid}
              className="flex-[2] py-3 px-4 rounded-xl bg-brand-primary disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed text-sm font-bold min-h-[48px]"
            >
              {isEditingExisting ? 'Update Item' : 'Add to Bill'}{' '}
              <span className="text-[11px] opacity-80 font-mono ml-1">↵</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
