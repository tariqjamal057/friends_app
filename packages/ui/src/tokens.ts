/**
 * Design tokens — single source of truth for the visual language.
 * Exported as both TS objects and (via `styles.css`) CSS custom properties.
 *
 * "Signal & Warmth": broadcast orchid + token amber over plum darkness.
 *
 * Neutral steps are semantic by convention:
 *   0–100 → page/card surfaces · 200–300 → borders · 400–600 → muted text/icons
 *   700–950 → strong text & dark media surfaces
 * Dark mode re-maps the ramp under `[data-theme='dark']` in styles.css,
 * so every component adapts without per-component overrides.
 */
export const tokens = {
  color: {
    brand: {
      50: '#FFF7FE',
      100: '#FCEBFB',
      200: '#F8D3F4',
      300: '#F1B0EA',
      400: '#E78BDF',
      500: '#DA70D6',
      600: '#C85AC3',
      700: '#A83E9F',
      800: '#842F7D',
      900: '#5B2056',
    },
    accent: {
      400: '#e89b2e',
      500: '#c77e14',
      600: '#a36207',
    },
    success: {
      500: '#1ca155',
      600: '#147c41',
    },
    warning: {
      500: '#d97e06',
      600: '#b35f02',
    },
    danger: {
      400: '#ff7269',
      500: '#e5484d',
      600: '#c73338',
    },
    neutral: {
      0: '#ffffff',
      50: '#f6f4f8',
      100: '#efeaf4',
      200: '#e3ddec',
      300: '#d0c7de',
      400: '#a99bb8',
      500: '#6e647d',
      600: '#55496a',
      700: '#413652',
      800: '#2e2439',
      900: '#1c1524',
      950: '#120d18',
    },
  },
  space: {
    1: '4px',
    2: '8px',
    3: '12px',
    4: '16px',
    5: '24px',
    6: '32px',
    7: '48px',
    8: '64px',
  },
  radius: {
    sm: '6px',
    md: '10px',
    lg: '18px',
    full: '9999px',
  },
  shadow: {
    sm: '0 1px 2px rgba(28, 21, 36, 0.06), 0 1px 3px rgba(28, 21, 36, 0.08)',
    md: '0 2px 4px rgba(28, 21, 36, 0.05), 0 8px 24px rgba(28, 21, 36, 0.11)',
    lg: '0 4px 8px rgba(28, 21, 36, 0.06), 0 20px 48px rgba(28, 21, 36, 0.17)',
  },
  typography: {
    fontFamily:
      "'Instrument Sans', system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
    displayFamily: "'Bricolage Grotesque', 'Instrument Sans', system-ui, sans-serif",
    monoFamily:
      "'Spline Sans Mono', ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace",
    size: {
      xs: '12px',
      sm: '14px',
      md: '16px',
      lg: '20px',
      xl: 'clamp(24px, 3vw, 28px)',
      xxl: 'clamp(28px, 5vw, 36px)',
      d1: 'clamp(22px, 2.6vw, 30px)',
      d2: 'clamp(28px, 4vw, 40px)',
      d3: 'clamp(34px, 6vw, 54px)',
    },
    weight: {
      regular: 400,
      medium: 500,
      semibold: 600,
      bold: 700,
    },
  },
  motion: {
    fast: '120ms',
    base: '200ms',
    slow: '320ms',
  },
  zIndex: {
    nav: 50,
    popover: 60,
    modal: 100,
    toast: 200,
  },
} as const;

export type Tokens = typeof tokens;

/** Theme mode preference persisted per app instance. */
export type ThemeMode = 'light' | 'dark' | 'system';
export const THEME_STORAGE_KEY = 'fl-theme';
