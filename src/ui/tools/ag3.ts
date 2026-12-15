/**
 * @module ui/tools/ag3
 * Feature registry owned by AG3. Only AG3 edits this file.
 */
import { DRILLS_TOOL_TAB } from '../ag3/tab-drills';
import { EVENT_DAY_TOOL_TAB } from '../ag3/tab-event-day';
import { GUESTS_TOOL_TAB } from '../ag3/tab-guests';
import { VENDORS_TOOL_TAB } from '../ag3/tab-vendors';
import { WEATHER_TOOL_TAB } from '../ag3/tab-weather';
import { WHATSAPP_TOOL_TAB } from '../ag3/tab-whatsapp';
import { CREW_APP_VIEW } from '../ag3/view-crew';
import { GUEST_APP_VIEW } from '../ag3/view-guest';
import { LIVE_APP_VIEW } from '../ag3/view-live';
import type { AppView, ToolTab } from './types';

/** Results tabs added by AG3, in display order. */
export const AG3_TOOLS: readonly ToolTab[] = [
  WEATHER_TOOL_TAB,
  DRILLS_TOOL_TAB,
  EVENT_DAY_TOOL_TAB,
  WHATSAPP_TOOL_TAB,
  VENDORS_TOOL_TAB,
  GUESTS_TOOL_TAB,
];

/** Full-page views added by AG3. */
export const AG3_VIEWS: readonly AppView[] = [LIVE_APP_VIEW, GUEST_APP_VIEW, CREW_APP_VIEW];
