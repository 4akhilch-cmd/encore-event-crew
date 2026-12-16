import { describe, expect, it, vi } from 'vitest';
import {
  computeLiveSnapshot,
  deriveEventTitle,
  formatClockMin,
  formatCountdown,
  generateRunSheet,
  parseStartTimeMin,
  shiftRunSheet,
} from '../../src/core/ag3/run-sheet';
import {
  decodeHashPayload,
  encodeHashPayload,
  LivePayloadSchema,
  MAX_HASH_PAYLOAD_LEN,
  normalizeIndianMobile,
} from '../../src/lib/ag3/hash-payload';
import {
  buildCrewHash,
  buildEventDayPanel,
  buildGuestHash,
  buildLiveHash,
} from '../../src/ui/ag3/tab-event-day';
import { CREW_APP_VIEW } from '../../src/ui/ag3/view-crew';
import { GUEST_APP_VIEW } from '../../src/ui/ag3/view-guest';
import { LIVE_APP_VIEW } from '../../src/ui/ag3/view-live';
import { FakeElement, installFakeDom, makeFixturePlan } from './ag3-test-helpers';

describe('core/ag3/run-sheet', () => {
  it('parses start times, formats clocks and countdowns, and derives event titles', () => {
    expect(parseStartTimeMin('09:30')).toBe(570);
    expect(parseStartTimeMin('bad')).toBe(1080);
    expect(parseStartTimeMin('25:00')).toBe(1080);
    expect(parseStartTimeMin(undefined)).toBe(1080);

    expect(formatClockMin(0)).toBe('12:00 AM');
    expect(formatClockMin(720)).toBe('12:00 PM');
    expect(formatClockMin(1110)).toBe('6:30 PM');
    expect(formatCountdown(125)).toBe('02:05');
    expect(formatCountdown(-5)).toBe('00:00');

    expect(deriveEventTitle(makeFixturePlan().input)).toBe("Riya & Arjun's Wedding");
    expect(deriveEventTitle(makeFixturePlan({ notes: undefined, city: 'Goa' }).input)).toBe(
      'Goa Wedding',
    );
    expect(deriveEventTitle(makeFixturePlan({ notes: undefined, city: undefined }).input)).toBe(
      'Wedding Celebration',
    );
  });

  it('generates templates per event type and scales durations for 150+ and 300+ guests', () => {
    const small = generateRunSheet({ eventType: 'wedding', guests: 80, startTime: '18:00' });
    const med = generateRunSheet({ eventType: 'wedding', guests: 180, startTime: '18:00' });
    const large = generateRunSheet({ eventType: 'wedding', guests: 350, startTime: '18:00' });
    expect(small.length).toBe(8);
    expect(med[4]!.durationMin).toBe(small[4]!.durationMin + 15);
    expect(large[4]!.durationMin).toBe(small[4]!.durationMin + 25);

    const conf = generateRunSheet({ eventType: 'conference', guests: 100, startTime: '09:00' });
    expect(conf[0]!.title).toContain('Registration');
    expect(conf[0]!.startMin).toBe(540);
  });

  it('shifts later cues and computes NOW/NEXT live snapshots', () => {
    const sheet = generateRunSheet({ eventType: 'meetup', guests: 40, startTime: '18:00' });
    const shifted = shiftRunSheet(sheet, 1, 10);
    expect(shifted[0]!.startMin).toBe(1080);
    expect(shifted[1]!.startMin).toBe(sheet[1]!.startMin + 10);

    const snap = computeLiveSnapshot(sheet, new Set(), 1090);
    expect(snap.activeIndex).toBe(0);
    expect(snap.minutesLeft).toBe(15);
    expect(snap.progressPct).toBe(40);
    expect(snap.nextItem?.id).toBe('rs-2');
    expect(snap.statuses[0]).toBe('active');
    expect(snap.statuses[1]).toBe('upcoming');

    const lastOnly = computeLiveSnapshot(sheet, new Set(sheet.slice(0, -1).map((i) => i.id)), 1090);
    expect(lastOnly.nextItem).toBeNull();
    expect(lastOnly.nextStartsInSec).toBe(0);

    const allDone = computeLiveSnapshot(sheet, new Set(sheet.map((i) => i.id)), 1090);
    expect(allDone.activeItem).toBeNull();
    expect(allDone.progressPct).toBe(100);
  });
});

