/**
 * @module core/ag1/naive-plan
 * Deterministic offline sample for `/api/solo` and shared rule-based
 * scorecard comparing a single-shot AI plan against the Encore Trio plan.
 */
import { BUDGET_RULES, checkArtifact, CHECKLIST_RULES, SCHEDULE_RULES } from '../checks';
import { addDays, isIsoDate } from '../dates';
import { normaliseKey } from '../text-utils';
import type { BudgetLine, ChecklistItem, EventInput, Issue, ScheduleItem } from '../types';

/** Bundle of the three deliverables produced by either Solo AI or Encore Trio. */
export interface PlanArtifacts {
  readonly schedule: readonly ScheduleItem[];
  readonly budget: readonly BudgetLine[];
  readonly checklist: readonly ChecklistItem[];
}

/** Rule-engine scorecard computed with the exact same core checks for both sides. */
export interface PlanScorecard {
  readonly totalRules: number;
  readonly rulesPassed: number;
  readonly rulesFailed: number;
  readonly errorCount: number;
  readonly warningCount: number;
  readonly budgetTotal: number;
  readonly budgetDiff: number;
  readonly badDateCount: number;
  readonly missingEssentials: readonly string[];
  readonly missingDueDates: number;
  readonly issues: readonly Issue[];
}

/** Head-to-head knockout comparison result. */
export interface SoloComparison {
  readonly solo: PlanScorecard;
  readonly trio: PlanScorecard;
  readonly winner: 'trio' | 'solo' | 'tie';
  readonly headline: string;
}

const ESSENTIAL_CATEGORIES = ['Venue', 'Catering', 'Contingency'] as const;
const NAIVE_VENUE_SHARE = 0.42;
const NAIVE_CATERING_SHARE = 0.22;
const NAIVE_DECOR_SHARE = 0.28;
const NAIVE_MUSIC_SHARE = 0.16;
const NAIVE_PAST_OFFSET = -5;
const NAIVE_AFTER_OFFSET = 3;
const NAIVE_MID_OFFSET = 10;

function buildNaiveBudget(total: number): readonly BudgetLine[] {
  return [
    {
      category: 'Venue',
      amount: Math.round(total * NAIVE_VENUE_SHARE),
      note: 'Estimated venue hire',
    },
    {
      category: 'Catering',
      amount: Math.round(total * NAIVE_CATERING_SHARE),
      note: 'Rough food estimate',
    },
    {
      category: 'Decor',
      amount: Math.round(total * NAIVE_DECOR_SHARE),
      note: 'Flowers and lights',
    },
    {
      category: 'Entertainment',
      amount: Math.round(total * NAIVE_MUSIC_SHARE),
      note: 'DJ & sound',
    },
  ];
}

/**
 * Generates a deliberately naive offline plan (misses Contingency, overshoots
 * budget by 8%, includes past and post-event dates, and omits a due date)
 * so the Solo vs Trio demo works deterministically without a Gemini key.
 * @param input Event planning parameters.
 * @returns Naive single-shot artifacts.
 */
export function buildNaiveSoloPlan(input: EventInput): PlanArtifacts {
  return {
    schedule: [
      {
        id: 'solo-s1',
        date: addDays(input.today, NAIVE_PAST_OFFSET),
        title: 'Shortlist venues',
        phase: 'planning',
      },
      {
        id: 'solo-s2',
        date: addDays(input.today, NAIVE_MID_OFFSET),
        title: 'Book florist and DJ',
        phase: 'booking',
      },
      {
        id: 'solo-s3',
        date: addDays(input.eventDate, NAIVE_AFTER_OFFSET),
        title: 'Final catering tasting',
        phase: 'final-week',
      },
    ],
    budget: buildNaiveBudget(input.budget),
    checklist: [
      { id: 'solo-c1', text: 'Send invitations', dueDate: addDays(input.today, NAIVE_PAST_OFFSET) },
      { id: 'solo-c2', text: 'Confirm stage lighting', dueDate: '' },
      {
        id: 'solo-c3',
        text: 'Order cake and snacks',
        dueDate: addDays(input.eventDate, NAIVE_AFTER_OFFSET),
      },
      { id: 'solo-c4', text: 'Arrange seating chart', dueDate: '' },
    ],
  };
}

