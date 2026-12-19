export interface ParsedScaleReading {
  weightKg: number;
  stable: boolean;
  raw: string;
}

// Minimal Web Serial API typings (available in Chromium/Edge desktop browsers)
export interface SerialPortLike {
  open(options: { baudRate: number }): Promise<void>;
  close(): Promise<void>;
  readable: ReadableStream<Uint8Array> | null;
}

interface NavigatorWithSerial extends Navigator {
  serial?: {
    requestPort(): Promise<SerialPortLike>;
  };
}

export function isWebSerialSupported(): boolean {
  if (typeof navigator === 'undefined') return false;
  return 'serial' in navigator && Boolean((navigator as NavigatorWithSerial).serial?.requestPort);
}

export function getSerialApi(): { requestPort(): Promise<SerialPortLike> } | null {
  if (typeof navigator === 'undefined') return null;
  return (navigator as NavigatorWithSerial).serial ?? null;
}

/**
 * Parses common Indian & global retail weighing scale serial lines:
 *  - "ST,GS,+000.750kg"  (Essae / Mettler / generic)
 *  - "US,NT,  1.250 kg"  (unstable reading)
 *  - "0.750 kg" / "1.25kg" / "750 g" / "750g"
 *  - "WT: 001.500" / "N 0.450" / plain "0.750"
 */
export function parseScaleWeightLine(rawLine: string): ParsedScaleReading | null {
  const cleaned = rawLine.replace(/[\x00-\x1f\x7f]/g, ' ').trim();
  if (!cleaned) return null;

  const upper = cleaned.toUpperCase();
  const isUnstable =
    upper.startsWith('US') ||
    upper.includes('UNSTAB') ||
    upper.includes('MOTION');
  const isExplicitStable =
    upper.startsWith('ST') || upper.includes('STABLE');

  // Prefer explicit unit match first (kg or g / gm / gms)
  const unitMatch = cleaned.match(/([+-]?\d+(?:\.\d+)?)\s*(kg|kgs|gm|gms|g)\b/i);
  if (unitMatch) {
    const val = parseFloat(unitMatch[1]);
    if (Number.isNaN(val)) return null;
    const unit = unitMatch[2].toLowerCase();
    const weightKg = unit.startsWith('k') ? Math.max(0, val) : Math.max(0, val / 1000);
    return {
      weightKg: Math.round(weightKg * 1000) / 1000,
      stable: isExplicitStable ? true : !isUnstable,
      raw: cleaned,
    };
  }

  // Fallback: extract plain numeric reading (assumed kg on standard shop scales)
  const numMatch = cleaned.match(/([+-]?\d+\.\d+|[+-]?\d+)/);
  if (!numMatch) return null;
  const val = parseFloat(numMatch[1]);
  if (Number.isNaN(val) || val < 0 || val > 500) return null;

  return {
    weightKg: Math.round(val * 1000) / 1000,
    stable: isExplicitStable ? true : !isUnstable,
    raw: cleaned,
  };
}

export const COMMON_BAUD_RATES = [2400, 4800, 9600, 19200, 115200] as const;

export const DEMO_WEIGHT_PRESETS_KG = [0.25, 0.5, 0.75, 1.0, 1.25, 1.5, 2.15] as const;
