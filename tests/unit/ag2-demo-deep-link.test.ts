import { describe, expect, it, vi } from 'vitest';
import { applyDemoDeepLink, parseDemoTabTarget } from '../../src/ui/ag2/demo-deep-link';

describe('ui/ag2/demo-deep-link', () => {
  it('extracts tab key only for #demo=<key> and returns null for plain #demo', () => {
    expect(parseDemoTabTarget('#demo=judge')).toBe('judge');
    expect(parseDemoTabTarget('#demo=Budget-Risk')).toBe('budget-risk');
    expect(parseDemoTabTarget('#demo')).toBeNull();
    expect(parseDemoTabTarget('#demo=')).toBeNull();
    expect(parseDemoTabTarget('#plan=abc')).toBeNull();
    expect(parseDemoTabTarget('')).toBeNull();
  });

  it('clicks the matching tab and reveals its panel via scrollIntoView', () => {
    const click = vi.fn();
    const scrollIntoView = vi.fn();
    const fakeTab = { click } as unknown as HTMLElement;
    const fakePanel = { scrollIntoView } as unknown as HTMLElement;
    const fakeRoot = {
      querySelector: (selector: string) => {
        if (selector === '#tab-judge') return fakeTab;
        if (selector === '#panel-judge') return fakePanel;
        return null;
      },
    } as unknown as ParentNode;

    const prevWindow = globalThis.window;
    Object.defineProperty(globalThis, 'window', {
      value: { matchMedia: () => ({ matches: false }) },
      configurable: true,
    });
    try {
      expect(applyDemoDeepLink('#demo=judge', fakeRoot)).toBe(true);
      expect(click).toHaveBeenCalledTimes(1);
      expect(scrollIntoView).toHaveBeenCalledTimes(1);
      expect(applyDemoDeepLink('#demo', fakeRoot)).toBe(false);
      expect(applyDemoDeepLink('#demo=missing', fakeRoot)).toBe(false);
    } finally {
      Object.defineProperty(globalThis, 'window', { value: prevWindow, configurable: true });
    }
  });
});
