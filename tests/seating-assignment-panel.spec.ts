import { expect, test } from '@playwright/test';
import { layoutWeddingId, mockPlannerLayout } from './fixtures/planner-layout';

for (const width of [1280, 390]) {
  test(`a busy table keeps unassigned guests accessible at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 760 });
    await mockPlannerLayout(page);
    const guests = Array.from({ length: 14 }, (_, i) => ({
      id: String(i), guest_name: `Example Guest ${i + 1}`, rsvp_status: 'confirmed', num_guests: 1,
    }));
    const table = { id: 't1', table_name: 'Rose', table_shape: 'round', position_x: 25, position_y: 45, capacity: 10 };
    let assignments = guests.slice(0, 8).map((guest, i) => ({
      id: 'a' + i, guest_name: guest.guest_name, table_id: table.id, rsvp_id: guest.id, seat_number: i + 1,
    }));
    await page.route('**/rest/v1/rsvps?**', route => route.fulfill({ json: guests }));
    await page.route('**/rest/v1/seating_tables?**', route => route.fulfill({ json: [table] }));
    await page.route('**/rest/v1/seating_assignments**', route => {
      const request = route.request();
      if (request.method() === 'POST') {
        const added = { ...request.postDataJSON(), id: 'new-assignment' };
        assignments.push(added);
        return route.fulfill({ status: 201, json: added });
      }
      if (request.method() === 'DELETE') {
        const filter = new URL(request.url()).searchParams.get('id');
        assignments = assignments.filter(row => 'eq.' + row.id !== filter);
        return route.fulfill({ status: 204 });
      }
      return route.fulfill({ json: assignments });
    });

    await page.goto(`/dashboard/${layoutWeddingId}/planner?tab=seating`);
    await page.locator('svg').getByText('Rose', { exact: true }).click();
    await expect(page.getByText('8 of 10 seats used').last()).toBeVisible();
    const search = page.getByPlaceholder('Search guests...');
    await search.evaluate(field => field.scrollIntoView({ block: 'center', behavior: 'instant' }));
    const add = page.getByTitle('Assign to selected table').first();
    await expect(add).toBeInViewport({ ratio: 0.95 });
    await search.fill('Guest 14');
    await expect(page.getByTitle('Assign to selected table')).toHaveCount(1);
    await add.click();
    await expect(page.getByText('9 of 10 seats used').last()).toBeVisible();
    expect(assignments.at(-1)?.rsvp_id).toBe('13');
    await page.getByRole('button', { name: 'Remove', exact: true }).last().click();
    await expect(page.getByText('8 of 10 seats used').last()).toBeVisible();
    expect(assignments.some(row => row.id === 'new-assignment')).toBe(false);
    await expect(add).toBeEnabled();
  });
}
