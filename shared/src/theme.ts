import type { Schemas } from '@escale/sdk';

type Theme = Schemas['Theme'];
type Colors = Schemas['ThemeColors'];
export type Mode = Theme['defaultMode'];

export const MODES: readonly Mode[] = ['system', 'light', 'dark', 'high_contrast'];
const STORAGE_KEY = 'escale.mode';

export const DEFAULT_COLORS: Record<'light' | 'dark', Colors> = {
  light: {
    primary: '#0b5d57',
    onPrimary: '#ffffff',
    background: '#f6f7f5',
    surface: '#ffffff',
    text: '#17211f',
  },
  dark: {
    primary: '#7fd1c7',
    onPrimary: '#06302c',
    background: '#111615',
    surface: '#1b2220',
    text: '#e8eeec',
  },
};
const HIGH_CONTRAST: Colors = {
  primary: '#ffff00',
  onPrimary: '#000000',
  background: '#000000',
  surface: '#000000',
  text: '#ffffff',
};

/** Reads the mode this person chose, if any. */
export function savedMode(): Mode | null {
  try {
    const mode = localStorage.getItem(STORAGE_KEY) as Mode | null;
    return mode && MODES.includes(mode) ? mode : null;
  } catch {
    return null;
  }
}

export function saveMode(mode: Mode): void {
  try {
    localStorage.setItem(STORAGE_KEY, mode);
  } catch {
    // The choice then lasts until the page closes
  }
}

/** Resolves what `system` means on this device. */
export function effectiveMode(mode: Mode): Exclude<Mode, 'system'> {
  if (mode !== 'system') return mode;
  if (matchMedia('(prefers-contrast: more)').matches) return 'high_contrast';
  return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

/** Puts the colours and the font on the page. */
export function applyTheme(theme: Theme, mode: Mode): void {
  const shown = effectiveMode(mode);
  const colors =
    shown === 'high_contrast' ? HIGH_CONTRAST : (theme.colors[shown] ?? DEFAULT_COLORS[shown]);
  const root = document.documentElement;
  root.dataset['mode'] = shown;
  root.style.colorScheme = shown === 'light' ? 'light' : 'dark';
  root.style.setProperty('--primary', colors.primary);
  root.style.setProperty('--on-primary', colors.onPrimary);
  root.style.setProperty('--background', colors.background);
  root.style.setProperty('--surface', colors.surface);
  root.style.setProperty('--text', colors.text);
  if (theme.font) root.style.setProperty('--font', `${theme.font}, system-ui, sans-serif`);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', colors.background);
}
