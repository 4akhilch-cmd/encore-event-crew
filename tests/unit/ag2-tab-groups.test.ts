import { describe, expect, it } from 'vitest';
import { EAGER_TAB_KEYS, groupTabs } from '../../src/ui/ag2/tab-groups';

describe('ui/ag2/tab-groups', () => {
  it('groups known tabs into The plan, Proof, Risks, Make it happen, and puts unknown keys in More', () => {
    const tabs = [
      { key: 'schedule', label: 'Schedule' },
      { key: 'budget', label: 'Budget' },
      { key: 'checklist', label: 'Checklist' },
      { key: 'trail', label: 'Review trail' },
      { key: 'judge', label: 'Judge view' },
      { key: 'weather', label: 'Weather odds' },
      { key: 'poster', label: 'Poster' },
      { key: 'future-tool', label: 'Future' },
    ];
    const groups = groupTabs(tabs);
    expect(groups.map((g) => g.label)).toEqual([
      '3.1 The plan',
      '3.2 Proof',
      '3.3 Risks',
      '3.4 Day of',
      'More',
    ]);
    expect(groups[0]?.tabs.map((t) => t.key)).toEqual(['schedule', 'budget', 'checklist']);
    expect(groups[1]?.tabs.map((t) => t.key)).toEqual(['judge', 'trail']);
    expect(groups[4]?.tabs.map((t) => t.key)).toEqual(['future-tool']);
    expect(EAGER_TAB_KEYS.has('schedule')).toBe(true);
    expect(EAGER_TAB_KEYS.has('poster')).toBe(false);
  });
});
