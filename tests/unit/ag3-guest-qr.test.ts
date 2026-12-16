import { describe, expect, it } from 'vitest';
import { EXAMPLE_EXTRAS } from '../../src/config';
import { encodeQr } from '../../src/core/ag3/qr';
import { computeFormatBitsM, computeRsEcc, computeVersionBits } from '../../src/core/ag3/qr-tables';
import { generateRunSheet } from '../../src/core/ag3/run-sheet';
import { UI } from '../../src/ui/constants';
import { buildEventDayPanel, buildGuestHash } from '../../src/ui/ag3/tab-event-day';
import { buildQrSvg, GUEST_APP_VIEW } from '../../src/ui/ag3/view-guest';
import { FakeElement, installFakeDom, makeFixturePlan } from './ag3-test-helpers';

describe('core/ag3/qr', () => {
  it('encodes version 1 QR with valid matrix size, finder patterns, and format bits', () => {
    const qr = encodeQr('HELLO');
    expect(qr.version).toBe(1);
    expect(qr.size).toBe(21);
    expect(qr.mask).toBeGreaterThanOrEqual(0);
    expect(qr.mask).toBeLessThan(8);
    // Top-left 7x7 finder outer border is dark, inner ring at (1,1) is light, center (3,3) dark
    expect(qr.modules[0]![0]).toBe(true);
    expect(qr.modules[1]![1]).toBe(false);
    expect(qr.modules[3]![3]).toBe(true);
    // Dark module always set at (size - 8, 8)
    expect(qr.modules[qr.size - 8]![8]).toBe(true);
    // Format bits for Level M mask 0 is known ISO 18004 constant 0x5412
    expect(computeFormatBitsM(0)).toBe(0x5412);
    // Version 7 BCH(18,6) constant is 0x07C94
    expect(computeVersionBits(7)).toBe(0x07c94);
    expect(computeRsEcc([1, 2, 3], 4)).toHaveLength(4);
  });

  it('scales cleanly up to version 7+ for longer URLs and throws past capacity', () => {
    const medium = encodeQr('https://encore-event-crew.vercel.app/#guest=' + 'A'.repeat(110));
    expect(medium.version).toBeGreaterThanOrEqual(7);
    expect(medium.size).toBe(17 + 4 * medium.version);
    expect(() => encodeQr('X'.repeat(650))).toThrow(RangeError);
  });
});

describe('ui/ag3/view-guest & Event day QR card', () => {
  it('builds black-on-white inline SVG QR and renders Guest QR pass view', () => {
    const cleanup = installFakeDom();
    try {
      const svg = buildQrSvg('https://example.test/#guest=1', 'Test QR') as unknown as FakeElement;
      expect(svg.tagName).toBe('SVG');
      expect(svg.getAttribute('aria-label')).toBe('Test QR');
      expect(
        svg.children.some((c) => c instanceof FakeElement && c.getAttribute('fill') === '#ffffff'),
      ).toBe(true);

      const plan = makeFixturePlan();
      const tab = buildEventDayPanel(plan) as unknown as FakeElement;
      expect(tab.textContent).toContain('Guest QR pass');
      expect(tab.textContent).toContain('Print table card');

      const hash = buildGuestHash(plan, generateRunSheet(plan.input));
      const token = hash.slice('#guest='.length);
      const root = new FakeElement('div');
      expect(GUEST_APP_VIEW.render('bad-token', root as unknown as HTMLElement)).toBe(true);
      expect(root.textContent).toContain('invalid or incomplete');
      expect(GUEST_APP_VIEW.render(token, root as unknown as HTMLElement)).toBe(true);
      expect(root.textContent).toContain('GUEST PASS');
      expect(root.textContent).toContain("Riya & Arjun's Wedding");
      expect(root.textContent).toContain('Get directions');
    } finally {
      cleanup();
    }
  });

  it('renders Guest QR for the real example plan with production origin without RangeError', () => {
    const cleanup = installFakeDom();
    try {
      const examplePlan = makeFixturePlan({
        eventType: 'wedding',
        budget: UI.exampleBudget,
        guests: UI.exampleGuests,
        city: EXAMPLE_EXTRAS.city,
        venue: EXAMPLE_EXTRAS.venue,
        startTime: EXAMPLE_EXTRAS.startTime,
        notes: UI.exampleNotes,
      });
      const hash = buildGuestHash(examplePlan, generateRunSheet(examplePlan.input));
      const prodUrl = `https://encore-event-crew.vercel.app/${hash}`;
      const qr = encodeQr(prodUrl);
      expect(qr.version).toBeLessThanOrEqual(18);
      const svg = buildQrSvg(prodUrl, 'Example plan QR') as unknown as FakeElement;
      expect(svg.tagName).toBe('SVG');
      const tab = buildEventDayPanel(examplePlan) as unknown as FakeElement;
      expect(tab.textContent).toContain('Guest QR pass');
    } finally {
      cleanup();
    }
  });
});
