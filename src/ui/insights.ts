/**
 * @module ui/insights
 * Pure analytical helpers for the Results view: budget insight metrics
 * (per-guest cost, contingency share, largest category) and checklist due-date
 * urgency classification.
 */
import { EVENT } from '../config';
import { daysBetween, isIsoDate } from '../core/dates';
import type { BudgetLine, FinalPlan } from '../core/types';
import { UI } from './constants';

/** Summary metrics derived deterministically from a finished budget split. */
export interface BudgetInsights {
  readonly total: number;
  readonly perGuest: number;
  readonly contingencyPct: number;
  readonly largestCategory: string;
  readonly largestPct: number;
}

/** Urgency bucket for a checklist item's due date relative to `today`. */
export type ChecklistUrgency = 'overdue' | 'soon' | 'upcoming';

/** Countdown classification and human-readable badge text for a checklist item. */
export interface DueStatus {
  readonly urgency: ChecklistUrgency;
  readonly badgeText: string | null;
}

function findLargestLine(lines: readonly BudgetLine[]): BudgetLine | null {
  let largest: BudgetLine | null = null;
  for (const line of lines) {
    if (!largest || line.amount > largest.amount) largest = line;
  }
  return largest;
}

/**
 * Computes per-guest cost, contingency %, and largest category from a plan.
 * @param plan Finished event plan.
 * @returns Deterministic budget insight figures.
 */
export function computeBudgetInsights(plan: FinalPlan): BudgetInsights {
  const total = plan.budget.reduce((sum, line) => sum + line.amount, 0);
  const safeTotal = total > 0 ? total : 1;
  const safeGuests = plan.input.guests > 0 ? plan.input.guests : 1;
  const perGuest = Math.round(total / safeGuests);
  const contingencyLine = plan.budget.find(
    (line) => line.category.toLowerCase() === EVENT.contingencyCategory.toLowerCase(),
  );
  const contingencyPct = contingencyLine
    ? (contingencyLine.amount / safeTotal) * UI.percentMultiplier
    : 0;
  const largest = findLargestLine(plan.budget);
  const largestPct = largest ? (largest.amount / safeTotal) * UI.percentMultiplier : 0;
  return {
    total,
    perGuest,
    contingencyPct,
    largestCategory: largest ? largest.category : 'None',
    largestPct,
  };
}

/**
 * Classifies a checklist item due date as `'overdue'`, `'soon'` (<= 7 days),
 * or `'upcoming'` and returns a crisp countdown label when urgent.
 * @param dueDate Checklist item due date (`YYYY-MM-DD`).
 * @param today Current local date (`YYYY-MM-DD`).
 * @returns Urgency bucket and optional badge text.
 */
export function classifyChecklistDue(dueDate: string, today: string): DueStatus {
  if (!isIsoDate(dueDate) || !isIsoDate(today)) {
    return { urgency: 'upcoming', badgeText: null };
  }
  const diff = daysBetween(today, dueDate);
  if (diff < 0) {
    return { urgency: 'overdue', badgeText: 'Overdue' };
  }
  if (diff === 0) {
    return { urgency: 'soon', badgeText: 'Due today' };
  }
  if (diff <= UI.checklistSoonDays) {
    const noun = diff === 1 ? 'day' : 'days';
    return { urgency: 'soon', badgeText: `Due in ${String(diff)} ${noun}` };
  }
  return { urgency: 'upcoming', badgeText: null };
}
