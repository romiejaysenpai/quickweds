import { expect, test } from '@playwright/test';

const landingPages = [
  { path: '/wedding-website-builder', heading: /wedding website/i },
  { path: '/wedding-rsvp', heading: /online wedding rsvp/i },
  { path: '/wedding-planner-philippines', heading: /wedding website.*planner.*Filipino couples/i },
];

for (const width of [390, 1280]) {
  test(`search landing pages explain setup and plans without JavaScript at ${width}px`, async ({ browser, request }, testInfo) => {
    const context = await browser.newContext({ javaScriptEnabled: false, reducedMotion: 'reduce', viewport: { width, height: 900 } });
    try {
      const page = await context.newPage();
      for (const landing of landingPages) {
        const response = await page.goto(landing.path, { waitUntil: 'domcontentloaded' });
        expect(response?.status()).toBe(200);
        await expect(page.getByRole('heading', { level: 1 })).toHaveText(landing.heading);

        const preparation = page.locator('#getting-started');
        await expect(preparation).toBeVisible();
        await expect(preparation.getByRole('heading', { level: 2 })).toBeVisible();
        expect(await preparation.locator('li').count()).toBeGreaterThanOrEqual(3);
        const links = await preparation.getByRole('link').evaluateAll((elements) =>
          elements.map((element) => element.getAttribute('href') ?? ''),
        );
        expect(links.length).toBeGreaterThan(0);
        for (const href of new Set(links)) {
          expect(href).toMatch(/^\//);
          const destination = await request.get(href, { maxRedirects: 0 });
          await expect(destination, href).toBeOK();
        }

        // Search engines and visitors should receive the same plan answers.
        const scripts = await page.locator('script[type="application/ld+json"]').allTextContents();
        const faq = scripts.flatMap((text) => {
          const document = JSON.parse(text);
          return document['@graph'] ?? [document];
        }).find((entry) => entry['@type'] === 'FAQPage');
        expect(faq).toBeTruthy();
        for (const question of faq.mainEntity) {
          const details = page.locator('details').filter({
            has: page.locator('summary').filter({ hasText: question.name }),
          });
          await details.locator('summary').click();
          await expect(details.locator('p')).toHaveText(question.acceptedAnswer.text);
        }

        if (landing.path !== '/wedding-rsvp') {
          const publishingAnswer = page.locator('details').filter({ hasText: 'Canva-style' });
          await expect(publishingAnswer).toContainText('Cinematic');
          await expect(publishingAnswer).toContainText('Pro');
          await expect(publishingAnswer).toContainText('preview');
        } else {
          await expect(page.locator('details').filter({ hasText: '50' })).toContainText('confirmations');
        }
        await expect(page.locator('a[href="/builder"]').first()).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        await preparation.evaluate((element) => {
          window.scrollTo({ top: element.getBoundingClientRect().top + window.scrollY - 96, behavior: 'instant' });
        });
        await page.screenshot({ path: testInfo.outputPath(`${landing.path.slice(1)}-viewport.png`) });
      }
    } finally {
      await context.close();
    }
  });
}
