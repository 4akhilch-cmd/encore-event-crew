/**
 * @module ui/results-tabs
 * Keyboard-accessible ARIA tablist and tabpanel builder for the Results view
 * (ArrowLeft / ArrowRight / Home / End navigation).
 */
import type { FinalPlan } from '../core/types';
import { el } from './dom';
import { buildChecklistPanel, buildReviewTrailPanel } from './tab-checklist-trail';
import { buildBudgetPanel, buildSchedulePanel } from './tab-schedule-budget';
import { TOOL_TABS } from './tools';

interface TabDef {
  readonly key: string;
  readonly label: string;
}

const CORE_TABS: readonly (TabDef & { build(plan: FinalPlan): HTMLElement })[] = [
  { key: 'schedule', label: 'Schedule', build: (plan) => buildSchedulePanel(plan.schedule) },
  { key: 'budget', label: 'Budget', build: buildBudgetPanel },
  { key: 'checklist', label: 'Checklist', build: buildChecklistPanel },
  { key: 'trail', label: 'Review trail', build: buildReviewTrailPanel },
];

/** Core tabs followed by every registered tool tab. */
const TABS = [...CORE_TABS, ...TOOL_TABS];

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

function safeBuildTab(tab: { build(plan: FinalPlan): HTMLElement }, plan: FinalPlan): HTMLElement {
  try {
    return tab.build(plan);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to render this tool tab.';
    return el('p', { className: 'state-error', text: `Tool unavailable: ${msg}` });
  }
}

/**
 * Builds the Schedule / Budget / Checklist / Review-trail tabs plus every registered tool tab.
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
  const activate = (nextIndex: number, moveFocus: boolean): void => {
    tabButtons.forEach((btn, i) => {
      const active = i === nextIndex;
      btn.setAttribute('aria-selected', String(active));
      btn.tabIndex = active ? 0 : -1;
      const panel = panelNodes[i];
      if (panel) panel.hidden = !active;
    });
    const activeBtn = tabButtons[nextIndex];
    if (activeBtn) {
      activeBtn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
      if (moveFocus) activeBtn.focus();
    }
  };
  TABS.forEach((tab, index) => {
    const { btn, panel } = buildTabPair(tab, index, safeBuildTab(tab, plan), activate, TABS.length);
    tabButtons.push(btn);
    panelNodes.push(panel);
    tablist.append(btn);
    panelsWrap.append(panel);
  });
  return { tablist, panelsWrap };
}