function isOutOfWindow(date: string, today: string, eventDate: string): boolean {
  if (!isIsoDate(date)) return true;
  return date < today || date > eventDate;
}

/**
 * Scores any plan artifact bundle using Encore's exact deterministic rule tables.
 * @param input Event planning parameters.
 * @param artifacts Schedule, budget, and checklist bundle.
 * @returns Objective scorecard metrics.
 */
export function scorePlanArtifacts(input: EventInput, artifacts: PlanArtifacts): PlanScorecard {
  const issues: readonly Issue[] = [
    ...checkArtifact(input, { workstream: 'schedule', items: artifacts.schedule }),
    ...checkArtifact(input, { workstream: 'budget', lines: artifacts.budget }),
    ...checkArtifact(input, { workstream: 'checklist', items: artifacts.checklist }),
  ];
  const totalRules = BUDGET_RULES.length + SCHEDULE_RULES.length + CHECKLIST_RULES.length;
  const failedCodes = new Set(issues.map((i) => i.code));
  const rulesFailed = failedCodes.size;
  const rulesPassed = Math.max(0, totalRules - rulesFailed);
  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const warningCount = issues.filter((i) => i.severity === 'warning').length;
  const budgetTotal = artifacts.budget.reduce((acc, l) => acc + l.amount, 0);
  const badDateCount =
    artifacts.schedule.filter((s) => isOutOfWindow(s.date, input.today, input.eventDate)).length +
    artifacts.checklist.filter(
      (c) => c.dueDate.trim() !== '' && isOutOfWindow(c.dueDate, input.today, input.eventDate),
    ).length;
  const presentCats = new Set(artifacts.budget.map((l) => normaliseKey(l.category)));
  const missingEssentials = ESSENTIAL_CATEGORIES.filter(
    (cat) => !presentCats.has(normaliseKey(cat)),
  );
  const missingDueDates = artifacts.checklist.filter((c) => !isIsoDate(c.dueDate.trim())).length;

  return {
    totalRules,
    rulesPassed,
    rulesFailed,
    errorCount,
    warningCount,
    budgetTotal,
    budgetDiff: budgetTotal - input.budget,
    badDateCount,
    missingEssentials,
    missingDueDates,
    issues,
  };
}

/**
 * Compares Solo AI against Encore Trio using identical rule checks.
 * @param input Event planning parameters.
 * @param solo Solo AI artifacts.
 * @param trio Encore Trio artifacts.
 * @returns Side-by-side scorecards and knockout winner.
 */
export function compareSoloVsTrio(
  input: EventInput,
  solo: PlanArtifacts,
  trio: PlanArtifacts,
): SoloComparison {
  const soloCard = scorePlanArtifacts(input, solo);
  const trioCard = scorePlanArtifacts(input, trio);
  let winner: 'trio' | 'solo' | 'tie' = 'tie';
  if (
    trioCard.errorCount < soloCard.errorCount ||
    (trioCard.errorCount === soloCard.errorCount && trioCard.rulesPassed > soloCard.rulesPassed)
  ) {
    winner = 'trio';
  } else if (
    soloCard.errorCount < trioCard.errorCount ||
    (soloCard.errorCount === trioCard.errorCount && soloCard.rulesPassed > trioCard.rulesPassed)
  ) {
    winner = 'solo';
  }
  const headline =
    winner === 'trio'
      ? `ENCORE TRIO WINS — ${String(trioCard.rulesPassed)}/${String(trioCard.totalRules)} rules passed vs Solo's ${String(soloCard.rulesPassed)}/${String(soloCard.totalRules)} (${String(soloCard.errorCount)} errors caught)`
      : winner === 'solo'
        ? 'SOLO AI EDGED AHEAD on rule count'
        : 'DRAW — both plans scored identically on deterministic rules';
  return { solo: soloCard, trio: trioCard, winner, headline };
}
