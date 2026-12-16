import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { baselineArtifact, baselineMastermind } from '../../src/core/baseline';
import type { EventInput, Issue, MastermindTask } from '../../src/core/types';
import { encodePlanHash } from '../../src/ui/share';

async function mockAgentApis(page: Page, workhorseDelayMs = 0): Promise<void> {
  await page.route('**/api/mastermind', async (route) => {
    const body = route.request().postDataJSON() as { input: EventInput };
    await route.fulfill({ json: { source: 'ai', plan: baselineMastermind(body.input) } });
  });

  await page.route('**/api/workhorse', async (route) => {
    if (workhorseDelayMs > 0) {
      await new Promise((r) => setTimeout(r, workhorseDelayMs));
    }
    const body = route.request().postDataJSON() as {
      input: EventInput;
      task: MastermindTask;
      feedback: Issue[];
    };
    const artifact = baselineArtifact(body.input, body.task.workstream);
    if (artifact.workstream === 'budget' && body.feedback.length === 0) {
      const overBudget = {
        workstream: 'budget' as const,
        lines: artifact.lines.map((line, idx) =>
          idx === 0 ? { ...line, amount: line.amount + 42_000 } : line,
        ),
      };
      await route.fulfill({ json: { source: 'ai', artifact: overBudget } });
      return;
    }
    await route.fulfill({ json: { source: 'ai', artifact } });
  });

  await page.route('**/api/critic', async (route) => {
    await route.fulfill({ json: { source: 'ai', issues: [] } });
  });
}

async function assertZeroAxeViolationsAndNoOverflow(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(
    results.violations.map(
      (v) =>
        `${v.impact ?? 'unknown'}:${v.id} - ${v.help} @ ${v.nodes
          .slice(0, 3)
          .map((n) => `${n.target.join(' ')} ${n.any[0]?.message ?? ''}`)
          .join(' | ')}`,
    ),
  ).toEqual([]);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
}

test('empty form: zero axe violations of any severity and no overflow', async ({ page }) => {
  await mockAgentApis(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText(
    'Plan the event. Let the agents argue about it.',
  );
  await assertZeroAxeViolationsAndNoOverflow(page);
});

test('running state: aria-busy active and zero axe violations', async ({ page }) => {
  await mockAgentApis(page, 600);
  await page.goto('/');
  await page.getByRole('button', { name: 'Try an example' }).click();
  await page.getByRole('button', { name: 'Plan my event' }).click();
  await expect(page.locator('.agent-room')).toHaveAttribute('aria-busy', 'true');
  await assertZeroAxeViolationsAndNoOverflow(page);
  await expect(page.getByRole('heading', { name: 'Your event plan' })).toBeVisible();
  await expect(page.locator('.agent-room')).toHaveAttribute('aria-busy', 'false');
});

test('full journey: argument view, focus handoff, insights, checklist persistence, axe clean', async ({
  page,
}) => {
  await mockAgentApis(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Try an example' }).click();
  await page.getByRole('button', { name: 'Plan my event' }).click();

  // Focus moves to the results heading when done.
  const resultsHeading = page.getByRole('heading', { name: 'Your event plan' });
  await expect(resultsHeading).toBeVisible();
  await expect(resultsHeading).toBeFocused();

  // Live argument view links Devil's Advocate rejection -> Workhorse fix.
  await expect(page.getByRole('heading', { name: 'Live send-backs & fixes' })).toBeVisible();
  await expect(page.locator('.arg-panel')).toContainText(/resolved/i);

  // Keyboard tab navigation to Budget + insight strip + exact total.
  const scheduleTab = page.getByRole('tab', { name: 'Schedule', exact: true });
  const budgetTab = page.getByRole('tab', { name: 'Budget', exact: true });
  await scheduleTab.focus();
  await page.keyboard.press('ArrowRight');
  await expect(budgetTab).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('.insight-strip')).toContainText('₹4,000');
  await expect(page.locator('#panel-budget').getByRole('table').first()).toContainText('₹6,00,000');

  // Checklist tick persists across reload.
  await page.getByRole('tab', { name: 'Checklist' }).click();
  await page.getByRole('checkbox').first().check();
  await expect(page.locator('.checklist-progress')).toContainText('1 /');

  // Zero axe violations of ANY severity on the populated results view.
  await assertZeroAxeViolationsAndNoOverflow(page);

  // Reload and re-run -> checklist tick persists.
  await page.reload();
  await page.getByRole('button', { name: 'Try an example' }).click();
  await page.getByRole('button', { name: 'Plan my event' }).click();
  await expect(page.getByRole('heading', { name: 'Your event plan' })).toBeVisible();
  await page.getByRole('tab', { name: 'Checklist' }).click();
  await expect(page.getByRole('checkbox').first()).toBeChecked();
});

test('shareable #plan= link hydrates form and auto-runs the crew', async ({ page }) => {
  await mockAgentApis(page);
  const futureDate = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
  const hash = encodePlanHash({
    eventType: 'conference',
    eventDate: futureDate,
    budget: 250_000,
    guests: 80,
    today: new Date().toISOString().slice(0, 10),
  });
  await page.goto(`/${hash}`);
  await expect(page.getByRole('heading', { name: 'Your event plan' })).toBeVisible();
  await expect(page.locator('.summary-strip')).toContainText('Conference');
  await expect(page.locator('.summary-strip')).toContainText('₹2,50,000');
});

test('200% zoom (640x360): zero horizontal overflow and zero axe violations', async ({ page }) => {
  await mockAgentApis(page);
  await page.setViewportSize({ width: 640, height: 360 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Try an example' }).click();
  await page.getByRole('button', { name: 'Plan my event' }).click();
  await expect(page.getByRole('heading', { name: 'Your event plan' })).toBeVisible();
  await assertZeroAxeViolationsAndNoOverflow(page);
});
