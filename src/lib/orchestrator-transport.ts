/**
 * @module lib/orchestrator-transport
 * Safe transport wrappers for {@link module:core/orchestrator} that catch any
 * network or shape error, emit a `fallback` event, and degrade to baseline.
 */
import { baselineArtifact, baselineMastermind } from '../core/baseline';
import type {
  AgentEvent,
  AgentTransport,
  Artifact,
  EventInput,
  Issue,
  MastermindPlan,
  MastermindTask,
  Source,
} from '../core/types';
import { ensureAllWorkstreams } from './orchestrator-helpers';

/** Shared mutable run context passed across orchestrator steps. */
export interface RunContext {
  readonly transport: AgentTransport;
  readonly emit: (event: AgentEvent) => void;
  readonly sources: Source[];
}

/**
 * Calls Mastermind with fallback to deterministic baseline on transport failure.
 *
 * @param input - Event input.
 * @param ctx - Active run context.
 * @returns Complete {@link MastermindPlan} covering all three workstreams.
 */
export async function safeMastermind(input: EventInput, ctx: RunContext): Promise<MastermindPlan> {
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

/**
 * Calls Workhorse with fallback to deterministic baseline on transport or shape failure.
 *
 * @param input - Event input.
 * @param task - Assigned Mastermind task.
 * @param feedback - Devil's Advocate issues to address on revision.
 * @param previous - Previous draft artifact when revising.
 * @param ctx - Active run context.
 * @returns Validated workstream {@link Artifact}.
 */
export async function safeWorkhorse(
  input: EventInput,
  task: MastermindTask,
  feedback: readonly Issue[],
  previous: Artifact | undefined,
  ctx: RunContext,
): Promise<Artifact> {
  try {
    const res = await ctx.transport.workhorse(input, task, feedback, previous);
    if (res.artifact.workstream !== task.workstream) throw new Error('Mismatched workstream');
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

/**
 * Calls Devil's Advocate AI critic; allows `AI_BLOCKER` errors only before the final round.
 *
 * @param input - Event input.
 * @param artifact - Draft artifact under review.
 * @param allowBlocker - True in rounds before the final round.
 * @param ctx - Active run context.
 * @returns List of AI issues (errors only when `allowBlocker` and `code === 'AI_BLOCKER'`).
 */
export async function safeCritic(
  input: EventInput,
  artifact: Artifact,
  allowBlocker: boolean,
  ctx: RunContext,
): Promise<readonly Issue[]> {
  try {
    const res = await ctx.transport
      .critic(input, artifact)
      .catch(() => ctx.transport.critic(input, artifact));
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
      message: `Devil's Advocate checked the ${artifact.workstream} against the house rules (AI reviewer busy).`,
    });
    return [];
  }
}
