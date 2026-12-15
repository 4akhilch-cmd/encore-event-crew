import { describe, expect, it } from 'vitest';
import {
  deriveCateringRate,
  parseBulkGuestLines,
  summarizeGuests,
  type GuestRecord,
} from '../../src/core/ag3/guests';
import { buildGuestsPanel } from '../../src/ui/ag3/tab-guests';
import { type FakeElement, installFakeDom, makeFixturePlan } from './ag3-test-helpers';

describe('core/ag3/guests', () => {
  it('computes confirmed, expected, 5% plate buffer, diet split, and catering delta', () => {
    const plan = makeFixturePlan();
    const list: GuestRecord[] = [
      { id: '1', name: 'Aarav', phone: '', side: 'bride', rsvp: 'yes', diet: 'veg', plusOnes: 2 },
      {
        id: '2',
        name: 'Meera',
        phone: '',
        side: 'groom',
        rsvp: 'maybe',
        diet: 'jain',
        plusOnes: 1,
      },
      {
        id: '3',
        name: 'Rohan',
        phone: '',
        side: 'host',
        rsvp: 'yes',
        diet: 'non-veg',
        plusOnes: 0,
      },
      { id: '4', name: 'Diya', phone: '', side: 'other', rsvp: 'no', diet: 'vegan', plusOnes: 1 },
      {
        id: '5',
        name: 'Kabir',
        phone: '',
        side: 'host',
        rsvp: 'maybe',
        diet: 'vegan',
        plusOnes: 0,
      },
    ];
    const s = summarizeGuests(list, plan);
    expect(s.confirmedHeads).toBe(4);
    expect(s.maybeHeads).toBe(3);
    expect(s.declinedHeads).toBe(2);
    // 4 + 0.5 * 3 = 5.5 -> 6
    expect(s.expectedHeads).toBe(6);
    expect(s.plateCount).toBe(7); // ceil(6 * 1.05) = 7
    expect(s.perPlateCost).toBe(900);
    expect(s.cateringEstimate).toBe(5400);
    expect(s.cateringDiff).toBe(5400 - 180000);
    expect(s.dietCounts).toEqual({ veg: 3, jain: 2, nonVeg: 1, vegan: 1 });

    const empty = summarizeGuests([], plan);
    expect(empty.plateCount).toBe(0);

    const fallbackPlan = { ...plan, budget: [{ category: 'Misc', amount: 100000, note: 'All' }] };
    expect(deriveCateringRate(fallbackPlan).cateringPlanAmount).toBe(150000);
  });

  it('parses bulk paste lines ignoring blanks', () => {
    let n = 0;
    const rows = parseBulkGuestLines('  Aarav \n\nMeera\r\n  Rohan ', () => `id-${String(++n)}`);
    expect(rows.map((r) => r.name)).toEqual(['Aarav', 'Meera', 'Rohan']);
    expect(rows[0]?.rsvp).toBe('maybe');
  });
});

describe('ui/ag3/tab-guests', () => {
  it('supports adding guests, bulk paste, delete with undo, and WhatsApp invite link', () => {
    const cleanup = installFakeDom();
    try {
      const panel = buildGuestsPanel(makeFixturePlan()) as unknown as FakeElement;
      expect(panel.textContent).toContain('Invite all on WhatsApp');
      expect(panel.textContent).toContain('No guests added yet');

      const bulkArea = panel.queryAll((n) => n.id === 'ag3-g-bulk')[0];
      const bulkBtn = panel.queryAll(
        (n) => n.tagName === 'BUTTON' && n.textContent === 'Add all names',
      )[0];
      if (bulkArea && bulkBtn) {
        bulkArea.value = 'Aarav Sharma\nMeera Nair';
        bulkBtn.click();
      }
      expect(panel.textContent).toContain('Aarav Sharma');
      expect(panel.textContent).toContain('Meera Nair');

      const delBtn = panel.queryAll((n) => n.tagName === 'BUTTON' && n.textContent === 'Delete')[0];
      delBtn?.click();
      expect(panel.textContent).toContain('Undo delete');
      const undoBtn = panel.queryAll(
        (n) => n.tagName === 'BUTTON' && n.textContent.startsWith('Undo delete'),
      )[0];
      undoBtn?.click();
      expect(panel.textContent).toContain('Aarav Sharma');
    } finally {
      cleanup();
    }
  });
});
