/**
 * @module ui/results
 * Tabbed Results section with a finished-planner summary header (event type
 * badge, countdown, guests, budget, Plan Health stamp, per-workstream stamps),
 * notebook index tabs, focus handoff on completion, and sticker export toolbar.
 */
import { daysBetween, formatDateLong, isIsoDate } from '../core/dates';
import type { FinalPlan, Source } from '../core/types';
import { createTourButton } from './ag1/tour';
import { buildCockpitSection } from './ag2/cockpit';
import { applyDemoDeepLink } from './ag2/demo-deep-link';
import { buildCrewVerdictStrip } from './ag2/verdict';
import { WORKSTREAM_LABELS, WORKSTREAMS } from './constants';
import { clear, el, offerJump } from './dom';
import { buildToran } from './festive';
import { formatEventType, formatRupees } from './format';
import { buildIcon, occasionIconName } from './icons';
import { applyOccasionTheme } from './occasion-theme';
import { buildTabSet } from './results-tabs';

/** Controller returned by `createResultsView` to render or hide a finished plan. */
export interface ResultsViewHandle {
  readonly section: HTMLElement;
  show(plan: FinalPlan, exportBar?: HTMLElement): void;
  hide(): void;
}

function formatSourceLabel(source: Source | 'mixed'): string {
  return source === 'ai' ? 'Gemini' : source === 'mixed' ? 'Gemini + Rules' : 'Offline rules';
}

function buildWorkstreamStamps(plan: FinalPlan): HTMLElement {
  const row = el('div', {
    className: 'summary-stamps',
    attrs: { 'aria-label': 'Workstream approval status' },
  });
  for (const ws of WORKSTREAMS) {
    const repaired = plan.repaired.includes(ws);
    const label = repaired
      ? `${WORKSTREAM_LABELS[ws]} · REPAIRED`
      : `${WORKSTREAM_LABELS[ws]} · APPROVED`;
    row.append(
      el('span', {
        className: repaired ? 'stamp stamp-repair' : 'stamp stamp-approve',
        text: label,
      }),
    );
  }
  return row;
}

function buildPlanHealthStamp(plan: FinalPlan): HTMLElement {
  const box = el('div', { className: 'plan-health-stamp' });
  const repairedCount = plan.repaired.length;
  box.append(
    el('span', { className: 'plan-health-eyebrow', text: 'Plan health' }),
    el('span', {
      className: 'plan-health-value',
      text: repairedCount === 0 ? 'VERIFIED' : 'REPAIRED',
    }),
    el('span', {
      className: 'plan-health-sub',
      text: repairedCount === 0 ? 'All rules passed' : `${String(repairedCount)} auto-repaired`,
    }),
  );
  return box;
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
  const countdown = days === 0 ? 'Today' : `in ${String(days)} ${days === 1 ? 'day' : 'days'}`;
  const mainCol = el('div', { className: 'summary-main' });
  const badgeRow = el('div', { className: 'summary-badge-row' });
  const occasionBadge = el('span', { className: 'event-type-badge' });
  occasionBadge.append(
    buildIcon(occasionIconName(plan.input.eventType), 16),
    el('span', { text: formatEventType(plan.input.eventType) }),
  );
  badgeRow.append(
    occasionBadge,
    el('span', {
      className: `source-badge source-${plan.source}`,
      text: formatSourceLabel(plan.source),
    }),
  );
  const facts: readonly { readonly icon: 'calendar' | 'users' | 'rupee'; readonly text: string }[] =
    [
      { icon: 'calendar', text: `${dateText} (${countdown})` },
      { icon: 'users', text: `${String(plan.input.guests)} guests` },
      { icon: 'rupee', text: formatRupees(plan.input.budget) },
    ];
  const list = el('ul', { className: 'summary-facts', attrs: { 'aria-label': 'Event summary' } });
  for (const fact of facts) {
    const li = el('li', { className: 'chip summary-fact' });
    li.append(buildIcon(fact.icon, 14), el('span', { text: fact.text }));
    list.append(li);
  }
  mainCol.append(badgeRow, list, buildWorkstreamStamps(plan));
  strip.append(mainCol, buildPlanHealthStamp(plan));
  return strip;
}

