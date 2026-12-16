/**
 * @module ui/ag2/cockpit-data
 * Pure deterministic computations for the Results "Plan cockpit" KPI dashboard
 * and budget conic-gradient donut chart. Imports read-only pure helpers from
 * AG1 and AG3 without modifying them.
 */
import { evaluateDateCheck } from '../../core/ag1/date-check';
import { evaluatePlanHealth } from '../../core/ag1/health';
import { runBudgetMonteCarlo } from '../../core/ag1/monte-carlo';
import { evaluatePermissions } from '../../core/ag1/permissions';
import { estimateSeasonalWeather } from '../../core/ag1/season-estimate';
import type { ClimateSummary } from '../../core/ag3/climate';
import { type GuestRecord, summarizeGuests } from '../../core/ag3/guests';
import { summarizeQuotes } from '../../core/ag3/vendors';
import { daysBetween, formatDateLong, isIsoDate } from '../../core/dates';
import type { BudgetLine, FinalPlan } from '../../core/types';
import { formatRupees, hashEventInput } from '../format';

const PERCENT_SCALE = 100;
const NEXT_TASKS_COUNT = 3;
const DONUT_COLORS: readonly string[] = [
  'var(--rani)',
  'var(--marigold)',
  'var(--peacock)',
  'var(--mehendi)',
  'var(--sindoor)',
  'var(--gold)',
];

/** One KPI tile model rendered in the Plan cockpit grid. */
export interface CockpitKpi {
  readonly id: string;
  readonly label: string;
  readonly valueText: string;
  readonly numericStart?: number;
  readonly numericTarget?: number;
  readonly numericSuffix?: string;
  readonly subtext: string;
  readonly targetTab: string;
  readonly barPct?: number;
  readonly badge?: string;
  readonly actionLabel?: string;
  readonly extraItems?: readonly string[];
}

/** One slice of the budget conic-gradient donut and accessible table fallback. */
export interface DonutSlice {
  readonly category: string;
  readonly amount: number;
  readonly pct: number;
  readonly color: string;
}

/** Complete computed model for the Plan cockpit dashboard. */
export interface CockpitModel {
  readonly tiles: readonly CockpitKpi[];
  readonly donutSlices: readonly DonutSlice[];
  readonly donutGradient: string;
  readonly totalBudget: number;
}

/** Optional external state injected in tests or read from browser storage. */
export interface CockpitEnv {
  readonly storage?: Pick<Storage, 'getItem'> | null;
  readonly climateSummary?: ClimateSummary | null;
}

