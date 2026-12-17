import { expect, test } from '@playwright/test';
import { weddingForTemplate } from './fixtures/wedding-preview';

test.use({ serviceWorkers: 'block' });

const steps = ['Details', 'Layout', 'Style', 'Monogram', 'Media', 'Dress Code', 'Gifts', 'RSVP', 'Timeline', 'FAQs'];

test.beforeEach(async ({ page }) => {
  const user = { id: '22222222-2222-4222-8222-222222222222', email: 'synthetic@example.test', aud: 'authenticated', role: 'authenticated', user_metadata: {}, app_metadata: {} };
  const wedding = weddingForTemplate('classic', { id: '11111111-1111-4111-8111-111111111111', user_id: user.id });
  await page.addInitScript(({ user }) => localStorage.setItem('sb-jioouyzzitvtlpzqqbkz-auth-token', JSON.stringify({ access_token: 'synthetic-access-token', refresh_token: 'synthetic-refresh-token', expires_at: Math.floor(Date.now() / 1000) + 3600, token_type: 'bearer', user })), { user });
  // All account/API requests use synthetic fixtures; no production data is read or written.
  await page.route('**/api/**', route => route.fulfill({ json: {} }));
  await page.route('**/api/planner/load?**', route => route.fulfill({ json: { wedding, accessRole: 'owner', accountProfile: { is_pro: true } } }));
  await page.route('https://*.supabase.co/**', route => {
    if (route.request().url().includes('/auth/v1/user')) return route.fulfill({ json: user });
    if (route.request().url().includes('user_app_profiles')) return route.fulfill({ json: { is_pro: true } });
    return route.fulfill({ json: [] });
  });
});

for (const width of [320, 375, 390, 430, 768, 1024, 1440]) {
  test(`builder contains every step at ${width}px`, async ({ page }, testInfo) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/builder?edit=11111111-1111-4111-8111-111111111111');
    const nav = page.getByRole('navigation', { name: 'Builder steps' });
    await expect(nav).toBeVisible();
    const card = page.locator('.qw-builder');
    const chooseStep = async (index: number) => {
      if (width < 1024) await nav.getByRole('combobox', { name: 'Jump to builder step' }).selectOption(String(index));
      else await nav.getByRole('button', { name: steps[index], exact: true }).click();
    };
    if (width < 1024) {
      const header = await nav.boundingBox();
      expect(header!.height).toBeLessThanOrEqual(76);
      await expect(nav.getByRole('button', { name: 'Previous builder section' })).toBeDisabled();
      await nav.getByRole('button', { name: 'Next builder section' }).click();
      await expect(nav.getByRole('combobox')).toHaveValue('1');
      await chooseStep(0);
    }
    if (width >= 1024) {
      expect((await nav.boundingBox())!.height).toBeLessThanOrEqual(112);
      const topPositions = await nav.locator('ol button').evaluateAll(buttons => buttons.map(button => Math.round(button.getBoundingClientRect().top)));
      expect(new Set(topPositions).size).toBe(1);
    }
    if (width < 640) {
      const readiness = page.getByRole('region', { name: 'Your invitation launch plan' });
      expect((await readiness.boundingBox())!.height).toBeLessThanOrEqual(72);
      await readiness.getByRole('button', { name: 'Preview my invitation', exact: true }).click();
      await expect(page.getByRole('button', { name: 'Close mobile preview' })).toBeVisible();
      await page.getByRole('button', { name: 'Close mobile preview' }).click();
      await readiness.getByRole('button', { name: 'Checklist', exact: true }).click();
      await expect(page.locator('[data-builder-step="9"]')).toBeVisible();
      await chooseStep(0);
      const box = await card.boundingBox();
      expect(box!.width).toBeGreaterThanOrEqual(width - 18);
      await expect(page.locator('[name="brideName"]')).toHaveCSS('font-size', '16px');
    }
    for (const [index, title] of steps.entries()) {
      await chooseStep(index);
      const control = width < 1024 ? nav.getByRole('combobox') : nav.getByRole('button', { name: title, exact: true });
      if (width < 1024) await expect(control).toHaveValue(String(index));
      else await expect(control).toHaveAttribute('aria-current', 'step');
      await expect(nav.getByRole('heading', { level: 2 })).toHaveText(title);
      await expect(page.getByRole('progressbar', { name: 'Builder progress' })).toHaveAttribute('aria-valuenow', String(index + 1));
      // Wait for AnimatePresence to mount this step before measuring its layout.
      await expect(page.locator(`[data-builder-step="${index}"]`)).toBeVisible();
      await page.waitForTimeout(400);
      const checkOverflow = async () => {
        const overflow = await page.evaluate(() => {
          const viewport = document.documentElement.clientWidth;
          const card = document.querySelector('.qw-builder')!.getBoundingClientRect();
          return {
            document: document.documentElement.scrollWidth - viewport,
            elements: [...document.querySelectorAll('.qw-builder input, .qw-builder select, .qw-builder textarea, .qw-builder button')]
              .filter(el => { const r = el.getBoundingClientRect(); return r.width && r.height && (r.right > card.right + 1 || r.left < card.left - 1); })
              .map(el => ({ tag: el.tagName, text: el.textContent?.slice(0, 60), name: el.getAttribute('name') })),
          };
        });
        expect(overflow, `${title} at ${width}px`).toEqual({ document: 0, elements: [] });
      };
      await checkOverflow();
      const sections = card.locator('button[aria-expanded]');
      for (let section = 0; section < await sections.count(); section++) {
        if (await sections.nth(section).getAttribute('aria-expanded') === 'false') {
          await sections.nth(section).click();
          await page.waitForTimeout(400);
          await checkOverflow();
        }
      }
      if (width === 390) await page.screenshot({ path: testInfo.outputPath(`step-${index + 1}.png`), fullPage: false });
      const bounds = await control.boundingBox();
      expect(bounds!.width).toBeGreaterThanOrEqual(44);
      expect(bounds!.height).toBeGreaterThanOrEqual(44);
    }
    await chooseStep(0);
    await page.locator('[name="brideName"]').fill('Alexandra Long Family Name');
    await chooseStep(9);
    await chooseStep(0);
    await expect(page.locator('[name="brideName"]')).toHaveValue('Alexandra Long Family Name');
    if (width < 1024) {
      await page.getByRole('button', { name: 'Open mobile preview' }).click();
      await expect(page.getByRole('button', { name: 'Close mobile preview' })).toBeVisible();
      await page.getByRole('button', { name: 'Close mobile preview' }).click();
      await expect(page.getByRole('button', { name: 'Close mobile preview' })).toBeHidden();
      await expect(nav).toBeVisible();
    }
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: testInfo.outputPath(`builder-${width}.png`), fullPage: false });
  });
}
