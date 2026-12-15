/**
 * @module core/ag3/whatsapp
 * F12 — Deterministic WhatsApp message kit generator in English and natural
 * Hinglish: guest invite, save-the-date, 3-day reminder, 7-day to-do digest,
 * per-category vendor enquiries, and post-event thank-you.
 */
import { addDays, daysBetween, formatDateLong, isIsoDate } from '../dates';
import type { BudgetLine, ChecklistItem, FinalPlan } from '../types';
import { deriveEventTitle, formatClockMin, parseStartTimeMin } from './run-sheet';

/** Supported message languages. */
export type WhatsAppLang = 'en' | 'hinglish';

/** One ready-to-send WhatsApp message card. */
export interface WhatsAppMessage {
  readonly id: string;
  readonly group: 'guests' | 'crew' | 'vendors';
  readonly title: string;
  readonly text: string;
  readonly charCount: number;
}

const WEEKLY_WINDOW_DAYS = 7;
const REMINDER_DAYS_BEFORE = 3;
const FALLBACK_TASK_COUNT = 3;
const INR_FMT = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });

function fmtInr(amount: number): string {
  return `₹${INR_FMT.format(Math.round(amount))}`;
}

function fmtDate(iso: string): string {
  return isIsoDate(iso) ? formatDateLong(iso) : iso;
}

function cityOf(plan: FinalPlan): string {
  const raw = plan.input.city?.trim();
  return raw && raw.length > 0 ? raw : 'Hyderabad';
}

function startOf(plan: FinalPlan): string {
  return formatClockMin(parseStartTimeMin(plan.input.startTime));
}

/**
 * Builds the guest invitation WhatsApp message (reused by F14 Guests tab).
 *
 * @param plan - Finished event plan.
 * @param lang - Message language (`en` or `hinglish`).
 * @returns Plain text guest invite.
 */
export function buildGuestInviteMessage(plan: FinalPlan, lang: WhatsAppLang): string {
  const title = deriveEventTitle(plan.input);
  const date = fmtDate(plan.input.eventDate);
  const time = startOf(plan);
  const city = cityOf(plan);
  if (lang === 'hinglish') {
    return `Namaste! Aap sabko ${title} mein dil se invite kar rahe hain.\nDate: ${date}, ${time}\nCity: ${city}\nPlease apna RSVP aur veg/non-veg preference reply kar dein. Aapke aane ka intezaar rahega!`;
  }
  return `You're warmly invited to ${title}!\nDate: ${date} at ${time}\nCity: ${city}\nPlease reply with your RSVP and dietary preference (veg / Jain / non-veg) so we can plan comfortably.`;
}

/**
 * Builds a vendor quote enquiry message for a specific budget category (reused by F13 Vendors tab).
 *
 * @param options - Plan, category label, budgeted amount, language, and optional vendor name.
 * @returns Plain text vendor enquiry.
 */
export function buildVendorEnquiryMessage(options: {
  readonly plan: FinalPlan;
  readonly category: string;
  readonly budgetAmount: number;
  readonly lang: WhatsAppLang;
  readonly vendorName?: string;
}): string {
  const { plan, category, budgetAmount, lang, vendorName } = options;
  const greeting = vendorName ? `Hi ${vendorName}` : `Hi ${category} team`;
  const date = fmtDate(plan.input.eventDate);
  const city = cityOf(plan);
  const budget = fmtInr(budgetAmount);
  if (lang === 'hinglish') {
    return `${greeting}, namaste! Hum ${date} ko ${city} mein ek ${plan.input.eventType} plan kar rahe hain (~${String(plan.input.guests)} guests). ${category} ke liye humara budget approx ${budget} hai. Kya aap is date par available hain? Please apna quote aur package details share karein.`;
  }
  return `${greeting}, we are planning a ${plan.input.eventType} in ${city} on ${date} for ${String(plan.input.guests)} guests. Our budget for ${category} is around ${budget}. Could you please confirm availability and share a quote?`;
}

