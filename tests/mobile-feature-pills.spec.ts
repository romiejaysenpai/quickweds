import { expect, test } from '@playwright/test';

test('mobile feature pills begin below the hero and fall between the demo heading and video', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('[data-qw-pill-driver-ready="true"]')).toBeAttached();

  const readLayout = async (scrollY: number) => {
    await page.evaluate((nextScrollY) => {
      document.documentElement.style.scrollBehavior = 'auto';
      window.scrollTo(0, nextScrollY);
    }, scrollY);
    await page.evaluate(() => new Promise<void>(resolve => {
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
    }));

    return page.evaluate(() => {
      const pills = Array.from(document.querySelectorAll<HTMLElement>('[data-qw-feature-pill]'));
      const hero = document.querySelector<HTMLElement>('main section');
      const eyebrow = document.querySelector<HTMLElement>('#demo-video p');
      const heading = document.querySelector<HTMLElement>('#demo-video h2');
      const firstContent = document.querySelector<HTMLElement>('#demo-video video');
      const firstPillStyle = pills[0] ? getComputedStyle(pills[0]) : null;

      return {
        scrollY: window.scrollY,
        heroBottom: hero?.getBoundingClientRect().bottom ?? null,
        eyebrowTop: eyebrow?.getBoundingClientRect().top ?? null,
        headingTop: heading?.getBoundingClientRect().top ?? null,
        headingBottom: heading?.getBoundingClientRect().bottom ?? null,
        firstContentTop: firstContent?.getBoundingClientRect().top ?? null,
        animationName: firstPillStyle?.animationName ?? null,
        animationRange: firstPillStyle?.getPropertyValue('animation-range') ?? null,
        pills: pills.map((pill) => {
          const rect = pill.getBoundingClientRect();
          const style = getComputedStyle(pill);
          return {
            title: pill.dataset.qwFeaturePill,
            top: rect.top,
            bottom: rect.bottom,
            opacity: Number(style.opacity),
            animationRange: style.getPropertyValue('--qw-pill-mobile-animation-end'),
          };
        }),
      };
    });
  };

  const initial = await readLayout(650);
  const falling = await readLayout(800);
  const settled = await readLayout(950);

  expect(initial.animationName).toBe('none');
  await expect(page.locator('[data-qw-feature-pill]').first()).toHaveClass(/qw-mobile-js-scroll-fallback/);
  expect(initial.pills).toHaveLength(11);
  expect(new Set(initial.pills.map((pill) => pill.animationRange)).size).toBeGreaterThan(5);
  expect(Math.max(...initial.pills.map((pill) => pill.bottom))).toBeLessThan(initial.eyebrowTop ?? 0);
  expect(falling.pills[0].top).toBeGreaterThan(initial.pills[0].top);
  expect(Math.min(...settled.pills.map((pill) => pill.top))).toBeGreaterThan(settled.headingBottom ?? 0);
  expect((settled.firstContentTop ?? 0) - Math.max(...settled.pills.map((pill) => pill.bottom))).toBeLessThan(160);
  expect((settled.firstContentTop ?? 0) - Math.max(...settled.pills.map((pill) => pill.bottom))).toBeGreaterThan(16);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});

test('desktop feature pills pause before beginning their scroll-linked fall', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/', { waitUntil: 'domcontentloaded' });

  const readTransform = async (scrollY: number) => {
    await page.evaluate((nextScrollY) => {
      document.documentElement.style.scrollBehavior = 'auto';
      window.scrollTo(0, nextScrollY);
    }, scrollY);
    await page.waitForTimeout(50);

    return page.locator('[data-qw-feature-pill="Wedding Website"]').evaluate((pill) => ({
      transform: getComputedStyle(pill).transform,
      range: getComputedStyle(pill).getPropertyValue('animation-range'),
    }));
  };

  const beforePause = await readTransform(100);
  const afterPause = await readTransform(250);
  const falling = await readTransform(500);

  expect(beforePause.range).toBe('300px 1320px');
  expect(afterPause.transform).toBe(beforePause.transform);
  expect(falling.transform).not.toBe(afterPause.transform);
});

test('mobile feature pills use the JavaScript fallback without scroll-timeline support', async ({ page }) => {
  await page.addInitScript(() => {
    const nativeSupports = CSS.supports.bind(CSS);
    CSS.supports = ((condition: string, value?: string) => (
      condition === 'animation-timeline: scroll(root block)'
        ? false
        : value === undefined
          ? nativeSupports(condition)
          : nativeSupports(condition, value)
    )) as typeof CSS.supports;
  });
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('[data-qw-pill-driver-ready="true"]')).toBeAttached();

  const pill = page.locator('[data-qw-feature-pill="Wedding Website"]');
  await expect(pill).toHaveClass(/qw-mobile-js-scroll-fallback/);
  const before = await pill.evaluate((element) => getComputedStyle(element).transform);

  await page.evaluate(() => window.scrollTo(0, 950));
  await page.waitForTimeout(100);
  const after = await pill.evaluate((element) => getComputedStyle(element).transform);

  expect(after).not.toBe(before);
});


test('mobile feature pills stay still with reduced motion',async({page})=>{
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.setViewportSize({width:375,height:667});
 await page.goto('/');
 const pills=page.locator('[data-qw-feature-pill]');
 await expect(pills.first()).toHaveClass(/qw-mobile-js-scroll-fallback/);
 await expect(page.locator('[data-qw-pill-driver-ready]')).toHaveAttribute('data-qw-pill-driver-ready','true');
 await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
 const before=await pills.evaluateAll(elements=>elements.map(element=>getComputedStyle(element).transform));
 await page.evaluate(()=>window.scrollTo(0,950));
 await page.waitForTimeout(100);
 const after=await pills.evaluateAll(elements=>elements.map(element=>getComputedStyle(element).transform));
 expect(after).toEqual(before);
});
