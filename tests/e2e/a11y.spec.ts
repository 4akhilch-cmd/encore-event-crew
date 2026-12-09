import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { baselineArtifact, baselineMastermind } from '../../src/core/baseline';
import type { EventInput, Issue, MastermindTask } from '../../src/core/types';

async function mockAgentApis(page: Page): Promise<void> {
  await page.route('**/api/mastermind', async (route) => {
    const body = route.request().postDataJSON() as { input: EventInput };
    await route.fulfill({
      json: { source: 'ai', plan: baselineMastermind(body.input) },
    });
  });

  await page.route('**/api/workhorse', async (route) => {
    const body = route.request().postDataJSON() as {
      input: EventInput;
      task: MastermindTask;
      feedback: Issue[];
    };
    const artifact = baselineArtifact(body.input, body.task.workstream);
    if (artifact.workstream === 'budget' && body.feedback.length === 0) {
      // Deliberately overshoot by ₹42,000 on round 1 so Devil's Advocate sends it back.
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

async function assertAccessibleAndNoOverflow(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze();
  const severe = results.violations.filter(
    (v) => v.impact === 'serious' || v.impact === 'critical',
  );
  expect(severe.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
}

test.beforeEach(async ({ page }) => {
  await mockAgentApis(page);
});

test('empty form: zero serious/critical WCAG 2.2 AA violations and no overflow', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText(
    'Plan the event. Let the agents argue about it.',
  );
  await assertAccessibleAndNoOverflow(page);
});

test('full journey: example -> plan -> results tabs -> checklist persists -> axe clean', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Try an example' }).click();
  await page.getByRole('button', { name: 'Plan my event' }).click();

  // Agent room shows Devil's Advocate rejection and approval.
  await expect(page.getByRole('heading', { name: 'Agent room' })).toBeVisible();
  await expect(page.getByText('SENT BACK').first()).toBeVisible();
  await expect(page.getByText('APPROVED').first()).toBeVisible();

  // Results section with all 4 tabs visible.
  await expect(page.getByRole('heading', { name: 'Your event plan' })).toBeVisible();
  const scheduleTab = page.getByRole('tab', { name: 'Schedule' });
  const budgetTab = page.getByRole('tab', { name: 'Budget' });
  const checklistTab = page.getByRole('tab', { name: 'Checklist' });
  const trailTab = page.getByRole('tab', { name: 'Review trail' });

  await expect(scheduleTab).toHaveAttribute('aria-selected', 'true');
  await expect(budgetTab).toBeVisible();
  await expect(checklistTab).toBeVisible();
  await expect(trailTab).toBeVisible();

  // Keyboard navigation across tabs.
  await scheduleTab.focus();
  await page.keyboard.press('ArrowRight');
  await expect(budgetTab).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('table')).toContainText('₹6,00,000');

  // Review trail proves the Devil's Advocate send-back is recorded.
  await trailTab.click();
  await expect(page.getByRole('tabpanel', { name: 'Review trail' })).toContainText('SENT BACK');

  // Checklist tick persists across reload.
  await checklistTab.click();
  const firstCheckbox = page.getByRole('checkbox').first();
  await firstCheckbox.check();
  await expect(page.locator('.checklist-progress')).toContainText('1 /');

  // Axe check on the populated results view.
  await assertAccessibleAndNoOverflow(page);

  // Reload and re-run the same example input -> checklist tick still checked.
  await page.reload();
  await page.getByRole('button', { name: 'Try an example' }).click();
  await page.getByRole('button', { name: 'Plan my event' }).click();
  await expect(page.getByRole('heading', { name: 'Your event plan' })).toBeVisible();
  await page.getByRole('tab', { name: 'Checklist' }).click();
  await expect(page.getByRole('checkbox').first()).toBeChecked();
  await expect(page.locator('.checklist-progress')).toContainText('1 /');
});
