/**
 * @module ui/results
 * Tabbed Results section with a summary strip, keyboard-accessible ARIA
 * tablist, focus handoff on completion, and an export toolbar slot.
 */
import { daysBetween, formatDateLong, isIsoDate } from '../core/dates';
import type { FinalPlan, Source } from '../core/types';
import { clear, el } from './dom';
import { formatEventType, formatRupees } from './format';
import { buildTabSet } from './results-tabs';

/** Controller returned by `createResultsView` to render or hide a finished plan. */
export interface ResultsViewHandle {
  readonly section: HTMLElement;
  show(plan: FinalPlan, exportBar?: HTMLElement): void;
  hide(): void;
}

/** Maps a plan source badge value to its human-readable label. */
function formatSourceLabel(source: Source | 'mixed'): string {
  return source === 'ai' ? 'Gemini' : source === 'mixed' ? 'Gemini + Rules' : 'Offline rules';
}

/** Builds the top summary strip listing event facts and the Gemini/Rules badge. */
function buildSummaryStrip(plan: FinalPlan): HTMLElement {
  const strip = el('div', { className: 'summary-strip' });
  const dateText = isIsoDate(plan.input.eventDate)
    ? formatDateLong(plan.input.eventDate)
    : plan.input.eventDate;
  const days =
    isIsoDate(plan.input.today) && isIsoDate(plan.input.eventDate)
      ? Math.max(0, daysBetween(plan.input.today, plan.input.eventDate))
      : 0;
  const rounds = 1 + Math.max(plan.rounds.schedule, plan.rounds.budget, plan.rounds.checklist);
  const facts: readonly string[] = [
    formatEventType(plan.input.eventType),
    dateText,
    days === 0 ? 'Today' : `${String(days)} days to go`,
    `${String(plan.input.guests)} guests`,
    formatRupees(plan.input.budget),
    `Reviewed in ${String(rounds)} ${rounds === 1 ? 'round' : 'rounds'}`,
  ];
  const list = el('ul', { className: 'summary-facts', attrs: { 'aria-label': 'Event summary' } });
  for (const fact of facts) list.append(el('li', { className: 'summary-fact', text: fact }));
  strip.append(
    list,
    el('span', {
      className: `source-badge source-${plan.source}`,
      text: formatSourceLabel(plan.source),
    }),
  );
  return strip;
}

/**
 * Creates the Results panel container. Initially hidden until a plan finishes,
 * then moves keyboard focus to the Results heading for screen-reader users.
 *
 * @returns Handle with `section`, `show()`, and `hide()`.
 */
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
      const heading = el('h2', {
        className: 'panel-heading',
        id: 'results-heading',
        text: 'Your event plan',
        attrs: { tabindex: '-1' },
      });
      topRow.append(heading);
      if (exportBar) topRow.append(exportBar);
      const { tablist, panelsWrap } = buildTabSet(plan);
      section.append(topRow, buildSummaryStrip(plan), tablist, panelsWrap);
      section.classList.remove('is-hidden');
      heading.focus();
    },
  };
}
