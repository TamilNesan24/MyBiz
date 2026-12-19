export interface CurrentDeviceIdentity {
  device_id: string;
  browser_summary: string;
  default_label: string;
}

const DEVICE_STORAGE_KEY = 'mybiz_pos_device_id_v1';

function generateDeviceId(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(12);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const chars = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
  return `MBZ-${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}`;
}

function detectOsLabel(ua: string): string {
  if (/Windows NT/i.test(ua)) return 'Windows PC';
  if (/Macintosh|Mac OS X/i.test(ua)) return 'Mac';
  if (/Android/i.test(ua)) return 'Android';
  if (/iPad/i.test(ua)) return 'iPad';
  if (/iPhone/i.test(ua)) return 'iPhone';
  if (/CrOS/i.test(ua)) return 'Chromebook';
  if (/Linux/i.test(ua)) return 'Linux PC';
  return 'Computer';
}

function detectBrowserLabel(ua: string): string {
  if (/Edg\//i.test(ua)) return 'Edge';
  if (/OPR\//i.test(ua)) return 'Opera';
  if (/Chrome\//i.test(ua) && !/Chromium/i.test(ua)) return 'Chrome';
  if (/Firefox\//i.test(ua)) return 'Firefox';
  if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) return 'Safari';
  return 'Browser';
}

export function getOrCreateDeviceId(): string {
  if (typeof window === 'undefined') return 'MBZ-0000-0000-0000';
  try {
    const existing = window.localStorage.getItem(DEVICE_STORAGE_KEY);
    if (existing && /^MBZ-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(existing)) {
      return existing;
    }
    const created = generateDeviceId();
    window.localStorage.setItem(DEVICE_STORAGE_KEY, created);
    return created;
  } catch {
    return generateDeviceId();
  }
}

export function getCurrentDeviceIdentity(): CurrentDeviceIdentity {
  if (typeof window === 'undefined') {
    return {
      device_id: 'MBZ-0000-0000-0000',
      browser_summary: 'Unknown Device',
      default_label: 'Shop Counter Computer',
    };
  }
  const ua = window.navigator.userAgent || '';
  const os = detectOsLabel(ua);
  const browser = detectBrowserLabel(ua);
  const resolution =
    typeof window.screen !== 'undefined'
      ? `${window.screen.width}×${window.screen.height}`
      : '';
  const parts = [os, browser, resolution].filter(Boolean);
  return {
    device_id: getOrCreateDeviceId(),
    browser_summary: parts.join(' · '),
    default_label: `${os} (${browser})`,
  };
}
