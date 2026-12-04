import { test, expect } from '@playwright/test';

test.describe('Authentication', () => {
  test('should navigate to login page', async ({ page }) => {
    await page.goto('/login');
    await expect(page).toHaveTitle(/QuickWeds/i);
    await expect(page.getByRole('button', { name: /Login/i })).toBeVisible();
    await expect(page.getByLabel('Email Address', { exact: true })).toHaveAttribute('type', 'email');
    await expect(page.getByLabel('Password', { exact: true })).toHaveAttribute('type', 'password');
  });

  test('should navigate to signup page', async ({ page }) => {
    await page.goto('/signup');
    await expect(page).toHaveTitle(/QuickWeds/i);
    await expect(page.getByRole('button', { name: /Sign Up/i })).toBeVisible();
  });

  test('password reset email has an accessible label', async ({ page }) => {
    await page.goto('/forgot-password');
    await expect(page.getByLabel('Email Address', { exact: true })).toHaveAttribute('type', 'email');
  });
});