function buildWeeklyDigestText(plan: FinalPlan, lang: WhatsAppLang): string {
  const today = plan.input.today;
  const dueSoon: ChecklistItem[] = plan.checklist.filter((item) => {
    if (!isIsoDate(today) || !isIsoDate(item.dueDate)) return false;
    const diff = daysBetween(today, item.dueDate);
    return diff >= 0 && diff <= WEEKLY_WINDOW_DAYS;
  });
  const selected = dueSoon.length > 0 ? dueSoon : plan.checklist.slice(0, FALLBACK_TASK_COUNT);
  const byDate = new Map<string, string[]>();
  for (const item of selected) {
    const bucket = byDate.get(item.dueDate) ?? [];
    bucket.push(item.text);
    byDate.set(item.dueDate, bucket);
  }
  const lines = [...byDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, texts]) => `${fmtDate(date)}:\n${texts.map((t) => `- ${t}`).join('\n')}`);
  const header =
    lang === 'hinglish'
      ? `Is hafte ke to-dos (${deriveEventTitle(plan.input)}):`
      : `This week's to-do digest (${deriveEventTitle(plan.input)}):`;
  return lines.length > 0 ? `${header}\n${lines.join('\n')}` : `${header}\n- All caught up!`;
}

function makeCard(
  id: string,
  group: WhatsAppMessage['group'],
  title: string,
  text: string,
): WhatsAppMessage {
  return { id, group, title, text, charCount: text.length };
}

function buildCoreMessages(plan: FinalPlan, lang: WhatsAppLang): readonly WhatsAppMessage[] {
  const title = deriveEventTitle(plan.input);
  const date = fmtDate(plan.input.eventDate);
  const time = startOf(plan);
  const city = cityOf(plan);
  const reminderDate = isIsoDate(plan.input.eventDate)
    ? fmtDate(addDays(plan.input.eventDate, -REMINDER_DAYS_BEFORE))
    : date;
  const saveText =
    lang === 'hinglish'
      ? `Save the date! ${title} — ${date}, ${city}. Formal details jaldi share karenge. Calendar block kar lijiye!`
      : `Save the date! ${title} is happening on ${date} in ${city}. Full schedule and venue details coming soon.`;
  const reminderText =
    lang === 'hinglish'
      ? `Bas 3 din baaki hain! ${title} on ${date} at ${time} (${city}). Time par pahunchiyega — milte hain jaldi! (Send on ${reminderDate})`
      : `Just 3 days to go! Reminder for ${title} on ${date} at ${time} in ${city}. We can't wait to see you there! (Schedule for ${reminderDate})`;
  const thanksText =
    lang === 'hinglish'
      ? `Dil se shukriya ${title} ka hissa banne ke liye! Aap sabki presence ne is din ko yaadgaar bana diya. Photos jaldi share karenge!`
      : `Thank you so much for celebrating ${title} with us! Your presence made the day truly special. We will share photos soon.`;
  return [
    makeCard('guest-invite', 'guests', 'Guest invite', buildGuestInviteMessage(plan, lang)),
    makeCard('save-the-date', 'guests', 'Save-the-date', saveText),
    makeCard('reminder-3d', 'guests', '3-day reminder', reminderText),
    makeCard('weekly-digest', 'crew', 'Weekly to-do digest', buildWeeklyDigestText(plan, lang)),
    makeCard('thank-you', 'guests', 'Thank-you message', thanksText),
  ];
}

/**
 * Generates the full WhatsApp message kit for a plan in English or Hinglish.
 *
 * @param plan - Finished event plan.
 * @param lang - Target language (`en` or `hinglish`).
 * @returns Ordered list of ready-to-send {@link WhatsAppMessage} cards.
 */
export function buildWhatsAppKit(plan: FinalPlan, lang: WhatsAppLang): readonly WhatsAppMessage[] {
  const core = buildCoreMessages(plan, lang);
  const vendorLines: readonly BudgetLine[] = plan.budget.filter(
    (line) => !/conting|emerg|buffer|reserve/i.test(line.category),
  );
  const vendorCards = vendorLines.map((line, index) =>
    makeCard(
      `vendor-${String(index + 1)}`,
      'vendors',
      `Vendor enquiry — ${line.category}`,
      buildVendorEnquiryMessage({
        plan,
        category: line.category,
        budgetAmount: line.amount,
        lang,
      }),
    ),
  );
  return [...core, ...vendorCards];
}
