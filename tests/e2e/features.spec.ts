import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { baselineArtifact, baselineMastermind } from '../../src/core/baseline';
import type { EventInput, Issue, MastermindTask } from '../../src/core/types';

const FIXTURES = join(process.cwd(), 'tests/e2e/fixtures');
const CLIMATE_RAIN = JSON.parse(
  readFileSync(join(FIXTURES, 'climate-rain.json'), 'utf8'),
) as unknown;
const CLIMATE_DRY_AQI = JSON.parse(
  readFileSync(join(FIXTURES, 'climate-dry-aqi.json'), 'utf8'),
) as unknown;
const VENDORS_FIXTURE = JSON.parse(readFileSync(join(FIXTURES, 'vendors.json'), 'utf8')) as unknown;

async function mockAllApis(page: Page, climateMode: 'rain' | 'dry-aqi' = 'rain'): Promise<void> {
  await page.route('**/api/mastermind', async (route) => {
    const body = route.request().postDataJSON() as { input: EventInput };
    await route.fulfill({ json: { source: 'ai', plan: baselineMastermind(body.input) } });
  });
  await page.route('**/api/workhorse', async (route) => {
    const body = route.request().postDataJSON() as {
      input: EventInput;
      task: MastermindTask;
      feedback: Issue[];
    };
    await route.fulfill({
      json: { source: 'ai', artifact: baselineArtifact(body.input, body.task.workstream) },
    });
  });
  await page.route('**/api/critic', async (route) => {
    await route.fulfill({ json: { source: 'ai', issues: [] } });
  });
  await page.route('**/api/climate*', async (route) => {
    const url = route.request().url();
    const useDry = climateMode === 'dry-aqi' || url.toLowerCase().includes('delhi');
    await route.fulfill({ json: useDry ? CLIMATE_DRY_AQI : CLIMATE_RAIN });
  });
  await page.route('**/api/vendors*', async (route) => {
    await route.fulfill({ json: VENDORS_FIXTURE });
  });
  await page.route('**/api/solo*', async (route) => {
    await route.fulfill({ json: { source: 'fallback', lines: [] } });
  });
  await page.route('**/api/crew-chat*', async (route) => {
    await route.fulfill({ json: { source: 'fallback', reply: 'Mock reply' } });
  });
}

async function assertCleanA11yAndNoOverflow(page: Page, label: string): Promise<void> {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze();
  const severe = results.violations.filter(
    (v) => v.impact === 'serious' || v.impact === 'critical',
  );
  expect(
    severe.map(
      (v) =>
        `${label} -> ${v.impact ?? 'unknown'}:${v.id} (${v.help}) @ ${v.nodes.map((n) => `${n.target.join(' ')} ${n.any[0]?.message ?? ''}`).join(' | ')}`,
    ),
  ).toEqual([]);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, `${label} horizontal overflow`).toBeLessThanOrEqual(2);
}

async function planExampleEvent(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: 'Try an example' }).click();
  await page.getByRole('button', { name: 'Plan my event' }).click();
  await expect(page.getByRole('heading', { name: 'Your event plan' })).toBeVisible({
    timeout: 15_000,
  });
}

test('all Results tabs render with zero console errors, zero serious axe issues, and no 360px overflow', async ({
  page,
}) => {
  test.setTimeout(180_000);
  const consoleErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => {
    consoleErrors.push(err.message);
  });

  await mockAllApis(page, 'rain');
  await planExampleEvent(page);

  const tabs = page.getByRole('tab');
  const count = await tabs.count();
  expect(count).toBeGreaterThanOrEqual(6);

  for (let i = 0; i < count; i += 1) {
    const tab = tabs.nth(i);
    const label = (await tab.textContent())?.trim() ?? `tab-${String(i)}`;
    await tab.click();
    const activePanel = page.locator('[role="tabpanel"]:not([hidden])');
    await expect(activePanel).toBeVisible();
    await page.waitForTimeout(150);
    expect(
      ((await activePanel.textContent()) ?? '').trim().length,
      `${label} empty`,
    ).toBeGreaterThan(10);
    await assertCleanA11yAndNoOverflow(page, label);

    // Check any wa.me links inside the active tab are well-formed
    const waHrefs = await activePanel
      .locator('a[href^="https://wa.me/"]')
      .evaluateAll((els) => els.map((e) => e.getAttribute('href') ?? ''));
    for (const href of waHrefs) {
      expect(href).toMatch(/^https:\/\/wa\.me\/(\d+)?\?text=.+/);
    }
  }

  expect(consoleErrors).toEqual([]);
});

test('Weather odds 2.0 renders rain history, dry temperature band, sunset, and Indian AQI', async ({
  page,
}) => {
  await mockAllApis(page, 'rain');
  await planExampleEvent(page);
  await page.getByRole('tab', { name: /Weather odds/i }).click();
  await expect(page.locator('.ag3-weather-panel')).toContainText('60% chance of rain in Hyderabad');
  await expect(page.locator('.ag3-weather-panel')).toContainText('Golden-hour photos');

  // Switch city to Delhi to exercise dry 0%-rain temperature band + Indian AQI fixture
  await page.locator('#ag3-weather-city').fill('Delhi');
  await page.getByRole('button', { name: 'Check weather', exact: true }).click();
  await expect(page.locator('.ag3-weather-panel')).toContainText('0% chance of rain in Delhi');
  await expect(page.locator('.ag3-weather-panel')).toContainText('temperature band');
  await expect(page.locator('.ag3-weather-panel')).toContainText('Very Poor');
  await assertCleanA11yAndNoOverflow(page, 'Weather Delhi AQI');
});

test('#live=, #guest=, and #crew= views render cleanly and +10 min shifts later run-sheet times', async ({
  page,
}) => {
  await mockAllApis(page, 'rain');
  await planExampleEvent(page);
  await page.getByRole('tab', { name: /Event day/i }).click();

  const liveHref = await page
    .getByRole('link', { name: 'Open event-day mode' })
    .getAttribute('href');
  const guestHref = await page.getByRole('link', { name: 'Open guest pass' }).getAttribute('href');
  const crewHref = await page.getByRole('link', { name: 'DJ cues' }).getAttribute('href');
  expect(liveHref).toMatch(/^#live=/);
  expect(guestHref).toMatch(/^#guest=/);
  expect(crewHref).toMatch(/^#crew=/);

  // 1. Live mode + "+10 min" shift check
  await page.goto(`/${liveHref ?? ''}`);
  await expect(page.locator('.ag3-live-page')).toBeVisible();
  const timesBefore = await page.locator('.ag3-live-time').allTextContents();
  expect(timesBefore.length).toBeGreaterThan(2);
  await page.getByRole('button', { name: /running late \+10 min/i }).click();
  const timesAfter = await page.locator('.ag3-live-time').allTextContents();
  expect(timesAfter).not.toEqual(timesBefore);
  await assertCleanA11yAndNoOverflow(page, '#live view');

  // 2. Guest pass view
  await page.goto(`/${guestHref ?? ''}`);
  await expect(page.locator('.ag3-guest-card')).toContainText('GUEST PASS');
  await expect(page.getByRole('link', { name: 'Get directions' })).toBeVisible();
  await assertCleanA11yAndNoOverflow(page, '#guest view');

  // 3. Crew role-filtered view
  await page.goto(`/${crewHref ?? ''}`);
  await expect(page.locator('.ag3-guest-card')).toContainText('CREW · DJ');
  await assertCleanA11yAndNoOverflow(page, '#crew view');
});
