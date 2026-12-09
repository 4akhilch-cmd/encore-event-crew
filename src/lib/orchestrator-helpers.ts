/**
 * @module lib/orchestrator-helpers
 * Pure helpers for {@link module:core/orchestrator}: canonical workstream
 * completion, source aggregation, and human-readable Agent room messages.
 */
import { baselineMastermind } from '../core/baseline';
import type {
  AgentEvent,
  Artifact,
  BudgetLine,
  ChecklistItem,
  EventInput,
  FinalPlan,
  Issue,
  MastermindPlan,
  MastermindTask,
  ScheduleItem,
  Source,
  Workstream,
} from '../core/types';

/** Outcome produced by a single workstream after its review/revision loop. */
export interface WorkstreamOutcome {
  readonly workstream: Workstream;
  readonly artifact: Artifact;
  readonly roundsUsed: number;
  readonly repaired: boolean;
}

const WORKSTREAMS: readonly Workstream[] = ['schedule', 'budget', 'checklist'];

/**
 * Ensures the Mastermind plan contains one task per workstream in canonical order.
 *
 * @param plan - Candidate Mastermind plan returned by the agent.
 * @param input - Event input used to fill any missing workstream from baseline.
 * @returns Complete {@link MastermindPlan} with schedule, budget, and checklist tasks.
 */
export function ensureAllWorkstreams(plan: MastermindPlan, input: EventInput): MastermindPlan {
  const byWorkstream = new Map<Workstream, MastermindTask>();
  for (const task of plan.tasks) {
    if (!byWorkstream.has(task.workstream)) byWorkstream.set(task.workstream, task);
  }
  const fallback = baselineMastermind(input);
  const fallbackByWs = new Map(fallback.tasks.map((t) => [t.workstream, t]));
  const tasks = WORKSTREAMS.map((ws) => byWorkstream.get(ws) ?? fallbackByWs.get(ws)).filter(
    (t): t is MastermindTask => t !== undefined,
  );
  return { summary: plan.summary, tasks };
}

/**
 * Aggregates per-call sources into `'ai'`, `'fallback'`, or `'mixed'`.
 *
 * @param sources - Recorded sources from each transport call in the run.
 * @returns Combined plan source classification.
 */
export function aggregateSource(sources: readonly Source[]): Source | 'mixed' {
  if (sources.every((s) => s === 'ai')) return 'ai';
  if (sources.every((s) => s === 'fallback')) return 'fallback';
  return 'mixed';
}

/**
 * Formats a human-readable Devil's Advocate rejection message using the first error.
 *
 * @param workstream - Rejected workstream name.
 * @param issues - Combined rule and critic issues.
 * @returns Demo-friendly rejection summary.
 */
export function formatRejectMessage(workstream: Workstream, issues: readonly Issue[]): string {
  const errors = issues.filter((i) => i.severity === 'error');
  const first = errors[0]?.message ?? 'Rule checks failed.';
  const suffix = errors.length > 1 ? ` (+${String(errors.length - 1)} more)` : '';
  return `Sent back the ${workstream}: ${first}${suffix}`;
}

/**
 * Formats a human-readable Workhorse draft message with item counts.
 *
 * @param artifact - Newly drafted workstream artifact.
 * @returns Demo-friendly draft summary.
 */
export function formatDraftMessage(artifact: Artifact): string {
  if (artifact.workstream === 'schedule') {
    return `Drafted ${String(artifact.items.length)} schedule milestones.`;
  }
  if (artifact.workstream === 'budget') {
    return `Drafted a ${String(artifact.lines.length)}-category budget split.`;
  }
  return `Drafted ${String(artifact.items.length)} checklist tasks.`;
}

/**
 * Formats a human-readable Devil's Advocate approval message.
 *
 * @param workstream - Approved workstream name.
 * @param roundsUsed - Number of revision rounds completed before approval.
 * @param warningCount - Number of advisory watch-outs attached to the approval.
 * @returns Demo-friendly approval summary.
 */
export function formatApproveMessage(
  workstream: Workstream,
  roundsUsed: number,
  warningCount = 0,
): string {
  const warnUnit = warningCount === 1 ? 'watch-out' : 'watch-outs';
  const warnSuffix = warningCount > 0 ? ` (with ${String(warningCount)} ${warnUnit})` : '';
  if (roundsUsed === 0) return `Approved the ${workstream} on first review${warnSuffix}.`;
  const unit = roundsUsed === 1 ? 'revision' : 'revisions';
  return `Approved the ${workstream} after ${String(roundsUsed)} ${unit}${warnSuffix}.`;
}

/**
 * Assembles the final plan payload from the three workstream outcomes.
 *
 * @param input - Validated event input.
 * @param mastermind - Mastermind breakdown.
 * @param outcomes - Completed outcomes for schedule, budget, and checklist.
 * @param events - Chronological Agent room event log.
 * @param sources - Recorded per-call response sources.
 * @returns Complete {@link FinalPlan}.
 */
export function assemblePlan(
  input: EventInput,
  mastermind: MastermindPlan,
  outcomes: readonly WorkstreamOutcome[],
  events: readonly AgentEvent[],
  sources: readonly Source[],
): FinalPlan {
  let schedule: readonly ScheduleItem[] = [];
  let budget: readonly BudgetLine[] = [];
  let checklist: readonly ChecklistItem[] = [];
  const rounds: Record<Workstream, number> = { schedule: 0, budget: 0, checklist: 0 };
  const repaired: Workstream[] = [];

  for (const out of outcomes) {
    rounds[out.workstream] = out.roundsUsed;
    if (out.repaired) repaired.push(out.workstream);
    if (out.artifact.workstream === 'schedule') schedule = out.artifact.items;
    else if (out.artifact.workstream === 'budget') budget = out.artifact.lines;
    else checklist = out.artifact.items;
  }
  return {
    input,
    mastermind,
    schedule,
    budget,
    checklist,
    rounds,
    repaired,
    events,
    source: aggregateSource(sources),
  };
}
