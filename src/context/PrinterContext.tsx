import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { Order, Outlet, ReceiptWidth } from '../types/pos';
import {
  BluetoothCharacteristicLike,
  BluetoothDeviceLike,
  buildEscPosReceipt,
  buildEscPosTestSlip,
  buildPlainTextReceipt,
  COMMON_PRINTER_CHARACTERISTICS,
  COMMON_PRINTER_SERVICES,
  getBluetoothApi,
  isWebBluetoothSupported,
  writeBytesInChunks,
} from '../utils/thermalPrinter';

export type PrinterConnectionMode = 'disconnected' | 'bluetooth' | 'demo';

export interface PrintedSlipRecord {
  title: string;
  text: string;
  mode: PrinterConnectionMode;
  paperWidth: ReceiptWidth;
  printedAt: string;
}

export interface PrintResult {
  ok: boolean;
  via: 'bluetooth' | 'demo' | 'browser' | 'none';
  message: string;
}

interface PrinterContextValue {
  mode: PrinterConnectionMode;
  isSupported: boolean;
  isConnected: boolean;
  deviceName: string | null;
  paperWidth: ReceiptWidth;
  setPaperWidth: (width: ReceiptWidth) => void;
  autoPrintEnabled: boolean;
  setAutoPrintEnabled: (enabled: boolean) => void;
  isPrinting: boolean;
  error: string | null;
  lastPrintedSlip: PrintedSlipRecord | null;
  connectBluetoothPrinter: () => Promise<void>;
  connectDemoPrinter: () => void;
  disconnectPrinter: () => void;
  printOrderReceipt: (
    order: Order,
    outlet: Outlet,
    options?: { allowBrowserFallback?: boolean }
  ) => Promise<PrintResult>;
  printTestSlip: (outletName: string) => Promise<PrintResult>;
  clearError: () => void;
}

const PAPER_WIDTH_KEY = 'mybiz_printer_width_v1';
const AUTO_PRINT_KEY = 'mybiz_printer_autoprint_v1';

const PrinterContext = createContext<PrinterContextValue | undefined>(undefined);

function readStoredPaperWidth(): ReceiptWidth {
  if (typeof window === 'undefined') return '58mm';
  try {
    const raw = window.localStorage.getItem(PAPER_WIDTH_KEY);
    return raw === '80mm' ? '80mm' : '58mm';
  } catch {
    return '58mm';
  }
}

function readStoredAutoPrint(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(AUTO_PRINT_KEY);
    return raw === null ? true : raw === 'true';
  } catch {
    return true;
  }
}

