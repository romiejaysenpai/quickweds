import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import jsQR from 'jsqr';
import { WEDDING_TOOLS } from '../src/lib/wedding-tools';

test('all eight tools have visible, crawlable answers and canonical metadata', async ({ browser }) => {
  test.setTimeout(90_000);
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1280, height: 960 } });
  try {
    const page = await context.newPage();
    await page.goto('/tools');
    for (const tool of WEDDING_TOOLS) {
      await expect(page.locator(`main a[href="/tools/${tool.slug}"]`)).toBeVisible();
    }
    for (const tool of WEDDING_TOOLS) {
      const path = `/tools/${tool.slug}`;
      const response = await page.goto(path, { waitUntil: 'domcontentloaded' });
      expect(response?.status(), path).toBe(200);
      await expect(page.locator('h1')).toHaveText(tool.title);
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `https://www.quickweds.site${path}`);
      const schema = await page.locator('script[type="application/ld+json"]').allTextContents();
      const items = schema.flatMap((text) => JSON.parse(text)['@graph'] ?? []);
      const application = items.find((item) => item['@type'] === 'WebApplication');
      expect(application.offers.price).toBe(0);
      const faq = items.find((item) => item['@type'] === 'FAQPage');
      for (const question of faq.mainEntity) {
        await expect(page.getByText(question.name, { exact: true })).toBeVisible();
        await expect(page.getByText(question.acceptedAnswer.text, { exact: true })).toBeVisible();
      }
      await expect(page.locator(`main a[href="${tool.cta}"]`)).toBeVisible();
    }
  } finally {
    await context.close();
  }
});

test.describe('free tools on a phone', () => {
  test.use({ viewport: { width: 360, height: 900 }, timezoneId: 'Asia/Manila' });

  test.afterEach(async ({ page }) => {
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  });

  test('adjusts a budget, downloads the calculation and clears invalid results', async ({ page }) => {
    await page.goto('/tools/wedding-budget-calculator');
    await page.getByLabel('Budget in pesos').fill('200000');
    await page.getByLabel('Guest count').fill('80');
    const result = page.getByRole('region', { name: 'Your result' });
    await expect(result).toContainText('₱2,500 per guest');
    await expect(result).toContainText('₱84,000');
    const downloading = page.waitForEvent('download');
    await result.getByRole('button', { name: 'Download text' }).click();
    const download = await downloading;
    expect(await readFile(await download.path(), 'utf8')).toContain('₱200,000 for 80 guests');
    await page.getByLabel('Guest count').fill('0');
    await expect(page.getByText(/Enter a whole guest count/)).toBeVisible();
    await expect(result.getByRole('button')).toHaveCount(0);
  });

  test('counts extra seats once and flags over-capacity plans', async ({ page }) => {
    await page.goto('/tools/guest-list-calculator');
    await page.getByLabel('Extra plus-ones').fill('10');
    await page.getByLabel('Venue capacity').fill('100');
    const result = page.getByRole('region', { name: 'Your result' });
    await expect(result).toContainText('105 guests · 11 tables');
    await expect(result).toContainText('6 tables of 10 and 5 tables of 9');
    await expect(result).toContainText('Over capacity by 5 seats');
  });

  test('drafts and copies a Tagalog reminder with a deadline', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto('/tools/rsvp-wording-generator');
    await page.getByLabel('Language').selectOption('Tagalog');
    await page.getByRole('combobox', { name: 'Message', exact: true }).selectOption('Reminder');
    await page.getByLabel('Reply date').fill('2030-02-15');
    await expect(page.locator('blockquote[lang="tl"]')).toContainText('2030');
    await page.getByRole('button', { name: 'Copy result' }).click();
    await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('Kinukumpirma');
  });

  test('handles long names without breaking the page', async ({ page }) => {
    await page.goto('/tools/wedding-hashtag-generator');
    await page.getByLabel('First name or nickname').fill('Andrea'.repeat(5));
    await page.getByLabel('Partner’s name or nickname').fill('Nicolás'.repeat(4));
    await page.getByLabel('Wedding year').fill('2030');
    await expect(page.getByRole('region', { name: 'Your result' }).getByRole('listitem')).toHaveCount(5);
  });

  test('calculates remaining days in the device time zone', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2028-02-27T18:45:00Z'));
    await page.goto('/tools/wedding-countdown');
    await page.getByLabel('Wedding date').fill('2028-03-01');
    await expect(page.getByText('2 days to go')).toBeVisible();
    await page.getByLabel('Wedding date').fill('2028-02-28');
    await expect(page.getByText('Today is the day!')).toBeVisible();
    await page.getByLabel('Wedding date').fill('2028-02-27');
    await expect(page.getByText(/Choose today/)).toBeVisible();
  });

  test('downloads a QR code pointing to the original public link', async ({ page }) => {
    await page.goto('/tools/wedding-qr-code-generator');
    const link = page.getByLabel('Public wedding link');
    await link.fill('javascript:alert(1)');
    await expect(page.getByRole('button', { name: 'Download PNG' })).toHaveCount(0);
    const url = 'https://example.org/w/our-day#rsvp';
    await link.fill(url);
    const code = page.getByRole('img', { name: 'Wedding invitation QR code' });
    await expect(code).toBeVisible();
    const pixels = await code.evaluate((node) => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 256;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(node as HTMLCanvasElement, 0, 0, 256, 256);
      return Array.from(ctx.getImageData(0, 0, 256, 256).data);
    });
    expect(jsQR(new Uint8ClampedArray(pixels), 256, 256)?.data).toBe(url);
    const downloading = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download PNG' }).click();
    expect((await downloading).suggestedFilename()).toBe('wedding-invitation-qr.png');
    await expect(page.getByRole('region', { name: 'Your result' }).getByRole('button')).toHaveCount(1);
    expect(page.url()).not.toContain('example.org');
  });

  test('changes the palette mood and rejects incomplete colors', async ({ page }) => {
    await page.goto('/tools/wedding-color-palette');
    const field = page.getByLabel('Main hex color');
    await field.fill('#BAA');
    await expect(page.getByText(/Use a six-digit hex/)).toBeVisible();
    await field.fill('#AACCEE');
    await expect(page.locator('dd')).toHaveCount(5);
    const before = await page.locator('dd').nth(2).textContent();
    await page.getByLabel('Mood').selectOption('Coastal');
    await expect(page.locator('dd').nth(2)).not.toHaveText(before!);
    await expect(page.getByText('#AACCEE', { exact: true })).toBeVisible();
  });

  test('marks events after midnight and skips unnecessary trips', async ({ page }) => {
    await page.goto('/tools/wedding-timeline-generator');
    await page.getByLabel('Ceremony start').fill('23:00');
    await page.getByLabel('Travel to reception').fill('0');
    await expect(page.getByText('12:00 AM (next day)', { exact: true })).toBeVisible();
    await expect(page.getByText('Leave for reception', { exact: true })).toHaveCount(0);
  });
});
