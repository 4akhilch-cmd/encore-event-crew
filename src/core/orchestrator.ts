/**
 * @module core/orchestrator
 * Coordinates the three-agent event crew (Mastermind -> parallel Workhorse
 * drafts -> Devil's Advocate review/reject/revise loop -> rules repair).
 * Short-circuits the AI critic when deterministic rule errors already force a
 * send-back, and degrades cleanly to baseline on any transport failure.
 */
import { assemblePlan } from '../lib/orchestrator-helpers';
import { safeMastermind, type RunContext } from '../lib/orchestrator-transport';
import { runWorkstream } from './orchestrator-workstream';
import type { AgentEvent, AgentTransport, EventInput, FinalPlan, Source } from './types';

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
  const ctx: RunContext = {
    transport,
    sources,
    emit: (event) => {
      events.push(event);
      onEvent(event);
    },
  };

  ctx.emit({
    agent: 'mastermind',
    kind: 'start',
    message: `Planning your ${input.eventType} for ${String(input.guests)} guests.`,
  });
  const mastermind = await safeMastermind(input, ctx);
  ctx.emit({ agent: 'mastermind', kind: 'plan', message: mastermind.summary });

  const outcomes = await Promise.all(
    mastermind.tasks.map((task) => runWorkstream(input, task, ctx)),
  );
  ctx.emit({
    agent: 'mastermind',
    kind: 'done',
    message: `All 3 workstreams are ready for your ${input.eventType}.`,
  });
  return assemblePlan(input, mastermind, outcomes, events, sources);
}
