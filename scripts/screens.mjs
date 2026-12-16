/**
 * Captures docs/screens/*.webp screenshots for Encore using Playwright Chromium
 * and runs a multi-viewport (360 / 768 / 1440, light + dark) self-check.
 *
 * Usage: node scripts/screens.mjs [baseUrl]
 */
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const BASE_URL = process.argv[2] ?? 'http://localhost:5301';
const OUT_DIR = path.resolve('docs/screens');
fs.mkdirSync(OUT_DIR, { recursive: true });

async function saveWebp(page, filename, quality = 0.84) {
  const pngBuf = await page.screenshot({ type: 'png' });
  const pngBase64 = pngBuf.toString('base64');
  const webpBase64 = await page.evaluate(
    async ({ b64, q }) => {
      const img = new Image();
      img.src = `data:image/png;base64,${b64}`;
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d');
      ctx?.drawImage(img, 0, 0);
      return canvas.toDataURL('image/webp', q).split(',')[1] ?? '';
    },
    { b64: pngBase64, q: quality },
  );
  const outPath = path.join(OUT_DIR, filename);
  const buf = Buffer.from(webpBase64, 'base64');
  fs.writeFileSync(outPath, buf);
  console.log(`Captured ${filename} (${Math.round(buf.length / 1024)} KB)`);
}

async function mockApis(page) {
  let budgetCalls = 0;
  await page.route('**/api/mastermind', async (route) => {
    await route.fulfill({
      json: {
        source: 'ai',
        plan: {
          summary: 'Three parallel workstreams for a 150-guest Hyderabad wedding reception.',
          tasks: [
            { id: 't1', workstream: 'schedule', title: 'Schedule', instructions: 'Build timeline' },
            { id: 't2', workstream: 'budget', title: 'Budget', instructions: 'Split ₹6,00,000' },
            { id: 't3', workstream: 'checklist', title: 'Checklist', instructions: 'Build tasks' },
          ],
        },
      },
    });
  });
  await page.route('**/api/workhorse', async (route) => {
    await new Promise((r) => setTimeout(r, 350));
    const body = route.request().postDataJSON();
    const ws = body?.task?.workstream;
    if (ws === 'budget') {
      budgetCalls += 1;
      const overrun = budgetCalls === 1 ? 42_000 : 0;
      await route.fulfill({
        json: {
          source: 'ai',
          artifact: {
            workstream: 'budget',
            lines: [
              { category: 'Venue & lighting', amount: 180_000, note: 'Outdoor garden lawn' },
              { category: 'Catering', amount: 210_000, note: '150 guests × ₹1,400' },
              {
                category: 'Decor & stage',
                amount: 174_000 + overrun,
                note: 'Floral + acoustic PA',
              },
              { category: 'Contingency', amount: 36_000, note: '6% reserve' },
            ],
          },
        },
      });
      return;
    }
    await route.fulfill({ status: 500, json: { error: 'use fallback' } });
  });
  await page.route('**/api/critic', async (route) => {
    await route.fulfill({ json: { source: 'ai', issues: [] } });
  });
  await page.route('**/api/climate**', async (route) => {
    await route.fulfill({
      json: {
        city: 'Hyderabad',
        latitude: 17.385,
        longitude: 78.4867,
        windowDays: 7,
        years: Array.from({ length: 10 }, (_, i) => ({
          year: 2016 + i,
          rainMm: i % 4 === 0 ? 6.2 : 0.4,
          maxTempC: 31 + (i % 3),
          minTempC: 19 + (i % 2),
        })),
      },
    });
  });
  await page.route('**/api/vendors**', async (route) => {
    await route.fulfill({
      json: {
        vendors: [
          {
            name: 'Nizam Garden Lawns',
            area: 'Jubilee Hills, Hyderabad',
            lat: 17.43,
            lon: 78.41,
            osmUrl: 'https://www.openstreetmap.org/',
          },
        ],
      },
    });
  });
}

async function checkOverflow(page, label) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  console.log(`Overflow [${label}]: ${overflow}px`);
}

async function main() {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', (err) => pageErrors.push(err.message));
  await mockApis(page);

  await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  await page.waitForTimeout(400);
  await saveWebp(page, 'hero.webp');
  await checkOverflow(page, '1440-light-hero');

  // Run example plan to capture live Agent Room mid-argument & full Results
  await page.getByRole('button', { name: 'Try an example' }).click();
  await page.getByRole('button', { name: 'Plan my event' }).click();
  await page.locator('.agent-room').waitFor({ state: 'visible', timeout: 10_000 });
  await page.waitForTimeout(900);
  await page.locator('.agent-room').scrollIntoViewIfNeeded();
  await saveWebp(page, 'agent-room.webp');

  const cockpit = page.locator('#results-cockpit');
  await cockpit.waitFor({ state: 'visible', timeout: 15_000 });
  await cockpit.scrollIntoViewIfNeeded();
  await page.waitForTimeout(500);
  await saveWebp(page, 'cockpit.webp');

  // Click EVERY tab (R7 check) and capture key screens
  const captureMap = new Map([
    ['judge', 'judge.webp'],
    ['solo', 'solo.webp'],
    ['weather', 'weather.webp'],
    ['vendors', 'vendors.webp'],
    ['budget-risk', 'budget-risk.webp'],
    ['edit-budget', 'edit-budget.webp'],
    ['event-day', 'event-day.webp'],
    ['whatsapp', 'whatsapp.webp'],
    ['poster', 'poster.webp'],
    ['my-plans', 'my-plans.webp'],
  ]);
  const allTabs = page.locator('[role="tab"]');
  const tabCount = await allTabs.count();
  console.log(`Clicking all ${tabCount} tabs...`);
  for (let i = 0; i < tabCount; i += 1) {
    const tab = allTabs.nth(i);
    const id = (await tab.getAttribute('id')) ?? '';
    const key = id.replace(/^tab-/, '');
    await tab.click();
    await page.waitForTimeout(300);
    const file = captureMap.get(key);
    if (file) {
      await page.locator(`#panel-${key}`).scrollIntoViewIfNeeded();
      await saveWebp(page, file);
    }
  }

  // Dark mode + 768 + 360 overflow checks
  await page.locator('.theme-toggle').click();
  await page.waitForTimeout(200);
  await checkOverflow(page, '1440-dark-results');
  await page.setViewportSize({ width: 768, height: 900 });
  await checkOverflow(page, '768-dark-results');
  await page.setViewportSize({ width: 360, height: 800 });
  await checkOverflow(page, '360-dark-results');

  // Phone captures (390x844 light)
  await page.locator('.theme-toggle').click();
  await page.locator('#tab-event-day').click();
  await page.waitForTimeout(300);
  const guestHref = await page.locator('a[href*="#guest="]').first().getAttribute('href');

  const phoneCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const phonePage = await phoneCtx.newPage();
  await phonePage.goto(BASE_URL, { waitUntil: 'networkidle' });
  await saveWebp(phonePage, 'hero-phone.webp');
  if (guestHref) {
    const url = guestHref.startsWith('http')
      ? guestHref
      : `${BASE_URL}/${guestHref.replace(/^\//, '')}`;
    await phonePage.goto(url, { waitUntil: 'networkidle' });
    await phonePage.waitForTimeout(300);
    await saveWebp(phonePage, 'guest-pass-phone.webp');
  }

  console.log('Page errors:', pageErrors.length === 0 ? 'NONE' : pageErrors);
  await browser.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
