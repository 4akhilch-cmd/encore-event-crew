/**
 * @module ui/results-tabs
 * Keyboard-accessible ARIA tablist and tabpanel builder for the Results view
 * with 4 labelled groups ("The plan", "Proof", "Risks", "Make it happen"),
 * sticky mobile segmented group navigation, and lazy panel construction for
 * tool tabs (caching on first activation while keeping the core 4 eager).
 */
import type { FinalPlan } from '../core/types';
import { EAGER_TAB_KEYS, groupTabs, type PopulatedTabGroup } from './ag2/tab-groups';
import { el } from './dom';
import { buildChecklistPanel, buildReviewTrailPanel } from './tab-checklist-trail';
import { buildBudgetPanel, buildSchedulePanel } from './tab-schedule-budget';
import { TOOL_TABS } from './tools';

interface TabEntry {
  readonly key: string;
  readonly label: string;
  build(plan: FinalPlan): HTMLElement;
}

const CORE_TABS: readonly TabEntry[] = [
  { key: 'schedule', label: 'Schedule', build: (plan) => buildSchedulePanel(plan.schedule) },
  { key: 'budget', label: 'Budget', build: buildBudgetPanel },
  { key: 'checklist', label: 'Checklist', build: buildChecklistPanel },
  { key: 'trail', label: 'Review trail', build: buildReviewTrailPanel },
];

function handleTabKeydown(
  ev: KeyboardEvent,
  index: number,
  count: number,
  activate: (nextIndex: number, moveFocus: boolean) => void,
): void {
  const nextMap: Readonly<Record<string, number>> = {
    ArrowRight: (index + 1) % count,
    ArrowDown: (index + 1) % count,
    ArrowLeft: (index - 1 + count) % count,
    ArrowUp: (index - 1 + count) % count,
    Home: 0,
    End: count - 1,
  };
  const target = nextMap[ev.key];
  if (target !== undefined) {
    ev.preventDefault();
    activate(target, true);
  }
}

function safeBuildTab(tab: TabEntry, plan: FinalPlan): HTMLElement {
  try {
    return tab.build(plan);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to render this tool tab.';
    return el('p', { className: 'state-error', text: `Tool unavailable: ${msg}` });
  }
}

function buildGroupNav(
  groups: readonly PopulatedTabGroup<TabEntry>[],
  groupFirstIndex: ReadonlyMap<string, number>,
  onJump: (firstIdx: number) => void,
): { readonly nav: HTMLElement; readonly buttons: Map<string, HTMLButtonElement> } {
  const nav = el('div', {
    className: 'tab-group-nav',
    attrs: { role: 'group', 'aria-label': 'Jump to tab group' },
  });
  const buttons = new Map<string, HTMLButtonElement>();
  groups.forEach((group, gIdx) => {
    const btn = el('button', {
      className: 'tab-group-pill',
      text: group.label,
      attrs: { type: 'button', 'aria-pressed': String(gIdx === 0) },
    });
    btn.addEventListener('click', () => {
      const idx = groupFirstIndex.get(group.id);
      if (idx !== undefined) onJump(idx);
    });
    buttons.set(group.id, btn);
    nav.append(btn);
  });
  return { nav, buttons };
}

function buildTabButton(
  tab: TabEntry,
  index: number,
  total: number,
  onSelect: (idx: number, focus: boolean) => void,
): HTMLButtonElement {
  const btn = el('button', {
    className: 'tab-btn',
    id: `tab-${tab.key}`,
    text: tab.label,
    attrs: {
      type: 'button',
      role: 'tab',
      'aria-selected': String(index === 0),
      'aria-controls': `panel-${tab.key}`,
      tabindex: index === 0 ? '0' : '-1',
    },
  });
  btn.addEventListener('click', () => {
    onSelect(index, false);
  });
  btn.addEventListener('keydown', (ev) => {
    handleTabKeydown(ev, index, total, onSelect);
  });
  return btn;
}

function buildTabSlot(
  tab: TabEntry,
  index: number,
  plan: FinalPlan,
  total: number,
  onSelect: (idx: number, focus: boolean) => void,
): {
  readonly btn: HTMLButtonElement;
  readonly panel: HTMLElement;
  readonly ensureBuilt: () => void;
} {
  const btn = buildTabButton(tab, index, total, onSelect);
  const panel = el('div', {
    className: 'tabpanel',
    id: `panel-${tab.key}`,
    attrs: { role: 'tabpanel', 'aria-labelledby': `tab-${tab.key}` },
  });
  panel.hidden = index !== 0;
  let built = false;
  const ensureBuilt = (): void => {
    if (built) return;
    built = true;
    panel.append(safeBuildTab(tab, plan));
  };
  if (index === 0 || EAGER_TAB_KEYS.has(tab.key)) ensureBuilt();
  return { btn, panel, ensureBuilt };
}

