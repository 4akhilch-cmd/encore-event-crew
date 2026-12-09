/**
 * @module core/orchestrator
 * Coordinates the three-agent event crew (Mastermind -> parallel Workhorse
 * drafts -> Devil's Advocate review/reject/revise loop -> rules repair).
 * Short-circuits the AI critic when deterministic rule errors already force a
 * send-back, and degrades cleanly to baseline on any transport failure.
 */
import { EVENT } from '../config';
import {
  aggregateSource,
  formatApproveMessage,
  formatDraftMessage,
  formatRejectMessage,
} from '../lib/orchestrator-helpers';
import {
  safeCritic,
  safeMastermind,
  safeWorkhorse,
  type RunContext,
} from '../lib/orchestrator-transport';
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
  MastermindPlan,
  MastermindTask,
  ScheduleItem,
  Source,
  Workstream,
} from './types';

interface WorkstreamOutcome {
  readonly workstream: Workstream;
  readonly artifact: Artifact;
  readonly roundsUsed: number;
  readonly repaired: boolean;
}

interface ReviewInput {
  readonly input: EventInput;
  readonly task: MastermindTask;
  readonly draft: Artifact;
  readonly round: number;
  readonly roundsUsed: number;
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
    const msg = `Repaired the ${workstream} with rules after ${String(roundsUsed)} revisions.`;
    ctx.emit({
      agent: 'devils-advocate',
      kind: 'repair',
      workstream,
      round: roundsUsed,
      message: msg,
      issues: finalChecks,
    });
    return { workstream, artifact: repairedDraft, roundsUsed, repaired: true };
  }
  const msg = formatApproveMessage(workstream, roundsUsed);
  ctx.emit({
    agent: 'devils-advocate',
    kind: 'approve',
    workstream,
    round: roundsUsed,
    message: msg,
  });
  return { workstream, artifact: draft, roundsUsed, repaired: false };
}

/** Runs one review round; skips the AI critic when rule errors already force a send-back. */
async function reviewRound(
  params: ReviewInput,
  ctx: RunContext,
): Promise<{ readonly approved: boolean; readonly draft: Artifact }> {
  const { input, task, draft, round, roundsUsed } = params;
  const ws = task.workstream;
  const ruleIssues = checkArtifact(input, draft);
  const aiIssues = hasErrors(ruleIssues)
    ? []
    : await safeCritic(input, draft, round < EVENT.maxRevisionRounds, ctx);
  const issues = [...ruleIssues, ...aiIssues];
  if (!hasErrors(issues)) {
    const msg = formatApproveMessage(ws, roundsUsed, issues.length);
    const extra = issues.length > 0 ? { issues } : {};
    ctx.emit({
      agent: 'devils-advocate',
      kind: 'approve',
      workstream: ws,
      round,
      message: msg,
      ...extra,
    });
    return { approved: true, draft };
  }
  const rejectMsg = formatRejectMessage(ws, issues);
  ctx.emit({
    agent: 'devils-advocate',
    kind: 'reject',
    workstream: ws,
    round,
    message: rejectMsg,
    issues,
  });
  const revised = await safeWorkhorse(input, task, issues, draft, ctx);
  const revMsg = `Revised the ${ws} to address Devil's Advocate feedback (round ${String(round)}).`;
  ctx.emit({ agent: 'workhorse', kind: 'revise', workstream: ws, round, message: revMsg });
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
    if (step.approved) return { workstream: ws, artifact: draft, roundsUsed, repaired: false };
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

/**
 * Runs the full Mastermind -> Workhorse -> Devil's Advocate event-planning crew.
 *
 * @param input - Validated event parameters.
 * @param transport - Transport reaching the three agent endpoints (HTTP or mock).
 * @param onEvent - Callback invoked synchronously for every emitted {@link AgentEvent}.
 * @returns Assembled {@link FinalPlan} (never throws).
 */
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
