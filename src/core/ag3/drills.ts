/**
 * @module core/ag3/drills
 * F6 — Deterministic Plan B crisis playbooks for Encore. Computes affected
 * schedule/budget/checklist items, exact ₹ contingency moves, before/after
 * metrics, 3 action steps, and ready-to-send messages for 7 event-day risks.
 */
import type { BudgetLine, FinalPlan } from '../types';
import { getMostLikelyClimateRisk } from './climate';
import { buildAllDrillSpecs, type DrillSpec, type PlanMetrics } from './drills-specs';

/** Identifiers for the seven Plan B drills. */
export type DrillId =
  | 'heavy-rain'
  | 'power-cut'
  | 'performer-late'
  | 'no-shows'
  | 'extra-guests'
  | 'food-runs-out'
  | 'vendor-cancels';

/** One computed Plan B drill ready for rendering in the UI. */
export interface DrillResult {
  readonly id: DrillId;
  readonly title: string;
  readonly trigger: string;
  readonly mostLikely: boolean;
  readonly affectedSchedule: readonly string[];
  readonly affectedBudget: readonly string[];
  readonly affectedChecklist: readonly string[];
  readonly steps: readonly [string, string, string];
  readonly moneyToMove: number;
  readonly contingencyBefore: number;
  readonly contingencyAfter: number;
  readonly beforeLabel: string;
  readonly afterLabel: string;
  readonly message: string;
}

const DEFAULT_CONTINGENCY_SHARE = 0.1;
const DEFAULT_CATERING_SHARE = 0.3;
const FALLBACK_VENDOR_SHARE = 0.2;

function findBudgetLine(lines: readonly BudgetLine[], pattern: RegExp): BudgetLine | undefined {
  return lines.find((line) => pattern.test(`${line.category} ${line.note}`));
}

function extractMetrics(plan: FinalPlan): PlanMetrics {
  const guests = Math.max(1, plan.input.guests);
  const contingencyLine = findBudgetLine(plan.budget, /conting|emerg|buffer|reserve/i);
  const cateringLine = findBudgetLine(plan.budget, /cater|food|meal|din|buffet|refresh/i);
  const venueLine = findBudgetLine(plan.budget, /venue|hall|lawn|tent|space/i);
  const nonVenue = plan.budget.filter((l) => l !== venueLine && l !== contingencyLine);
  const topVendor = nonVenue.reduce((max, l) => Math.max(max, l.amount), 0);
  const contingency =
    contingencyLine?.amount ?? Math.round(plan.input.budget * DEFAULT_CONTINGENCY_SHARE);
  const catering = cateringLine?.amount ?? Math.round(plan.input.budget * DEFAULT_CATERING_SHARE);
  const trimmedCity = plan.input.city?.trim();
  return {
    guests,
    city: trimmedCity && trimmedCity.length > 0 ? trimmedCity : 'your city',
    eventDate: plan.input.eventDate,
    eventType: plan.input.eventType,
    contingency,
    perPlate: Math.max(1, Math.round(catering / guests)),
    venueAmount: venueLine?.amount ?? Math.round(plan.input.budget * DEFAULT_CATERING_SHARE),
    topVendorAmount:
      topVendor > 0 ? topVendor : Math.round(plan.input.budget * FALLBACK_VENDOR_SHARE),
  };
}

function matchAffected(
  plan: FinalPlan,
  pattern: RegExp,
): {
  readonly affectedSchedule: readonly string[];
  readonly affectedBudget: readonly string[];
  readonly affectedChecklist: readonly string[];
} {
  return {
    affectedSchedule: plan.schedule
      .filter((s) => pattern.test(s.title))
      .map((s) => `${s.date}: ${s.title}`),
    affectedBudget: plan.budget
      .filter((b) => pattern.test(`${b.category} ${b.note}`))
      .map((b) => b.category),
    affectedChecklist: plan.checklist.filter((c) => pattern.test(c.text)).map((c) => c.text),
  };
}

function buildDrill(
  plan: FinalPlan,
  spec: DrillSpec,
  contingency: number,
  mostLikelyId: string,
): DrillResult {
  const affected = matchAffected(plan, spec.pattern);
  return {
    id: spec.id,
    title: spec.title,
    trigger: spec.trigger,
    mostLikely: spec.id === mostLikelyId,
    ...affected,
    steps: spec.steps,
    moneyToMove: spec.moneyToMove,
    contingencyBefore: contingency,
    contingencyAfter: contingency - spec.moneyToMove,
    beforeLabel: spec.beforeLabel,
    afterLabel: spec.afterLabel,
    message: spec.message,
  };
}

/**
 * Computes all seven Plan B crisis drills tailored to the given plan's exact
 * budget lines, guest count, schedule, checklist, and climate risk.
 *
 * @param plan - Finished event plan.
 * @returns Array of 7 deterministic {@link DrillResult} cards.
 */
export function buildPlanBDrills(plan: FinalPlan): readonly DrillResult[] {
  const m = extractMetrics(plan);
  const likely = getMostLikelyClimateRisk(plan.input.eventDate);
  return buildAllDrillSpecs(m, plan.input.venue).map((spec) =>
    buildDrill(plan, spec, m.contingency, likely),
  );
}
