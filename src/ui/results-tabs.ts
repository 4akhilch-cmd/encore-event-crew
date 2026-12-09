/**
 * @module ui/results-tabs
 * Tab panel builders for the Results view: Schedule timeline, Budget chart +
 * table, persistent Checklist, and Devil's Advocate Review trail.
 */
import { formatDateLong, isIsoDate } from '../core/dates';
import type {
  AgentEvent,
  BudgetLine,
  ChecklistItem,
  FinalPlan,
  ScheduleItem,
  SchedulePhase,
  Workstream,
} from '../core/types';
import { el, setCssVar } from './dom';
import { formatRupees, hashEventInput } from './format';

const PHASE_ORDER: readonly SchedulePhase[] = ['planning', 'booking', 'final-week', 'event-day'];

const PHASE_LABELS: Readonly<Record<SchedulePhase, string>> = {
  planning: 'Planning',
  booking: 'Booking',
  'final-week': 'Final week',
  'event-day': 'Event day',
};

const WORKSTREAM_LABELS: Readonly<Record<Workstream, string>> = {
  schedule: 'Schedule',
  budget: 'Budget',
  checklist: 'Checklist',
};

const STORAGE_PREFIX = 'encore:checklist:';
const PERCENT_MULTIPLIER = 100;

function safeFormatDate(iso: string): string {
  return isIsoDate(iso) ? formatDateLong(iso) : iso;
}

/** Builds the vertical Schedule timeline grouped by phase. */
export function buildSchedulePanel(items: readonly ScheduleItem[]): HTMLElement {
  const wrap = el('div', { className: 'schedule-phases' });
  for (const phase of PHASE_ORDER) {
    const group = items.filter((item) => item.phase === phase);
    if (group.length === 0) continue;
    const section = el('section', { className: 'phase-group' });
    section.append(el('h3', { className: 'phase-title', text: PHASE_LABELS[phase] }));
    const list = el('ol', { className: 'timeline' });
    for (const item of group) {
      const li = el('li', { className: 'timeline-item' });
      li.append(
        el('time', {
          className: 'timeline-date',
          text: safeFormatDate(item.date),
          attrs: { datetime: item.date },
        }),
        el('span', { className: 'timeline-title', text: item.title }),
      );
      list.append(li);
    }
    section.append(list);
    wrap.append(section);
  }
  return wrap;
}

function buildBudgetBars(lines: readonly BudgetLine[], total: number): HTMLElement {
  const list = el('ul', { className: 'budget-bars', attrs: { 'aria-label': 'Budget shares' } });
  const safeTotal = total > 0 ? total : 1;
  for (const line of lines) {
    const pct = Math.max(
      0,
      Math.min(PERCENT_MULTIPLIER, (line.amount / safeTotal) * PERCENT_MULTIPLIER),
    );
    const row = el('li', { className: 'budget-bar-row' });
    const head = el('div', { className: 'budget-bar-head' });
    head.append(
      el('span', { className: 'budget-bar-cat', text: line.category }),
      el('span', {
        className: 'budget-bar-val',
        text: `${formatRupees(line.amount)} (${pct.toFixed(1)}%)`,
      }),
    );
    const track = el('div', { className: 'budget-bar-track', attrs: { 'aria-hidden': 'true' } });
    const fill = el('div', { className: 'budget-bar-fill' });
    setCssVar(fill, '--bar-pct', `${pct.toFixed(2)}%`);
    track.append(fill);
    row.append(head, track);
    list.append(row);
  }
  return list;
}

function buildBudgetTable(lines: readonly BudgetLine[], total: number): HTMLElement {
  const scrollWrap = el('div', { className: 'table-scroll' });
  const table = el('table', { className: 'budget-table' });
  const thead = el('thead');
  const headRow = el('tr');
  headRow.append(
    el('th', { text: 'Category', attrs: { scope: 'col' } }),
    el('th', { text: 'Note', attrs: { scope: 'col' } }),
    el('th', { className: 'num', text: 'Share', attrs: { scope: 'col' } }),
    el('th', { className: 'num', text: 'Amount', attrs: { scope: 'col' } }),
  );
  thead.append(headRow);
  const tbody = el('tbody');
  const safeTotal = total > 0 ? total : 1;
  for (const line of lines) {
    const pct = ((line.amount / safeTotal) * PERCENT_MULTIPLIER).toFixed(1);
    const tr = el('tr');
    tr.append(
      el('td', { className: 'cell-strong', text: line.category }),
      el('td', { className: 'cell-muted', text: line.note }),
      el('td', { className: 'num mono', text: `${pct}%` }),
      el('td', { className: 'num mono', text: formatRupees(line.amount) }),
    );
    tbody.append(tr);
  }
  const tfoot = el('tfoot');
  const totalRow = el('tr');
  totalRow.append(
    el('th', { text: 'Total', attrs: { scope: 'row', colspan: '2' } }),
    el('td', { className: 'num mono', text: '100.0%' }),
    el('td', { className: 'num mono cell-strong', text: formatRupees(total) }),
  );
  tfoot.append(totalRow);
  table.append(thead, tbody, tfoot);
  scrollWrap.append(table);
  return scrollWrap;
}

