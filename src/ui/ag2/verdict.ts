/**
 * @module ui/ag2/verdict
 * Finish-moment verdict strip shown right above the Plan cockpit: three agent
 * avatars, deterministic summary of send-backs, fixes, and rupees trimmed
 * ("Approved first time" when zero send-backs), and an APPROVED rubber stamp.
 */
import type { AgentEvent, FinalPlan } from '../../core/types';
import { AGENT_META } from '../constants';
import { el } from '../dom';
import { buildWaxSeal } from '../festive';
import { formatRupees } from '../format';
import { buildIcon } from '../icons';
import { parseRupeeDiffSegments } from './rupee-diff';

/** Computed summary metrics for the crew verdict strip. */
export interface CrewVerdict {
  readonly sendBacks: number;
  readonly fixes: number;
  readonly trimmedRupees: number;
  readonly summaryText: string;
}

const OVERRUN_RE = /₹([\d,]+)\s+over/i;

function parseRupeeDigits(token: string): number {
  const n = Number(token.replace(/[₹,]/g, ''));
  return Number.isFinite(n) ? n : 0;
}

function extractTrimmedRupees(events: readonly AgentEvent[]): number {
  let diffTrimmed = 0;
  for (const ev of events) {
    if (ev.kind !== 'revise' && ev.kind !== 'repair') continue;
    // A budget fix reads "Total ₹A → ₹B: line ₹x → ₹y; ...": only the first
    // (total) pair counts, or the line changes would be double-counted.
    const total = parseRupeeDiffSegments(ev.message).find((seg) => seg.kind === 'diff');
    if (!total) continue;
    const delta = parseRupeeDigits(total.from) - parseRupeeDigits(total.to);
    if (delta > 0) diffTrimmed += delta;
  }
  if (diffTrimmed > 0) return diffTrimmed;
  let overrunTrimmed = 0;
  for (const ev of events) {
    if (ev.kind !== 'reject' || ev.workstream !== 'budget') continue;
    const text = ev.issues?.[0]?.message ?? ev.message;
    const match = OVERRUN_RE.exec(text);
    if (match?.[1]) overrunTrimmed += parseRupeeDigits(match[1]);
  }
  return overrunTrimmed;
}

/**
 * Computes the deterministic crew verdict from a finished plan's events.
 * @param plan Finished event plan.
 * @returns Send-back count, fix count, trimmed rupees, and formatted summary line.
 */
export function computeCrewVerdict(plan: FinalPlan): CrewVerdict {
  const sendBacks = plan.events.filter((e) => e.kind === 'reject').length;
  const fixes = plan.events.filter((e) => e.kind === 'revise' || e.kind === 'repair').length;
  const trimmedRupees = extractTrimmedRupees(plan.events);
  if (sendBacks === 0) {
    return {
      sendBacks: 0,
      fixes,
      trimmedRupees: 0,
      summaryText: 'Approved first time · every rule passes',
    };
  }
  const parts: string[] = [
    `${String(sendBacks)} ${sendBacks === 1 ? 'send-back' : 'send-backs'}`,
    `${String(fixes)} ${fixes === 1 ? 'fix' : 'fixes'}`,
  ];
  if (trimmedRupees > 0) parts.push(`${formatRupees(trimmedRupees)} trimmed`);
  parts.push('every rule passes');
  return { sendBacks, fixes, trimmedRupees, summaryText: parts.join(' · ') };
}

/**
 * Builds the one-line crew verdict strip mounted above the Plan cockpit.
 * Appears for normal runs, `#demo`, and `#demo=judge`.
 * @param plan Finished event plan.
 * @returns Verdict strip element.
 */
export function buildCrewVerdictStrip(plan: FinalPlan): HTMLElement {
  const verdict = computeCrewVerdict(plan);
  const strip = el('div', {
    className: 'verdict-strip',
    attrs: { role: 'status', 'aria-label': 'Crew verdict' },
  });
  const avatars = el('div', { className: 'verdict-avatars', attrs: { 'aria-hidden': 'true' } });
  const crew = [
    AGENT_META.mastermind,
    AGENT_META.workhorse,
    AGENT_META['devils-advocate'],
  ] as const;
  for (const meta of crew) {
    avatars.append(
      el('span', {
        className: `agent-monogram agent-monogram-sm utsav-avatar agent-monogram-${meta.cssKey}`,
        text: meta.monogram,
      }),
    );
  }
  const text = el('p', { className: 'verdict-text', text: verdict.summaryText });
  const badgeRow = el('div', { className: 'verdict-badge-row' });
  const stamp = el('span', { className: 'stamp stamp-approve verdict-stamp' });
  stamp.append(buildIcon('check', 14), el('span', { text: 'Approved' }));
  badgeRow.append(stamp, buildWaxSeal('verdict-wax-seal'));
  const shimmer = el('span', { className: 'verdict-shimmer', attrs: { 'aria-hidden': 'true' } });
  strip.append(shimmer, avatars, text, badgeRow);
  return strip;
}
