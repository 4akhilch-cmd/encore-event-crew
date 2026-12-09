/**
 * @module ui/theme
 * Light/dark theme toggle. Follows `prefers-color-scheme` until the user picks
 * a theme, then persists the choice in `localStorage` and sets `<html data-theme>`.
 */
import { el } from './dom';

/** A theme the user can pin. */
export type Theme = 'light' | 'dark';

/** localStorage key for the pinned theme. */
export const THEME_STORAGE_KEY = 'encore:theme';

/** Reads the pinned theme, or `null` when none is stored or storage is unavailable. */
export function readStoredTheme(storage: Pick<Storage, 'getItem'> | undefined): Theme | null {
  try {
    const value = storage?.getItem(THEME_STORAGE_KEY);
    return value === 'light' || value === 'dark' ? value : null;
  } catch {
    return null;
  }
}

/** Resolves the theme in effect: the pinned one, else the system preference. */
export function resolveTheme(stored: Theme | null, prefersDark: boolean): Theme {
  return stored ?? (prefersDark ? 'dark' : 'light');
}

/** Returns the opposite theme. */
export function nextTheme(current: Theme): Theme {
  return current === 'dark' ? 'light' : 'dark';
}

/**
 * Creates the theme toggle button and applies the stored theme immediately.
 * @returns A button that switches between light and dark and remembers the choice.
 */
export function createThemeToggle(): HTMLButtonElement {
  const storage = typeof localStorage === 'undefined' ? undefined : localStorage;
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  let current = resolveTheme(readStoredTheme(storage), prefersDark);
  const button = el('button', {
    className: 'btn theme-toggle',
    attrs: { type: 'button' },
  });

  const apply = (theme: Theme): void => {
    document.documentElement.setAttribute('data-theme', theme);
    button.textContent = theme === 'dark' ? 'Light mode' : 'Dark mode';
    button.setAttribute('aria-label', `Switch to ${nextTheme(theme)} theme`);
  };

  apply(current);
  button.addEventListener('click', () => {
    current = nextTheme(current);
    apply(current);
    try {
      storage?.setItem(THEME_STORAGE_KEY, current);
    } catch {
      /* Storage can be blocked (private mode); the toggle still works for this visit. */
    }
  });
  return button;
}
