import { describe, expect, it } from 'vitest';
import { stageForEvent, TRAIL_STAGES } from '../../src/ui/ag2/paper-trail';

describe('ui/ag2/paper-trail', () => {
  it('maps each agent event kind to the right paper-trail stage', () => {
    expect(TRAIL_STAGES).toEqual(['Brief', 'Plan', 'Drafts', 'Review', 'Final']);
    expect(stageForEvent({ agent: 'mastermind', kind: 'start', message: 'Starting' })).toBe(0);
    expect(stageForEvent({ agent: 'mastermind', kind: 'plan', message: 'Assigned' })).toBe(1);
    expect(stageForEvent({ agent: 'workhorse', kind: 'draft', message: 'Drafting' })).toBe(2);
    expect(stageForEvent({ agent: 'workhorse', kind: 'revise', message: 'Revising' })).toBe(2);
    expect(stageForEvent({ agent: 'devils-advocate', kind: 'reject', message: 'Sent back' })).toBe(
      3,
    );
    expect(stageForEvent({ agent: 'devils-advocate', kind: 'approve', message: 'OK' })).toBe(3);
    expect(stageForEvent({ agent: 'devils-advocate', kind: 'repair', message: 'Repaired' })).toBe(
      3,
    );
    expect(stageForEvent({ agent: 'mastermind', kind: 'done', message: 'Complete' })).toBe(4);
  });
});
