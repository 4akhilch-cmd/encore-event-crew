/**
 * @module ui/constants
 * Named UI constants so no `src/ui/*` module contains magic numbers.
 */
import type { AgentName, EventType, SchedulePhase, Workstream } from '../core/types';

/** Ordered list of supported event types for the form dropdown. */
export const EVENT_TYPES: readonly EventType[] = [
  'wedding',
  'birthday',
  'conference',
  'corporate',
  'party',
  'meetup',
  'other',
];

/** Ordered list of agent workstreams. */
export const WORKSTREAMS: readonly Workstream[] = ['schedule', 'budget', 'checklist'];

/** Human-readable labels for each workstream. */
export const WORKSTREAM_LABELS: Readonly<Record<Workstream, string>> = {
  schedule: 'Schedule',
  budget: 'Budget',
  checklist: 'Checklist',
};

/** Ordered schedule phases for timeline grouping. */
export const PHASE_ORDER: readonly SchedulePhase[] = [
  'planning',
  'booking',
  'final-week',
  'event-day',
];

/** Human-readable labels for each schedule phase. */
export const PHASE_LABELS: Readonly<Record<SchedulePhase, string>> = {
  planning: 'Planning',
  booking: 'Booking',
  'final-week': 'Final week',
  'event-day': 'Event day',
};

/** Display metadata for each of the three AI agents. */
export interface AgentMeta {
  readonly name: string;
  readonly monogram: string;
  readonly role: string;
  readonly cssKey: 'mastermind' | 'workhorse' | 'advocate';
  readonly avatar: string;
}

/** Lookup table of agent display names, monograms, roles, and CSS theme keys. */
export const AGENT_META: Readonly<Record<AgentName, AgentMeta>> = {
  mastermind: {
    name: 'Mastermind',
    monogram: 'M',
    role: 'Breaks down & assigns',
    cssKey: 'mastermind',
    avatar: '/agents/mastermind.svg',
  },
  workhorse: {
    name: 'Workhorse',
    monogram: 'W',
    role: 'Drafts & revises',
    cssKey: 'workhorse',
    avatar: '/agents/workhorse.svg',
  },
  'devils-advocate': {
    name: "Devil's Advocate",
    monogram: 'D',
    role: 'Audits & sends back',
    cssKey: 'advocate',
    avatar: '/agents/advocate.svg',
  },
};

/** Numeric UI thresholds, presets, and storage/hash prefixes. */
export const UI = {
  exampleDaysAhead: 75,
  exampleBudget: 600_000,
  exampleGuests: 150,
  budgetStepRupees: 1_000,
  checklistSoonDays: 7,
  percentMultiplier: 100,
  downloadRevokeDelayMs: 1_000,
  checklistStoragePrefix: 'encore:checklist:',
  shareHashPrefix: '#plan=',
  exampleNotes:
    'Evening outdoor reception with vegetarian catering, live acoustic music, and backup rain canopy.',
} as const;