describe('lib/ag3/hash-payload', () => {
  it('round-trips valid payloads and rejects malformed or oversized tokens', () => {
    const payload = {
      id: 'abc123',
      title: 'Test Event',
      eventType: 'wedding' as const,
      eventDate: '2026-07-14',
      guests: 200,
      city: 'Hyderabad',
      startTime: '18:00',
    };
    const token = encodeHashPayload(payload);
    expect(decodeHashPayload(token, LivePayloadSchema)).toEqual(payload);
    expect(decodeHashPayload('', LivePayloadSchema)).toBeNull();
    expect(decodeHashPayload('!!!not-base64!!!', LivePayloadSchema)).toBeNull();
    expect(decodeHashPayload(btoa('not-json'), LivePayloadSchema)).toBeNull();
    expect(decodeHashPayload('a'.repeat(MAX_HASH_PAYLOAD_LEN + 1), LivePayloadSchema)).toBeNull();
    expect(decodeHashPayload(encodeHashPayload({ bad: true }), LivePayloadSchema)).toBeNull();
  });
});

describe('ui/ag3/tab-event-day & view-live', () => {
  it('renders Event day tab and mounts full-screen live mode with actions', () => {
    const cleanup = installFakeDom();
    vi.useFakeTimers();
    try {
      const plan = makeFixturePlan();
      const tab = buildEventDayPanel(plan) as unknown as FakeElement;
      expect(tab.textContent).toContain('Event-day run sheet');
      expect(tab.textContent).toContain('Open event-day mode');

      const hash = buildLiveHash(plan);
      const token = hash.slice('#live='.length);
      const root = new FakeElement('div');
      expect(LIVE_APP_VIEW.render('bad-token', root as unknown as HTMLElement)).toBe(true);
      expect(root.textContent).toContain('invalid or incomplete');
      expect(LIVE_APP_VIEW.render(token, root as unknown as HTMLElement)).toBe(true);
      expect(root.textContent).toContain("Riya & Arjun's Wedding");
      expect(root.textContent).toContain('Simulate event time');

      const lateBtn = root.queryAll(
        (n) => n.tagName === 'BUTTON' && n.textContent.includes('+10 min'),
      )[0];
      lateBtn?.click();
      const undoBtn = root.queryAll((n) => n.tagName === 'BUTTON' && n.textContent === 'Undo')[0];
      undoBtn?.click();

      expect(normalizeIndianMobile('9876543210')).toBe('919876543210');
      expect(normalizeIndianMobile('+91 98765-43210')).toBe('919876543210');
      expect(normalizeIndianMobile('09876543210')).toBe('919876543210');
      expect(normalizeIndianMobile('12345')).toBeNull();

      const crewHash = buildCrewHash(plan, 'dj');
      const crewRoot = new FakeElement('div');
      expect(CREW_APP_VIEW.render('bad', crewRoot as unknown as HTMLElement)).toBe(true);
      expect(crewRoot.textContent).toContain('invalid or incomplete');
      expect(
        CREW_APP_VIEW.render(crewHash.slice('#crew='.length), crewRoot as unknown as HTMLElement),
      ).toBe(true);
      expect(crewRoot.textContent).toContain('CREW · DJ');
      const doneBtn = crewRoot.queryAll(
        (n) => n.tagName === 'BUTTON' && n.textContent === 'Done',
      )[0];
      doneBtn?.click();
      expect(crewRoot.textContent).toContain('Undo');

      const guestHashWithPhone = buildGuestHash(plan, generateRunSheet(plan.input), '919876543210');
      const guestRoot = new FakeElement('div');
      expect(
        GUEST_APP_VIEW.render(
          guestHashWithPhone.slice('#guest='.length),
          guestRoot as unknown as HTMLElement,
        ),
      ).toBe(true);
      expect(guestRoot.textContent).toContain('RSVP on WhatsApp');
    } finally {
      vi.useRealTimers();
      cleanup();
    }
  });
});