function buildResultsMetaLine(plan: FinalPlan): HTMLParagraphElement {
  const dateText = isIsoDate(plan.input.eventDate)
    ? formatDateLong(plan.input.eventDate)
    : plan.input.eventDate;
  const cityPart = plan.input.city?.trim() ? `${plan.input.city.trim()} · ` : '';
  const metaLine = el('p', { className: 'results-meta-line' });
  metaLine.append(
    el('span', { className: 'results-meta-occasion', text: formatEventType(plan.input.eventType) }),
    el('span', { className: 'results-meta-sep', text: ' · ', attrs: { 'aria-hidden': 'true' } }),
    el('span', { className: 'results-meta-date', text: dateText }),
    el('span', { className: 'results-meta-sep', text: ' · ', attrs: { 'aria-hidden': 'true' } }),
    el('span', {
      className: 'results-meta-caps',
      text: `${cityPart}${String(plan.input.guests)} guests`,
    }),
  );
  return metaLine;
}

function buildResultsHeader(
  plan: FinalPlan,
  exportBar?: HTMLElement,
): {
  readonly toranWrap: HTMLElement;
  readonly topRow: HTMLElement;
  readonly heading: HTMLHeadingElement;
} {
  const toranWrap = el('div', { className: 'festive-toran-wrap results-toran-wrap' });
  toranWrap.append(buildToran());
  const topRow = el('div', { className: 'results-header' });
  const titleBlock = el('div', { className: 'editorial-step-block' });
  const heading = el('h2', {
    className: 'panel-heading',
    id: 'results-heading',
    text: 'Your event plan',
    attrs: { tabindex: '-1' },
  });
  titleBlock.append(
    el('p', { className: 'editorial-step-eyebrow', text: 'STEP 03 · YOUR PLAN' }),
    heading,
    buildResultsMetaLine(plan),
  );
  const headerActions = el('div', { className: 'results-header-actions' });
  headerActions.append(createTourButton());
  if (exportBar) headerActions.append(exportBar);
  topRow.append(titleBlock, headerActions);
  return { toranWrap, topRow, heading };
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
      applyOccasionTheme(plan.input.eventType);
      const { toranWrap, topRow, heading } = buildResultsHeader(plan, exportBar);
      const { groupNav, tablist, panelsWrap } = buildTabSet(plan);
      const tabsWrap = el('div', { className: 'tablist-wrap' });
      tabsWrap.append(groupNav, tablist);
      const rail = el('aside', {
        className: 'results-rail',
        attrs: { 'aria-label': 'Plan summary and section navigation' },
      });
      rail.append(buildSummaryStrip(plan), tabsWrap);
      const cockpit = buildCockpitSection(plan);
      const verdict = buildCrewVerdictStrip(plan);
      const mainCol = el('div', { className: 'results-main' });
      mainCol.append(verdict, cockpit, panelsWrap);
      const appGrid = el('div', { className: 'results-app-grid' });
      appGrid.append(rail, mainCol);
      section.append(toranWrap, topRow, appGrid);
      section.classList.remove('is-hidden');
      const hash = typeof window === 'undefined' ? '' : window.location.hash;
      if (!applyDemoDeepLink(hash, section) && isRunInView()) {
        offerJump(cockpit, 'Your plan is ready ↓');
        heading.focus({ preventScroll: true });
      }
    },
  };
}

/** True while the agent room is on screen, so finishing a run never yanks a reader elsewhere. */
function isRunInView(): boolean {
  const room = document.querySelector('.agent-room');
  if (!room || typeof window === 'undefined') return true;
  const rect = room.getBoundingClientRect();
  return rect.bottom > 0 && rect.top < window.innerHeight;
}
