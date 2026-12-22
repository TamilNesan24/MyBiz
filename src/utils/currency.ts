import { CartLineInput, CartTotals, ComputedCartLine, UnitType } from '../types/pos';

/**
 * Round to 2 decimal places (paise precision) to avoid floating-point drift.
 */
export function roundPaise(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Round weight to 3 decimal places (gram precision in kg).
 */
export function roundWeight(value: number): number {
  return Math.round((value + Number.EPSILON) * 1000) / 1000;
}

/**
 * Format numeric INR values cleanly (e.g. ₹1,240.00).
 */
export function formatInr(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);
}

/**
 * Format quantity according to unit precision.
 */
export function formatQty(qty: number, unit: UnitType): string {
  if (unit === 'kg') {
    const clean = Number(qty.toFixed(3));
    return `${clean} ${unit}`;
  }
  if (unit === 'g') {
    return `${Math.round(qty)} ${unit}`;
  }
  return `${Number.isInteger(qty) ? qty : Number(qty.toFixed(2))} ${unit}`;
}

/**
 * Check whether a unit is weight-based (eligible for Quick Weight/Price Pad).
 */
export function isWeightUnit(unit: UnitType): boolean {
  return unit === 'kg' || unit === 'g';
}

/**
 * Convert entered quantity into the product's base pricing multiplier.
 * Example: product priced per 'kg' sold in 'g' converts 500g -> 0.50 multiplier.
 */
export function getUnitPriceMultiplier(baseUnit: UnitType, selectedUnit: UnitType): number {
  if (baseUnit !== 'g' && selectedUnit === 'g') {
    return 0.001;
  }
  if (baseUnit === 'g' && selectedUnit === 'kg') {
    return 1000;
  }
  return 1;
}

/**
 * Convert sold quantity in selectedUnit into stock quantity in product's baseUnit.
 */
export function convertToBaseStockQty(
  qty: number,
  selectedUnit: UnitType,
  baseUnit: UnitType
): number {
  const multiplier = getUnitPriceMultiplier(baseUnit, selectedUnit);
  return roundWeight(qty * multiplier);
}

/**
 * Compute full cart totals with item-level discounts, pro-rata bill discount,
 * and Indian CGST + SGST tax breakup.
 */
export function calculateCartTotals(
  cartLines: CartLineInput[],
  billDiscountType: 'flat' | 'percent',
  billDiscountValue: number,
  taxInclusive: boolean
): CartTotals {
  if (cartLines.length === 0) {
    return {
      lines: [],
      gross_subtotal: 0,
      item_discount_total: 0,
      bill_discount_amount: 0,
      taxable_total: 0,
      cgst_total: 0,
      sgst_total: 0,
      grand_total: 0,
    };
  }

  const preliminary = cartLines.map((line) => {
    const multiplier = getUnitPriceMultiplier(line.product.unit, line.unit);
    // Use unrounded effective unit price for high-precision gram sales when base is kg
    const rawEffectivePrice = line.product.price_inr * multiplier;
    const effectiveUnitPrice = roundPaise(rawEffectivePrice);
    const gross = roundPaise(rawEffectivePrice * line.qty);
    const rawDiscount =
      line.item_discount_type === 'percent'
        ? (gross * Math.min(100, Math.max(0, line.item_discount_value))) / 100
        : Math.max(0, line.item_discount_value);
    const itemDiscount = roundPaise(Math.min(gross, rawDiscount));
    const afterItemDiscount = roundPaise(gross - itemDiscount);
    return {
      line,
      effectiveUnitPrice,
      gross,
      itemDiscount,
      afterItemDiscount,
    };
  });

  const grossSubtotal = roundPaise(preliminary.reduce((sum, item) => sum + item.gross, 0));
  const itemDiscountTotal = roundPaise(preliminary.reduce((sum, item) => sum + item.itemDiscount, 0));
  const netAfterItemDiscounts = roundPaise(grossSubtotal - itemDiscountTotal);

  const rawBillDiscount =
    billDiscountType === 'percent'
      ? (netAfterItemDiscounts * Math.min(100, Math.max(0, billDiscountValue))) / 100
      : Math.max(0, billDiscountValue);
  const billDiscountAmount = roundPaise(Math.min(netAfterItemDiscounts, rawBillDiscount));

  let remainingBillDiscount = billDiscountAmount;
  const computedLines: ComputedCartLine[] = preliminary.map((item, idx) => {
    const isLast = idx === preliminary.length - 1;
    let allocatedBillDiscount = 0;

    if (billDiscountAmount > 0 && netAfterItemDiscounts > 0) {
      if (isLast) {
        allocatedBillDiscount = roundPaise(remainingBillDiscount);
      } else {
        allocatedBillDiscount = roundPaise(
          (item.afterItemDiscount / netAfterItemDiscounts) * billDiscountAmount
        );
        remainingBillDiscount = roundPaise(remainingBillDiscount - allocatedBillDiscount);
      }
    }

    const discountedValue = roundPaise(Math.max(0, item.afterItemDiscount - allocatedBillDiscount));
    const gstRate = item.line.product.gst_rate;

    let taxableAmount = discountedValue;
    let totalGst = 0;
    let lineTotal = discountedValue;

    if (gstRate > 0) {
      if (taxInclusive) {
        taxableAmount = roundPaise(discountedValue / (1 + gstRate / 100));
        totalGst = roundPaise(discountedValue - taxableAmount);
        lineTotal = discountedValue;
      } else {
        taxableAmount = discountedValue;
        totalGst = roundPaise((taxableAmount * gstRate) / 100);
        lineTotal = roundPaise(taxableAmount + totalGst);
      }
    }

    const cgstAmount = roundPaise(totalGst / 2);
    const sgstAmount = roundPaise(totalGst - cgstAmount);

    return {
      product: item.line.product,
      qty: item.line.qty,
      unit: item.line.unit,
      prep_note: item.line.prep_note,
      effective_unit_price: item.effectiveUnitPrice,
      gross_amount: item.gross,
      item_discount_amount: item.itemDiscount,
      allocated_bill_discount: allocatedBillDiscount,
      taxable_amount: taxableAmount,
      cgst_amount: cgstAmount,
      sgst_amount: sgstAmount,
      line_total: lineTotal,
    };
  });

  const taxableTotal = roundPaise(computedLines.reduce((sum, l) => sum + l.taxable_amount, 0));
  const cgstTotal = roundPaise(computedLines.reduce((sum, l) => sum + l.cgst_amount, 0));
  const sgstTotal = roundPaise(computedLines.reduce((sum, l) => sum + l.sgst_amount, 0));
  const grandTotal = roundPaise(computedLines.reduce((sum, l) => sum + l.line_total, 0));

  return {
    lines: computedLines,
    gross_subtotal: grossSubtotal,
    item_discount_total: itemDiscountTotal,
    bill_discount_amount: billDiscountAmount,
    taxable_total: taxableTotal,
    cgst_total: cgstTotal,
    sgst_total: sgstTotal,
    grand_total: grandTotal,
  };
}

export function getOrderReturnAdjustment(order: {
  returns?: { net_adjustment: number }[];
}): number {
  return roundPaise((order.returns ?? []).reduce((sum, r) => sum + r.net_adjustment, 0));
}

export function getOrderNetTotal(order: {
  grand_total: number;
  returns?: { net_adjustment: number }[];
}): number {
  return roundPaise(Math.max(0, order.grand_total + getOrderReturnAdjustment(order)));
}

