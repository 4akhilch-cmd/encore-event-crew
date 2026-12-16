/**
 * @module ui/ag2/tab-groups
 * Pure tab grouping and ordering for the Results tab bar: organizes the 4 core
 * tabs and all registered tool tabs into 4 labelled groups ("The plan",
 * "Proof", "Risks", "Make it happen") plus a "More" fallback for unknown keys.
 */

/** Canonical group identifier for the Results tab bar. */
export type TabGroupId = 'plan' | 'proof' | 'risks' | 'action' | 'more';

/** Display metadata and member keys for one tab group. */
export interface TabGroupSpec {
  readonly id: TabGroupId;
  readonly label: string;
  readonly keys: readonly string[];
}

/** Ordered group definitions matching the Encore Results information architecture. */
export const TAB_GROUP_SPECS: readonly TabGroupSpec[] = [
  { id: 'plan', label: '3.1 The plan', keys: ['schedule', 'budget', 'checklist'] },
  { id: 'proof', label: '3.2 Proof', keys: ['judge', 'solo', 'trail'] },
  {
    id: 'risks',
    label: '3.3 Risks',
    keys: ['weather', 'plan-b', 'budget-risk', 'date-check', 'permissions'],
  },
  {
    id: 'action',
    label: '3.4 Day of',
    keys: [
      'edit-budget',
      'vendors',
      'guests',
      'whatsapp',
      'event-day',
      'poster',
      'my-plans',
      'plans',
    ],
  },
];

/** Minimal shape of any tab item to be grouped. */
export interface KeyedTab {
  readonly key: string;
  readonly label: string;
}

/** One populated group of tabs in display order. */
export interface PopulatedTabGroup<T extends KeyedTab> {
  readonly id: TabGroupId;
  readonly label: string;
  readonly tabs: readonly T[];
}

/**
 * Tab keys whose panels are built eagerly on Results mount: the core four, plus
 * Weather odds so its 10-year history is already fetched when the tab is opened.
 */
export const EAGER_TAB_KEYS: ReadonlySet<string> = new Set([
  'schedule',
  'budget',
  'checklist',
  'trail',
  'weather',
]);

/**
 * Organizes `tabs` into the 4 canonical groups (ordered by each group's key
 * list) and places any unknown future keys in a trailing "More" group.
 * @param tabs Flat list of core + registered tool tabs.
 * @returns Non-empty ordered list of populated tab groups.
 */
export function groupTabs<T extends KeyedTab>(tabs: readonly T[]): readonly PopulatedTabGroup<T>[] {
  const byKey = new Map<string, T>();
  for (const tab of tabs) byKey.set(tab.key, tab);

  const assigned = new Set<string>();
  const groups: PopulatedTabGroup<T>[] = [];

  for (const spec of TAB_GROUP_SPECS) {
    const matched: T[] = [];
    for (const key of spec.keys) {
      const found = byKey.get(key);
      if (found) {
        matched.push(found);
        assigned.add(key);
      }
    }
    if (matched.length > 0) {
      groups.push({ id: spec.id, label: spec.label, tabs: matched });
    }
  }

  const extras = tabs.filter((t) => !assigned.has(t.key));
  if (extras.length > 0) {
    groups.push({ id: 'more', label: 'More', tabs: extras });
  }
  return groups;
}
