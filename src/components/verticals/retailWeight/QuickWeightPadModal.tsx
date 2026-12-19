import React, { useMemo, useState } from 'react';
import { Delete, IndianRupee, Scale, X } from 'lucide-react';
import { Product, UnitType } from '../../../types/pos';
import {
  formatInr,
  formatQty,
  getUnitPriceMultiplier,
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
  const defaultUnit: 'kg' | 'g' =
    initialUnit === 'g' || initialUnit === 'kg'
      ? initialUnit
      : product.unit === 'g'
        ? 'g'
        : 'kg';

  const defaultQty = initialQty ?? (defaultUnit === 'g' ? 250 : 0.5);

  const [padMode, setPadMode] = useState<PadMode>('weight');
  const [selectedUnit, setSelectedUnit] = useState<'kg' | 'g'>(defaultUnit);
  const [weightInput, setWeightInput] = useState<string>(String(defaultQty));
  const [rupeeInput, setRupeeInput] = useState<string>('100');
  const [prepNote, setPrepNote] = useState<string>(
    initialPrepNote ?? product.prep_note ?? ''
  );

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
        unit: selectedUnit as UnitType,
        weightKg,
        weightGrams,
        totalInr,
      };
    }

    // Target Rupee mode ("₹100 worth")
    const targetRs = Math.max(0, parseFloat(rupeeInput) || 0);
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
  }, [padMode, pricePerGram, pricePerKg, product.price_inr, product.unit, rupeeInput, selectedUnit, weightInput]);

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
    setPadMode('weight');
    setSelectedUnit(presetUnit);
    setWeightInput(String(presetQty));
  };

  const handlePresetRupee = (rs: number) => {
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
            <div className="flex items-center gap-2 text-xs text-slate-300 font-medium">
              <Scale className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Quick Weight &amp; Rupee Pad</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{product.sku}</span>
            </div>
            <h2 id="weight-pad-title" className="text-base font-bold truncate mt-0.5">
              {product.name}
            </h2>
            <p className="text-xs text-slate-300 font-mono tabular-nums mt-0.5">
              Unit rate: {formatInr(pricePerKg)}/kg
              {product.unit === 'g' ? ` (${formatInr(product.price_inr)}/g)` : ''} · Stock:{' '}
              {formatQty(product.stock_qty, product.unit)}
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
              <span>Weight (kg / g)</span>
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
              <span>Rupee Amount (₹)</span>
            </button>
          </div>

          {/* Preset Bar + Entry Control */}
          {padMode === 'weight' ? (
            <div className="space-y-3">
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

              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <input
                    type="number"
                    min="0"
                    step={selectedUnit === 'kg' ? '0.01' : '1'}
                    value={weightInput}
                    onChange={(e) => setWeightInput(e.target.value)}
                    aria-label="Enter custom weight"
                    className="w-full px-3.5 py-2.5 text-xl font-mono tabular-nums font-bold border border-slate-300 rounded-lg focus:outline-none focus:border-brand-primary min-h-[50px]"
                  />
                </div>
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

          {/* Cut / Prep Note */}
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-700">
              Cut / Prep Note (Optional — prints on receipt)
            </span>
            <input
              type="text"
              value={prepNote}
              onChange={(e) => setPrepNote(e.target.value)}
              placeholder="e.g. Medium pieces, Skinless, Ripe"
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-brand-primary min-h-[40px]"
            />
          </label>

          {/* Live Calculation Summary Bar */}
          <div className="bg-brand-soft border border-brand-soft rounded-lg p-3.5 grid grid-cols-3 items-center gap-2">
            <div className="space-y-0.5">
              <div className="text-[11px] text-slate-600">Unit Rate</div>
              <div className="text-xs font-mono font-bold tabular-nums text-slate-900">
                {formatInr(pricePerKg)}/kg
              </div>
            </div>
            <div className="space-y-0.5 text-center">
              <div className="text-[11px] text-slate-600">Calculated Weight</div>
              <div className="text-xs sm:text-sm font-mono font-bold tabular-nums text-slate-900">
                {computed.weightKg} kg{' '}
                <span className="text-[11px] font-normal text-slate-600">
                  ({computed.weightGrams}g)
                </span>
              </div>
            </div>
            <div className="text-right space-y-0.5">
              <div className="text-[11px] text-slate-600">Bill Amount</div>
              <div className="text-base sm:text-lg font-mono font-bold tabular-nums text-brand-primary">
                {formatInr(computed.totalInr)}
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-3 px-4 rounded-lg border border-slate-300 text-slate-700 font-medium text-sm hover:bg-slate-50 min-h-[48px]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!isValid}
              className="flex-[2] py-3 px-4 rounded-lg bg-brand-primary disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed text-sm font-semibold min-h-[48px]"
            >
              {isEditingExisting ? 'Update Weight in Bill' : 'Add to Bill'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
