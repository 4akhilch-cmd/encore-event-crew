/**
 * @module core/orchestrator-workstream
 * Single-workstream execution loop: initial Workhorse draft -> Devil's Advocate
 * review/reject/revise rounds -> deterministic rule repair if errors remain.
 */
import { EVENT } from '../config';
import {
  formatApproveMessage,
  formatDraftMessage,
  formatRejectMessage,
  type WorkstreamOutcome,
} from '../lib/orchestrator-helpers';
import { safeCritic, safeWorkhorse, type RunContext } from '../lib/orchestrator-transport';
import { checkArtifact, hasErrors } from './checks';
import { repairArtifact } from './repair';
import { describeRevision } from './revision-diff';
import type { Artifact, EventInput, Issue, MastermindTask, Workstream } from './types';

interface ReviewInput {
  readonly input: EventInput;
  readonly task: MastermindTask;
  readonly draft: Artifact;
  readonly round: number;
  readonly roundsUsed: number;
}

/** Emits a rejection event, requests a Workhorse revision, and emits `revise`. */
async function emitRejectAndRevise(
  params: ReviewInput,
  issues: readonly Issue[],
  ctx: RunContext,
): Promise<Artifact> {
  const { input, task, draft, round } = params;
  const ws = task.workstream;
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
  const change = describeRevision(draft, revised);
  const revMsg =
    change ?? `Revised the ${ws} to address Devil's Advocate feedback (round ${String(round)}).`;
  ctx.emit({ agent: 'workhorse', kind: 'revise', workstream: ws, round, message: revMsg });
  return revised;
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
  return { approved: false, draft: await emitRejectAndRevise(params, issues, ctx) };
}

/**
 * Runs draft -> review -> revise -> repair for a single workstream.
 *
 * @param input - Validated event planning parameters.
 * @param task - Mastermind assignment for one workstream.
 * @param ctx - Shared crew run context (transport, source tracker, event emitter).
 * @returns Final approved or rule-repaired {@link WorkstreamOutcome}.
 */
export async function runWorkstream(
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
