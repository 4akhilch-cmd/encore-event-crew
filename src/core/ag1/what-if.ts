/**
 * @module core/ag1/what-if
 * Deterministic "Ask the crew" what-if simulator.
 * Parses guest, budget, and rain/venue changes from a natural question,
 * clones EventInput, re-runs core budget repair + rule checks, and produces
 * a before -> after diff plus a deterministic fallback explanation.
 */
import { EVENT } from '../../config';
import { checkArtifact, checkInput } from '../checks';
import { repairBudget } from '../repair-budget';
import { formatInr } from '../text-utils';
import type { BudgetLine, EventInput, FinalPlan, Issue } from '../types';

/** Before/after delta for a single budget category. */
export interface BudgetLineDiff {
  readonly category: string;
  readonly before: number;
  readonly after: number;
  readonly delta: number;
}

/** Complete deterministic result of a what-if simulation. */
export interface WhatIfResult {
  readonly understood: boolean;
  readonly changeLabel: string;
  readonly nextInput: EventInput;
  readonly guestsBefore: number;
  readonly guestsAfter: number;
  readonly budgetBefore: number;
  readonly budgetAfter: number;
  readonly lineDiffs: readonly BudgetLineDiff[];
  readonly issuesBefore: readonly Issue[];
  readonly issuesAfter: readonly Issue[];
  readonly fallbackSentence: string;
}

const LAKH = 100_000;
const THOUSAND = 1_000;
const RAIN_NOTE = 'Rain backup: indoor hall or waterproof canopy required.';

function parseMoneyAmount(numText: string, unit: string | undefined): number {
  const n = Number(numText.replace(/,/g, ''));
  const u = (unit ?? '').toLowerCase();
  if (u.startsWith('l')) return Math.round(n * LAKH);
  if (u === 'k') return Math.round(n * THOUSAND);
  return Math.round(n);
}

function applyGuestChange(
  input: EventInput,
  q: string,
): { next: EventInput; label: string } | null {
  const more =
    /\b(\d{1,4})\s*(?:more|extra|additional)\s*(?:guests?|people|log)\b/i.exec(q) ??
    /\b(?:add|plus|\+)\s*(\d{1,4})\s*(?:guests?|people|log)\b/i.exec(q);
  if (more) {
    const delta = Number(more[1]);
    const guests = Math.min(EVENT.maxGuests, input.guests + delta);
    return {
      next: { ...input, guests },
      label: `+${String(delta)} guests (${String(guests)} total)`,
    };
  }
  const less =
    /\b(\d{1,4})\s*(?:fewer|less)\s*(?:guests?|people|log)\b/i.exec(q) ??
    /\b(?:cut|remove|drop|minus|-)\s*(\d{1,4})\s*(?:guests?|people|log)\b/i.exec(q);
  if (less) {
    const delta = Number(less[1]);
    const guests = Math.max(EVENT.minGuests, input.guests - delta);
    return {
      next: { ...input, guests },
      label: `-${String(delta)} guests (${String(guests)} total)`,
    };
  }
  const exact = /\b(\d{1,4})\s*(?:guests?|people|log)\b/i.exec(q);
  if (exact) {
    const guests = Math.max(EVENT.minGuests, Math.min(EVENT.maxGuests, Number(exact[1])));
    return { next: { ...input, guests }, label: `${String(guests)} guests` };
  }
  return null;
}

function applyBudgetChange(
  input: EventInput,
  q: string,
): { next: EventInput; label: string } | null {
  const cut =
    /\b(?:cut|reduce|trim|save|drop|less)\s*(?:by\s*)?₹?(\d+(?:\.\d+)?)\s*(lakh|lakhs|lac|l|k)?\b/i.exec(
      q,
    );
  if (cut?.[1]) {
    const delta = parseMoneyAmount(cut[1], cut[2]);
    const budget = Math.max(EVENT.minBudget, input.budget - delta);
    return {
      next: { ...input, budget },
      label: `Cut budget by ₹${formatInr(delta)} (₹${formatInr(budget)})`,
    };
  }
  const add =
    /\b(?:add|increase|raise|extra)\s*(?:by\s*)?₹?(\d+(?:\.\d+)?)\s*(lakh|lakhs|lac|l|k)?\b/i.exec(
      q,
    );
  if (add?.[1]) {
    const delta = parseMoneyAmount(add[1], add[2]);
    const budget = Math.min(EVENT.maxBudget, input.budget + delta);
    return {
      next: { ...input, budget },
      label: `Add ₹${formatInr(delta)} (₹${formatInr(budget)})`,
    };
  }
  const set = /\bbudget\s*(?:of|to|is)?\s*₹?(\d+(?:\.\d+)?)\s*(lakh|lakhs|lac|l|k)?\b/i.exec(q);
  if (set?.[1]) {
    const budget = Math.max(
      EVENT.minBudget,
      Math.min(EVENT.maxBudget, parseMoneyAmount(set[1], set[2])),
    );
    return { next: { ...input, budget }, label: `Set budget to ₹${formatInr(budget)}` };
  }
  return null;
}

