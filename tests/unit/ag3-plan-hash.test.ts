import { describe, expect, it, vi } from 'vitest';
import { startFromHash } from '../../src/ui/app';
import { FakeElement, installFakeDom } from './ag3-test-helpers';

describe('ui/app startFromHash broken #plan= notice', () => {
  it('shows a dismissible status notice when #plan= payload is invalid or truncated', () => {
    const cleanup = installFakeDom();
    try {
      const main = new FakeElement('main');
      main.id = 'main';
      const section = new FakeElement('section');
      const prepended: FakeElement[] = [];
      const doc = globalThis.document as unknown as {
        getElementById: (id: string) => FakeElement | null;
      };
      doc.getElementById = (id: string) => (id === 'main' ? main : null);
      (main as unknown as { insertBefore: (node: FakeElement) => void }).insertBefore = (node) => {
        prepended.push(node);
        main.append(node);
      };

      const setValues = vi.fn();
      const submit = vi.fn();
      startFromHash(
        { setValues, section: section as unknown as HTMLElement },
        submit,
        '#plan=broken_truncated_link!!!',
      );

      expect(setValues).not.toHaveBeenCalled();
      expect(submit).not.toHaveBeenCalled();
      expect(prepended).toHaveLength(1);
      const notice = prepended[0]!;
      expect(notice.getAttribute('role')).toBe('status');
      expect(notice.textContent).toContain(
        'That shared plan link is broken or incomplete. Start a new plan below.',
      );
      const closeBtn = notice.queryAll((n) => n.tagName === 'BUTTON')[0];
      expect(closeBtn).toBeDefined();
      closeBtn?.click();
    } finally {
      cleanup();
    }
  });
});
