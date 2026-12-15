/**
 * @module ui/tools/types
 * Extension seams so new features plug in without editing shared files:
 * a {@link ToolTab} adds a Results tab, an {@link AppView} takes over the page
 * for a `#<prefix>=` link (event-day mode, guest pass).
 */
import type { FinalPlan } from '../../core/types';

/** One extra tab under the Results view. */
export interface ToolTab {
  /** Unique, URL-safe key (used in element ids). */
  readonly key: string;
  /** Visible tab label. */
  readonly label: string;
  /** Builds the panel for a finished plan. */
  build(plan: FinalPlan): HTMLElement;
}

/** A full-page view opened from a `#<hashPrefix>=<payload>` link. */
export interface AppView {
  /** Hash prefix without `#` or `=`, e.g. `live`. */
  readonly hashPrefix: string;
  /** Renders the view; returns false when the payload is invalid. */
  render(payload: string, root: HTMLElement): boolean;
}
