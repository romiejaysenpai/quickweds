import { expect, test, type Page } from '@playwright/test';

const fakeUser = {
  id: '11111111-1111-4111-8111-111111111111',
  aud: 'authenticated',
  role: 'authenticated',
  email: 'couple@example.com',
  email_confirmed_at: new Date().toISOString(),
  phone: '',
  confirmed_at: new Date().toISOString(),
  last_sign_in_at: new Date().toISOString(),
  app_metadata: { provider: 'email', providers: ['email'] },
  user_metadata: { full_name: 'Taylor Couple' },
  identities: [],
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
};

function getSupabaseStorageKey() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://jioouyzzitvtlpzqqbkz.supabase.co';
  const projectRef = new URL(supabaseUrl).hostname.split('.')[0];
  return `sb-${projectRef}-auth-token`;
}

async function seedAuthSession(page: Page) {
  const expiresAt = Math.floor(Date.now() / 1000) + 3600;
  await page.addInitScript(
    ({ storageKey, user, expiresAtValue }) => {
      window.localStorage.setItem(
        storageKey,
        JSON.stringify({
          access_token: 'fake-access-token',
          refresh_token: 'fake-refresh-token',
          token_type: 'bearer',
          expires_in: 3600,
          expires_at: expiresAtValue,
          user,
        }),
      );
    },
    { storageKey: getSupabaseStorageKey(), user: fakeUser, expiresAtValue: expiresAt },
  );
}

async function mockCommonAuthenticatedRoutes(page: Page) {
  await page.route('**/api/auth/check-admin', async (route) => {
    await route.fulfill({ json: { isAdmin: false } });
  });
  await page.route('**/api/collaborators/shared', async (route) => {
    await route.fulfill({ json: { sharedWeddings: [] } });
  });
  await page.route('**/rest/v1/weddings**', async (route) => {
    await route.fulfill({ json: [] });
  });
}

