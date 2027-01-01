import { expect, test, type Page } from '@playwright/test';

const HYDRATION_PATTERN = /hydration|server rendered HTML|didn't match/i;

async function collectPageErrors(page: Page) {
  const problems: string[] = [];
  await page.route('**/_vercel/insights/**', route => route.fulfill({ body: '', contentType: 'application/javascript' }));
  await page.route('**/_vercel/speed-insights/**', route => route.fulfill({ body: '', contentType: 'application/javascript' }));

  page.on('console', (message) => {
    const text = message.text();
    if (message.type() === 'error' || HYDRATION_PATTERN.test(text)) {
      problems.push(`${message.type()}: ${text.slice(0, 700)}`);
    }
  });
  page.on('pageerror', (error) => {
    problems.push(`pageerror: ${error.message.slice(0, 700)}`);
  });
  return problems;
}

test('Design Catalog replaces Royal Proclamation and Petal Note with Wisteria and Siena Script', async ({ page }) => {
  const problems = await collectPageErrors(page);

  await page.goto('/', { waitUntil: 'domcontentloaded' });
  const templates = page.locator('#templates');

  await expect(templates.locator('[data-home-template]')).toHaveCount(8);
  await expect(templates.locator('[data-home-template="royal"]')).toHaveCount(0);
  await expect(templates.locator('[data-home-template="petal-note"]')).toHaveCount(0);

  const wisteriaCard = templates.locator('[data-home-template="cinematic-wisteria"]');
  const sienaCard = templates.locator('[data-home-template="cinematic-siena-script"]');

  await expect(wisteriaCard).toBeVisible();
  await expect(wisteriaCard).toContainText('Wisteria');
  await expect(wisteriaCard.getByRole('link', { name: 'Preview design: Wisteria' })).toHaveAttribute('href', '/preview/cinematic/wisteria');

  await expect(sienaCard).toBeVisible();
  await expect(sienaCard).toContainText('Siena Script');
  await expect(sienaCard.getByRole('link', { name: 'Preview design: Siena Script' })).toHaveAttribute('href', '/preview/cinematic/siena-script');

  // Trigger native lazy loading without changing React's markup during hydration.
  await wisteriaCard.scrollIntoViewIfNeeded();
  await expect.poll(() =>
    wisteriaCard.locator('img').evaluate((img) => (img as HTMLImageElement).complete && (img as HTMLImageElement).naturalWidth > 0)
  ).toBe(true);
  await sienaCard.scrollIntoViewIfNeeded();
  await expect.poll(() =>
    sienaCard.locator('img').evaluate((img) => (img as HTMLImageElement).complete && (img as HTMLImageElement).naturalWidth > 0)
  ).toBe(true);

  await wisteriaCard.getByRole('link', { name: 'Preview design: Wisteria' }).click();
  await expect(page).toHaveURL(/\/preview\/cinematic\/wisteria$/);
  await expect(page.locator('[data-cinematic-invitation="wisteria"]')).toBeVisible();

  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.locator('[data-home-template="cinematic-siena-script"]').getByRole('link', { name: 'Preview design: Siena Script' }).click();
  await expect(page).toHaveURL(/\/preview\/cinematic\/siena-script$/);
  await expect(page.locator('[data-editorial-scene="siena-script"]')).toBeVisible();

  expect(problems).toEqual([]);
});

