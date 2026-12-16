import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { offerJump } from '../../src/ui/dom';
import { installDomMock } from './ag2-dom-mock';
import type { FakeElement } from './ag2-dom-mock';

describe('offerJump', () => {
  let restore: () => void;
  beforeEach(() => {
    vi.useFakeTimers();
    restore = installDomMock();
  });
  afterEach(() => {
    restore();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('adds a pill that scrolls to the target when pressed', () => {
    vi.stubGlobal('window', {});
    const scroll = vi.fn();
    const target = { scrollIntoView: scroll } as unknown as HTMLElement;
    const pill = offerJump(target, 'Your plan is ready') as unknown as FakeElement;
    expect(document.body.children).toContain(pill);
    expect(pill.textContent).toBe('Your plan is ready');
    pill.click();
    expect(scroll).toHaveBeenCalledOnce();
  });

  it('leaves by itself after a while', () => {
    const pill = offerJump({} as HTMLElement, 'Ready') as unknown as FakeElement;
    const remove = vi.spyOn(pill, 'remove');
    vi.advanceTimersByTime(15_000);
    expect(remove).toHaveBeenCalled();
  });
});
