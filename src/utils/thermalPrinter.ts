import { Order, Outlet, ReceiptWidth } from '../types/pos';
import { formatQty, getOrderNetTotal, roundPaise } from './currency';

export const COMMON_PRINTER_SERVICES = [
  '000018f0-0000-1000-8000-00805f9b34fb',
  '0000ff00-0000-1000-8000-00805f9b34fb',
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
  '49535343-fe7d-4ae5-8fa9-9fafd205e455',
  '0000ffe0-0000-1000-8000-00805f9b34fb',
  '0000ae30-0000-1000-8000-00805f9b34fb',
];

export const COMMON_PRINTER_CHARACTERISTICS = [
  '00002af1-0000-1000-8000-00805f9b34fb',
  '0000ff02-0000-1000-8000-00805f9b34fb',
  'bef8d6c9-9c21-4c9e-b632-bd58c1009f9f',
  '49535343-8841-43f4-a8d4-ecbe34729bb3',
  '0000ffe1-0000-1000-8000-00805f9b34fb',
  '0000ae01-0000-1000-8000-00805f9b34fb',
];

export interface BluetoothCharacteristicLike {
  uuid: string;
  properties: {
    write?: boolean;
    writeWithoutResponse?: boolean;
  };
  writeValueWithoutResponse?: (value: BufferSource) => Promise<void>;
  writeValue: (value: BufferSource) => Promise<void>;
}

export interface BluetoothServiceLike {
  uuid: string;
  getCharacteristics: () => Promise<BluetoothCharacteristicLike[]>;
}

export interface BluetoothGattServerLike {
  connected: boolean;
  connect: () => Promise<BluetoothGattServerLike>;
  disconnect: () => void;
  getPrimaryServices: () => Promise<BluetoothServiceLike[]>;
  getPrimaryService: (service: string) => Promise<BluetoothServiceLike>;
}

export interface BluetoothDeviceLike {
  id: string;
  name?: string;
  gatt?: BluetoothGattServerLike;
  addEventListener: (event: string, listener: () => void) => void;
  removeEventListener: (event: string, listener: () => void) => void;
}

interface NavigatorBluetoothLike {
  requestDevice: (options: {
    acceptAllDevices?: boolean;
    filters?: Array<{ services?: string[]; namePrefix?: string }>;
    optionalServices?: string[];
  }) => Promise<BluetoothDeviceLike>;
}

export function isWebBluetoothSupported(): boolean {
  if (typeof navigator === 'undefined') return false;
  return 'bluetooth' in navigator && Boolean((navigator as unknown as { bluetooth?: NavigatorBluetoothLike }).bluetooth);
}

export function getBluetoothApi(): NavigatorBluetoothLike | null {
  if (!isWebBluetoothSupported()) return null;
  return (navigator as unknown as { bluetooth: NavigatorBluetoothLike }).bluetooth;
}

function sanitizeAscii(text: string): string {
  return text
    .replace(/₹/g, 'Rs.')
    .replace(/×/g, 'x')
    .replace(/[–—]/g, '-')
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[^\x20-\x7E]/g, '');
}

function formatMoneyPlain(amount: number): string {
  return `Rs.${roundPaise(amount).toFixed(2)}`;
}

function padTwoColumns(left: string, right: string, width: number): string {
  const l = sanitizeAscii(left);
  const r = sanitizeAscii(right);
  if (l.length + r.length + 1 <= width) {
    return `${l}${' '.repeat(width - l.length - r.length)}${r}`;
  }
  const maxLeft = Math.max(4, width - r.length - 1);
  return `${l.slice(0, maxLeft)} ${r}`;
}

function centerText(text: string, width: number): string {
  const clean = sanitizeAscii(text).trim();
  if (clean.length >= width) return clean.slice(0, width);
  const leftPad = Math.floor((width - clean.length) / 2);
  return `${' '.repeat(leftPad)}${clean}`;
}

