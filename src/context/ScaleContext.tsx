import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  DEMO_WEIGHT_PRESETS_KG,
  getSerialApi,
  isWebSerialSupported,
  parseScaleWeightLine,
  SerialPortLike,
} from '../utils/weighingScale';

export type ScaleMode = 'disconnected' | 'serial' | 'demo';

interface ScaleContextValue {
  mode: ScaleMode;
  isSupported: boolean;
  isConnected: boolean;
  baudRate: number;
  setBaudRate: (rate: number) => void;
  autoFillEnabled: boolean;
  setAutoFillEnabled: (enabled: boolean) => void;
  liveWeightKg: number | null;
  isStable: boolean;
  lastRawLine: string | null;
  error: string | null;
  clearError: () => void;
  connectRealScale: (customBaudRate?: number) => Promise<void>;
  connectDemoScale: () => void;
  simulateDemoWeight: (targetKg?: number) => void;
  disconnectScale: () => Promise<void>;
}

const ScaleContext = createContext<ScaleContextValue | undefined>(undefined);
const BAUD_STORAGE_KEY = 'mybiz_scale_baud_v1';

function readStoredBaudRate(): number {
  if (typeof window === 'undefined') return 9600;
  try {
    const raw = Number(window.localStorage.getItem(BAUD_STORAGE_KEY));
    if ([2400, 4800, 9600, 19200, 115200].includes(raw)) return raw;
  } catch {
    // Ignore storage errors
  }
  return 9600;
}

