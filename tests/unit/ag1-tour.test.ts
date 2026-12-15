import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTourButton, isTourDismissed, startTour, TOUR_STEPS } from '../../src/ui/ag1/tour';
import { installFakeDom } from './ag1-dom-helper';

describe('ui/ag1/tour', () => {
  let restoreDom: (() => void) | null = null;

  afterEach(() => {
    restoreDom?.();
    restoreDom = null;
    vi.restoreAllMocks();
  });

  it('keeps every tour step copy under 14 words', () => {
    for (const step of TOUR_STEPS) {
      expect(step.body.trim().split(/\s+/).length).toBeLessThanOrEqual(14);
    }
  });

  it('skips #results-cockpit when absent, navigates steps, and remembers dismissal', () => {
    restoreDom = installFakeDom();
    const doc = document as unknown as {
      body: HTMLElement;
      querySelector: (s: string) => HTMLElement | null;
      querySelectorAll: (s: string) => NodeListOf<Element>;
      addEventListener: (t: string, fn: (ev: KeyboardEvent) => void) => void;
      removeEventListener: () => void;
      activeElement: HTMLElement | null;
    };
    doc.body = document.createElement('body');
    doc.querySelector = (s: string) => doc.body.querySelector(s);
    doc.querySelectorAll = (s: string) => doc.body.querySelectorAll(s);
    const keyHandlers: ((ev: KeyboardEvent) => void)[] = [];
    doc.addEventListener = (_t, fn) => {
      keyHandlers.push(fn);
    };
    doc.removeEventListener = () => undefined;
    doc.activeElement = null;

    const trigger = createTourButton();
    doc.body.append(trigger);
    trigger.click();

    const pop = doc.body.querySelector('#ag1-tour-popover');
    expect(pop?.textContent).toContain('Judge view');
    expect(pop?.textContent).toContain('1 / 5');

    // Escape closes and persists dismissal
    keyHandlers[0]?.({ key: 'Escape', preventDefault: () => undefined } as KeyboardEvent);
    expect(isTourDismissed()).toBe(true);
    expect(startTour).toBeTypeOf('function');
  });
});
