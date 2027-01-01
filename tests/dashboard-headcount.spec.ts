import { expect, test } from '@playwright/test';
import { layoutWeddingId, mockPlannerLayout } from './fixtures/planner-layout';

for (const width of [375, 1280]) {
  test(`dashboard separates people from replies and filters pending guests at ${width}px`, async ({ page }) => {
    await mockPlannerLayout(page);
    await page.setViewportSize({ width, height: 900 });
    await page.route('**/rest/v1/rsvps**', route => route.fulfill({ json: [
      { id: 'a', guest_name: 'Family', rsvp_status: 'confirmed', attendance: 'Yes', num_guests: 3 },
      { id: 'b', guest_name: 'Manual', rsvp_status: 'confirmed_manual', num_guests: 2 },
      { id: 'c', guest_name: 'Awaiting reply', rsvp_status: 'pending', attendance: 'Yes', num_guests: 1 },
      { id: 'd', guest_name: 'Declined party', rsvp_status: 'declined', attendance: 'No', num_guests: 2 },
    ] }));
    // Exercise both the server response and the client fallback when counters are unavailable.
    if (width === 1280) {
      await page.route('**/api/dashboard/counters**', route => route.fulfill({
        json: { counters: { totalGuests: 5, confirmed: 2, totalRsvps: 4, declined: 1, pending: 1 } },
      }));
    }
    await page.goto(`/dashboard/${layoutWeddingId}`);
    if (width === 375) {
      await expect(page.locator('p:visible').filter({ hasText: /^Confirmed$/ }).locator('..')).toContainText('5');
      await page.getByRole('button', { name: 'Stats', exact: true }).click();
    }
    for (const [label, value] of Object.entries({
      'Confirmed Guests': 5, 'Confirmed RSVPs': 2, 'Declined RSVPs': 1, 'Pending RSVPs': 1,
    })) {
      const card = page.getByText(label, { exact: true }).locator('..');
      await expect(card.locator('p').first()).toHaveText(String(value));
      await expect(card).toBeVisible();
    }
    await page.getByRole('button', { name: 'Guests', exact: true }).click();
    const status = page.locator('select').filter({ has: page.locator('option[value="confirmed"]') });
    await status.selectOption('pending');
    await expect(page.locator('tbody tr')).toHaveCount(1);
    await expect(page.locator('tbody tr')).toContainText('Awaiting reply');
    await expect(page.locator('tbody tr td').nth(1)).toHaveText('?');
    await status.selectOption('confirmed');
    await expect(page.locator('tbody tr')).toHaveCount(2);
    await expect(page.locator('tbody tr').filter({ hasText: 'Manual' })).toContainText('YES');
  });
}