export const PrinterProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const isSupported = isWebBluetoothSupported();

  const [mode, setMode] = useState<PrinterConnectionMode>('disconnected');
  const [deviceName, setDeviceName] = useState<string | null>(null);
  const [paperWidth, setPaperWidthState] = useState<ReceiptWidth>(() => readStoredPaperWidth());
  const [autoPrintEnabled, setAutoPrintState] = useState<boolean>(() => readStoredAutoPrint());
  const [isPrinting, setIsPrinting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [lastPrintedSlip, setLastPrintedSlip] = useState<PrintedSlipRecord | null>(null);

  const deviceRef = useRef<BluetoothDeviceLike | null>(null);
  const characteristicRef = useRef<BluetoothCharacteristicLike | null>(null);

  const setPaperWidth = useCallback((width: ReceiptWidth) => {
    setPaperWidthState(width);
    try {
      window.localStorage.setItem(PAPER_WIDTH_KEY, width);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const setAutoPrintEnabled = useCallback((enabled: boolean) => {
    setAutoPrintState(enabled);
    try {
      window.localStorage.setItem(AUTO_PRINT_KEY, String(enabled));
    } catch {
      // Ignore storage errors
    }
  }, []);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  const handleDisconnected = useCallback(() => {
    characteristicRef.current = null;
    setDeviceName(null);
    setMode('disconnected');
  }, []);

  const disconnectPrinter = useCallback(() => {
    const device = deviceRef.current;
    if (device) {
      device.removeEventListener('gattserverdisconnected', handleDisconnected);
      if (device.gatt?.connected) {
        try {
          device.gatt.disconnect();
        } catch {
          // Ignore disconnect errors
        }
      }
      deviceRef.current = null;
    }
    characteristicRef.current = null;
    setDeviceName(null);
    setMode('disconnected');
    setError(null);
  }, [handleDisconnected]);

  useEffect(() => {
    return () => {
      const device = deviceRef.current;
      if (device) {
        device.removeEventListener('gattserverdisconnected', handleDisconnected);
      }
    };
  }, [handleDisconnected]);

  const connectBluetoothPrinter = useCallback(async () => {
    setError(null);
    const bt = getBluetoothApi();
    if (!bt) {
      setError(
        'Direct Bluetooth printing needs Google Chrome or Microsoft Edge on a normal HTTPS desktop/Android tab. You can use "Try Test Printer" right here during the demo.'
      );
      return;
    }

    try {
      const device = await bt.requestDevice({
        acceptAllDevices: true,
        optionalServices: COMMON_PRINTER_SERVICES,
      });

      if (!device.gatt) {
        throw new Error('This Bluetooth device does not support direct printing.');
      }

      disconnectPrinter();

      const server = await device.gatt.connect();
      let writableChar: BluetoothCharacteristicLike | null = null;

      // Try known printer service UUIDs first, then fall back to scanning all available services
      for (const serviceUuid of COMMON_PRINTER_SERVICES) {
        try {
          const service = await server.getPrimaryService(serviceUuid);
          const chars = await service.getCharacteristics();
          const preferred =
            chars.find((c) => COMMON_PRINTER_CHARACTERISTICS.includes(c.uuid.toLowerCase())) ??
            chars.find((c) => c.properties.writeWithoutResponse || c.properties.write);
          if (preferred) {
            writableChar = preferred;
            break;
          }
        } catch {
          // Service not advertised on this printer — try next
        }
      }

      if (!writableChar) {
        try {
          const services = await server.getPrimaryServices();
          for (const service of services) {
            const chars = await service.getCharacteristics();
            const found = chars.find(
              (c) => c.properties.writeWithoutResponse || c.properties.write
            );
            if (found) {
              writableChar = found;
              break;
            }
          }
        } catch {
          // Ignore fallback scan error
        }
      }

      if (!writableChar) {
        server.disconnect();
        throw new Error(
          'Connected, but no printable Bluetooth channel was found. Older Bluetooth Classic printers can still print via the standard Print dialog.'
        );
      }

      device.addEventListener('gattserverdisconnected', handleDisconnected);
      deviceRef.current = device;
      characteristicRef.current = writableChar;
      setDeviceName(device.name || 'Bluetooth Printer');
      setMode('bluetooth');
    } catch (err) {
      if (err instanceof DOMException && err.name === 'NotFoundError') {
        // User cancelled the Bluetooth picker
        return;
      }
      setError(
        err instanceof Error
          ? err.message
          : 'Could not connect to the Bluetooth printer. Please make sure it is turned ON and nearby.'
      );
    }
  }, [disconnectPrinter, handleDisconnected]);

  const connectDemoPrinter = useCallback(() => {
    disconnectPrinter();
    setError(null);
    setDeviceName('Test Thermal Printer');
    setMode('demo');
  }, [disconnectPrinter]);

  const printOrderReceipt = useCallback(
    async (
      order: Order,
      outlet: Outlet,
      options?: { allowBrowserFallback?: boolean }
    ): Promise<PrintResult> => {
      const text = buildPlainTextReceipt(order, outlet, paperWidth);
      const printedAt = new Date().toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });

      if (mode === 'bluetooth' && characteristicRef.current) {
        setIsPrinting(true);
        setError(null);
        try {
          const bytes = buildEscPosReceipt(order, outlet, paperWidth);
          await writeBytesInChunks(characteristicRef.current, bytes);
          setLastPrintedSlip({
            title: `Bill ${order.order_number}`,
            text,
            mode: 'bluetooth',
            paperWidth,
            printedAt,
          });
          return {
            ok: true,
            via: 'bluetooth',
            message: `Bill ${order.order_number} printed on ${deviceName || 'Bluetooth Printer'}`,
          };
        } catch (err) {
          const msg =
            err instanceof Error
              ? err.message
              : 'Printer disconnected while printing. Please reconnect.';
          setError(msg);
          return {
            ok: false,
            via: 'none',
            message: msg,
          };
        } finally {
          setIsPrinting(false);
        }
      }

      if (mode === 'demo') {
        setIsPrinting(true);
        await new Promise((resolve) => window.setTimeout(resolve, 260));
        setLastPrintedSlip({
          title: `Bill ${order.order_number}`,
          text,
          mode: 'demo',
          paperWidth,
          printedAt,
        });
        setIsPrinting(false);
        return {
          ok: true,
          via: 'demo',
          message: `Test print ready for Bill ${order.order_number}`,
        };
      }

      if (options?.allowBrowserFallback) {
        window.setTimeout(() => {
          window.print();
        }, 180);
        return {
          ok: true,
          via: 'browser',
          message: 'Opened print dialog for receipt',
        };
      }

      return {
        ok: false,
        via: 'none',
        message: 'No printer connected yet.',
      };
    },
    [deviceName, mode, paperWidth]
  );

  const printTestSlip = useCallback(
    async (outletName: string): Promise<PrintResult> => {
      const slip = buildEscPosTestSlip(outletName, paperWidth);
      const printedAt = new Date().toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });

      if (mode === 'bluetooth' && characteristicRef.current) {
        setIsPrinting(true);
        setError(null);
        try {
          await writeBytesInChunks(characteristicRef.current, slip.bytes);
          setLastPrintedSlip({
            title: 'Test Print',
            text: slip.text,
            mode: 'bluetooth',
            paperWidth,
            printedAt,
          });
          return {
            ok: true,
            via: 'bluetooth',
            message: `Test slip printed on ${deviceName || 'Bluetooth Printer'}`,
          };
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Test print failed.';
          setError(msg);
          return { ok: false, via: 'none', message: msg };
        } finally {
          setIsPrinting(false);
        }
      }

      if (mode === 'demo') {
        setIsPrinting(true);
        await new Promise((resolve) => window.setTimeout(resolve, 260));
        setLastPrintedSlip({
          title: 'Test Print',
          text: slip.text,
          mode: 'demo',
          paperWidth,
          printedAt,
        });
        setIsPrinting(false);
        return {
          ok: true,
          via: 'demo',
          message: 'Test slip generated in preview below',
        };
      }

      return {
        ok: false,
        via: 'none',
        message: 'Connect a printer first to run a test print.',
      };
    },
    [deviceName, mode, paperWidth]
  );

  const value: PrinterContextValue = {
    mode,
    isSupported,
    isConnected: mode !== 'disconnected',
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
    printOrderReceipt,
    printTestSlip,
    clearError,
  };

  return <PrinterContext.Provider value={value}>{children}</PrinterContext.Provider>;
};

export function usePrinter(): PrinterContextValue {
  const ctx = useContext(PrinterContext);
  if (!ctx) {
    throw new Error('usePrinter must be used within a PrinterProvider');
  }
  return ctx;
}
