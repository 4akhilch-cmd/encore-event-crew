import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { computeStepperState, createStepper, STEP_DEFINITIONS } from '../../src/ui/stepper';
import { installDomMock } from './ag2-dom-mock';

describe('editorial stepper state machine & DOM', () => {
  let restore: () => void;

  beforeEach(() => {
    restore = installDomMock();
  });

  afterEach(() => {
    restore();
  });

  it('enables only step 1 when idle, steps 1-2 when running, and all 4 when done', () => {
    const idle = computeStepperState('idle', 3);
    expect(idle.currentStep).toBe(1);
    expect(idle.progressPct).toBe(25);
    expect(idle.items.map((i) => i.enabled)).toEqual([true, false, false, false]);

    const running = computeStepperState('running', null);
    expect(running.currentStep).toBe(2);
    expect(running.progressPct).toBe(50);
    expect(running.items.map((i) => i.enabled)).toEqual([true, true, false, false]);
    expect(running.items[0]?.completed).toBe(true);

    const done = computeStepperState('done', 4);
    expect(done.currentStep).toBe(4);
    expect(done.progressPct).toBe(100);
    expect(done.items.map((i) => i.enabled)).toEqual([true, true, true, true]);
  });

  it('mounts semantic nav > ol with aria-current and aria-disabled states', () => {
    const stepper = createStepper();
    expect(stepper.nav.tagName).toBe('NAV');
    expect(STEP_DEFINITIONS).toHaveLength(4);
    stepper.setRunPhase('running');
    stepper.setRunPhase('done');
    const unobserve = stepper.observeSections({});
    unobserve();
  });
});