function wrapText(text: string, width: number): string[] {
  const clean = sanitizeAscii(text).trim();
  if (!clean) return [];
  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= width) {
      current += ` ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function getLineWidth(paperWidth: ReceiptWidth): number {
  return paperWidth === '58mm' ? 32 : 48;
}

/**
 * Formats a clean thermal receipt preview as plain text (used for Test Printer preview & ESC/POS).
 */
export function buildPlainTextReceipt(
  order: Order,
  outlet: Outlet,
  paperWidth: ReceiptWidth
): string {
  const width = getLineWidth(paperWidth);
  const divider = '-'.repeat(width);
  const lines: string[] = [];

  for (const line of wrapText(outlet.name.toUpperCase(), width)) {
    lines.push(centerText(line, width));
  }
  if (outlet.address) {
    for (const line of wrapText(outlet.address, width)) {
      lines.push(centerText(line, width));
    }
  }
  if (outlet.phone) {
    lines.push(centerText(`Ph: ${outlet.phone}`, width));
  }
  if (outlet.gstin) {
    lines.push(centerText(`GSTIN: ${outlet.gstin}`, width));
  }

  lines.push(divider);
  const dt = new Date(order.created_at).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
  lines.push(padTwoColumns(`Bill: ${order.order_number}`, dt, width));
  if (order.customer_name) {
    lines.push(sanitizeAscii(`Customer: ${order.customer_name}`));
  }
  if (order.cashier_name) {
    lines.push(sanitizeAscii(`Cashier: ${order.cashier_name}`));
  }

  lines.push(divider);
  lines.push(padTwoColumns('ITEM', 'AMOUNT', width));
  lines.push(divider);

  for (const item of order.items) {
    lines.push(sanitizeAscii(item.product_name).slice(0, width));
    const qtyText = formatQty(item.qty, item.unit);
    const rateText = formatMoneyPlain(item.unit_price);
    const leftDetail = `  ${qtyText} x ${rateText}`;
    const lineAmt = formatMoneyPlain(item.line_total);
    lines.push(padTwoColumns(leftDetail, lineAmt, width));
  }

  lines.push(divider);
  const totalDiscount = roundPaise(order.item_discount_total + order.bill_discount);
  if (totalDiscount > 0) {
    lines.push(padTwoColumns('Discount', `-${formatMoneyPlain(totalDiscount)}`, width));
  }
  const gstTotal = roundPaise(order.cgst_total + order.sgst_total);
  if (gstTotal > 0) {
    lines.push(padTwoColumns('GST (CGST+SGST)', formatMoneyPlain(gstTotal), width));
  }
  lines.push(padTwoColumns('TOTAL', formatMoneyPlain(order.grand_total), width));
  lines.push(divider);

  for (const pay of order.payments) {
    lines.push(padTwoColumns(`Paid (${pay.mode.toUpperCase()})`, formatMoneyPlain(pay.amount), width));
  }

  if (order.returns?.length) {
    lines.push(divider);
    for (const r of order.returns) {
      const sign = r.net_adjustment > 0 ? '+' : '-';
      lines.push(
        padTwoColumns(
          `${r.type.toUpperCase()} (${r.return_date})`,
          `${sign}${formatMoneyPlain(Math.abs(r.net_adjustment))}`,
          width
        )
      );
    }
    lines.push(padTwoColumns('NET TOTAL', formatMoneyPlain(getOrderNetTotal(order)), width));
  }

  lines.push('');
  const footer = outlet.settings.receipt_footer_note || 'Thank you for shopping with us!';
  for (const line of wrapText(footer, width)) {
    lines.push(centerText(line, width));
  }
  lines.push(centerText('Powered by MyBiz', width));
  lines.push('');

  return lines.join('\n');
}

function encodeEscPosLines(lines: string[], boldHeaderLines = 1): Uint8Array {
  const bytes: number[] = [];
  const pushStr = (s: string) => {
    const clean = sanitizeAscii(s);
    for (let i = 0; i < clean.length; i++) {
      bytes.push(clean.charCodeAt(i));
    }
  };

  // Initialize printer (ESC @)
  bytes.push(0x1b, 0x40);
  // Align left (ESC a 0)
  bytes.push(0x1b, 0x61, 0x00);

  lines.forEach((line, idx) => {
    const isHeader = idx < boldHeaderLines;
    const isTotal = /^(NET\s+)?TOTAL\s+Rs\./.test(line.trim());

    if (isHeader || isTotal) {
      // Bold ON (ESC E 1)
      bytes.push(0x1b, 0x45, 0x01);
    }
    pushStr(line);
    bytes.push(0x0a); // LF
    if (isHeader || isTotal) {
      // Bold OFF (ESC E 0)
      bytes.push(0x1b, 0x45, 0x00);
    }
  });

  // Feed 3 lines & partial cut (GS V 66 0)
  bytes.push(0x0a, 0x0a, 0x0a);
  bytes.push(0x1d, 0x56, 0x42, 0x00);

  return new Uint8Array(bytes);
}

/**
 * Generates raw ESC/POS bytes ready to stream over Bluetooth Low Energy.
 */
export function buildEscPosReceipt(
  order: Order,
  outlet: Outlet,
  paperWidth: ReceiptWidth
): Uint8Array {
  const text = buildPlainTextReceipt(order, outlet, paperWidth);
  const lines = text.split('\n');
  return encodeEscPosLines(lines, 1);
}

export function buildEscPosTestSlip(outletName: string, paperWidth: ReceiptWidth): {
  text: string;
  bytes: Uint8Array;
} {
  const width = getLineWidth(paperWidth);
  const divider = '-'.repeat(width);
  const now = new Date().toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
  const lines = [
    centerText(outletName.toUpperCase(), width),
    centerText('PRINTER TEST OK', width),
    divider,
    padTwoColumns('Paper Width', paperWidth, width),
    padTwoColumns('Time', now, width),
    padTwoColumns('Status', 'Ready', width),
    divider,
    centerText('Bills will print automatically', width),
    centerText('Powered by MyBiz', width),
    '',
  ];
  return {
    text: lines.join('\n'),
    bytes: encodeEscPosLines(lines, 2),
  };
}

/**
 * Streams bytes in small BLE-safe chunks so budget thermal printers don't drop data.
 */
export async function writeBytesInChunks(
  characteristic: BluetoothCharacteristicLike,
  data: Uint8Array,
  chunkSize = 100
): Promise<void> {
  for (let offset = 0; offset < data.length; offset += chunkSize) {
    const chunk = data.slice(offset, Math.min(offset + chunkSize, data.length));
    if (
      characteristic.properties.writeWithoutResponse &&
      typeof characteristic.writeValueWithoutResponse === 'function'
    ) {
      await characteristic.writeValueWithoutResponse(chunk);
    } else {
      await characteristic.writeValue(chunk);
    }
    await new Promise((resolve) => window.setTimeout(resolve, 20));
  }
}
