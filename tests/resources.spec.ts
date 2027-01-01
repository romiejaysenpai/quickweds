import { expect, test } from '@playwright/test';
import { GUIDE_INDEX, PLANNING_GUIDES } from '../src/lib/planning-guides';
import { INVITATION_COLLECTIONS, INVITATION_PAGES } from '../src/lib/invitation-pages';
import { WEDDING_TOOLS } from '../src/lib/wedding-tools';
import { siteOrigin } from '../src/lib/seo';

test('public sitemap lists every resource once and excludes wedding and preview pages', async ({ request }) => {
  const sitemap = await request.get('/sitemap.xml');
  expect(sitemap.ok()).toBeTruthy();
  const xml = await sitemap.text();
  const pages = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
  const resources = [
    '/tips', '/tools', '/invitations', '/templates/canva-style', '/templates/cinematic',
    ...GUIDE_INDEX.map(g => g.path), ...WEDDING_TOOLS.map(t => '/tools/' + t.slug),
    ...INVITATION_PAGES.map(p => p.path), ...INVITATION_COLLECTIONS.map(p => p.path),
  ];
  expect(new Set(pages).size).toBe(pages.length);
  for (const path of resources) expect(pages, path).toContain(siteOrigin + path);
  expect(xml).not.toMatch(/\.site\/(preview|w|dashboard|api|rsvp|seat)\//);
  expect((await (await request.get('/robots.txt')).text())).toContain('Disallow: /preview');
});

test('all 30 guides are linked, readable and canonical without JS', async ({ browser }) => {
  test.setTimeout(120000);
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 360, height: 800 } });
  const page = await context.newPage();
  try {
    await page.goto('/tips');
    expect(GUIDE_INDEX).toHaveLength(30);
    const links = await page.locator('main a[href^="/tips/"]').evaluateAll(items => items.map(item => item.getAttribute('href')));
    expect(new Set(links).size).toBe(30);
    for (const { path, title } of GUIDE_INDEX) {
      expect(links).toContain(path);
      const response = await page.goto(path, { waitUntil: 'domcontentloaded' });
      expect(response?.status(), path).toBe(200);
      await expect(page.locator('h1')).toHaveText(title);
      await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', siteOrigin + path);
      const doc = JSON.parse(await page.locator('script[type="application/ld+json"]').first().innerText());
      const article = doc['@graph'].find((item: { '@type': string }) => item['@type'] === 'Article');
      expect(article.headline).toBe(title);
      expect(article.dateModified).toBe(await page.locator('article time').first().getAttribute('datetime'));
      expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(360);
    }
  } finally {
    await context.close();
  }
});

test('guide search, topic filters, copyable examples and useful links', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/tips');
  await page.getByRole('searchbox').fill('tagalog');
  await page.getByRole('combobox', { name: 'Choose a topic' }).selectOption('Invitations & RSVP');
  await expect(page.locator('main li a[href="/tips/wedding-rsvp-wording"]')).toBeVisible();
  await page.getByRole('searchbox').fill('qwertyzzz');
  await expect(page.getByRole('status').filter({ hasText: '0 guides' })).toBeVisible();
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(page.locator('main li a[href^="/tips/"]')).toHaveCount(30);
  await page.locator('a[href="/tips/wedding-invitation-wording-english-tagalog"]').click();
  await expect(page.getByRole('button', { name: 'Copy message' })).toHaveCount(30);
  await page.getByRole('button', { name: 'Copy message' }).first().click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(await page.locator('blockquote').first().textContent());
  const paths = new Set(GUIDE_INDEX.map(g => g.slug));
  for (const guide of PLANNING_GUIDES) {
    for (const slug of guide.related) expect(paths.has(slug), slug).toBe(true);
    expect(guide.related).not.toContain(guide.slug);
    for (const source of guide.sources ?? []) expect(new URL(source.url).protocol).toBe('https:');
  }
});

test('budget guide samples add up with a ten percent reserve', async ({ page }) => {
  await page.goto('/tips/philippines-wedding-budget-breakdown');
  const rows = await page.locator('tbody tr').evaluateAll(items => items.map(item =>
    Array.from(item.querySelectorAll('td')).slice(1).map(cell => Number(cell.innerText.replace(/[^\d]/g, '')))));
  const totals = [150000, 300000, 500000, 1000000];
  totals.forEach((total, index) => {
    expect(rows.reduce((sum, row) => sum + row[index], 0)).toBe(total);
    expect(rows.at(-1)?.[index]).toBe(total / 10);
  });
});

test('published plan terms match the homepage FAQ and review permission is required', async ({ page }) => {
  await page.goto('/');
  const faq = JSON.parse(await page.locator('script[type="application/ld+json"]').first().innerText())['@graph']
    .find((item: { '@type': string }) => item['@type'] === 'FAQPage');
  const answer = faq.mainEntity.find((item: { name: string }) => item.name === 'Can I start free?').acceptedAnswer.text;
  expect(answer).toContain('Publishing those designs requires Pro');
  await expect(page.locator('details').filter({ hasText: 'Can I start free?' })).toContainText(answer);
  await expect(page.locator('body')).not.toContainText('QuickWeds made our RSVPs feel effortless.');
  await page.getByRole('button', { name: 'Leave a Review' }).click();
  await expect(page.getByRole('checkbox', { name: /may publish/ })).toHaveAttribute('required', '');
});

test('unknown marketing slugs return a 404', async ({ request }) => {
  for (const prefix of ['/tips/', '/tools/', '/invitations/', '/invitations/collections/']) {
    const response = await request.get(prefix + 'no-such-resource');
    expect(response.status(), prefix).toBe(404);
  }
});

test('supplier toolkit copies the specific public guide with each message', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/supplier/resources');
  const cards = page.locator('main li');
  await expect(cards).toHaveCount(6);
  for (const card of await cards.all()) {
    const path = await card.getByRole('link').getAttribute('href');
    expect([...GUIDE_INDEX.map(g => g.path), ...WEDDING_TOOLS.map(t => '/tools/' + t.slug)]).toContain(path);
    await card.getByRole('button').click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(siteOrigin + path);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});