function applyWeatherOrVenue(
  input: EventInput,
  q: string,
): { next: EventInput; label: string } | null {
  if (/\b(rain|rains|raining|monsoon|storm|weather|indoor)\b/i.test(q)) {
    const prevNotes = input.notes?.trim() ?? '';
    const notes = prevNotes.includes('Rain backup')
      ? prevNotes
      : `${prevNotes ? `${prevNotes} ` : ''}${RAIN_NOTE}`.slice(0, EVENT.maxNotesChars);
    return {
      next: { ...input, venue: 'indoor', notes },
      label: 'Switch to indoor / rain-safe backup',
    };
  }
  if (/\b(outdoor|garden|lawn|open[\s-]air)\b/i.test(q)) {
    return { next: { ...input, venue: 'outdoor' }, label: 'Switch to outdoor venue' };
  }
  return null;
}

function diffBudgetLines(
  before: readonly BudgetLine[],
  after: readonly BudgetLine[],
): readonly BudgetLineDiff[] {
  const beforeMap = new Map(before.map((l) => [l.category, l.amount]));
  return after.map((line) => {
    const prev = beforeMap.get(line.category) ?? 0;
    return { category: line.category, before: prev, after: line.amount, delta: line.amount - prev };
  });
}

function buildFallbackSentence(
  label: string,
  nextInput: EventInput,
  issuesAfter: readonly Issue[],
): string {
  const errors = issuesAfter.filter((i) => i.severity === 'error');
  const warnings = issuesAfter.filter((i) => i.severity === 'warning');
  const perGuest = Math.round(nextInput.budget / nextInput.guests);
  if (errors.length > 0) {
    return `${label}: ₹${formatInr(perGuest)}/guest triggers ${String(errors.length)} budget rule alert (${errors[0]?.message ?? 'check floors'}).`;
  }
  if (warnings.length > 0) {
    return `${label}: rebalanced to ₹${formatInr(perGuest)}/guest with ${String(warnings.length)} caution note (${warnings[0]?.message ?? ''}).`;
  }
  return `${label}: rebalanced cleanly to ₹${formatInr(perGuest)}/guest with all budget rules passing.`;
}

function unrecognisedWhatIf(plan: FinalPlan): WhatIfResult {
  return {
    understood: false,
    changeLabel: 'Try asking about guests, budget, or rain backup',
    nextInput: plan.input,
    guestsBefore: plan.input.guests,
    guestsAfter: plan.input.guests,
    budgetBefore: plan.input.budget,
    budgetAfter: plan.input.budget,
    lineDiffs: [],
    issuesBefore: [],
    issuesAfter: [],
    fallbackSentence:
      'Try "what if 100 more guests?", "can we cut 1 lakh?", or "what if it rains?".',
  };
}

/**
 * Evaluates a natural-language "what if" question against an existing plan in code.
 * @param plan Current finished event plan.
 * @param question User question (e.g. "what if 100 more guests?").
 * @returns Deterministic before/after diff and updated EventInput candidate.
 */
export function evaluateWhatIf(plan: FinalPlan, question: string): WhatIfResult {
  const q = question.trim();
  const applied =
    applyGuestChange(plan.input, q) ??
    applyBudgetChange(plan.input, q) ??
    applyWeatherOrVenue(plan.input, q);
  if (!applied) return unrecognisedWhatIf(plan);
  const issuesBefore = [
    ...checkInput(plan.input),
    ...checkArtifact(plan.input, { workstream: 'budget', lines: plan.budget }),
  ];
  const repairedAfter = repairBudget(applied.next, plan.budget);
  const issuesAfter = [
    ...checkInput(applied.next),
    ...checkArtifact(applied.next, { workstream: 'budget', lines: repairedAfter }),
  ];
  return {
    understood: true,
    changeLabel: applied.label,
    nextInput: applied.next,
    guestsBefore: plan.input.guests,
    guestsAfter: applied.next.guests,
    budgetBefore: plan.input.budget,
    budgetAfter: applied.next.budget,
    lineDiffs: diffBudgetLines(plan.budget, repairedAfter),
    issuesBefore,
    issuesAfter,
    fallbackSentence: buildFallbackSentence(applied.label, applied.next, issuesAfter),
  };
}
