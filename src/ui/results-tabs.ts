/**
 * @module ui/results-tabs
 * Keyboard-accessible ARIA tablist and tabpanel builder for the Results view
 * (ArrowLeft / ArrowRight / Home / End navigation).
 */
import type { FinalPlan } from '../core/types';
import { el } from './dom';
import { buildChecklistPanel, buildReviewTrailPanel } from './tab-checklist-trail';
import { buildBudgetPanel, buildSchedulePanel } from './tab-schedule-budget';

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

/** Handles ARIA tablist keyboard navigation (ArrowLeft, ArrowRight, Home, End). */
function handleTabKeydown(
  ev: KeyboardEvent,
  index: number,
  count: number,
  activate: (nextIndex: number, moveFocus: boolean) => void,
): void {
  const nextMap: Readonly<Record<string, number>> = {
    ArrowRight: (index + 1) % count,
    ArrowLeft: (index - 1 + count) % count,
    Home: 0,
    End: count - 1,
  };
  const target = nextMap[ev.key];
  if (target !== undefined) {
    ev.preventDefault();
    activate(target, true);
  }
}

/** Builds one ARIA tab button and its corresponding tabpanel container. */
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

/**
 * Builds the four-tab Schedule / Budget / Checklist / Review-trail DOM nodes.
 *
 * @param plan - Completed {@link FinalPlan} to render across the four panels.
 * @returns The `tablist` element and `panelsWrap` container.
 */
export function buildTabSet(plan: FinalPlan): {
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
    budget: buildBudgetPanel(plan),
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
