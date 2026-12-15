import { describe, expect, it } from 'vitest';
import {
  deriveCateringRate,
  exportSeatingCsv,
  parseBulkGuestLines,
  summarizeGuests,
  summarizeWeddingFunctions,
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

  it('parses plain names, WhatsApp lines, and CSV rows; computes wedding functions and seating CSV', () => {
    let n = 0;
    const raw = [
      'Name,Phone,Side,RSVP,Diet,+1s',
      'Aarav Sharma,9876543210,bride,yes,jain,2',
      'Meera Nair - 9811122233',
      'Rohan Verma',
    ].join('\n');
    const rows = parseBulkGuestLines(raw, () => `id-${String(++n)}`);
    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatchObject({
      name: 'Aarav Sharma',
      phone: '9876543210',
      side: 'bride',
      rsvp: 'yes',
      diet: 'jain',
      plusOnes: 2,
    });
    expect(rows[1]).toMatchObject({ name: 'Meera Nair', phone: '9811122233' });
    expect(rows[2]).toMatchObject({ name: 'Rohan Verma', phone: '' });

    const fnCounts = summarizeWeddingFunctions([
      { ...rows[0]!, functions: ['haldi', 'wedding'] },
      { ...rows[1]!, rsvp: 'maybe', functions: ['wedding', 'reception'] },
    ]);
    expect(fnCounts.find((f) => f.fn === 'haldi')?.expectedHeads).toBe(3);
    expect(fnCounts.find((f) => f.fn === 'wedding')?.expectedHeads).toBe(4);
    expect(fnCounts.find((f) => f.fn === 'sangeet')?.plateCount).toBe(0);

    const csv = exportSeatingCsv(
      [
        { ...rows[0]!, name: '=SUM(A1)', functions: ['haldi'] },
        { ...rows[2]!, name: 'Rohan, "Jr"', functions: undefined },
      ],
      true,
    );
    expect(csv).toContain('Functions');
    expect(csv).toContain("'=SUM(A1)");
    expect(csv).toContain('"Rohan, ""Jr"""');
    expect(exportSeatingCsv(rows, false)).not.toContain('Functions');

    const fallbackCsv = parseBulkGuestLines(
      ',9876\nSolo,,invalid,bad,other,nan',
      () => `f-${String(++n)}`,
    );
    expect(fallbackCsv).toHaveLength(1);
    expect(fallbackCsv[0]).toMatchObject({ side: 'host', rsvp: 'maybe', diet: 'veg', plusOnes: 0 });

    const defaultFnCounts = summarizeWeddingFunctions([
      { id: 'd1', name: 'A', phone: '', side: 'host', rsvp: 'no', diet: 'veg', plusOnes: 0 },
    ]);
    expect(defaultFnCounts.find((f) => f.fn === 'wedding')?.expectedHeads).toBe(0);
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
