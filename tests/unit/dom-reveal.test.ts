import { afterEach, describe, expect, it, vi } from 'vitest';
import { revealSection } from '../../src/ui/dom';

function stubMotion(reduce: boolean): void {
  vi.stubGlobal('window', { matchMedia: () => ({ matches: reduce }) });
}

describe('revealSection', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('does nothing where scrollIntoView is unsupported', () => {
    expect(() => {
      revealSection({} as HTMLElement);
    }).not.toThrow();
  });

  it('scrolls smoothly by default and instantly for reduced motion', () => {
    const scroll = vi.fn();
    const node = { scrollIntoView: scroll } as unknown as HTMLElement;
    stubMotion(false);
    revealSection(node);
    stubMotion(true);
    revealSection(node);
    vi.stubGlobal('window', {});
    revealSection(node);
    expect(scroll.mock.calls.map((c) => (c[0] as ScrollIntoViewOptions).behavior)).toEqual([
      'smooth',
      'auto',
      'smooth',
    ]);
  });
});
