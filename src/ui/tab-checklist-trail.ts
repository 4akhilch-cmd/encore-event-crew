/**
 * @module ui/tab-checklist-trail
 * Pure DOM builders for the persistent Checklist tab (with 7-day countdown and
 * overdue highlights) and the Devil's Advocate Review trail tab.
 */
import { formatDateLong, isIsoDate } from '../core/dates';
import type { AgentEvent, ChecklistItem, FinalPlan } from '../core/types';
import { buildIssueList } from './agent-log';
import { mapCrewDisplayText, UI, WORKSTREAM_LABELS } from './constants';
import { el, setCssVar } from './dom';
import { buildDiyas } from './festive';
import { hashEventInput } from './format';
import { classifyChecklistDue } from './insights';

function safeFormatDate(iso: string): string {
  return isIsoDate(iso) ? formatDateLong(iso) : iso;
}

function loadCheckedIds(storageKey: string): Set<string> {
  try {
    const raw = globalThis.localStorage.getItem(storageKey);
    if (!raw) return new Set();
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return new Set(parsed.filter((v): v is string => typeof v === 'string'));
    }
  } catch {
    return new Set();
  }
  return new Set();
}

function saveCheckedIds(storageKey: string, checked: ReadonlySet<string>): void {
  try {
    globalThis.localStorage.setItem(storageKey, JSON.stringify([...checked]));
  } catch {
    // Ignore storage quota or private-mode restrictions.
  }
}

function buildChecklistRow(
  item: ChecklistItem,
  index: number,
  today: string,
  isChecked: boolean,
  onToggle: (checked: boolean) => void,
): HTMLElement {
  const id = `chk-item-${String(index)}-${item.id}`;
  const dueStatus = classifyChecklistDue(item.dueDate, today);
  const classes = ['checklist-item', `checklist-${dueStatus.urgency}`];
  if (isChecked) classes.push('is-done');
  const li = el('li', { className: classes.join(' ') });
  const checkbox = el('input', { className: 'checklist-box', id, attrs: { type: 'checkbox' } });
  checkbox.checked = isChecked;
  const label = el('label', { className: 'checklist-label', text: item.text, attrs: { for: id } });
  const dueMeta = el('span', { className: 'checklist-meta' });
  if (dueStatus.badgeText) {
    dueMeta.append(
      el('span', {
        className: `due-badge due-badge-${dueStatus.urgency}`,
        text: dueStatus.badgeText,
      }),
    );
  }
  dueMeta.append(
    el('time', {
      className: 'checklist-due',
      text: `Due ${safeFormatDate(item.dueDate)}`,
      attrs: { datetime: item.dueDate },
    }),
  );
  checkbox.addEventListener('change', () => {
    li.classList.toggle('is-done', checkbox.checked);
    onToggle(checkbox.checked);
  });
  const diya = el('span', { className: 'checklist-done-diya', attrs: { 'aria-hidden': 'true' } });
  diya.append(buildDiyas('checklist-diya-svg'));
  li.append(checkbox, diya, label, dueMeta);
  return li;
}

/**
 * Builds the interactive Checklist panel persisted in localStorage by input hash.
 * @param plan Finished event plan.
 * @returns Checklist panel element with progress indicator and due countdowns.
 */
export function buildChecklistPanel(plan: FinalPlan): HTMLElement {
  const wrap = el('div', { className: 'checklist-panel' });
  const storageKey = `${UI.checklistStoragePrefix}${hashEventInput(plan.input)}`;
  const checked = loadCheckedIds(storageKey);
  const total = plan.checklist.length;
  const header = el('div', { className: 'checklist-progress-card' });
  const progress = el('p', { className: 'checklist-progress', attrs: { 'aria-live': 'polite' } });
  const track = el('div', {
    className: 'checklist-progress-track',
    attrs: { 'aria-hidden': 'true' },
  });
  const fill = el('div', { className: 'checklist-progress-fill' });
  track.append(fill);
  header.append(progress, track);

  const updateProgress = (): void => {
    const done = plan.checklist.filter((item) => checked.has(item.id)).length;
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;
    progress.textContent = `${String(done)} / ${String(total)} · ${String(done)} of ${String(total)} done`;
    setCssVar(fill, '--progress-pct', `${String(pct)}%`);
  };
  updateProgress();
  const list = el('ul', { className: 'checklist-list' });
  plan.checklist.forEach((item, index) => {
    list.append(
      buildChecklistRow(item, index, plan.input.today, checked.has(item.id), (isDone) => {
        if (isDone) checked.add(item.id);
        else checked.delete(item.id);
        saveCheckedIds(storageKey, checked);
        updateProgress();
      }),
    );
  });
  wrap.append(header, list);
  return wrap;
}

function buildTrailEntry(event: AgentEvent): HTMLElement {
  const li = el('li', { className: `trail-item trail-kind-${event.kind}` });
  const head = el('div', { className: 'trail-head' });
  const badgeText =
    event.kind === 'reject'
      ? 'SENT BACK'
      : event.kind === 'revise'
        ? 'REVISED'
        : 'REPAIRED BY RULES';
  const badgeClass =
    event.kind === 'reject'
      ? 'stamp stamp-reject'
      : event.kind === 'revise'
        ? 'stamp stamp-approve'
        : 'stamp stamp-repair';
  head.append(el('span', { className: badgeClass, text: badgeText }));
  if (event.workstream) {
    head.append(el('span', { className: 'chip', text: WORKSTREAM_LABELS[event.workstream] }));
  }
  if (event.round) {
    head.append(el('span', { className: 'chip', text: `Round ${String(event.round)}` }));
  }
  li.append(head, el('p', { className: 'trail-message', text: mapCrewDisplayText(event.message) }));
  if (event.issues && event.issues.length > 0) {
    li.append(buildIssueList(event.issues));
  }
  return li;
}

/**
 * Builds the Devil's Advocate Review trail showing every reject, revise, and repair.
 * @param plan Finished event plan.
 * @returns Review trail container element.
 */
export function buildReviewTrailPanel(plan: FinalPlan): HTMLElement {
  const wrap = el('div', { className: 'trail-panel' });
  const trailEvents = plan.events.filter(
    (ev) => ev.kind === 'reject' || ev.kind === 'revise' || ev.kind === 'repair',
  );
  if (trailEvents.length === 0) {
    wrap.append(
      el('p', {
        className: 'trail-empty',
        text: 'All three workstreams passed Mausi checks on round 1 with zero send-backs.',
      }),
    );
    return wrap;
  }
  const list = el('ol', { className: 'trail-list' });
  for (const ev of trailEvents) {
    list.append(buildTrailEntry(ev));
  }
  wrap.append(list);
  return wrap;
}
