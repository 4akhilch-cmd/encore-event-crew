/**
 * @module core/revision-diff
 * Describes what a Workhorse revision actually changed, so the Agent room can
 * show "Catering ₹2,40,000 → ₹2,10,000" instead of a generic "revised" line.
 * Pure and deterministic: it compares two artifacts of the same workstream.
 */
import { formatDateLong } from './dates';
import { formatInr, normaliseKey } from './text-utils';
import type { Artifact, BudgetLine } from './types';

/** Most individual changes listed in one revision summary. */
const MAX_CHANGES = 3;

interface Dated {
  readonly key: string;
  readonly label: string;
  readonly date: string;
}

function rupees(amount: number): string {
  return `₹${formatInr(amount)}`;
}

function shortDate(iso: string): string {
  // "Sat, 21 Feb 2026" -> "21 Feb"
  return formatDateLong(iso).split(' ').slice(1, 3).join(' ');
}

function sumLines(lines: readonly BudgetLine[]): number {
  return lines.reduce((total, line) => total + line.amount, 0);
}

function budgetLineChanges(
  before: readonly BudgetLine[],
  after: readonly BudgetLine[],
): readonly string[] {
  const old = new Map(before.map((l) => [normaliseKey(l.category), l.amount]));
  const changes: string[] = [];
  for (const line of after) {
    const prev = old.get(normaliseKey(line.category));
    if (prev === undefined) changes.push(`added ${line.category} ${rupees(line.amount)}`);
    else if (prev !== line.amount)
      changes.push(`${line.category} ${rupees(prev)} → ${rupees(line.amount)}`);
  }
  const kept = new Set(after.map((l) => normaliseKey(l.category)));
  for (const line of before) {
    if (!kept.has(normaliseKey(line.category))) changes.push(`dropped ${line.category}`);
  }
  return changes;
}

function describeBudget(before: readonly BudgetLine[], after: readonly BudgetLine[]): string {
  const changes = budgetLineChanges(before, after).slice(0, MAX_CHANGES);
  const oldTotal = sumLines(before);
  const newTotal = sumLines(after);
  const total =
    oldTotal === newTotal
      ? `Total stays ${rupees(newTotal)}`
      : `Total ${rupees(oldTotal)} → ${rupees(newTotal)}`;
  return changes.length > 0 ? `${total}: ${changes.join('; ')}.` : `${total}.`;
}

function describeDated(before: readonly Dated[], after: readonly Dated[], noun: string): string {
  const old = new Map(before.map((d) => [d.key, d.date]));
  const moved: string[] = [];
  let added = 0;
  for (const item of after) {
    const prev = old.get(item.key);
    if (prev === undefined) added += 1;
    else if (prev !== item.date) moved.push(`"${item.label}" to ${shortDate(item.date)}`);
  }
  const parts: string[] = [];
  if (moved.length > 0) parts.push(`moved ${moved.slice(0, MAX_CHANGES).join(', ')}`);
  if (added > 0) parts.push(`added ${String(added)} ${noun}${added === 1 ? '' : 's'}`);
  const removed = before.length + added - after.length;
  if (removed > 0) parts.push(`dropped ${String(removed)}`);
  const summary = parts.length > 0 ? parts.join('; ') : 'reworded items';
  return `${summary.charAt(0).toUpperCase()}${summary.slice(1)} (now ${String(after.length)}).`;
}

function toDated(artifact: Artifact): readonly Dated[] {
  if (artifact.workstream === 'schedule') {
    return artifact.items.map((i) => ({
      key: normaliseKey(i.title),
      label: i.title,
      date: i.date,
    }));
  }
  if (artifact.workstream === 'checklist') {
    return artifact.items.map((i) => ({
      key: normaliseKey(i.text),
      label: i.text,
      date: i.dueDate,
    }));
  }
  return [];
}

/**
 * Summarises the concrete changes between two drafts of one workstream.
 *
 * @param before - Draft the Devil's Advocate sent back.
 * @param after - Workhorse's revision.
 * @returns One sentence naming the changes, or `null` when the workstreams differ.
 */
export function describeRevision(before: Artifact, after: Artifact): string | null {
  if (before.workstream !== after.workstream) return null;
  if (before.workstream === 'budget' && after.workstream === 'budget') {
    return describeBudget(before.lines, after.lines);
  }
  const noun = after.workstream === 'schedule' ? 'milestone' : 'task';
  return describeDated(toDated(before), toDated(after), noun);
}
