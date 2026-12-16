/**
 * @module ui/agent-log
 * Pure DOM builders for chat-style Agent room log entries, role-tinted bubbles,
 * compact approved/repaired rows with icons, and rejection issue lists.
 */
import type { AgentEvent, AgentEventKind, Issue } from '../core/types';
import { buildUtsavIcon, type UtsavIconName } from './ag3/icons';
import { AGENT_META, WORKSTREAM_LABELS } from './constants';
import { el } from './dom';

interface StampDef {
  readonly className: string;
  readonly label: string;
  readonly icon?: UtsavIconName;
}

const STAMP_MAP: Readonly<Partial<Record<AgentEventKind, StampDef>>> = {
  reject: { className: 'stamp stamp-reject', label: 'Sent back' },
  approve: { className: 'stamp stamp-approve', label: 'Approved', icon: 'check' },
  repair: { className: 'stamp stamp-repair', label: 'Repaired by rules', icon: 'wrench' },
  fallback: { className: 'stamp stamp-fallback', label: 'Offline rules' },
};

const COMPACT_KINDS = new Set<AgentEventKind>(['approve', 'repair']);

/**
 * Builds a status pill badge for reject, approve, repair, or fallback events.
 *
 * @param kind - Event kind.
 * @returns Pill element, or `null` for non-stamped kinds.
 */
export function buildStamp(kind: AgentEventKind): HTMLElement | null {
  const def = STAMP_MAP[kind];
  if (!def) return null;
  const pill = el('span', { className: def.className });
  if (def.icon) pill.append(buildUtsavIcon(def.icon, 'utsav-icon utsav-icon-xs'));
  pill.append(el('span', { text: def.label }));
  return pill;
}

/**
 * Builds a semantic `<ul>` list of Devil's Advocate issues.
 *
 * @param issues - Issues attached to an event.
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
 * Builds one chat-style `<li>` entry for the Agent room activity log.
 * Approved and repaired rows render as compact icon-led rows.
 *
 * @param event - Emitted `AgentEvent`.
 * @returns Rendered list item element.
 */
export function buildLogEntry(event: AgentEvent): HTMLElement {
  const meta = AGENT_META[event.agent];
  const compact = COMPACT_KINDS.has(event.kind);
  const item = el('li', {
    className: compact
      ? `log-entry log-entry-compact bubble bubble-${meta.cssKey} log-kind-${event.kind}`
      : `log-entry bubble bubble-${meta.cssKey} log-kind-${event.kind}`,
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
