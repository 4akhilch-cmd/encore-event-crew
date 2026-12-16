/**
 * @module ui/agent-log
 * Pure DOM builders for WhatsApp-style Agent room group chat bubbles,
 * consecutive-sender grouping, send-back/fix reply quotes with rupee diffs,
 * centred system pills, and issue lists.
 */
import type { AgentEvent, AgentEventKind, Issue } from '../core/types';
import { appendRupeeDiffNodes } from './ag2/rupee-diff';
import { buildUtsavIcon, type UtsavIconName } from './ag3/icons';
import { AGENT_META, mapCrewDisplayText, WORKSTREAM_LABELS } from './constants';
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

/** Optional grouping, timestamp, and reply-quote context for a group-chat bubble. */
export interface LogEntryContext {
  readonly grouped?: boolean;
  readonly elapsedLabel?: string;
  readonly quotedObjection?: string;
}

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
  if (
    def.icon &&
    typeof document !== 'undefined' &&
    typeof document.createElementNS === 'function'
  ) {
    pill.append(buildUtsavIcon(def.icon, 'utsav-icon utsav-icon-xs'));
  }
  pill.append(el('span', { text: def.label }));
  return pill;
}

/**
 * Builds a semantic `<ul>` list of Mausi's objection issues.
 *
 * @param issues - Issues attached to an event.
 * @returns List element containing each issue message.
 */
export function buildIssueList(issues: readonly Issue[]): HTMLElement {
  const list = el('ul', { className: 'issue-list' });
  for (const issue of issues) {
    list.append(
      el('li', {
        className: `issue-item issue-${issue.severity}`,
        text: mapCrewDisplayText(issue.message),
      }),
    );
  }
  return list;
}

/**
 * Builds a centred system pill for round changes ("Round 2") or final verdict.
 *
 * @param text - Short system announcement text.
 * @param isVerdict - Whether this pill highlights the final verdict.
 * @returns List item element styled as a centred pill.
 */
export function buildSystemPill(text: string, isVerdict = false): HTMLElement {
  const li = el('li', {
    className: isVerdict ? 'chat-system-row chat-system-verdict' : 'chat-system-row',
  });
  li.append(el('span', { className: 'chat-system-pill', text }));
  return li;
}

function formatChatStamp(event: AgentEvent, elapsedLabel?: string): string {
  const roundPart = event.round ? `R${String(event.round)}` : '';
  const timePart = elapsedLabel ?? '';
  if (roundPart && timePart) return `${roundPart} · ${timePart}`;
  return roundPart || timePart;
}

function buildQuoteBlock(kind: 'reject' | 'fix', label: string, text: string): HTMLElement {
  const quote = el('div', {
    className: kind === 'reject' ? 'chat-quote chat-quote-sindoor' : 'chat-quote chat-quote-fix',
  });
  quote.append(
    el('span', { className: 'chat-quote-label', text: label }),
    el('p', { className: 'chat-quote-text', text: mapCrewDisplayText(text) }),
  );
  return quote;
}

function buildBubbleMessage(event: AgentEvent): HTMLParagraphElement {
  const msgEl = el('p', { className: 'log-message' });
  const mappedMsg = mapCrewDisplayText(event.message);
  if (event.kind === 'revise' || event.kind === 'repair') {
    if (typeof document !== 'undefined' && typeof document.createElementNS === 'function') {
      msgEl.append(buildUtsavIcon('check', 'utsav-icon utsav-icon-xs chat-fix-check'));
    }
    appendRupeeDiffNodes(msgEl, mappedMsg);
  } else {
    msgEl.textContent = mappedMsg;
  }
  return msgEl;
}

function buildBubbleBody(event: AgentEvent, ctx: LogEntryContext): HTMLElement {
  const meta = AGENT_META[event.agent];
  const body = el('div', { className: 'log-body bubble-card' });
  const metaRow = el('div', { className: 'log-meta' });
  if (!ctx.grouped) {
    metaRow.append(
      el('span', { className: `log-agent log-agent-${meta.cssKey}`, text: meta.name }),
    );
  }
  if (event.workstream) {
    metaRow.append(el('span', { className: 'chip', text: WORKSTREAM_LABELS[event.workstream] }));
  }
  const stamp = buildStamp(event.kind);
  if (stamp) metaRow.append(stamp);
  const timeStamp = formatChatStamp(event, ctx.elapsedLabel);
  if (timeStamp) metaRow.append(el('span', { className: 'chat-time mono', text: timeStamp }));
  body.append(metaRow);

  if ((event.kind === 'revise' || event.kind === 'repair') && ctx.quotedObjection) {
    body.append(
      buildQuoteBlock('fix', `${AGENT_META['devils-advocate'].name} flagged`, ctx.quotedObjection),
    );
  }
  if (event.kind === 'reject' && event.issues?.[0]) {
    body.append(buildQuoteBlock('reject', 'Objection', event.issues[0].message));
  }
  body.append(buildBubbleMessage(event));
  if (event.kind === 'reject' && event.issues && event.issues.length > 1) {
    body.append(buildIssueList(event.issues.slice(1)));
  }
  return body;
}

/**
 * Builds one WhatsApp-style `<li>` group-chat entry for the Agent room log.
 * Consecutive messages from the same agent omit the repeated avatar.
 *
 * @param event - Emitted `AgentEvent`.
 * @param ctx - Optional grouping, timestamp, and reply-quote context.
 * @returns Rendered list item element.
 */
export function buildLogEntry(event: AgentEvent, ctx: LogEntryContext = {}): HTMLElement {
  const meta = AGENT_META[event.agent];
  const compact = COMPACT_KINDS.has(event.kind);
  const classes = ['log-entry', 'bubble', `bubble-${meta.cssKey}`, `log-kind-${event.kind}`];
  if (compact) classes.push('log-entry-compact');
  if (ctx.grouped) classes.push('log-entry-grouped');
  const item = el('li', { className: classes.join(' ') });
  const avatarSlot = ctx.grouped
    ? el('span', { className: 'chat-avatar-spacer', attrs: { 'aria-hidden': 'true' } })
    : el('span', {
        className: `agent-monogram agent-monogram-sm agent-monogram-${meta.cssKey}`,
        text: meta.monogram,
        attrs: { 'aria-hidden': 'true' },
      });
  item.append(avatarSlot, buildBubbleBody(event, ctx));
  return item;
}
