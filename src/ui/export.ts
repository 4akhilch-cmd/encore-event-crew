/**
 * @module ui/export
 * Export helpers and toolbar for a finished `FinalPlan`: plain-text clipboard
 * copy, shareable `#plan=...` link copy, RFC 5545 all-day `.ics` download, and
 * print trigger.
 */
import { addDays, formatDateLong, isIsoDate } from '../core/dates';
import type { FinalPlan, ScheduleItem } from '../core/types';
import { UI } from './constants';
import { el } from './dom';
import { formatEventType, formatRupees, hashEventInput } from './format';
import { encodePlanHash } from './share';

const CRLF = '\r\n';

function compactIsoDate(iso: string): string {
  return iso.replace(/-/g, '');
}

function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function formatReadableDate(iso: string): string {
  return isIsoDate(iso) ? formatDateLong(iso) : iso;
}

function buildVevent(
  item: ScheduleItem,
  dtstamp: string,
  uidSuffix: string,
  eventLabel: string,
): string[] {
  const start = compactIsoDate(item.date);
  const endIso = isIsoDate(item.date) ? addDays(item.date, 1) : item.date;
  const end = compactIsoDate(endIso);
  const safeId = item.id.replace(/[^a-zA-Z0-9_-]/g, '');
  return [
    'BEGIN:VEVENT',
    `UID:${safeId || 'item'}-${uidSuffix}@encore.local`,
    `DTSTAMP:${dtstamp}`,
    `DTSTART;VALUE=DATE:${start}`,
    `DTEND;VALUE=DATE:${end}`,
    `SUMMARY:${escapeIcsText(item.title)}`,
    `DESCRIPTION:${escapeIcsText(`${eventLabel} (${item.phase})`)}`,
    'END:VEVENT',
  ];
}

/**
 * Builds a valid RFC 5545 `.ics` calendar string containing all-day VEVENTs.
 * @param plan Finished event plan.
 * @returns CRLF-delimited VCALENDAR string.
 */
export function buildIcs(plan: FinalPlan): string {
  const stampDate = isIsoDate(plan.input.today) ? compactIsoDate(plan.input.today) : '20260101';
  const dtstamp = `${stampDate}T000000Z`;
  const uidSuffix = hashEventInput(plan.input);
  const eventLabel = formatEventType(plan.input.eventType);
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Encore//Multi-Agent Event Planner//EN',
    'CALSCALE:GREGORIAN',
  ];
  for (const item of plan.schedule) {
    lines.push(...buildVevent(item, dtstamp, uidSuffix, eventLabel));
  }
  lines.push('END:VCALENDAR', '');
  return lines.join(CRLF);
}

/**
 * Formats a finished `FinalPlan` as clean plain text for clipboard export.
 * @param plan Finished event plan.
 * @returns Human-readable plain-text plan summary.
 */
export function buildPlanText(plan: FinalPlan): string {
  const typeLabel = formatEventType(plan.input.eventType);
  const totalBudget = plan.budget.reduce((sum, line) => sum + line.amount, 0);
  const lines: string[] = [
    `ENCORE EVENT PLAN — ${typeLabel.toUpperCase()}`,
    `Date: ${formatReadableDate(plan.input.eventDate)} | Guests: ${String(plan.input.guests)} | Budget: ${formatRupees(plan.input.budget)}`,
    '',
    'SCHEDULE',
    ...plan.schedule.map(
      (item) => `- ${formatReadableDate(item.date)} [${item.phase}]: ${item.title}`,
    ),
    '',
    'BUDGET SPLIT',
    ...plan.budget.map((line) => `- ${line.category}: ${formatRupees(line.amount)} (${line.note})`),
    `Total: ${formatRupees(totalBudget)}`,
    '',
    'CHECKLIST',
    ...plan.checklist.map((item) => `[ ] ${item.text} (Due ${formatReadableDate(item.dueDate)})`),
  ];
  return lines.join('\n');
}

function triggerIcsDownload(plan: FinalPlan): void {
  const ics = buildIcs(plan);
  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = el('a', {
    attrs: {
      href: url,
      download: `encore-${plan.input.eventType}-${plan.input.eventDate}.ics`,
    },
  });
  document.body.append(link);
  link.click();
  link.remove();
  globalThis.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, UI.downloadRevokeDelayMs);
}

function copyTextToClipboard(text: string, status: HTMLElement, okMessage: string): void {
  void navigator.clipboard
    .writeText(text)
    .then(() => {
      status.textContent = okMessage;
    })
    .catch(() => {
      status.textContent = 'Clipboard unavailable in this browser.';
    });
}

function buildActionBtn(label: string, variant: string, onClick: () => void): HTMLButtonElement {
  const btn = el('button', {
    className: `btn btn-secondary btn-compact sticker-btn sticker-${variant}`,
    text: label,
    attrs: { type: 'button' },
  });
  btn.addEventListener('click', onClick);
  return btn;
}

/**
 * Creates the Export toolbar as a row of stickers: Share link, Copy, Calendar `.ics`, Print/PDF, Poster.
 * @param plan Finished event plan.
 * @returns Toolbar container element.
 */
export function createExportBar(plan: FinalPlan): HTMLElement {
  const wrap = el('div', { className: 'export-bar' });
  const status = el('span', {
    className: 'export-status',
    attrs: { role: 'status', 'aria-live': 'polite' },
  });
  const shareBtn = buildActionBtn('Share link', 'share', () => {
    const hash = encodePlanHash(plan.input);
    const shareUrl = `${window.location.origin}${window.location.pathname}${hash}`;
    window.history.replaceState(null, '', hash);
    copyTextToClipboard(shareUrl, status, 'Shareable link copied.');
  });
  const copyBtn = buildActionBtn('Copy', 'copy', () => {
    copyTextToClipboard(buildPlanText(plan), status, 'Copied plan to clipboard.');
  });
  const icsBtn = buildActionBtn('Calendar .ics', 'ics', () => {
    triggerIcsDownload(plan);
    status.textContent = 'Calendar file downloaded.';
  });
  const printBtn = buildActionBtn('Print / PDF', 'print', () => {
    window.print();
  });
  const posterBtn = buildActionBtn('Poster', 'poster', () => {
    const posterTab = document.getElementById('tab-poster');
    if (posterTab) {
      posterTab.click();
      posterTab.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } else {
      status.textContent = 'Poster tab is available in the results bar.';
    }
  });
  wrap.append(shareBtn, copyBtn, icsBtn, printBtn, posterBtn, status);
  return wrap;
}
