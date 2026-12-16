/**
 * @module core/ag1/health
 * Pure Judge View analytics: derives known deterministic rule codes from the
 * core rule tables, builds the Devil's Advocate objection ledger, summarizes
 * per-workstream before -> after audits, and computes the 0-100 plan health score.
 */
import {
  BUDGET_RULES,
  checkArtifact,
  checkInput,
  CHECKLIST_RULES,
  INPUT_RULES,
  SCHEDULE_RULES,
} from '../checks';
import type { AgentEvent, FinalPlan, Issue, Workstream } from '../types';

const BASE_HEALTH_SCORE = 100;
const ERROR_PENALTY = 15;
const WARNING_PENALTY = 5;
const REPAIR_PENALTY = 2;

/** Set of all deterministic rule codes derived directly from `src/core/check-rules-*.ts`. */
export const KNOWN_CODE_RULE_CODES: ReadonlySet<string> = new Set([
  ...BUDGET_RULES.map((r) => r.code),
  ...SCHEDULE_RULES.map((r) => r.code),
  ...CHECKLIST_RULES.map((r) => r.code),
  ...INPUT_RULES.map((r) => r.code),
]);

/** Whether an objection came from deterministic code rules or the AI critic. */
export type ObjectionOrigin = 'CODE' | 'AI';

/** One row in the Judge View Devil's Advocate objection ledger. */
export interface ObjectionEntry {
  readonly id: string;
  readonly origin: ObjectionOrigin;
  readonly code: string;
  readonly severity: 'error' | 'warning';
  readonly message: string;
  readonly workstream: Workstream;
  readonly round: number;
  readonly resolution: string;
}

/** Per-workstream Before -> After summary for the Judge View cards. */
export interface WorkstreamAudit {
  readonly workstream: Workstream;
  readonly firstDraftNote: string;
  readonly draftRecorded: boolean;
  readonly finalItemCount: number;
  readonly finalTotalRupees?: number;
  readonly rejectedNotes: readonly string[];
  readonly resolvedNotes: readonly string[];
  readonly roundsUsed: number;
  readonly wasRepaired: boolean;
}

/** Complete Judge View audit snapshot for a finished plan. */
export interface PlanHealthReport {
  readonly firstDraftScore: number;
  readonly finalScore: number;
  readonly deltaScore: number;
  readonly codeFixCount: number;
  readonly aiFixCount: number;
  readonly storyHeadline: string;
  readonly openErrors: number;
  readonly openWarnings: number;
  readonly repairs: number;
  readonly formulaText: string;
  readonly objections: readonly ObjectionEntry[];
  readonly workstreams: readonly WorkstreamAudit[];
}

/**
 * Classifies an issue code as `'CODE'` (from core rule tables) or `'AI'`.
 * @param code Devil's Advocate issue code.
 * @returns `'CODE'` or `'AI'`.
 */
export function classifyIssueOrigin(code: string): ObjectionOrigin {
  return KNOWN_CODE_RULE_CODES.has(code) ? 'CODE' : 'AI';
}

/**
 * Computes the deterministic 0-100 plan health score.
 * Formula: `max(0, 100 - 15*openErrors - 5*openWarnings - 2*repairs)`.
 * @param openErrors Number of open error-severity issues.
 * @param openWarnings Number of open warning-severity issues.
 * @param repairs Number of deterministic repairs applied.
 * @returns Clamped integer score in `[0, 100]`.
 */
export function computeHealthScore(
  openErrors: number,
  openWarnings: number,
  repairs: number,
): number {
  const raw =
    BASE_HEALTH_SCORE -
    openErrors * ERROR_PENALTY -
    openWarnings * WARNING_PENALTY -
    repairs * REPAIR_PENALTY;
  return Math.max(0, Math.min(BASE_HEALTH_SCORE, raw));
}

function resolveObjection(
  events: readonly AgentEvent[],
  workstream: Workstream,
  rejectRound: number,
  severity: 'error' | 'warning',
): string {
  const later = events.filter((e) => e.workstream === workstream && (e.round ?? 0) >= rejectRound);
  const repair = later.find((e) => e.kind === 'repair');
  // A revise event carries the round of the feedback it answers (same round as the reject).
  const revise = later.find((e) => e.kind === 'revise');
  if (revise) return `Fixed by Workhorse after round ${String(rejectRound)}`;
  if (repair) return 'Repaired by rules';
  if (severity === 'warning') return 'Open warning';
  return 'Resolved in final pass';
}

function extractObjections(events: readonly AgentEvent[]): readonly ObjectionEntry[] {
  const entries: ObjectionEntry[] = [];
  for (const ev of events) {
    if (ev.kind !== 'reject' || !ev.workstream) continue;
    const round = ev.round ?? 1;
    const issues: readonly Issue[] =
      ev.issues && ev.issues.length > 0
        ? ev.issues
        : [
            {
              code: 'AI_REVIEW',
              severity: 'error',
              message: ev.message,
              workstream: ev.workstream,
            },
          ];
    for (const issue of issues) {
      entries.push({
        id: `ag1-ledger-row-${String(entries.length + 1)}`,
        origin: classifyIssueOrigin(issue.code),
        code: issue.code,
        severity: issue.severity,
        message: issue.message,
        workstream: ev.workstream,
        round,
        resolution: resolveObjection(events, ev.workstream, round, issue.severity),
      });
    }
  }
  return entries;
}

