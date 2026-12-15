/**
 * @module ui/tools/claude
 * Feature registry owned by AG2. Registers the F15 Poster generator tab.
 */
import { POSTER_TOOL_TAB } from '../ag2/poster';
import type { AppView, ToolTab } from './types';

/** Results tabs added by AG2, in display order. */
export const CLAUDE_TOOLS: readonly ToolTab[] = [POSTER_TOOL_TAB];

/** Full-page views added by AG2. */
export const CLAUDE_VIEWS: readonly AppView[] = [];
