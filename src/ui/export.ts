/**
 * @module ui/export
 * Export helpers and toolbar for a finished `FinalPlan`: plain-text clipboard
 * copy, RFC 5545 all-day `.ics` calendar download, and print trigger.
 */
import { addDays, formatDateLong, isIsoDate } from '../core/dates';
import type { FinalPlan, ScheduleItem } from '../core/types';
import { el } from './dom';
import { formatEventType, formatRupees, hashEventInput } from './format';

const CRLF = '\r\n';
const DOWNLOAD_REVOKE_DELAY_MS = 1_000;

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

/** Builds a valid RFC 5545 `.ics` calendar string containing all-day VEVENTs. */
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

/** Formats a finished `FinalPlan` as clean plain text for clipboard export. */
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
  }, DOWNLOAD_REVOKE_DELAY_MS);
}

function attachCopyHandler(btn: HTMLButtonElement, status: HTMLElement, plan: FinalPlan): void {
  btn.addEventListener('click', () => {
    const text = buildPlanText(plan);
    void navigator.clipboard
      .writeText(text)
      .then(() => {
        status.textContent = 'Copied plan to clipboard.';
      })
      .catch(() => {
        status.textContent = 'Clipboard unavailable in this browser.';
      });
  });
}

/** Creates the Export toolbar ("Copy as text", "Download calendar (.ics)", "Print"). */
export function createExportBar(plan: FinalPlan): HTMLElement {
  const wrap = el('div', { className: 'export-bar' });
  const copyBtn = el('button', {
    className: 'btn btn-secondary btn-compact',
    text: 'Copy as text',
    attrs: { type: 'button' },
  });
  const icsBtn = el('button', {
    className: 'btn btn-secondary btn-compact',
    text: 'Download calendar (.ics)',
    attrs: { type: 'button' },
  });
  const printBtn = el('button', {
    className: 'btn btn-secondary btn-compact',
    text: 'Print',
    attrs: { type: 'button' },
  });
  const status = el('span', {
    className: 'export-status',
    attrs: { role: 'status', 'aria-live': 'polite' },
  });
  attachCopyHandler(copyBtn, status, plan);
  icsBtn.addEventListener('click', () => {
    triggerIcsDownload(plan);
    status.textContent = 'Calendar file downloaded.';
  });
  printBtn.addEventListener('click', () => {
    window.print();
  });
  wrap.append(copyBtn, icsBtn, printBtn, status);
  return wrap;
}
