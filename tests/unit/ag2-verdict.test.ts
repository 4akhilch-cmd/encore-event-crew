import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { FinalPlan } from '../../src/core/types';
import { buildCrewVerdictStrip, computeCrewVerdict } from '../../src/ui/ag2/verdict';
import { type FakeElement, installDomMock } from './ag2-dom-mock';

const BASE_PLAN: FinalPlan = {
  input: {
    eventType: 'wedding',
    eventDate: '2027-02-22',
    budget: 600_000,
    guests: 150,
    today: '2026-12-09',
  },
  mastermind: { summary: 'Three workstreams.', tasks: [] },
  schedule: [],
  budget: [],
  checklist: [],
  rounds: { schedule: 0, budget: 0, checklist: 0 },
  repaired: [],
  events: [],
  source: 'ai',
};

describe('ui/ag2/verdict', () => {
  let restoreDom: () => void;

  beforeEach(() => {
    restoreDom = installDomMock();
  });

  afterEach(() => {
    restoreDom();
  });

  it('returns "Approved first time" when there were zero send-backs', () => {
    const v = computeCrewVerdict(BASE_PLAN);
    expect(v.sendBacks).toBe(0);
    expect(v.trimmedRupees).toBe(0);
    expect(v.summaryText).toContain('Approved first time');
  });

  it('counts send-backs, fixes, and trimmed rupees from diff pairs and overrun issues', () => {
    const planWithDiffs: FinalPlan = {
      ...BASE_PLAN,
      events: [
        {
          agent: 'devils-advocate',
          kind: 'reject',
          workstream: 'budget',
          round: 1,
          message: 'Over',
        },
        {
          agent: 'devils-advocate',
          kind: 'reject',
          workstream: 'schedule',
          round: 1,
          message: 'Late',
        },
        {
          agent: 'workhorse',
          kind: 'revise',
          workstream: 'budget',
          round: 2,
          message:
            'Total ₹6,60,000 → ₹6,00,000: Catering ₹2,40,000 → ₹2,25,000; Decor ₹1,80,000 → ₹1,35,000.',
        },
        {
          agent: 'workhorse',
          kind: 'revise',
          workstream: 'schedule',
          round: 2,
          message: 'Shifted',
        },
      ],
    };
    const v = computeCrewVerdict(planWithDiffs);
    expect(v.sendBacks).toBe(2);
    expect(v.fixes).toBe(2);
    expect(v.trimmedRupees).toBe(60_000);
    expect(v.summaryText).toBe('2 send-backs · 2 fixes · ₹60,000 trimmed · every rule passes');

    const strip = buildCrewVerdictStrip(planWithDiffs) as unknown as FakeElement;
    expect(strip.findAll((el) => el.classList.contains('utsav-avatar'))).toHaveLength(3);
    expect(
      strip.findAll((el) => el.classList.contains('verdict-stamp'))[0]?.children[1]?.textContent,
    ).toBe('Approved');
  });
});
