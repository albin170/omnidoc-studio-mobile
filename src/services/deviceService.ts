export type DeviceClass = 'mobile' | 'tablet' | 'laptop' | 'desktop';

export interface DeviceMetrics {
  deviceClass: DeviceClass;
  width: number;
  height: number;
  isCompactHeight: boolean;
  isTouch: boolean;
}

export function classifyDevice(
  width: number,
  height: number
): { deviceClass: DeviceClass; isCompactHeight: boolean } {
  const safeW = Number.isFinite(width) && width > 0 ? width : 1280;
  const safeH = Number.isFinite(height) && height > 0 ? height : 720;

  let deviceClass: DeviceClass;
  if (safeW < 768) {
    deviceClass = 'mobile';
  } else if (safeW < 1024) {
    deviceClass = 'tablet';
  } else if (safeW < 1440) {
    deviceClass = 'laptop';
  } else {
    deviceClass = 'desktop';
  }

  // Compact height covers 1280x720, 1366x768, and scaled Windows laptops (~708px CSS height)
  const isCompactHeight = safeH <= 760;
  return { deviceClass, isCompactHeight };
}

export function getDeviceMetrics(): DeviceMetrics {
  if (typeof window === 'undefined') {
    return {
      deviceClass: 'desktop',
      width: 1440,
      height: 900,
      isCompactHeight: false,
      isTouch: false,
    };
  }
  const width = window.innerWidth;
  const height = window.innerHeight;
  const { deviceClass, isCompactHeight } = classifyDevice(width, height);
  const isTouch =
    typeof window.matchMedia === 'function'
      ? window.matchMedia('(pointer: coarse)').matches
      : false;
  return { deviceClass, width, height, isCompactHeight, isTouch };
}

function applyDeviceAttributes(): DeviceMetrics {
  const metrics = getDeviceMetrics();
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.device = metrics.deviceClass;
    document.documentElement.dataset.compactHeight = metrics.isCompactHeight ? 'true' : 'false';
  }
  return metrics;
}

let initialized = false;
let resizeTimer: number | null = null;

export function initDeviceAdaptation(): DeviceMetrics {
  const initial = applyDeviceAttributes();
  if (typeof window === 'undefined' || initialized) return initial;
  initialized = true;

  const scheduleUpdate = () => {
    if (resizeTimer !== null) window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      resizeTimer = null;
      const next = applyDeviceAttributes();
      window.dispatchEvent(new CustomEvent('auron-device-change', { detail: next }));
    }, 80);
  };

  window.addEventListener('resize', scheduleUpdate, { passive: true });
  window.addEventListener('orientationchange', scheduleUpdate, { passive: true });
  return initial;
}
