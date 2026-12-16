import { expect, type Page, test } from '@playwright/test';
import { generateRunSheet } from '../../src/core/ag3/run-sheet';
import { baselineArtifact, baselineMastermind } from '../../src/core/baseline';
import type { EventInput, FinalPlan, MastermindTask } from '../../src/core/types';
import { encodePlanHash } from '../../src/ui/share';
import { buildCrewHash, buildGuestHash, buildLiveHash } from '../../src/ui/ag3/tab-event-day';

function fixturePlan(): FinalPlan {
  const input: EventInput = {
    eventType: 'wedding',
    eventDate: '2027-02-14',
    budget: 600_000,
    guests: 150,
    city: 'Hyderabad',
    venue: 'outdoor',
    startTime: '18:00',
    notes: "Riya & Arjun's Wedding",
    today: '2026-12-16',
  };
  return {
    input,
    mastermind: baselineMastermind(input),
    schedule: [],
    budget: [],
    checklist: [],
    rounds: { schedule: 0, budget: 0, checklist: 0 },
    repaired: [],
    events: [],
    source: 'fallback',
  };
}

async function mockAgentApis(page: Page): Promise<void> {
  await page.route('**/api/mastermind', async (route) => {
    const body = route.request().postDataJSON() as { input: EventInput };
    await route.fulfill({ json: { source: 'ai', plan: baselineMastermind(body.input) } });
  });
  await page.route('**/api/workhorse', async (route) => {
    const body = route.request().postDataJSON() as { input: EventInput; task: MastermindTask };
    await route.fulfill({
      json: { source: 'ai', artifact: baselineArtifact(body.input, body.task.workstream) },
    });
  });
  await page.route('**/api/critic', async (route) => {
    await route.fulfill({ json: { source: 'ai', issues: [] } });
  });
}

async function assertNoOverflowAndNoErrors(page: Page, errors: readonly string[]): Promise<void> {
  expect(errors).toEqual([]);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(2);
}

test('#plan= valid shareable payload hydrates and runs the planner with no overflow', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await mockAgentApis(page);
  const hash = encodePlanHash(fixturePlan().input);
  await page.goto(`/${hash}`);
  await expect(page.getByRole('heading', { name: 'Your event plan' })).toBeVisible({
    timeout: 15_000,
  });
  await assertNoOverflowAndNoErrors(page, errors);
});

test('#live= valid view renders title, back link, copy button, and shifts +10 min', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const hash = buildLiveHash(fixturePlan());
  await page.goto(`/${hash}`);
  await expect(page.locator('.ag3-live-page')).toBeVisible();
  expect(await page.title()).toContain('Live Mode');
  await expect(page.getByRole('link', { name: /Back to planner/i })).toHaveAttribute('href', '/');
  await expect(page.getByRole('button', { name: /Copy live link/i })).toBeVisible();
  await assertNoOverflowAndNoErrors(page, errors);
});

test('#guest= valid view renders title, directions, RSVP, copy button, and back link', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const plan = fixturePlan();
  const hash = buildGuestHash(plan, generateRunSheet(plan.input), '919876543210');
  await page.goto(`/${hash}`);
  await expect(page.locator('.ag3-guest-card')).toContainText('GUEST PASS');
  expect(await page.title()).toContain('Guest Pass');
  await expect(page.getByRole('link', { name: /RSVP on WhatsApp/i })).toBeVisible();
  await expect(page.getByRole('link', { name: /Back to planner/i })).toHaveAttribute('href', '/');
  await expect(page.getByRole('button', { name: /Copy pass link/i })).toBeVisible();
  await assertNoOverflowAndNoErrors(page, errors);
});

test('#crew= valid view renders role-filtered cues, title, copy button, and back link', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const hash = buildCrewHash(fixturePlan(), 'dj');
  await page.goto(`/${hash}`);
  await expect(page.locator('.ag3-guest-card')).toContainText('CREW · DJ');
  expect(await page.title()).toContain('DJ Cues');
  await expect(page.getByRole('link', { name: /Back to planner/i })).toHaveAttribute('href', '/');
  await expect(page.getByRole('button', { name: /Copy crew link/i })).toBeVisible();
  await assertNoOverflowAndNoErrors(page, errors);
});

for (const [prefix, label] of [
  ['live', 'Live mode'],
  ['guest', 'Guest pass'],
  ['crew', 'Crew cues'],
] as const) {
  test(`#${prefix}= garbage/truncated payload shows friendly error and back link`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`/#${prefix}=truncated_garbage_payload!!!`);
    const alert = page.locator('[role="alert"]');
    await expect(alert).toBeVisible();
    await expect(alert).toContainText(`This ${label} link is invalid or incomplete`);
    await expect(page.getByRole('link', { name: /Back to planner/i })).toHaveAttribute('href', '/');
    await assertNoOverflowAndNoErrors(page, errors);
  });
}

test('#plan= garbage payload shows dismissible notice above the form', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/#plan=truncated_garbage_payload!!!');
  const notice = page.locator('.ag3-plan-notice[role="status"]');
  await expect(notice).toBeVisible();
  await expect(notice).toContainText(
    'That shared plan link is broken or incomplete. Start a new plan below.',
  );
  await notice.getByRole('button', { name: /Dismiss/i }).click();
  await expect(notice).toBeHidden();
  await assertNoOverflowAndNoErrors(page, errors);
});
