/**
 * @module ui/ag1/plan-store
 * Lightweight in-memory bridge connecting AG1 tool tabs (which receive the
 * latest `FinalPlan` on render) with the form's "Ask the crew" panel and
 * one-click re-plan buttons (F1 and F11) without editing shared app wiring.
 */
import type { EventInput, FinalPlan } from '../../core/types';

type PlanListener = (plan: FinalPlan | null) => void;
type ReplanHandler = (input: EventInput) => void;

let currentPlan: FinalPlan | null = null;
let replanHandler: ReplanHandler | null = null;
const listeners = new Set<PlanListener>();

/**
 * Publishes the latest completed plan (or `null` when starting a new run).
 * @param plan Completed plan or `null`.
 */
export function setActivePlan(plan: FinalPlan | null): void {
  if (currentPlan === plan) return;
  currentPlan = plan;
  for (const listener of listeners) {
    listener(plan);
  }
}

/**
 * Returns the currently active `FinalPlan`, if any.
 * @returns Active plan or `null`.
 */
export function getActivePlan(): FinalPlan | null {
  return currentPlan;
}

/**
 * Subscribes to active plan changes.
 * @param listener Callback invoked whenever the active plan updates.
 * @returns Unsubscribe function.
 */
export function subscribeActivePlan(listener: PlanListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Registers the form's re-plan callback so AG1 features can populate the form
 * and re-run the crew with updated inputs.
 * @param handler Callback receiving the next `EventInput`.
 */
export function registerReplanHandler(handler: ReplanHandler | null): void {
  replanHandler = handler;
}

/**
 * Triggers a form hydration and crew re-plan if a handler is registered.
 * @param input Updated validated event input.
 * @returns True when a handler was invoked.
 */
export function triggerReplan(input: EventInput): boolean {
  if (!replanHandler) return false;
  replanHandler(input);
  return true;
}