function buildWorkstreamAudit(plan: FinalPlan, ws: Workstream): WorkstreamAudit {
  const wsEvents = plan.events.filter((e) => e.workstream === ws);
  const firstDraft = wsEvents.find((e) => e.kind === 'draft');
  const rejectedNotes = wsEvents
    .filter((e) => e.kind === 'reject')
    .flatMap((e) => (e.issues?.length ? e.issues.map((i) => i.message) : [e.message]));
  const resolvedNotes = wsEvents
    .filter((e) => e.kind === 'revise' || e.kind === 'repair' || e.kind === 'approve')
    .map((e) => e.message);
  const finalItemCount =
    ws === 'schedule'
      ? plan.schedule.length
      : ws === 'budget'
        ? plan.budget.length
        : plan.checklist.length;
  const finalTotalRupees =
    ws === 'budget' ? plan.budget.reduce((acc, line) => acc + line.amount, 0) : undefined;
  return {
    workstream: ws,
    firstDraftNote: firstDraft ? firstDraft.message : 'First draft not recorded',
    draftRecorded: firstDraft !== undefined,
    finalItemCount,
    ...(finalTotalRupees !== undefined ? { finalTotalRupees } : {}),
    rejectedNotes,
    resolvedNotes,
    roundsUsed: plan.rounds[ws],
    wasRepaired: plan.repaired.includes(ws),
  };
}

function buildStorySummary(
  firstDraftScore: number,
  finalScore: number,
  objections: readonly ObjectionEntry[],
): {
  readonly deltaScore: number;
  readonly codeFixCount: number;
  readonly aiFixCount: number;
  readonly storyHeadline: string;
} {
  const deltaScore = finalScore - firstDraftScore;
  const codeFixCount = objections.filter((o) => o.origin === 'CODE').length;
  const aiFixCount = objections.filter((o) => o.origin === 'AI').length;
  const storyHeadline =
    objections.length === 0
      ? 'Approved first time'
      : `+${String(deltaScore)} from ${String(objections.length)} ${objections.length === 1 ? 'fix' : 'fixes'}: ${String(codeFixCount)} caught by code, ${String(aiFixCount)} caught by AI`;
  return { deltaScore, codeFixCount, aiFixCount, storyHeadline };
}

/**
 * Runs all deterministic core rule checks across input, schedule, budget, and checklist.
 * @param plan Completed event plan.
 * @returns Combined list of triggered core rule issues.
 */
export function collectPlanRuleIssues(plan: FinalPlan): readonly Issue[] {
  return [
    ...checkInput(plan.input),
    ...checkArtifact(plan.input, { workstream: 'schedule', items: plan.schedule }),
    ...checkArtifact(plan.input, { workstream: 'budget', lines: plan.budget }),
    ...checkArtifact(plan.input, { workstream: 'checklist', items: plan.checklist }),
  ];
}

/**
 * Computes the complete Judge View report for a finished `FinalPlan`.
 * @param plan Completed event plan.
 * @returns Health scores, objection ledger, and per-workstream audits.
 */
export function evaluatePlanHealth(plan: FinalPlan): PlanHealthReport {
  const finalIssues = collectPlanRuleIssues(plan);
  const openErrors = finalIssues.filter((i) => i.severity === 'error').length;
  const openWarnings = finalIssues.filter((i) => i.severity === 'warning').length;
  const repairs = Math.max(
    plan.repaired.length,
    plan.events.filter((e) => e.kind === 'repair').length,
  );
  const objections = extractObjections(plan.events);
  const firstDraftErrors = objections.filter((o) => o.round === 1 && o.severity === 'error').length;
  const firstDraftWarnings = objections.filter(
    (o) => o.round === 1 && o.severity === 'warning',
  ).length;
  const finalScore = computeHealthScore(openErrors, openWarnings, repairs);
  const firstDraftScore = Math.min(
    finalScore,
    computeHealthScore(openErrors + firstDraftErrors, openWarnings + firstDraftWarnings, 0),
  );
  const story = buildStorySummary(firstDraftScore, finalScore, objections);
  const formulaText = `100 − 15×${String(openErrors)} open errors − 5×${String(openWarnings)} open warnings − 2×${String(repairs)} repairs = ${String(finalScore)}/100`;

  return {
    firstDraftScore,
    finalScore,
    ...story,
    openErrors,
    openWarnings,
    repairs,
    formulaText,
    objections,
    workstreams: (['schedule', 'budget', 'checklist'] as const).map((ws) =>
      buildWorkstreamAudit(plan, ws),
    ),
  };
}
