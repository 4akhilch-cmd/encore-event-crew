/**
 * @module ui/ag1/saved-plans
 * LocalStorage persistence for up to 20 saved plans with LRU eviction, short
 * `EN-XXXX-XXXX` IDs, edited budget snapshots, and read-only snapshots of
 * AG3/checklist/permission localStorage entries.
 */
import { generatePlanId } from '../../core/ag1/compare';
import { evaluatePlanHealth } from '../../core/ag1/health';
import type { BudgetLine, FinalPlan } from '../../core/types';
import { formatEventType, hashEventInput } from '../format';

/** Saved plan record stored in `localStorage`. */
export interface SavedPlanRecord {
  readonly id: string;
  readonly name: string;
  readonly plan: FinalPlan;
  readonly healthScore: number;
  readonly editedBudget?: readonly BudgetLine[];
  readonly ticksSnapshot: Readonly<Record<string, string>>;
  readonly createdAt: number;
  readonly lastOpenedAt: number;
}

const SAVED_PLANS_KEY = 'encore:saved-plans:v1';
const MAX_SAVED_PLANS = 20;

/**
 * Documented external localStorage prefixes snapshotted alongside each plan:
 * - `encore:checklist:<hash>` (core checklist ticks)
 * - `encore:perms:<hash>` (AG1 permissions ticks)
 * - `encore:ag3:*:<hash>` (AG3 live, guest, vendor quote & drill states)
 */
function captureTicksSnapshot(hash: string): Record<string, string> {
  const snap: Record<string, string> = {};
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (!k) continue;
      if (k.includes(hash) || k.startsWith('encore:ag3:')) {
        const v = localStorage.getItem(k);
        if (v !== null) snap[k] = v;
      }
    }
  } catch {
    // storage blocked
  }
  return snap;
}

function restoreTicksSnapshot(snap: Readonly<Record<string, string>>): void {
  try {
    for (const [k, v] of Object.entries(snap)) {
      localStorage.setItem(k, v);
    }
  } catch {
    // storage blocked
  }
}

/** Reads all saved plans sorted most-recently-opened first. */
export function loadSavedPlans(): SavedPlanRecord[] {
  try {
    const raw = localStorage.getItem(SAVED_PLANS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return (parsed as SavedPlanRecord[]).sort((a, b) => b.lastOpenedAt - a.lastOpenedAt);
  } catch {
    return [];
  }
}

function writeSavedPlans(records: readonly SavedPlanRecord[]): void {
  try {
    const sorted = [...records].sort((a, b) => b.lastOpenedAt - a.lastOpenedAt);
    const trimmed = sorted.slice(0, MAX_SAVED_PLANS);
    localStorage.setItem(SAVED_PLANS_KEY, JSON.stringify(trimmed));
  } catch {
    // storage full or blocked
  }
}

/**
 * Saves a finished `FinalPlan` under a deterministic `EN-XXXX-XXXX` ID,
 * enforcing the 20-plan LRU cap.
 * @param plan Completed event plan.
 * @param nowMs Optional timestamp override for tests.
 * @returns The newly created or updated {@link SavedPlanRecord}.
 */
export function saveFinishedPlan(plan: FinalPlan, nowMs = Date.now()): SavedPlanRecord {
  const records = loadSavedPlans();
  const id = generatePlanId(plan.input, nowMs);
  const hash = hashEventInput(plan.input);
  const healthScore = evaluatePlanHealth(plan).finalScore;
  const cityPart = plan.input.city ? ` in ${plan.input.city}` : '';
  const record: SavedPlanRecord = {
    id,
    name: `${formatEventType(plan.input.eventType)}${cityPart} (${plan.input.eventDate})`,
    plan,
    healthScore,
    ticksSnapshot: captureTicksSnapshot(hash),
    createdAt: nowMs,
    lastOpenedAt: nowMs,
  };
  const filtered = records.filter((r) => r.id !== id);
  writeSavedPlans([record, ...filtered]);
  return record;
}

/** Updates `lastOpenedAt` and restores any snapshotted ticks/quotes for a plan. */
export function touchSavedPlan(id: string, nowMs = Date.now()): SavedPlanRecord | null {
  const records = loadSavedPlans();
  const target = records.find((r) => r.id === id);
  if (!target) return null;
  restoreTicksSnapshot(target.ticksSnapshot);
  const updated: SavedPlanRecord = { ...target, lastOpenedAt: nowMs };
  writeSavedPlans([updated, ...records.filter((r) => r.id !== id)]);
  return updated;
}

/** Renames a saved plan by ID. */
export function renameSavedPlan(id: string, name: string): void {
  const clean = name.trim();
  if (!clean) return;
  const records = loadSavedPlans().map((r) => (r.id === id ? { ...r, name: clean } : r));
  writeSavedPlans(records);
}

/** Duplicates a saved plan with a fresh `EN-XXXX-XXXX` ID. */
export function duplicateSavedPlan(id: string, nowMs = Date.now()): SavedPlanRecord | null {
  const records = loadSavedPlans();
  const src = records.find((r) => r.id === id);
  if (!src) return null;
  const copy: SavedPlanRecord = {
    ...src,
    id: generatePlanId(src.plan.input, nowMs),
    name: `${src.name} (copy)`,
    createdAt: nowMs,
    lastOpenedAt: nowMs,
  };
  writeSavedPlans([copy, ...records]);
  return copy;
}

/** Deletes a saved plan by ID and returns the removed record for Undo. */
export function deleteSavedPlan(id: string): SavedPlanRecord | null {
  const records = loadSavedPlans();
  const removed = records.find((r) => r.id === id) ?? null;
  if (!removed) return null;
  writeSavedPlans(records.filter((r) => r.id !== id));
  return removed;
}

/** Restores a previously deleted saved plan record. */
export function restoreSavedPlan(record: SavedPlanRecord): void {
  const records = loadSavedPlans().filter((r) => r.id !== record.id);
  writeSavedPlans([record, ...records]);
}
