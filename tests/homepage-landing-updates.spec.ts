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

  await templates.scrollIntoViewIfNeeded();
  await templates.locator('img').evaluateAll(images => images.forEach(image => {
    (image as HTMLImageElement).loading = 'eager';
  }));
  await expect.poll(() =>
    wisteriaCard.locator('img').evaluate((img) => (img as HTMLImageElement).complete && (img as HTMLImageElement).naturalWidth > 0)
  ).toBe(true);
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

async function waitForAutoplayMock(page: Page, calls: '__playAttempts' | '__playCalls') {
  // Keep native autoplay from starting before the mocked play() policy runs during hydration.
  await page.route('**/demo/quickweds-app-demo.mp4', async route => {
    await page.waitForFunction(key =>
      (window as unknown as Record<string, unknown[]>)[key]?.length > 0, calls);
    await route.continue();
  }, { times: 1 });
}

test('homepage video autoplays immediately at scrollY=0 and falls back + unlocks sound on first interaction when blocked', async ({ page }) => {
  const problems = await collectPageErrors(page);

  await page.addInitScript(() => {
    const win = window as unknown as {
      __playAttempts: Array<{ muted: boolean; unlocked: boolean }>;
    };
    win.__playAttempts = [];
    let unlocked = false;
    const markUnlocked = () => {
      unlocked = true;
    };
    window.addEventListener('pointerdown', markUnlocked, { capture: true });
    window.addEventListener('touchend', markUnlocked, { capture: true });
    window.addEventListener('click', markUnlocked, { capture: true });
    window.addEventListener('keydown', markUnlocked, { capture: true });

    const originalPlay = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function patchedPlay(this: HTMLMediaElement) {
      win.__playAttempts.push({
        muted: this.muted,
        unlocked,
      });
      if (!this.muted && !unlocked) {
        return Promise.reject(new DOMException('play() failed because the user didn\'t interact with the document first.', 'NotAllowedError'));
      }
      return originalPlay.call(this);
    };
  });

  await waitForAutoplayMock(page, '__playAttempts');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/', { waitUntil: 'domcontentloaded' });

  const video = page.locator('#demo-video video');
  await expect(video).toHaveAttribute('src', '/demo/quickweds-app-demo.mp4');
  await expect(video).toHaveAttribute('autoplay', '');
  await expect(video).toHaveAttribute('preload', 'auto');

  // Starts playing immediately without scrolling down to #demo-video
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await expect.poll(() => video.evaluate((node) => !(node as HTMLVideoElement).paused)).toBe(true);

  // First attempt tried unmuted playback; fallback muted it and kept playing
  const attempts = await page.evaluate(() => (window as unknown as { __playAttempts: Array<{ muted: boolean; unlocked: boolean }> }).__playAttempts);
  expect(attempts.length).toBeGreaterThanOrEqual(2);
  expect(attempts[0].muted).toBe(false);
  await expect.poll(() => video.evaluate((node) => (node as HTMLVideoElement).muted)).toBe(true);

  // Both overlay and floating sound controls show blocked state cleanly
  const overlayPrompt = page.locator('#demo-video button[data-demo-video-audio-control]:not([data-demo-audio-state])');
  const floatingPill = page.locator('button[data-demo-video-audio-control][data-demo-audio-state]');
  await expect(overlayPrompt).toBeAttached();
  await expect(floatingPill).toBeVisible();
  await expect(floatingPill).toHaveAttribute('data-demo-audio-state', 'blocked');

  // Clicking anywhere on the page unlocks sound while keeping playback running
  await page.locator('main h1').first().click();
  await expect.poll(() => video.evaluate((node) => (node as HTMLVideoElement).muted)).toBe(false);
  await expect.poll(() => video.evaluate((node) => !(node as HTMLVideoElement).paused)).toBe(true);
  await expect(floatingPill).toHaveAttribute('data-demo-audio-state', 'unmuted');
  await expect(overlayPrompt).toHaveCount(0);

  // Floating pill toggles mute/unmute explicitly
  await floatingPill.click();
  await expect(floatingPill).toHaveAttribute('data-demo-audio-state', 'muted');
  expect(await video.evaluate((node) => (node as HTMLVideoElement).muted)).toBe(true);
  await floatingPill.click();
  await expect(floatingPill).toHaveAttribute('data-demo-audio-state', 'unmuted');
  expect(await video.evaluate((node) => (node as HTMLVideoElement).muted)).toBe(false);

  await expect(page.locator('#demo-video').getByRole('link', { name: /Watch full tutorial/ })).toHaveAttribute('href', '/demo');

  expect(problems).toEqual([]);
});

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

test('homepage video plays unmuted immediately when browser permits unmuted autoplay', async ({ page }) => {
  const problems = await collectPageErrors(page);

  await page.addInitScript(() => {
    const win = window as unknown as { __playCalls: Array<{ muted: boolean; volume: number }> };
    win.__playCalls = [];
    const originalPlay = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function patchedPlay(this: HTMLMediaElement) {
      win.__playCalls.push({ muted: this.muted, volume: this.volume });
      if (!this.muted) {
        // Simulate a browser that allows unmuted autoplay without requiring a muted fallback
        Object.defineProperty(this, 'paused', { configurable: true, get: () => false });
        this.dispatchEvent(new Event('play'));
        return Promise.resolve();
      }
      return originalPlay.call(this);
    };
  });

  await waitForAutoplayMock(page, '__playCalls');
  await page.goto('/', { waitUntil: 'domcontentloaded' });

  const video = page.locator('#demo-video video');
  await expect.poll(() =>
    page.evaluate(() => (window as unknown as { __playCalls: Array<{ muted: boolean; volume: number }> }).__playCalls.length)
  ).toBeGreaterThanOrEqual(1);

  const playCalls = await page.evaluate(() => (window as unknown as { __playCalls: Array<{ muted: boolean; volume: number }> }).__playCalls);
  expect(playCalls[0]).toEqual({ muted: false, volume: 1 });
  expect(await video.evaluate((node) => (node as HTMLVideoElement).muted)).toBe(false);
  expect(await video.evaluate((node) => (node as HTMLVideoElement).paused)).toBe(false);

  const floatingPill = page.locator('button[data-demo-video-audio-control][data-demo-audio-state]');
  await expect(floatingPill).toBeVisible();
  await expect(floatingPill).toHaveAttribute('data-demo-audio-state', 'unmuted');
  await expect(page.locator('#demo-video button[data-demo-video-audio-control]:not([data-demo-audio-state])')).toHaveCount(0);

  expect(problems).toEqual([]);
});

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
