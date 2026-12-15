/**
 * @module ui/agent-log
 * Pure DOM builders for speech-bubble Agent room log entries, stamps, and
 * rejection issue lists. Uses `textContent` only.
 */
import type { AgentEvent, AgentEventKind, Issue } from '../core/types';
import { AGENT_META, WORKSTREAM_LABELS } from './constants';
import { el } from './dom';

const STAMP_MAP: Readonly<
  Partial<Record<AgentEventKind, { readonly className: string; readonly label: string }>>
> = {
  reject: { className: 'stamp stamp-reject stamp-animated', label: 'SENT BACK' },
  approve: { className: 'stamp stamp-approve stamp-animated', label: '✓ APPROVED' },
  repair: { className: 'stamp stamp-repair stamp-animated', label: 'REPAIRED BY RULES' },
  fallback: { className: 'stamp stamp-fallback', label: 'OFFLINE RULES' },
};

/**
 * Builds a status stamp badge for reject, approve, repair, or fallback events.
 * @param kind Event kind.
 * @returns Stamp element, or `null` for non-stamped kinds.
 */
export function buildStamp(kind: AgentEventKind): HTMLElement | null {
  const def = STAMP_MAP[kind];
  return def ? el('span', { className: def.className, text: def.label }) : null;
}

/**
 * Builds a semantic `<ul>` list of Devil's Advocate issues.
 * @param issues Issues attached to an event.
 * @returns List element containing each issue message.
 */
export function buildIssueList(issues: readonly Issue[]): HTMLElement {
  const list = el('ul', { className: 'issue-list' });
  for (const issue of issues) {
    list.append(el('li', { className: `issue-item issue-${issue.severity}`, text: issue.message }));
  }
  return list;
}

/**
 * Builds one speech-bubble `<li>` entry for the Agent room activity log.
 * @param event Emitted `AgentEvent`.
 * @returns Rendered list item element.
 */
export function buildLogEntry(event: AgentEvent): HTMLElement {
  const meta = AGENT_META[event.agent];
  const item = el('li', {
    className: `log-entry bubble bubble-${meta.cssKey} log-kind-${event.kind}`,
  });
  const avatar = el('span', {
    className: `agent-avatar agent-avatar-sm agent-avatar-${meta.cssKey}`,
    attrs: { 'aria-hidden': 'true' },
  });
  avatar.append(
    el('img', {
      className: 'agent-avatar-img',
      attrs: { src: meta.avatar, alt: '', width: '36', height: '36' },
    }),
  );
  const body = el('div', { className: 'log-body bubble-card' });
  const metaRow = el('div', { className: 'log-meta' });
  metaRow.append(el('span', { className: `log-agent log-agent-${meta.cssKey}`, text: meta.name }));
  if (event.workstream) {
    const label = event.round
      ? `${WORKSTREAM_LABELS[event.workstream]} · R${String(event.round)}`
      : WORKSTREAM_LABELS[event.workstream];
    metaRow.append(el('span', { className: 'chip', text: label }));
  }
  const stamp = buildStamp(event.kind);
  if (stamp) metaRow.append(stamp);
  body.append(metaRow, el('p', { className: 'log-message', text: event.message }));
  if (event.kind === 'reject' && event.issues && event.issues.length > 0) {
    body.append(buildIssueList(event.issues));
  }
  item.append(avatar, body);
  return item;
}
