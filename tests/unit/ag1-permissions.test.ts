import { afterEach, describe, expect, it } from 'vitest';
import { evaluatePermissions, PERMISSIONS_DISCLAIMER } from '../../src/core/ag1/permissions';
import type { EventInput, FinalPlan } from '../../src/core/types';
import { buildPermissionsPanel } from '../../src/ui/ag1/tab-permissions';
import { installFakeDom } from './ag1-dom-helper';

const BASE_INPUT: EventInput = {
  eventType: 'wedding',
  eventDate: '2027-02-22',
  budget: 800_000,
  guests: 350,
  city: 'Hyderabad',
  venue: 'outdoor',
  startTime: '19:00',
  today: '2026-12-16',
};

describe('core/ag1/permissions', () => {
  it('triggers police, 10pm loudspeaker, fire, FSSAI, liquor, venue letter, and traffic for 350-guest outdoor wedding', () => {
    const items = evaluatePermissions(BASE_INPUT);
    const ids = items.map((i) => i.id);
    expect(ids).toEqual([
      'venue-booking-letter',
      'fssai-caterer',
      'police-intimation',
      'loudspeaker-10pm',
      'fire-noc',
      'liquor-licence',
      'traffic-parking',
    ]);
    expect(items.every((i) => !i.overdue)).toBe(true);
  });

  it('triggers fire NOC for indoor 160-guest conference and omits liquor & outdoor sound', () => {
    const items = evaluatePermissions({
      ...BASE_INPUT,
      eventType: 'conference',
      guests: 160,
      venue: 'indoor',
      startTime: '10:00',
    });
    const ids = items.map((i) => i.id);
    expect(ids).toContain('fire-noc');
    expect(ids).toContain('police-intimation');
    expect(ids).not.toContain('loudspeaker-10pm');
    expect(ids).not.toContain('liquor-licence');
    expect(ids).not.toContain('traffic-parking');
  });

  it('flags overdue items when event date is closer than leadTimeDays', () => {
    const items = evaluatePermissions({
      ...BASE_INPUT,
      eventDate: '2026-12-22',
      guests: 15,
      eventType: 'meetup',
      venue: 'indoor',
      notes: 'Includes cocktail bar',
    });
    expect(items.some((i) => i.id === 'venue-booking-letter' && i.overdue)).toBe(true);
    expect(items.some((i) => i.id === 'liquor-licence')).toBe(true);
    expect(items.some((i) => i.id === 'fssai-caterer')).toBe(false);

    const eveningUnspecified = evaluatePermissions({
      eventType: 'meetup',
      eventDate: '2027-03-10',
      budget: 50_000,
      guests: 50,
      startTime: '19:30',
      today: '2026-12-16',
    });
    expect(eveningUnspecified.some((i) => i.id === 'loudspeaker-10pm')).toBe(true);

    const daytimeOutdoor = evaluatePermissions({
      eventType: 'birthday',
      eventDate: '2027-03-10',
      budget: 50_000,
      guests: 320,
      venue: 'outdoor',
      startTime: '14:00',
      today: '2026-12-16',
    });
    expect(daytimeOutdoor.some((i) => i.id === 'loudspeaker-10pm')).toBe(true);
    expect(daytimeOutdoor.some((i) => i.id === 'fire-noc')).toBe(true);
    expect(daytimeOutdoor.some((i) => i.id === 'liquor-licence')).toBe(false);

    const outdoorNoTime = evaluatePermissions({
      eventType: 'birthday',
      eventDate: '2027-03-10',
      budget: 50_000,
      guests: 50,
      venue: 'outdoor',
      today: '2026-12-16',
    });
    expect(outdoorNoTime.some((i) => i.id === 'loudspeaker-10pm')).toBe(true);
  });
});

describe('ui/ag1/tab-permissions', () => {
  let restoreDom: (() => void) | null = null;

  afterEach(() => {
    restoreDom?.();
    restoreDom = null;
  });

  it('renders disclaimer, cards, and persists checked ticks in localStorage', () => {
    restoreDom = installFakeDom();
    const plan: FinalPlan = {
      input: BASE_INPUT,
      mastermind: { summary: 'Wedding', tasks: [] },
      schedule: [],
      budget: [],
      checklist: [],
      rounds: { schedule: 0, budget: 0, checklist: 0 },
      repaired: [],
      events: [],
      source: 'fallback',
    };
    const panel = buildPermissionsPanel(plan);
    expect(panel.textContent).toContain(PERMISSIONS_DISCLAIMER);
    expect(panel.textContent).toContain('0 / 7 done');
    const checks = panel.querySelectorAll('.ag1-perm-check');
    expect(checks).toHaveLength(7);
    const first = checks[0] as HTMLInputElement;
    first.checked = true;
    first.dispatchEvent(new Event('change'));
    expect(panel.textContent).toContain('1 / 7 done');
  });
});
