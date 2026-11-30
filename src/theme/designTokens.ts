export type ThemeMode = 'dark' | 'light' | 'system';

const THEME_STORAGE_KEY = 'omnidoc_theme_mode_v1';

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