test.describe('Couple onboarding', () => {
  test('restores the saved goal after reload and retries a failed goal save', async ({ page }) => {
    await seedAuthSession(page);
    await mockCommonAuthenticatedRoutes(page);
    let attempts = 0;
    await page.route('**/api/account/profile*', async (route) => {
      if (route.request().method() === 'PATCH') {
        expect(route.request().postDataJSON()).toEqual({ onboarding_goal: 'guests' });
        attempts += 1;
        if (attempts === 1) {
          await route.fulfill({ status: 500, json: { error: 'Unable to save your setup. Please retry.' } });
          return;
        }
      }
      await route.fulfill({ json: { profile: { user_id: fakeUser.id, account_type: 'couple', onboarding_completed: false, onboarding_goal: 'guests' } } });
    });
    await page.goto('/onboarding/account-type');
    await expect(page.locator('button[aria-pressed="true"]')).toContainText('Organize guests and RSVPs');
    await page.reload();
    await expect(page.locator('button[aria-pressed="true"]')).toContainText('Organize guests and RSVPs');
    await page.getByRole('button', { name: /^Organize guests and RSVPs$/ }).click();
    await expect(page.getByText('Unable to save your setup. Please retry.')).toBeVisible();
    await expect(page).toHaveURL(/\/onboarding\/account-type/);
    await page.getByRole('button', { name: /^Organize guests and RSVPs$/ }).click();
    await expect(page).toHaveURL(/\/planner\?goal=guests/);
  });

  test('planner-first dashboard resumes its own unfinished task without requiring a website', async ({ page }) => {
    await seedAuthSession(page);
    await mockCommonAuthenticatedRoutes(page);
    await page.route('**/api/account/profile*', (route) => route.fulfill({ json: { profile: { user_id: fakeUser.id, account_type: 'couple', onboarding_completed: false, onboarding_goal: 'planner' } } }));
    await page.goto('/dashboard');
    const guide = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Your first QuickWeds wins.' }) });
    await expect(guide.getByRole('link', { name: 'Open this step' })).toHaveAttribute('href', '/planner');
    await expect(guide.getByRole('button', { name: /Optional: set up an RSVP page/ })).toBeVisible();
    await expect(guide.getByRole('button', { name: 'Hide setup guide' })).toBeVisible();
    await expect(guide).toContainText('0 of 4 done');
  });

  test('residence is optional, distinct from wedding location, and saved with the selected role', async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await seedAuthSession(page);
    await mockCommonAuthenticatedRoutes(page);
    const patches: Record<string, unknown>[] = [];
    let profile: Record<string, unknown> = { user_id: fakeUser.id, account_type: null, onboarding_completed: false };
    await page.route('**/api/account/profile*', async (route) => {
      if (route.request().method() === 'PATCH') {
        const body = route.request().postDataJSON();
        patches.push(body);
        profile = { ...profile, ...body };
        await route.fulfill({ json: { profile } });
      } else {
        await route.fulfill({ json: { profile } });
      }
    });
    await page.goto(`/onboarding/account-type?next=${encodeURIComponent('/builder?template=classic')}`);
    const roleButton = page.getByRole('button', { name: /I am a couple/i });
    await expect(roleButton).toBeInViewport();
    await expect(page.getByRole('heading', { name: 'How will you use QuickWeds?' }).locator('..')).toHaveCSS('opacity', '1');
    const country = page.getByRole('combobox', { name: /Which country do you live in/i });
    await expect(country).toHaveValue('');
    await expect(page.getByText(/not your wedding location/)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await page.screenshot({ path: testInfo.outputPath('optional-country-onboarding-mobile.png'), fullPage: true });
    await country.selectOption('JP');
    await page.getByRole('button', { name: /I am a couple/i }).click();
    await expect(page.getByRole('heading', { name: /What would feel best/i })).toBeVisible();
    expect(patches[0]).toEqual({ account_type: 'couple', residence_country_code: 'JP' });
    await country.selectOption('PH');
    await page.getByRole('button', { name: /Start my wedding website/i }).click();
    await expect(page).toHaveURL(/\/builder\?template=classic/);
    expect(patches[1]).toEqual({ onboarding_goal: 'site', residence_country_code: 'PH' });
    expect(patches.every((patch) => !('onboarding_completed' in patch))).toBe(true);
  });

  test('leaving residence unanswered does not add a required profile update', async ({ page }) => {
    await seedAuthSession(page);
    await mockCommonAuthenticatedRoutes(page);
    let patch: unknown;
    await page.route('**/api/account/profile*', async (route) => {
      if (route.request().method() === 'PATCH') {
        patch = route.request().postDataJSON();
        await route.fulfill({ json: { profile: { user_id: fakeUser.id, account_type: 'supplier', onboarding_completed: false } } });
      } else {
        await route.fulfill({ json: { profile: { user_id: fakeUser.id, account_type: null, onboarding_completed: false } } });
      }
    });
    await page.goto('/onboarding/account-type');
    await page.getByRole('button', { name: /I am a supplier/i }).click();
    await expect(page).toHaveURL(/\/supplier\/dashboard/);
    expect(patch).toEqual({ account_type: 'supplier' });
  });

  test('country save errors retain the answer and allow retry without navigating', async ({ page }) => {
    await seedAuthSession(page);
    await mockCommonAuthenticatedRoutes(page);
    let attempts = 0;
    await page.route('**/api/account/profile*', async (route) => {
      if (route.request().method() === 'PATCH') {
        attempts += 1;
        if (attempts === 1) {
          await route.fulfill({ status: 500, json: { error: 'Unable to save your country. Please retry.' } });
        } else {
          await route.fulfill({ json: { profile: { user_id: fakeUser.id, account_type: 'couple', onboarding_completed: false, residence_country_code: 'JP' } } });
        }
      } else {
        await route.fulfill({ json: { profile: { user_id: fakeUser.id, account_type: null, onboarding_completed: false } } });
      }
    });
    await page.goto('/onboarding/account-type');
    await page.getByRole('combobox', { name: /Which country do you live in/i }).selectOption('JP');
    await page.getByRole('button', { name: /I am a couple/i }).click();
    await expect(page.getByText('Unable to save your country. Please retry.')).toBeVisible();
    await expect(page).toHaveURL(/\/onboarding\/account-type/);
    await expect(page.getByRole('combobox', { name: /Which country do you live in/i })).toHaveValue('JP');
    await page.getByRole('button', { name: /I am a couple/i }).click();
    await expect(page.getByRole('heading', { name: /What would feel best/i })).toBeVisible();
  });

  test('redirects unauthenticated users to login with onboarding next path', async ({ page }) => {
    await page.goto('/onboarding/account-type');

    await expect(page).toHaveURL(/\/login\?next=/);
    await expect(page.getByRole('button', { name: /Login/i })).toBeVisible();
  });

  test('couple account selection enters the guided goal sequence', async ({ page }) => {
    await seedAuthSession(page);
    await mockCommonAuthenticatedRoutes(page);

    await page.route('**/api/account/profile*', async (route) => {
      if (route.request().method() === 'PATCH') {
        await route.fulfill({
          json: {
            profile: {
              user_id: fakeUser.id,
              account_type: 'couple',
              onboarding_completed: false,
            },
          },
        });
        return;
      }

      await route.fulfill({ json: { profile: { user_id: fakeUser.id, account_type: null, onboarding_completed: false } } });
    });

    await page.goto('/onboarding/account-type');
    await page.getByRole('button', { name: /I am a couple/i }).click();

    await expect(page.getByRole('heading', { name: /What would feel best to set up first/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Create our wedding site/i })).toBeVisible();
  });

  test('supplier account selection redirects to supplier dashboard', async ({ page }) => {
    await seedAuthSession(page);
    await mockCommonAuthenticatedRoutes(page);

    await page.route('**/api/account/profile*', async (route) => {
      if (route.request().method() === 'PATCH') {
        await route.fulfill({
          json: {
            profile: {
              user_id: fakeUser.id,
              account_type: 'supplier',
              onboarding_completed: false,
            },
          },
        });
        return;
      }

      await route.fulfill({ json: { profile: { user_id: fakeUser.id, account_type: null, onboarding_completed: false } } });
    });

    await page.goto('/onboarding/account-type');
    await page.getByRole('button', { name: /I am a supplier/i }).click();

    await expect(page).toHaveURL(/\/supplier\/dashboard/);
  });

  test('couple can go back and start the selected task without an extra ready screen', async ({ page }) => {
    await seedAuthSession(page);
    await mockCommonAuthenticatedRoutes(page);

    let onboardingCompletedPatches = 0;
    let savedAccountType: string | null = null;

    await page.route('**/api/account/profile*', async (route) => {
      if (route.request().method() === 'PATCH') {
        const body = route.request().postDataJSON() as { account_type?: string; onboarding_completed?: boolean };
        savedAccountType = body.account_type || savedAccountType;
        if (typeof body.onboarding_completed === 'boolean') {
          onboardingCompletedPatches += 1;
        }
        await route.fulfill({
          json: {
            profile: {
              user_id: fakeUser.id,
              account_type: body.account_type || 'couple',
              onboarding_completed: false,
            },
          },
        });
        return;
      }

      await route.fulfill({ json: { profile: { user_id: fakeUser.id, account_type: savedAccountType, onboarding_completed: false } } });
    });

    await page.goto('/onboarding/account-type');
    await page.getByRole('button', { name: /I am a couple/i }).click();
    await expect(page.getByRole('heading', { name: /What would feel best to set up first/i })).toBeVisible();

    await page.getByRole('button', { name: /^Back$/i }).click();
    await expect(page.getByRole('heading', { name: /How will you use QuickWeds/i })).toBeVisible();

    await page.getByRole('button', { name: /I am a couple/i }).click();
    await page.getByRole('button', { name: /Organize guests and RSVPs/i }).click();
    await page.getByRole('button', { name: /^Organize guests and RSVPs$/i }).click();
    await expect(page).toHaveURL(/\/planner\?goal=guests/);
    expect(onboardingCompletedPatches).toBe(0);
  });

  test('dashboard redirects users with no account type and no weddings to onboarding', async ({ page }) => {
    await seedAuthSession(page);
    await mockCommonAuthenticatedRoutes(page);

    await page.route('**/api/account/profile*', async (route) => {
      await route.fulfill({
        json: {
          profile: {
            user_id: fakeUser.id,
            account_type: null,
            onboarding_completed: false,
          },
        },
      });
    });

    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/onboarding\/account-type/);
  });

  test('dashboard onboarding section can be completed and hidden', async ({ page }) => {
    await seedAuthSession(page);
    await mockCommonAuthenticatedRoutes(page);

    let onboardingCompleted = false;

    await page.route('**/api/account/profile*', async (route) => {
      if (route.request().method() === 'PATCH') {
        onboardingCompleted = true;
        await route.fulfill({
          json: {
            profile: {
              user_id: fakeUser.id,
              account_type: 'couple',
              onboarding_completed: true,
            },
          },
        });
        return;
      }

      await route.fulfill({
        json: {
          profile: {
            user_id: fakeUser.id,
            account_type: 'couple',
            onboarding_completed: onboardingCompleted,
          },
        },
      });
    });

    await page.goto('/dashboard');

    await expect(page.getByRole('heading', { name: /Your first QuickWeds wins/i })).toBeVisible();
    await page.getByRole('button', { name: /Hide setup guide/i }).click();
    await expect(page.getByRole('heading', { name: /Your first QuickWeds wins/i })).toBeHidden();
  });
});