export const ScaleProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const isSupported = isWebSerialSupported();

  const [mode, setMode] = useState<ScaleMode>('disconnected');
  const [baudRate, setBaudRateState] = useState<number>(() => readStoredBaudRate());
  const [autoFillEnabled, setAutoFillEnabled] = useState<boolean>(true);
  const [liveWeightKg, setLiveWeightKg] = useState<number | null>(null);
  const [isStable, setIsStable] = useState<boolean>(false);
  const [lastRawLine, setLastRawLine] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const portRef = useRef<SerialPortLike | null>(null);
  const readerRef = useRef<ReadableStreamDefaultReader<Uint8Array> | null>(null);
  const keepReadingRef = useRef<boolean>(false);
  const demoTimerRef = useRef<number | null>(null);
  const demoIndexRef = useRef<number>(0);

  const clearDemoTimers = useCallback(() => {
    if (demoTimerRef.current !== null) {
      window.clearTimeout(demoTimerRef.current);
      demoTimerRef.current = null;
    }
  }, []);

  const setBaudRate = useCallback((rate: number) => {
    setBaudRateState(rate);
    try {
      window.localStorage.setItem(BAUD_STORAGE_KEY, String(rate));
    } catch {
      // Ignore storage errors
    }
  }, []);

  const clearError = useCallback(() => setError(null), []);

  const closeActivePort = useCallback(async () => {
    keepReadingRef.current = false;
    try {
      if (readerRef.current) {
        await readerRef.current.cancel();
        readerRef.current.releaseLock();
        readerRef.current = null;
      }
    } catch {
      readerRef.current = null;
    }
    try {
      if (portRef.current) {
        await portRef.current.close();
        portRef.current = null;
      }
    } catch {
      portRef.current = null;
    }
  }, []);

  const disconnectScale = useCallback(async () => {
    clearDemoTimers();
    await closeActivePort();
    setMode('disconnected');
    setLiveWeightKg(null);
    setIsStable(false);
    setLastRawLine(null);
    setError(null);
  }, [clearDemoTimers, closeActivePort]);

  const simulateDemoWeight = useCallback(
    (targetKg?: number) => {
      clearDemoTimers();
      const nextKg =
        targetKg ??
        DEMO_WEIGHT_PRESETS_KG[demoIndexRef.current++ % DEMO_WEIGHT_PRESETS_KG.length];

      // Show a brief realistic settling reading before locking stable
      const settlingKg = Math.max(0.05, Math.round((nextKg - 0.08) * 1000) / 1000);
      setIsStable(false);
      setLiveWeightKg(settlingKg);
      setLastRawLine(`US,GS,+${settlingKg.toFixed(3)}kg`);

      demoTimerRef.current = window.setTimeout(() => {
        setLiveWeightKg(nextKg);
        setIsStable(true);
        setLastRawLine(`ST,GS,+${nextKg.toFixed(3)}kg`);
        demoTimerRef.current = null;
      }, 420);
    },
    [clearDemoTimers]
  );

  const connectDemoScale = useCallback(() => {
    void closeActivePort();
    clearDemoTimers();
    setError(null);
    setMode('demo');
    simulateDemoWeight(0.75);
  }, [clearDemoTimers, closeActivePort, simulateDemoWeight]);

  const connectRealScale = useCallback(
    async (customBaudRate?: number) => {
      const serial = getSerialApi();
      if (!serial) {
        setError(
          'Your browser cannot connect directly to a USB scale here. Open the shop link in Google Chrome or Microsoft Edge, or tap Try Test Scale below.'
        );
        return;
      }

      const activeRate = customBaudRate ?? baudRate;
      if (customBaudRate) setBaudRate(customBaudRate);

      clearDemoTimers();
      await closeActivePort();
      setError(null);

      try {
        const port = await serial.requestPort();
        await port.open({ baudRate: activeRate });
        portRef.current = port;
        keepReadingRef.current = true;
        setMode('serial');
        setLiveWeightKg(null);
        setIsStable(false);
        setLastRawLine(null);

        if (!port.readable) {
          throw new Error('This scale port opened without a readable data stream.');
        }

        const reader = port.readable.getReader();
        readerRef.current = reader;
        const decoder = new TextDecoder();
        let buffer = '';

        // Read continuously in the background while connected
        void (async () => {
          try {
            while (keepReadingRef.current) {
              const { value, done } = await reader.read();
              if (done) break;
              if (!value) continue;

              buffer += decoder.decode(value, { stream: true });
              const parts = buffer.split(/[\r\n]+/);
              buffer = parts.pop() ?? '';

              for (const part of parts) {
                const parsed = parseScaleWeightLine(part);
                if (parsed) {
                  setLiveWeightKg(parsed.weightKg);
                  setIsStable(parsed.stable);
                  setLastRawLine(parsed.raw);
                }
              }
            }
          } catch (readErr) {
            if (keepReadingRef.current) {
              setError(
                readErr instanceof Error
                  ? `Scale disconnected: ${readErr.message}`
                  : 'Scale connection lost.'
              );
              setMode('disconnected');
            }
          } finally {
            try {
              reader.releaseLock();
            } catch {
              // Already released
            }
            readerRef.current = null;
          }
        })();
      } catch (err) {
        await closeActivePort();
        setMode('disconnected');
        if (err instanceof DOMException && err.name === 'NotFoundError') {
          // User cancelled the port picker dialog — keep quiet
          return;
        }
        setError(
          err instanceof Error
            ? `Could not connect scale: ${err.message}`
            : 'Could not open the USB scale port. Check the cable and try again.'
        );
      }
    },
    [baudRate, clearDemoTimers, closeActivePort, setBaudRate]
  );

  // Clean up serial stream / timers on unmount
  useEffect(() => {
    return () => {
      clearDemoTimers();
      void closeActivePort();
    };
  }, [clearDemoTimers, closeActivePort]);

  const value: ScaleContextValue = {
    mode,
    isSupported,
    isConnected: mode !== 'disconnected',
    baudRate,
    setBaudRate,
    autoFillEnabled: mode !== 'disconnected' ? true : autoFillEnabled,
    setAutoFillEnabled,
    liveWeightKg,
    isStable,
    lastRawLine,
    error,
    clearError,
    connectRealScale,
    connectDemoScale,
    simulateDemoWeight,
    disconnectScale,
  };

  return <ScaleContext.Provider value={value}>{children}</ScaleContext.Provider>;
};

export function useScale(): ScaleContextValue {
  const ctx = useContext(ScaleContext);
  if (!ctx) {
    throw new Error('useScale must be used within a ScaleProvider');
  }
  return ctx;
}
