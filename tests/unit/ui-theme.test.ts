import { describe, expect, it } from 'vitest';
import { HERO_STEPS } from '../../src/ui/hero';
import { THEME_STORAGE_KEY, nextTheme, readStoredTheme, resolveTheme } from '../../src/ui/theme';

describe('theme helpers', () => {
  it('reads only valid stored themes', () => {
    const store = (value: string | null) => ({ getItem: () => value });
    expect(readStoredTheme(store('dark'))).toBe('dark');
    expect(readStoredTheme(store('light'))).toBe('light');
    expect(readStoredTheme(store('neon'))).toBeNull();
    expect(readStoredTheme(store(null))).toBeNull();
    expect(readStoredTheme(undefined)).toBeNull();
  });

  it('treats blocked storage as no preference', () => {
    const blocked = {
      getItem: (): string | null => {
        throw new Error('SecurityError');
      },
    };
    expect(readStoredTheme(blocked)).toBeNull();
  });

  it('prefers the pinned theme over the system preference', () => {
    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme(null, true)).toBe('dark');
    expect(resolveTheme(null, false)).toBe('light');
  });

  it('toggles between light and dark', () => {
    expect(nextTheme('light')).toBe('dark');
    expect(nextTheme('dark')).toBe('light');
    expect(THEME_STORAGE_KEY).toBe('encore:theme');
  });
});

describe('hero crew steps', () => {
  it('lists the three agents in working order', () => {
    expect(HERO_STEPS.map((s) => s.title)).toEqual(['Mastermind', 'Workhorse', "Devil's Advocate"]);
    expect(new Set(HERO_STEPS.map((s) => s.badge)).size).toBe(3);
  });
});
