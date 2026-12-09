/**
 * @module core/orchestrator
 * Coordinates the three-agent event crew (Mastermind -> parallel Workhorse
 * drafts -> Devil's Advocate review/reject/revise loop -> rules repair).
 * Never throws to the caller; transport errors degrade to deterministic baseline.
 */
import { EVENT } from '../config';
import { baselineArtifact, baselineMastermind } from './baseline';
import { checkArtifact, hasErrors } from './checks';
import { repairArtifact } from './repair';
import type {
  AgentEvent,
  AgentTransport,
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
} from './types';

const WORKSTREAMS: readonly Workstream[] = ['schedule', 'budget', 'checklist'];

interface RunContext {
  readonly transport: AgentTransport;
  readonly emit: (event: AgentEvent) => void;
  readonly sources: Source[];
}

interface WorkstreamOutcome {
  readonly workstream: Workstream;
  readonly artifact: Artifact;
  readonly roundsUsed: number;
  readonly repaired: boolean;
}

/** Ensures the Mastermind plan contains one task per workstream in canonical order. */
function ensureAllWorkstreams(plan: MastermindPlan, input: EventInput): MastermindPlan {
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

/** Aggregates per-call sources into `'ai'`, `'fallback'`, or `'mixed'`. */
function aggregateSource(sources: readonly Source[]): Source | 'mixed' {
  if (sources.every((s) => s === 'ai')) return 'ai';
  if (sources.every((s) => s === 'fallback')) return 'fallback';
  return 'mixed';
}

/** Formats a human-readable Devil's Advocate rejection message using the first error. */
function formatRejectMessage(workstream: Workstream, issues: readonly Issue[]): string {
  const errors = issues.filter((i) => i.severity === 'error');
  const first = errors[0]?.message ?? 'Rule checks failed.';
  const suffix = errors.length > 1 ? ` (+${String(errors.length - 1)} more)` : '';
  return `Sent back the ${workstream}: ${first}${suffix}`;
}

/** Formats a human-readable Workhorse draft message with item counts. */
function formatDraftMessage(artifact: Artifact): string {
  if (artifact.workstream === 'schedule') {
    return `Drafted ${String(artifact.items.length)} schedule milestones.`;
  }
  if (artifact.workstream === 'budget') {
    return `Drafted a ${String(artifact.lines.length)}-category budget split.`;
  }
  return `Drafted ${String(artifact.items.length)} checklist tasks.`;
}

/** Formats a human-readable Devil's Advocate approval message. */
function formatApproveMessage(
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

/** Calls Mastermind with fallback to deterministic baseline on transport failure. */
async function safeMastermind(input: EventInput, ctx: RunContext): Promise<MastermindPlan> {
  try {
    const res = await ctx.transport.mastermind(input);
    ctx.sources.push(res.source);
    return ensureAllWorkstreams(res.plan, input);
  } catch {
    ctx.sources.push('fallback');
    ctx.emit({
      agent: 'mastermind',
      kind: 'fallback',
      message: 'Mastermind fell back to deterministic breakdown.',
    });
    return baselineMastermind(input);
  }
}

/** Calls Workhorse with fallback to deterministic baseline on transport or shape failure. */
async function safeWorkhorse(
  input: EventInput,
  task: MastermindTask,
  feedback: readonly Issue[],
  previous: Artifact | undefined,
  ctx: RunContext,
): Promise<Artifact> {
  try {
    const res = await ctx.transport.workhorse(input, task, feedback, previous);
    if (res.artifact.workstream !== task.workstream) {
      throw new Error('Mismatched workstream');
    }
    ctx.sources.push(res.source);
    return res.artifact;
  } catch {
    ctx.sources.push('fallback');
    ctx.emit({
      agent: 'workhorse',
      kind: 'fallback',
      workstream: task.workstream,
      message: `Workhorse fell back to baseline for ${task.workstream}.`,
    });
    return baselineArtifact(input, task.workstream);
  }
}

/** Calls Devil's Advocate AI critic; allows `AI_BLOCKER` errors only before the final round. */
async function safeCritic(
  input: EventInput,
  artifact: Artifact,
  allowBlocker: boolean,
  ctx: RunContext,
): Promise<readonly Issue[]> {
  try {
    const res = await ctx.transport.critic(input, artifact);
    ctx.sources.push(res.source);
    return res.issues.map((issue) => {
      const keepError = allowBlocker && issue.code === 'AI_BLOCKER' && issue.severity === 'error';
      return { ...issue, severity: keepError ? ('error' as const) : ('warning' as const) };
    });
  } catch {
    ctx.sources.push('fallback');
    ctx.emit({
      agent: 'devils-advocate',
      kind: 'fallback',
      workstream: artifact.workstream,
      message: `Devil's Advocate AI review unavailable for ${artifact.workstream}; using rules only.`,
    });
    return [];
  }
}

/** Finalises a workstream after the revision loop, repairing with rules if errors remain. */
function finaliseWorkstream(
  input: EventInput,
  workstream: Workstream,
  draft: Artifact,
  roundsUsed: number,
  ctx: RunContext,
): WorkstreamOutcome {
  const finalChecks = checkArtifact(input, draft);
  if (hasErrors(finalChecks)) {
    const repairedDraft = repairArtifact(input, draft);
    ctx.emit({
      agent: 'devils-advocate',
      kind: 'repair',
      workstream,
      round: roundsUsed,
      message: `Repaired the ${workstream} with rules after ${String(roundsUsed)} revisions.`,
      issues: finalChecks,
    });
    return { workstream, artifact: repairedDraft, roundsUsed, repaired: true };
  }
  ctx.emit({
    agent: 'devils-advocate',
    kind: 'approve',
    workstream,
    round: roundsUsed,
    message: formatApproveMessage(workstream, roundsUsed),
  });
  return { workstream, artifact: draft, roundsUsed, repaired: false };
}

interface ReviewInput {
  readonly input: EventInput;
  readonly task: MastermindTask;
  readonly draft: Artifact;
  readonly round: number;
  readonly roundsUsed: number;
}

/** Runs one review round; returns `{ approved: true }` or `{ approved: false, draft: revised }`. */
async function reviewRound(
  params: ReviewInput,
  ctx: RunContext,
): Promise<{ readonly approved: boolean; readonly draft: Artifact }> {
  const { input, task, draft, round, roundsUsed } = params;
  const ws = task.workstream;
  const allowBlocker = round < EVENT.maxRevisionRounds;
  const issues = [
    ...checkArtifact(input, draft),
    ...(await safeCritic(input, draft, allowBlocker, ctx)),
  ];
  if (!hasErrors(issues)) {
    ctx.emit({
      agent: 'devils-advocate',
      kind: 'approve',
      workstream: ws,
      round,
      message: formatApproveMessage(ws, roundsUsed, issues.length),
      ...(issues.length > 0 ? { issues } : {}),
    });
    return { approved: true, draft };
  }
  ctx.emit({
    agent: 'devils-advocate',
    kind: 'reject',
    workstream: ws,
    round,
    message: formatRejectMessage(ws, issues),
    issues,
  });
  const revised = await safeWorkhorse(input, task, issues, draft, ctx);
  ctx.emit({
    agent: 'workhorse',
    kind: 'revise',
    workstream: ws,
    round,
    message: `Revised the ${ws} to address Devil's Advocate feedback (round ${String(round)}).`,
  });
  return { approved: false, draft: revised };
}

/** Runs draft -> review -> revise -> repair for a single workstream. */
async function runWorkstream(
  input: EventInput,
  task: MastermindTask,
  ctx: RunContext,
): Promise<WorkstreamOutcome> {
  const ws = task.workstream;
  let draft = await safeWorkhorse(input, task, [], undefined, ctx);
  ctx.emit({
    agent: 'workhorse',
    kind: 'draft',
    workstream: ws,
    round: 0,
    message: formatDraftMessage(draft),
  });

  let roundsUsed = 0;
  for (let round = 1; round <= EVENT.maxRevisionRounds; round += 1) {
    const step = await reviewRound({ input, task, draft, round, roundsUsed }, ctx);
    draft = step.draft;
    if (step.approved) {
      return { workstream: ws, artifact: draft, roundsUsed, repaired: false };
    }
    roundsUsed = round;
  }
  return finaliseWorkstream(input, ws, draft, roundsUsed, ctx);
}

/** Assembles the final plan payload from the three workstream outcomes. */
function assemblePlan(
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

/** Runs the full Mastermind -> Workhorse -> Devil's Advocate event-planning crew. */
export async function runCrew(
  input: EventInput,
  transport: AgentTransport,
  onEvent: (event: AgentEvent) => void,
): Promise<FinalPlan> {
  const events: AgentEvent[] = [];
  const sources: Source[] = [];
  const emit = (event: AgentEvent): void => {
    events.push(event);
    onEvent(event);
  };
  const ctx: RunContext = { transport, emit, sources };

  emit({
    agent: 'mastermind',
    kind: 'start',
    message: `Planning your ${input.eventType} for ${String(input.guests)} guests.`,
  });

  const mastermind = await safeMastermind(input, ctx);
  emit({ agent: 'mastermind', kind: 'plan', message: mastermind.summary });

  const outcomes = await Promise.all(
    mastermind.tasks.map((task) => runWorkstream(input, task, ctx)),
  );

  emit({
    agent: 'mastermind',
    kind: 'done',
    message: `All 3 workstreams are ready for your ${input.eventType}.`,
  });
  return assemblePlan(input, mastermind, outcomes, events, sources);
}
