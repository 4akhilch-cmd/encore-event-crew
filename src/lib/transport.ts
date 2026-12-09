/**
 * @module lib/transport
 * Browser/Node HTTP implementation of {@link AgentTransport} that calls
 * `/api/mastermind`, `/api/workhorse`, and `/api/critic`.
 */
import type { AgentTransport, Artifact, EventInput, Issue, MastermindTask } from '../core/types';
import type { CriticResponse, MastermindResponse, WorkhorseResponse } from './schemas';

/** Fetch function signature accepted by {@link createHttpTransport}. */
export type FetchFn = typeof fetch;

/** Sends a JSON POST request and throws on any non-2xx HTTP response. */
async function postJson<T>(fetchFn: FetchFn, url: string, body: unknown): Promise<T> {
  const response = await fetchFn(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    throw new Error(`HTTP ${String(response.status)} from ${url}`);
  }
  return (await response.json()) as T;
}

/** Creates an {@link AgentTransport} backed by POST JSON calls to `/api/*`. */
export function createHttpTransport(fetchFn: FetchFn = fetch, baseUrl = ''): AgentTransport {
  const prefix = baseUrl.replace(/\/+$/, '');
  return {
    mastermind: (input: EventInput) =>
      postJson<MastermindResponse>(fetchFn, `${prefix}/api/mastermind`, { input }),
    workhorse: (
      input: EventInput,
      task: MastermindTask,
      feedback: readonly Issue[],
      previous?: Artifact,
    ) =>
      postJson<WorkhorseResponse>(
        fetchFn,
        `${prefix}/api/workhorse`,
        previous === undefined ? { input, task, feedback } : { input, task, feedback, previous },
      ),
    critic: (input: EventInput, artifact: Artifact) =>
      postJson<CriticResponse>(fetchFn, `${prefix}/api/critic`, { input, artifact }),
  };
}