/** Builds the Budget tab panel with horizontal bars and exact-sum table. */
export function buildBudgetPanel(lines: readonly BudgetLine[]): HTMLElement {
  const wrap = el('div', { className: 'budget-panel' });
  const total = lines.reduce((sum, line) => sum + line.amount, 0);
  wrap.append(buildBudgetBars(lines, total), buildBudgetTable(lines, total));
  return wrap;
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
    // Ignore storage quota or private-mode errors.
  }
}

function buildChecklistRow(
  item: ChecklistItem,
  index: number,
  isChecked: boolean,
  onToggle: (checked: boolean) => void,
): HTMLElement {
  const id = `chk-item-${String(index)}-${item.id}`;
  const li = el('li', { className: isChecked ? 'checklist-item is-done' : 'checklist-item' });
  const checkbox = el('input', {
    className: 'checklist-box',
    id,
    attrs: { type: 'checkbox' },
  });
  checkbox.checked = isChecked;
  const label = el('label', { className: 'checklist-label', text: item.text, attrs: { for: id } });
  const due = el('time', {
    className: 'checklist-due',
    text: `Due ${safeFormatDate(item.dueDate)}`,
    attrs: { datetime: item.dueDate },
  });
  checkbox.addEventListener('change', () => {
    li.classList.toggle('is-done', checkbox.checked);
    onToggle(checkbox.checked);
  });
  li.append(checkbox, label, due);
  return li;
}

/** Builds the interactive Checklist panel persisted in localStorage by input hash. */
export function buildChecklistPanel(plan: FinalPlan): HTMLElement {
  const wrap = el('div', { className: 'checklist-panel' });
  const storageKey = `${STORAGE_PREFIX}${hashEventInput(plan.input)}`;
  const checked = loadCheckedIds(storageKey);
  const total = plan.checklist.length;

  const progress = el('p', {
    className: 'checklist-progress',
    attrs: { 'aria-live': 'polite' },
  });
  const updateProgress = (): void => {
    const done = plan.checklist.filter((item) => checked.has(item.id)).length;
    progress.textContent = `${String(done)} / ${String(total)} done`;
  };
  updateProgress();

  const list = el('ul', { className: 'checklist-list' });
  plan.checklist.forEach((item, index) => {
    list.append(
      buildChecklistRow(item, index, checked.has(item.id), (isDone) => {
        if (isDone) checked.add(item.id);
        else checked.delete(item.id);
        saveCheckedIds(storageKey, checked);
        updateProgress();
      }),
    );
  });
  wrap.append(progress, list);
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
  li.append(head, el('p', { className: 'trail-message', text: event.message }));
  if (event.issues && event.issues.length > 0) {
    const issues = el('ul', { className: 'issue-list' });
    for (const issue of event.issues) {
      issues.append(
        el('li', { className: `issue-item issue-${issue.severity}`, text: issue.message }),
      );
    }
    li.append(issues);
  }
  return li;
}

/** Builds the Devil's Advocate Review trail showing every reject, revise, and repair. */
export function buildReviewTrailPanel(plan: FinalPlan): HTMLElement {
  const wrap = el('div', { className: 'trail-panel' });
  const trailEvents = plan.events.filter(
    (ev) => ev.kind === 'reject' || ev.kind === 'revise' || ev.kind === 'repair',
  );
  if (trailEvents.length === 0) {
    wrap.append(
      el('p', {
        className: 'trail-empty',
        text: "All three workstreams passed Devil's Advocate checks on round 1 with zero send-backs.",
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
