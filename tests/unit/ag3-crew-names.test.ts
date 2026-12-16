import { describe, expect, it } from 'vitest';
import { AGENT_META, formatAgentLabel, mapCrewDisplayText } from '../../src/ui/constants';

describe('ui/constants — N1 crew display names & mapper', () => {
  it('maps internal agent ids to Sutradhar, Karigar, and Mausi with subtitles', () => {
    expect(AGENT_META.mastermind.name).toBe('Sutradhar');
    expect(AGENT_META.mastermind.subtitle).toBe('the planner');
    expect(AGENT_META.workhorse.name).toBe('Karigar');
    expect(AGENT_META.workhorse.subtitle).toBe('the builder');
    expect(AGENT_META['devils-advocate'].name).toBe('Mausi');
    expect(AGENT_META['devils-advocate'].subtitle).toBe('the critic who finds every flaw');
  });

  it('formats first-mention labels with subtitle and later mentions with name only', () => {
    expect(formatAgentLabel('mastermind', true)).toBe('Sutradhar · the planner');
    expect(formatAgentLabel('workhorse', true)).toBe('Karigar · the builder');
    expect(formatAgentLabel('devils-advocate', true)).toBe(
      'Mausi · the critic who finds every flaw',
    );
    expect(formatAgentLabel('mastermind')).toBe('Sutradhar');
    expect(formatAgentLabel('workhorse', false)).toBe('Karigar');
    expect(formatAgentLabel('devils-advocate')).toBe('Mausi');
  });

  it('rewrites verbatim core/API strings at the display layer without touching unrelated text', () => {
    expect(
      mapCrewDisplayText("Mastermind assigned Workhorse while Devil's Advocate audited."),
    ).toBe('Sutradhar assigned Karigar while Mausi audited.');
    expect(mapCrewDisplayText('Devil’s Advocate flagged contingency below 5%.')).toBe(
      'Mausi flagged contingency below 5%.',
    );
    expect(mapCrewDisplayText('Budget trimmed ₹2,52,000 → ₹2,10,000.')).toBe(
      'Budget trimmed ₹2,52,000 → ₹2,10,000.',
    );
  });
});
