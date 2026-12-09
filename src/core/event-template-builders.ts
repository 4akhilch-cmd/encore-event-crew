/**
 * @module core/event-template-builders
 * Shared types and step-builder helpers for deterministic event-type milestone
 * and checklist templates.
 */
import { BASELINE_TIMING } from '../config';
import type { SchedulePhase } from './types';

/** Fixed 9-milestone tuple for standard lead-time schedules (`>= 14` days). */
export type NineTitles = readonly [
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  string,
];

/** Fixed 6-milestone tuple for short-notice compressed schedules (`< 14` days). */
export type SixTitles = readonly [string, string, string, string, string, string];

/** One milestone placement rule for standard-lead events. */
export interface FullStep {
  readonly phase: SchedulePhase;
  readonly title: string;
  readonly offset: (leadDays: number) => number;
}

/** One proportional milestone placement rule for short-notice events. */
export interface ShortStep {
  readonly fraction: number;
  readonly phase: SchedulePhase;
  readonly title: string;
}

/** Event-type template containing full milestones, compressed milestones and checklist tasks. */
export interface EventTemplate {
  readonly fullSteps: readonly FullStep[];
  readonly shortSteps: readonly ShortStep[];
  readonly checklist: readonly string[];
}

/**
 * Binds 9 event-specific milestone titles to lead-time offsets and schedule phases.
 *
 * @param titles - Nine ordered milestone titles for standard lead windows.
 * @returns Ordered `FullStep` descriptors across all four schedule phases.
 */
export function makeFullSteps(titles: NineTitles): readonly FullStep[] {
  const f = BASELINE_TIMING.fullPreWindowFractions;
  const pre =
    (fraction: number) =>
    (lead: number): number =>
      Math.round((lead - BASELINE_TIMING.finalWeekDays) * fraction);
  return [
    { phase: 'planning', title: titles[0], offset: pre(f[0]) },
    { phase: 'planning', title: titles[1], offset: pre(f[1]) },
    { phase: 'booking', title: titles[2], offset: pre(f[2]) },
    { phase: 'booking', title: titles[3], offset: pre(f[3]) },
    { phase: 'booking', title: titles[4], offset: pre(f[4]) },
    { phase: 'booking', title: titles[5], offset: pre(f[5]) },
    {
      phase: 'final-week',
      title: titles[6],
      offset: (lead) => lead - BASELINE_TIMING.finalWeekDays,
    },
    {
      phase: 'final-week',
      title: titles[7],
      offset: (lead) => lead - BASELINE_TIMING.finalCheckDays,
    },
    { phase: 'event-day', title: titles[8], offset: (lead) => lead },
  ];
}

/**
 * Binds 6 compressed milestone titles for short-notice events (`< 14` days away).
 *
 * @param titles - Six ordered rapid-execution milestone titles.
 * @returns Ordered `ShortStep` descriptors spanning `0` to `1` of lead time.
 */
export function makeShortSteps(titles: SixTitles): readonly ShortStep[] {
  const f = BASELINE_TIMING.shortLeadFractions;
  return [
    { fraction: f[0], phase: 'planning', title: titles[0] },
    { fraction: f[1], phase: 'booking', title: titles[1] },
    { fraction: f[2], phase: 'booking', title: titles[2] },
    { fraction: f[3], phase: 'booking', title: titles[3] },
    { fraction: f[4], phase: 'final-week', title: titles[4] },
    { fraction: f[5], phase: 'event-day', title: titles[5] },
  ];
}