function readRawJson(storage: Pick<Storage, 'getItem'> | null | undefined, key: string): unknown {
  try {
    const raw = storage?.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function readSavedGuests(
  storage: Pick<Storage, 'getItem'> | null | undefined,
  planHash: string,
): readonly GuestRecord[] | null {
  const parsed = readRawJson(storage, `encore:ag3:guests:${planHash}`);
  return Array.isArray(parsed) && parsed.length > 0 ? (parsed as readonly GuestRecord[]) : null;
}

function readSavedQuotes(
  storage: Pick<Storage, 'getItem'> | null | undefined,
  planHash: string,
): Readonly<Record<string, number>> {
  const parsed = readRawJson(storage, `encore:ag3:quotes:${planHash}`);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
  return parsed as Readonly<Record<string, number>>;
}

/** Builds donut slices and a CSS `conic-gradient(...)` value from budget lines. */
export function buildBudgetDonut(lines: readonly BudgetLine[]): {
  readonly slices: readonly DonutSlice[];
  readonly gradient: string;
  readonly total: number;
} {
  const total = lines.reduce((sum, l) => sum + Math.max(0, l.amount), 0);
  if (total <= 0 || lines.length === 0) {
    return { slices: [], gradient: 'conic-gradient(var(--surface-raised) 0% 100%)', total: 0 };
  }
  let acc = 0;
  const stops: string[] = [];
  const slices: DonutSlice[] = lines.map((line, i) => {
    const pct = (Math.max(0, line.amount) / total) * PERCENT_SCALE;
    const start = acc;
    acc += pct;
    const color = DONUT_COLORS[i % DONUT_COLORS.length] ?? 'var(--ink)';
    stops.push(`${color} ${start.toFixed(1)}% ${Math.min(PERCENT_SCALE, acc).toFixed(1)}%`);
    return { category: line.category, amount: line.amount, pct, color };
  });
  return { slices, gradient: `conic-gradient(${stops.join(', ')})`, total };
}

function buildHealthAndBudgetTiles(plan: FinalPlan): readonly CockpitKpi[] {
  const health = evaluatePlanHealth(plan);
  const mc = runBudgetMonteCarlo(plan.budget, plan.input.budget);
  const probPct = Math.round(mc.probWithinBudget * PERCENT_SCALE);
  return [
    {
      id: 'health',
      label: 'Plan health',
      valueText: `${String(health.finalScore)}/100`,
      numericStart: health.firstDraftScore,
      numericTarget: health.finalScore,
      numericSuffix: '/100',
      subtext: `Up from ${String(health.firstDraftScore)} on draft 1`,
      targetTab: 'judge',
      barPct: health.finalScore,
      badge: plan.repaired.length === 0 ? 'VERIFIED' : 'REPAIRED',
    },
    {
      id: 'budget-odds',
      label: 'Budget odds',
      valueText: `${String(probPct)}%`,
      numericTarget: probPct,
      numericSuffix: '%',
      subtext: `P90 bad-day: ${formatRupees(mc.p90)}`,
      targetTab: 'budget-risk',
      barPct: probPct,
    },
  ];
}

function buildWeatherTile(plan: FinalPlan, climate: ClimateSummary | null | undefined): CockpitKpi {
  if (!climate) {
    const est = estimateSeasonalWeather(plan.input.city, plan.input.eventDate);
    return {
      id: 'rain-odds',
      label: 'Rain odds',
      valueText: `~${String(est.percent)}%`,
      numericTarget: est.percent,
      numericSuffix: '%',
      subtext: `${est.cityLabel} · Seasonal estimate`,
      targetTab: 'weather',
      barPct: est.percent,
      badge: 'ESTIMATE',
    };
  }
  const pct = Math.round(climate.rainChancePct);
  const cityLabel = plan.input.city?.trim() ? plan.input.city.trim() : 'Your city';
  return {
    id: 'rain-odds',
    label: 'Rain odds',
    valueText: `${String(pct)}%`,
    numericTarget: pct,
    numericSuffix: '%',
    subtext: `${cityLabel} · Historical 2016-2025`,
    targetTab: 'weather',
    barPct: pct,
  };
}

function buildRiskTiles(
  plan: FinalPlan,
  climate: ClimateSummary | null | undefined,
): readonly CockpitKpi[] {
  const dateReport = evaluateDateCheck(plan.input);
  const perms = evaluatePermissions(plan.input);
  const nextPerm = perms[0];
  const nextDue =
    nextPerm && isIsoDate(nextPerm.dueDate) ? formatDateLong(nextPerm.dueDate) : 'TBD';
  return [
    buildWeatherTile(plan, climate),
    {
      id: 'date-clashes',
      label: 'Date clashes',
      valueText: String(dateReport.clashes.length),
      numericTarget: dateReport.clashes.length,
      subtext:
        dateReport.clashes.length > 0
          ? `${dateReport.clashes[0]?.holiday.name ?? 'Festival'} nearby · ${dateReport.demandLevel} demand`
          : `Clear window · ${dateReport.demandLevel} demand`,
      targetTab: 'date-check',
    },
    {
      id: 'permissions',
      label: 'Permissions due',
      valueText: String(perms.length),
      numericTarget: perms.length,
      subtext: perms.length > 0 ? `Next due ${nextDue}` : 'No special permits flagged',
      targetTab: 'permissions',
    },
  ];
}

function buildCountdownTile(plan: FinalPlan): CockpitKpi {
  const days =
    isIsoDate(plan.input.today) && isIsoDate(plan.input.eventDate)
      ? Math.max(0, daysBetween(plan.input.today, plan.input.eventDate))
      : 0;
  return {
    id: 'countdown',
    label: 'Countdown',
    valueText: days === 0 ? 'Today' : `${String(days)}d`,
    numericTarget: days > 0 ? days : undefined,
    numericSuffix: days > 0 ? 'd' : undefined,
    subtext: days === 0 ? 'Event day is here' : 'Next 3 checklist tasks',
    targetTab: 'checklist',
    extraItems: plan.checklist.slice(0, NEXT_TASKS_COUNT).map((c) => c.text),
  };
}

function buildOpsTiles(
  plan: FinalPlan,
  storage: Pick<Storage, 'getItem'> | null | undefined,
): readonly CockpitKpi[] {
  const planHash = hashEventInput(plan.input);
  const savedGuests = readSavedGuests(storage, planHash);
  const guestSummary = savedGuests ? summarizeGuests(savedGuests, plan) : null;
  const quoteSummary = summarizeQuotes(plan.budget, readSavedQuotes(storage, planHash));
  const totalLines = plan.budget.length;
  const quotePct =
    totalLines > 0 ? Math.round((quoteSummary.quotedCount / totalLines) * PERCENT_SCALE) : 0;
  return [
    buildCountdownTile(plan),
    {
      id: 'guests',
      label: 'Guests & plates',
      valueText: guestSummary ? String(guestSummary.plateCount) : String(plan.input.guests),
      numericTarget: guestSummary ? guestSummary.plateCount : plan.input.guests,
      subtext: guestSummary
        ? `${String(guestSummary.confirmedHeads)} confirmed · +5% buffer`
        : 'Planned headcount · open RSVP list',
      targetTab: 'guests',
    },
    {
      id: 'vendors',
      label: 'Vendors quoted',
      valueText: `${String(quoteSummary.quotedCount)} / ${String(totalLines)}`,
      subtext:
        quoteSummary.quotedCount > 0
          ? `${formatRupees(quoteSummary.totalQuotedSoFar)} quoted so far`
          : 'Track real vendor quotes',
      targetTab: 'vendors',
      barPct: quotePct,
    },
  ];
}

/**
 * Computes all Plan cockpit KPI tiles and budget donut slices for a finished plan.
 * @param plan Finished event plan.
 * @param env Optional storage and climate overrides (for tests).
 * @returns Complete deterministic cockpit model.
 */
export function computeCockpitData(plan: FinalPlan, env: CockpitEnv = {}): CockpitModel {
  const storage =
    env.storage === undefined
      ? typeof localStorage === 'undefined'
        ? null
        : localStorage
      : env.storage;
  const tiles: CockpitKpi[] = [
    ...buildHealthAndBudgetTiles(plan),
    ...buildRiskTiles(plan, env.climateSummary),
    ...buildOpsTiles(plan, storage),
  ];
  const { slices, gradient, total } = buildBudgetDonut(plan.budget);
  return { tiles, donutSlices: slices, donutGradient: gradient, totalBudget: total };
}
