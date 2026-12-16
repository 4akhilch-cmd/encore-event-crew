import { expect, test } from '@playwright/test';

test('#demo=judge plays the demo and opens the Judge view tab automatically', async ({ page }) => {
  await page.goto('/#demo=judge');
  const judgeTab = page.locator('#tab-judge');
  await expect(judgeTab).toBeVisible({ timeout: 25_000 });
  await expect(judgeTab).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#panel-judge')).toBeVisible();
});
