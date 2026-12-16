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
  readonly subtitle: string;
  readonly monogram: string;
  readonly role: string;
  readonly cssKey: 'mastermind' | 'workhorse' | 'advocate';
  readonly avatar: string;
}

/** Lookup table of agent display names, subtitles, monograms, roles, and CSS theme keys. */
export const AGENT_META: Readonly<Record<AgentName, AgentMeta>> = {
  mastermind: {
    name: 'Sutradhar',
    subtitle: 'the planner',
    monogram: 'S',
    role: 'the planner',
    cssKey: 'mastermind',
    avatar: '/agents/mastermind.svg',
  },
  workhorse: {
    name: 'Karigar',
    subtitle: 'the builder',
    monogram: 'K',
    role: 'the builder',
    cssKey: 'workhorse',
    avatar: '/agents/workhorse.svg',
  },
  'devils-advocate': {
    name: 'Mausi',
    subtitle: 'the critic who finds every flaw',
    monogram: 'M',
    role: 'the critic who finds every flaw',
    cssKey: 'advocate',
    avatar: '/agents/advocate.svg',
  },
};

/**
 * Formats an agent's user-facing label. First mention on a screen passes
 * `includeSubtitle = true` ("Sutradhar · the planner"); later mentions use
 * just the name ("Sutradhar").
 *
 * @param agent - Internal agent identifier.
 * @param includeSubtitle - Whether to append the role subtitle.
 * @returns Formatted display label.
 */
export function formatAgentLabel(agent: AgentName, includeSubtitle = false): string {
  const meta = AGENT_META[agent];
  return includeSubtitle ? `${meta.name} · ${meta.subtitle}` : meta.name;
}

/**
 * Display-layer mapper that rewrites internal crew names (`Mastermind`,
 * `Workhorse`, `Devil's Advocate`) in verbatim core/API strings to their
 * user-facing names (`Sutradhar`, `Karigar`, `Mausi`) without mutating core logic.
 *
 * @param text - Raw message string from core or API.
 * @returns User-facing string with updated crew names.
 */
export function mapCrewDisplayText(text: string): string {
  return text
    .replace(/\bDevil['’]s Advocate\b/gi, AGENT_META['devils-advocate'].name)
    .replace(/\bMastermind\b/g, AGENT_META.mastermind.name)
    .replace(/\bWorkhorse\b/g, AGENT_META.workhorse.name);
}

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
