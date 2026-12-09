import { expect, test } from '@playwright/test';

/** Demo walkthrough of Encore for judges: fills example wedding, runs agents, tours results. */
test('demo walkthrough', async ({ page }) => {
  await page.goto('/');
  await page.waitForTimeout(1000);
  await page.getByRole('button', { name: 'Try an example' }).click();
  await page.waitForTimeout(700);
  await page.getByRole('button', { name: 'Plan my event' }).click();
  await expect(page.getByRole('heading', { name: 'Your event plan' })).toBeVisible({
    timeout: 60_000,
  });
  await page.waitForTimeout(1200);
  await page.getByRole('tab', { name: 'Budget' }).click();
  await page.waitForTimeout(1000);
  await page.getByRole('tab', { name: 'Checklist' }).click();
  await page.getByRole('checkbox').first().check();
  await page.waitForTimeout(800);
  await page.getByRole('tab', { name: 'Review trail' }).click();
  await page.waitForTimeout(1000);
  await page.screenshot({ path: 'docs/screenshot.png', fullPage: true });
});
