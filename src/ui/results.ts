/**
 * @module ui/results
 * Tabbed Results section with a summary strip, keyboard-accessible ARIA
 * tablist (ArrowLeft / ArrowRight / Home / End), and an optional export bar slot.
 */
import { daysBetween, formatDateLong, isIsoDate } from '../core/dates';
import type { FinalPlan, Source } from '../core/types';
import { clear, el } from './dom';
import { formatEventType, formatRupees } from './format';
import {
  buildBudgetPanel,
  buildChecklistPanel,
  buildReviewTrailPanel,
  buildSchedulePanel,
} from './results-tabs';

type TabKey = 'schedule' | 'budget' | 'checklist' | 'trail';

interface TabDef {
  readonly key: TabKey;
  readonly label: string;
}

const TABS: readonly TabDef[] = [
  { key: 'schedule', label: 'Schedule' },
  { key: 'budget', label: 'Budget' },
  { key: 'checklist', label: 'Checklist' },
  { key: 'trail', label: 'Review trail' },
];

/** Controller returned by `createResultsView` to render or hide a finished plan. */
export interface ResultsViewHandle {
  readonly section: HTMLElement;
  show(plan: FinalPlan, exportBar?: HTMLElement): void;
  hide(): void;
}

function formatSourceLabel(source: Source | 'mixed'): string {
  if (source === 'ai') return 'Gemini';
  if (source === 'mixed') return 'Gemini + Rules';
  return 'Offline rules';
}

function computeTotalRounds(plan: FinalPlan): number {
  const maxRevisions = Math.max(plan.rounds.schedule, plan.rounds.budget, plan.rounds.checklist);
  return 1 + maxRevisions;
}

function buildSummaryStrip(plan: FinalPlan): HTMLElement {
  const strip = el('div', { className: 'summary-strip' });
  const dateText = isIsoDate(plan.input.eventDate)
    ? formatDateLong(plan.input.eventDate)
    : plan.input.eventDate;
  const days =
    isIsoDate(plan.input.today) && isIsoDate(plan.input.eventDate)
      ? Math.max(0, daysBetween(plan.input.today, plan.input.eventDate))
      : 0;
  const daysLabel = days === 0 ? 'Today' : `${String(days)} days to go`;
  const rounds = computeTotalRounds(plan);
  const roundsLabel = `Reviewed in ${String(rounds)} ${rounds === 1 ? 'round' : 'rounds'}`;

  const facts: readonly string[] = [
    formatEventType(plan.input.eventType),
    dateText,
    daysLabel,
    `${String(plan.input.guests)} guests`,
    formatRupees(plan.input.budget),
    roundsLabel,
  ];
  const list = el('ul', { className: 'summary-facts', attrs: { 'aria-label': 'Event summary' } });
  for (const fact of facts) {
    list.append(el('li', { className: 'summary-fact', text: fact }));
  }
  const sourceBadge = el('span', {
    className: `source-badge source-${plan.source}`,
    text: formatSourceLabel(plan.source),
  });
  strip.append(list, sourceBadge);
  return strip;
}

function buildTabPair(
  tab: TabDef,
  index: number,
  content: HTMLElement,
  onSelect: (idx: number, focus: boolean) => void,
  count: number,
): { readonly btn: HTMLButtonElement; readonly panel: HTMLElement } {
  const tabId = `tab-${tab.key}`;
  const panelId = `panel-${tab.key}`;
  const btn = el('button', {
    className: 'tab-btn',
    id: tabId,
    text: tab.label,
    attrs: {
      type: 'button',
      role: 'tab',
      'aria-selected': String(index === 0),
      'aria-controls': panelId,
      tabindex: index === 0 ? '0' : '-1',
    },
  });
  btn.addEventListener('click', () => {
    onSelect(index, false);
  });
  btn.addEventListener('keydown', (ev) => {
    handleTabKeydown(ev, index, count, onSelect);
  });
  const panel = el('div', {
    className: 'tabpanel',
    id: panelId,
    attrs: { role: 'tabpanel', 'aria-labelledby': tabId },
  });
  panel.hidden = index !== 0;
  panel.append(content);
  return { btn, panel };
}

function buildTabSet(plan: FinalPlan): {
  readonly tablist: HTMLElement;
  readonly panelsWrap: HTMLElement;
} {
  const tablist = el('div', {
    className: 'tablist',
    attrs: { role: 'tablist', 'aria-label': 'Event plan sections' },
  });
  const panelsWrap = el('div', { className: 'tabpanels' });
  const tabButtons: HTMLButtonElement[] = [];
  const panelNodes: HTMLElement[] = [];
  const contents: Readonly<Record<TabKey, HTMLElement>> = {
    schedule: buildSchedulePanel(plan.schedule),
    budget: buildBudgetPanel(plan.budget),
    checklist: buildChecklistPanel(plan),
    trail: buildReviewTrailPanel(plan),
  };

  const activate = (nextIndex: number, moveFocus: boolean): void => {
    tabButtons.forEach((btn, i) => {
      const active = i === nextIndex;
      btn.setAttribute('aria-selected', String(active));
      btn.tabIndex = active ? 0 : -1;
      const panel = panelNodes[i];
      if (panel) panel.hidden = !active;
    });
    if (moveFocus) tabButtons[nextIndex]?.focus();
  };

  TABS.forEach((tab, index) => {
    const { btn, panel } = buildTabPair(tab, index, contents[tab.key], activate, TABS.length);
    tabButtons.push(btn);
    panelNodes.push(panel);
    tablist.append(btn);
    panelsWrap.append(panel);
  });

  return { tablist, panelsWrap };
}

function handleTabKeydown(
  ev: KeyboardEvent,
  index: number,
  count: number,
  activate: (nextIndex: number, moveFocus: boolean) => void,
): void {
  if (ev.key === 'ArrowRight') {
    ev.preventDefault();
    activate((index + 1) % count, true);
  } else if (ev.key === 'ArrowLeft') {
    ev.preventDefault();
    activate((index - 1 + count) % count, true);
  } else if (ev.key === 'Home') {
    ev.preventDefault();
    activate(0, true);
  } else if (ev.key === 'End') {
    ev.preventDefault();
    activate(count - 1, true);
  }
}

/** Creates the Results panel container. Initially hidden until a plan finishes. */
export function createResultsView(): ResultsViewHandle {
  const section = el('section', {
    className: 'panel results-panel is-hidden',
    attrs: { 'aria-labelledby': 'results-heading' },
  });

  return {
    section,
    hide() {
      section.classList.add('is-hidden');
      clear(section);
    },
    show(plan: FinalPlan, exportBar?: HTMLElement) {
      clear(section);
      const topRow = el('div', { className: 'results-header' });
      topRow.append(
        el('h2', { className: 'panel-heading', id: 'results-heading', text: 'Your event plan' }),
      );
      if (exportBar) topRow.append(exportBar);
      const { tablist, panelsWrap } = buildTabSet(plan);
      section.append(topRow, buildSummaryStrip(plan), tablist, panelsWrap);
      section.classList.remove('is-hidden');
    },
  };
}
