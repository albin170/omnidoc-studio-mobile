import { Preferences } from '@capacitor/preferences';
import { useEffect, useState } from 'react';

export type ThemeMode = 'dark' | 'light' | 'system';
export type MobileLayoutVariant = 'minimal' | 'liquid_glass' | 'professional' | 'creative';

const THEME_STORAGE_KEY = 'omnidoc_theme_mode_v1';
const LAYOUT_STORAGE_KEY = 'omnidoc_mobile_layout_v1';
const LAYOUT_EVENT_NAME = 'omnidoc:layout-changed';

export interface MobileLayoutOption {
  id: MobileLayoutVariant;
  name: string;
  tagline: string;
  description: string;
  navigationStyle: string;
}

export const MOBILE_LAYOUT_OPTIONS: ReadonlyArray<MobileLayoutOption> = [
  {
    id: 'minimal',
    name: 'Minimal',
    tagline: 'Clean & Airy',
    description: 'Borderless matte surfaces, generous whitespace, and a top underline tab bar.',
    navigationStyle: 'Top underline tabs',
  },
  {
    id: 'liquid_glass',
    name: 'Liquid Glass',
    tagline: 'Depth & Blur',
    description: 'Signature frosted glass panels, ice/crimson aura, and floating translucent dock.',
    navigationStyle: 'Floating pill dock',
  },
  {
    id: 'professional',
    name: 'Professional',
    tagline: 'Dense & Structured',
    description: 'Workstation layout with collapsible left icon rail, KPI strip, and compact rows.',
    navigationStyle: 'Left navigation rail',
  },
  {
    id: 'creative',
    name: 'Creative',
    tagline: 'Bold & Asymmetric',
    description: 'Editorial bento dashboard, vibrant accents, and split dock with quick-action hub.',
    navigationStyle: 'Split dock + center hub',
  },
] as const;

/**
 * Design tokens synchronized directly with OmniDoc Studio Web (`omnidoc-studio/src/index.css`).
 * Palette: Void Obsidian (#080D18) + Electric Azure (#2563EB / #3B82F6 / #38BDF8) + Selective Crimson (#FF3366 / #EF4444).
 */
export const OMNIDOC_DESIGN_TOKENS = {
  brand: {
    obsidianPrimary: '#080D18',
    obsidianSecondary: '#101A2C',
    obsidianDeep: '#040812',
    azure: '#3B82F6',
    azureStrong: '#2563EB',
    ice: '#38BDF8',
    crimson: '#EF4444',
    crimsonBright: '#FF3366',
  },
  themes: {
    dark: {
      bgPrimary: '#080D18',
      bgSecondary: '#101A2C',
      bgSurface: 'rgba(13, 21, 38, 0.86)',
      textPrimary: '#F8FAFC',
      textSecondary: '#94A3B8',
      textMuted: '#64748B',
      borderSubtle: 'rgba(255, 255, 255, 0.10)',
      borderAccent: 'rgba(56, 189, 248, 0.35)',
    },
    light: {
      bgPrimary: '#F1F5F9',
      bgSecondary: '#FFFFFF',
      bgSurface: 'rgba(255, 255, 255, 0.90)',
      textPrimary: '#0F172A',
      textSecondary: '#475569',
      textMuted: '#64748B',
      borderSubtle: 'rgba(15, 23, 42, 0.12)',
      borderAccent: 'rgba(37, 99, 235, 0.40)',
    },
  },
  typography: {
    display: "'Space Grotesk', system-ui, -apple-system, sans-serif",
    sans: "'Inter', system-ui, -apple-system, BlinkMacSystemFont, sans-serif",
    mono: "'IBM Plex Mono', ui-monospace, SFMono-Regular, monospace",
  },
  radius: {
    sm: 10,
    md: 16,
    lg: 22,
    xl: 28,
    full: 9999,
  },
  touchTargetMinPx: 44,
} as const;

export function isMobileLayoutVariant(val: unknown): val is MobileLayoutVariant {
  return val === 'minimal' || val === 'liquid_glass' || val === 'professional' || val === 'creative';
}

export function getStoredThemeMode(): ThemeMode {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
      if (raw === 'dark' || raw === 'light' || raw === 'system') return raw;
    }
  } catch {
    // ignore storage restrictions
  }
  return 'dark';
}

export function resolveEffectiveTheme(mode: ThemeMode): 'dark' | 'light' {
  if (mode === 'light' || mode === 'dark') return mode;
  try {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
    }
  } catch {
    // ignore
  }
  return 'dark';
}

export function setStoredThemeMode(mode: ThemeMode): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(THEME_STORAGE_KEY, mode);
    }
  } catch {
    // ignore
  }
  applyThemeMode(mode);
}

export function applyThemeMode(mode: ThemeMode = getStoredThemeMode()): 'dark' | 'light' {
  const effective = resolveEffectiveTheme(mode);
  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    root.dataset.theme = effective;
    root.dataset.themeMode = mode;
    root.classList.toggle('dark', effective === 'dark');
    root.classList.toggle('light', effective === 'light');
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute(
        'content',
        effective === 'light'
          ? OMNIDOC_DESIGN_TOKENS.themes.light.bgPrimary
          : OMNIDOC_DESIGN_TOKENS.themes.dark.bgPrimary
      );
    }
  }
  return effective;
}

export function getStoredLayoutVariant(): MobileLayoutVariant {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(LAYOUT_STORAGE_KEY);
      if (isMobileLayoutVariant(raw)) return raw;
    }
  } catch {
    // ignore storage restrictions
  }
  return 'liquid_glass';
}

export function applyLayoutVariant(variant: MobileLayoutVariant = getStoredLayoutVariant()): MobileLayoutVariant {
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.layout = variant;
  }
  return variant;
}

export function setStoredLayoutVariant(variant: MobileLayoutVariant): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(LAYOUT_STORAGE_KEY, variant);
    }
  } catch {
    // ignore
  }
  applyLayoutVariant(variant);
  Preferences.set({ key: LAYOUT_STORAGE_KEY, value: variant }).catch(() => {});
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<MobileLayoutVariant>(LAYOUT_EVENT_NAME, { detail: variant }));
  }
}

export async function hydrateStoredLayoutVariant(): Promise<MobileLayoutVariant> {
  try {
    const res = await Preferences.get({ key: LAYOUT_STORAGE_KEY });
    if (isMobileLayoutVariant(res?.value)) {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(LAYOUT_STORAGE_KEY, res.value);
      }
      applyLayoutVariant(res.value);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent<MobileLayoutVariant>(LAYOUT_EVENT_NAME, { detail: res.value }));
      }
      return res.value;
    }
  } catch {
    // fallback to localStorage / default
  }
  const current = getStoredLayoutVariant();
  applyLayoutVariant(current);
  return current;
}

export function useLayoutVariant(): MobileLayoutVariant {
  const [variant, setVariant] = useState<MobileLayoutVariant>(() => getStoredLayoutVariant());

  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<MobileLayoutVariant>).detail;
      if (isMobileLayoutVariant(detail)) {
        setVariant(detail);
      } else {
        setVariant(getStoredLayoutVariant());
      }
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === LAYOUT_STORAGE_KEY && isMobileLayoutVariant(event.newValue)) {
        applyLayoutVariant(event.newValue);
        setVariant(event.newValue);
      }
    };
    window.addEventListener(LAYOUT_EVENT_NAME, handler);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(LAYOUT_EVENT_NAME, handler);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  return variant;
}