interface TabRegistryState {
  readonly tabButtons: HTMLButtonElement[];
  readonly panelNodes: HTMLElement[];
  readonly ensureFns: (() => void)[];
  readonly tabGroupByIndex: string[];
  readonly groupFirstIndex: Map<string, number>;
  readonly groupRows: Map<string, HTMLElement>;
}

function createGroupRow(group: PopulatedTabGroup<TabEntry>): HTMLElement {
  const row = el('div', {
    className: `tab-group-row tab-group-${group.id}`,
    attrs: { role: 'presentation' },
  });
  row.append(
    el('span', {
      className: 'tab-group-sep',
      text: group.label,
      attrs: { role: 'presentation', 'aria-hidden': 'true' },
    }),
  );
  return row;
}

function populateGroups(
  groups: readonly PopulatedTabGroup<TabEntry>[],
  plan: FinalPlan,
  tablist: HTMLElement,
  panelsWrap: HTMLElement,
  activate: (idx: number, focus: boolean) => void,
): TabRegistryState {
  const totalCount = groups.reduce((sum, g) => sum + g.tabs.length, 0);
  const state: TabRegistryState = {
    tabButtons: [],
    panelNodes: [],
    ensureFns: [],
    tabGroupByIndex: [],
    groupFirstIndex: new Map(),
    groupRows: new Map(),
  };
  let idx = 0;
  for (const group of groups) {
    state.groupFirstIndex.set(group.id, idx);
    const row = createGroupRow(group);
    if (idx === 0) row.classList.add('is-active-group');
    state.groupRows.set(group.id, row);
    for (const tab of group.tabs) {
      const slot = buildTabSlot(tab, idx, plan, totalCount, activate);
      state.tabButtons.push(slot.btn);
      state.panelNodes.push(slot.panel);
      state.ensureFns.push(slot.ensureBuilt);
      state.tabGroupByIndex.push(group.id);
      row.append(slot.btn);
      panelsWrap.append(slot.panel);
      idx += 1;
    }
    tablist.append(row);
  }
  return state;
}

function syncActiveGroup(
  state: TabRegistryState,
  groupButtons: ReadonlyMap<string, HTMLButtonElement>,
  nextIndex: number,
): void {
  const activeGroup = state.tabGroupByIndex[nextIndex];
  groupButtons.forEach((pill, gId) => {
    pill.setAttribute('aria-pressed', String(gId === activeGroup));
  });
  state.groupRows.forEach((row, gId) => {
    row.classList.toggle('is-active-group', gId === activeGroup);
  });
}

/**
 * Builds the grouped, lazy-mounted Results tablist, sticky group jumper, and tabpanels.
 *
 * @param plan - Completed {@link FinalPlan} to render across the panels.
 * @returns The `groupNav`, `tablist`, and `panelsWrap` containers.
 */
export function buildTabSet(plan: FinalPlan): {
  readonly groupNav: HTMLElement;
  readonly tablist: HTMLElement;
  readonly panelsWrap: HTMLElement;
} {
  const groups = groupTabs<TabEntry>([...CORE_TABS, ...TOOL_TABS]);
  const tablist = el('div', {
    className: 'tablist',
    attrs: { role: 'tablist', 'aria-label': 'Event plan sections' },
  });
  const panelsWrap = el('div', { className: 'tabpanels' });
  let groupButtons = new Map<string, HTMLButtonElement>();
  let state: TabRegistryState | null = null;

  const activate = (nextIndex: number, moveFocus: boolean): void => {
    if (!state) return;
    state.ensureFns[nextIndex]?.();
    state.tabButtons.forEach((btn, i) => {
      const active = i === nextIndex;
      btn.setAttribute('aria-selected', String(active));
      btn.tabIndex = active ? 0 : -1;
      const panel = state?.panelNodes[i];
      if (panel) panel.hidden = !active;
    });
    syncActiveGroup(state, groupButtons, nextIndex);
    const activeBtn = state.tabButtons[nextIndex];
    if (activeBtn) {
      activeBtn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
      if (moveFocus) activeBtn.focus();
    }
  };

  state = populateGroups(groups, plan, tablist, panelsWrap, activate);
  const navResult = buildGroupNav(groups, state.groupFirstIndex, (idx) => {
    activate(idx, false);
  });
  groupButtons = navResult.buttons;
  return { groupNav: navResult.nav, tablist, panelsWrap };
}