for (const width of [375, 1440]) {
  test.describe(`homepage autoplay at ${width}px`, () => {
    test.use({ viewport: { width, height: 850 }, hasTouch: width === 375 });

    test('video plays silently until the visitor explicitly enables sound', async ({ page }) => {
      const problems = await collectPageErrors(page);
      await page.goto('/', { waitUntil: 'domcontentloaded' });

      const video = page.locator('#demo-video video');
      await expect(video).toHaveAttribute('src', '/demo/quickweds-app-demo.mp4');
      await expect(video).toHaveAttribute('autoplay', '');
      await expect(video).toHaveAttribute('muted', '');
      await expect(video).toHaveAttribute('playsinline', '');
      await expect(video).toHaveAttribute('preload', 'auto');
      await expect(video).toHaveJSProperty('muted', true);
      await expect.poll(() => video.evaluate(node => (node as HTMLVideoElement).currentTime)).toBeGreaterThan(0);
      expect(await page.evaluate(() => window.scrollY)).toBe(0);

      const toggle = page.locator('button[data-demo-video-audio-control]');
      await expect(toggle).toHaveAccessibleName('Unmute demo video');
      const heading = page.locator('main h1').first();
      if (width === 375) await heading.tap();
      else await heading.click();
      await page.keyboard.press('a');
      await page.mouse.wheel(0, 300);
      await expect(video).toHaveJSProperty('muted', true);
      await expect(video).toHaveJSProperty('paused', false);
      await expect(toggle).toHaveAttribute('data-demo-audio-state', 'muted');

      await toggle.click();
      await expect(video).toHaveJSProperty('muted', false);
      await expect(video).toHaveJSProperty('paused', false);
      await expect(toggle).toHaveAccessibleName('Mute demo video');
      await toggle.click();
      await expect(video).toHaveJSProperty('muted', true);
      await expect(toggle).toHaveAccessibleName('Unmute demo video');
      await expect(page.locator('#demo-video').getByRole('link', { name: /Watch full tutorial/ })).toHaveAttribute('href', '/demo');
      expect(problems).toEqual([]);
    });
  });
}

for (const width of [375, 1440]) {
  test(`Demo navigation opens the full tutorial directly at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 850 });
    await page.goto('/');
    const nav = page.getByRole('navigation').filter({ has: page.getByRole('link', { name: 'QuickWeds home' }) });
    if (width === 375) {
      await nav.getByRole('button', { name: 'Open navigation menu' }).click();
    }

    const demo = nav.getByRole('link', { name: 'Demo', exact: true });
    await expect(demo).toHaveAttribute('href', '/demo');
    await demo.click();
    await expect(page).toHaveURL(/\/demo$/);
    await expect(page.locator('video')).toHaveAttribute('src', '/demo/quickweds-tutorial.mp4');
    await expect(page.locator('video')).toBeInViewport();
    await expect(page.getByRole('heading', { name: 'Chapters' })).toBeVisible();
  });
}

test('demo page keeps video paused by default and responsive viewports stay overflow-free', async ({ page }) => {
  const problems = await collectPageErrors(page);

  await page.goto('/demo', { waitUntil: 'domcontentloaded' });
  const demoVideo = page.locator('video').first();
  await expect(demoVideo).toHaveAttribute('src', '/demo/quickweds-tutorial.mp4');
  expect(await demoVideo.evaluate((node) => (node as HTMLVideoElement).paused)).toBe(true);
  expect(await demoVideo.getAttribute('autoplay')).toBeNull();

  for (const width of [375, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('button[data-demo-video-audio-control][data-demo-audio-state]')).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(overflow, `viewport width ${width} should not overflow`).toBeLessThanOrEqual(2);
  }

  expect(problems).toEqual([]);
});

test('tutorial chapters seek and play the narrated walkthrough on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/demo');
  const video = page.locator('video');
  await expect(video).toHaveAttribute('controls', '');
  await expect(video.locator('track[kind="captions"]')).toHaveAttribute('src', '/demo/quickweds-tutorial.vtt');
  await expect.poll(() => video.evaluate(node => Math.round((node as HTMLVideoElement).duration))).toBe(563);
  await video.evaluate(node => {
    (node as HTMLVideoElement).textTracks[0].mode = 'showing';
  });
  await expect.poll(() => video.evaluate(node =>
    (node as HTMLVideoElement).textTracks[0].cues?.length
  )).toBeGreaterThan(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);

  const chapters = page.getByRole('region', { name: 'QuickWeds video tutorial' }).getByRole('button');
  await expect(chapters).toHaveCount(9);
  const last = chapters.last();
  await last.click();
  await expect(last).toHaveAttribute('aria-current', 'step');
  await expect(video).toBeInViewport();
  await expect.poll(() => video.evaluate(node => {
    const player = node as HTMLVideoElement;
    return !player.paused && !player.muted && player.currentTime > 515;
  })).toBe(true);
  await chapters.first().click();
  await expect(chapters.first()).toHaveAttribute('aria-current', 'step');
  await expect.poll(() => video.evaluate(node => (node as HTMLVideoElement).currentTime)).toBeLessThan(5);
});
