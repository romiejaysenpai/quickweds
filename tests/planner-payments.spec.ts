import { expect, test } from '@playwright/test';
import { escapedFields, layoutWeddingId, mockPlannerLayout } from './fixtures/planner-layout';
import type { Installment } from '../src/lib/planner-budget';

const wedding = {
  id: layoutWeddingId, user_id: '22222222-2222-4222-8222-222222222222',
  currency: 'USD', is_premium: true, total_budget: 5000, wedding_party: [], rsvp_events: [],
};
const vendor = { id: '33333333-3333-4333-8333-333333333333', name: 'Studio', role: 'Photographer', amount: 900, payment_status: 'not paid' };
const budget = { id: '44444444-4444-4444-8444-444444444444', item_name: 'Venue', category: 'Venue', estimated_cost: 1500, actual_cost: 1200, is_paid: false };

for (const width of [390, 1280]) {
  test('vendor and budget installments at ' + width + 'px', async ({ page }) => {
    await page.setViewportSize({ width, height: 820 });
    await mockPlannerLayout(page);
    let milestones: Installment[] = [];
    await page.route('**/api/planner/load?**', route => route.fulfill({ json: {
      accessRole: 'owner', wedding, vendors: [vendor], budgets: [budget], milestones, accountProfile: { is_pro: true },
    } }));
    await page.route('**/api/planner/progress**', route => {
      const req = route.request();
      if (req.method() === 'GET') return route.fulfill({ json: {
        wedding, planner_payment_milestones: milestones, planner_budgets: [budget], planner_vendors: [vendor],
        planner_tasks: [], planner_food_drinks: [], planner_gifts: [], planner_activity: [], rsvps: [], seating_assignments: [],
      } });
      const body = req.postDataJSON();
      expect(body.weddingId).toBe(wedding.id);
      expect(body.type).toBe('milestone');
      if (req.method() === 'POST') milestones.push({ ...body, paid_at: null });
      if (req.method() === 'PATCH') milestones = milestones.map(row => row.id === body.id ? { ...row, paid_at: body.complete ? new Date().toISOString() : null } : row);
      if (req.method() === 'DELETE') milestones = milestones.filter(row => row.id !== body.id);
      return route.fulfill({ json: { success: true } });
    });
    await page.goto('/dashboard/' + wedding.id + '/planner?tab=vendors');
    const schedule = page.locator('details').filter({ hasText: 'Installments · Paid' }).first();
    async function add(title: string, amount: string, date: string) {
      await schedule.getByLabel('Payment name').fill(title);
      await schedule.getByLabel('Amount ·').fill(amount);
      await schedule.getByLabel('Due date').fill(date);
      await schedule.getByRole('button', { name: 'Add installment' }).click();
      await expect(schedule.getByText(title, { exact: false })).toBeVisible();
    }
    await schedule.locator('summary').click();
    expect(await escapedFields(page)).toEqual([]);
    await add('Deposit', '200.25', '2027-02-15');
    await schedule.getByText('Mark paid', { exact: true }).click();
    await expect(schedule.locator('summary')).toContainText('Paid $200.25 · Remaining $699.75');
    await add('Final balance', '699.75', '2027-05-01');
    await expect(schedule.getByLabel('Payment name')).toHaveCount(0);
    await schedule.getByText('Mark paid', { exact: true }).click();
    await expect(schedule.locator('summary')).toContainText('Paid $900 · Remaining $0');
    await schedule.getByText('Undo payment', { exact: true }).last().click();
    await expect(schedule.locator('summary')).toContainText('Remaining $699.75');
    expect(milestones[0].planner_vendor_id).toBe(vendor.id);
    await page.getByRole('button', { name: 'Budgets', exact: true }).click();
    await expect(page.getByText('Outstanding $699.75', { exact: true })).toBeVisible();
    await schedule.locator('summary').click();
    await expect(schedule.locator('summary')).toContainText('Remaining $1,200');
    await add('Venue fee', '30', '2027-03-11');
    expect(milestones[2].planner_budget_id).toBe(budget.id);
    await schedule.getByText('Mark paid', { exact: true }).click();
    await expect(schedule.locator('summary')).toContainText('Paid $30 · Remaining $1,170');
    await page.getByRole('button', { name: 'Overview', exact: true }).click();
    await expect(page.getByText('$1,869.75', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Budgets', exact: true }).click();
    await schedule.locator('summary').click();
    page.once('dialog', dialog => dialog.accept());
    await schedule.getByRole('button', { name: 'Remove', exact: true }).click();
    await expect(schedule.locator('summary')).toContainText('Paid $0 · Remaining $1,200');
  });
}

test('private coordinator has contact access without vendor or budget controls', async ({ page }) => {
  await mockPlannerLayout(page);
  await page.route('**/api/planner/load?**', route => route.fulfill({ json: {
    wedding: { ...wedding, user_id: 'owner', total_budget: undefined }, accessRole: 'coordinator',
    canManageFinances: false, vendors: [{ name: vendor.name, role: vendor.role, id: vendor.id, phone: '555-0101' }],
  } }));
  await page.goto('/dashboard/' + wedding.id + '/planner?tab=vendors');
  await expect(page.getByText('555-0101')).toBeVisible();
  await expect(page.getByLabel('Vendor payment status')).toHaveCount(0);
  await page.getByRole('button', { name: 'Budgets', exact: true }).click();
  await expect(page.getByText(/kept the budget/)).toBeVisible();
  await expect(page.getByRole('spinbutton')).toHaveCount(0);
});

test('owner grants and revokes only for an accepted coordinator', async ({ page }) => {
  await mockPlannerLayout(page);
  const changes: boolean[] = [];
  await page.route('**/api/collaborators/list**', async route => {
    const req = route.request();
    if (req.method() === 'PATCH') {
      const body = req.postDataJSON();
      expect(body.collaboratorId).toBe(vendor.id);
      expect(body.weddingId).toBe(wedding.id);
      changes.push(body.enabled);
      return route.fulfill({ json: { success: true } });
    }
    return route.fulfill({ json: { collaborators: [
      { id: vendor.id, role: 'coordinator', status: 'accepted', email: 'planner@example.test' },
      { id: budget.id, role: 'coordinator', status: 'pending', email: 'pending@example.test' },
    ] } });
  });
  await page.goto('/dashboard/' + wedding.id);
  const toggle = page.getByRole('checkbox', { name: /Allow this coordinator/ });
  await expect(toggle).toHaveCount(1);
  await expect(toggle).not.toBeChecked();
  await toggle.click();
  await expect(toggle).toBeChecked();
  await toggle.click();
  await expect(toggle).not.toBeChecked();
  expect(changes).toEqual([true, false]);
});

test('a coordinator with payment access can record installments but cannot change wedding settings', async ({ page }) => {
  await mockPlannerLayout(page);
  await page.route('**/api/planner/load?**', route => route.fulfill({ json: {
    wedding: { ...wedding, user_id: 'owner' }, accessRole: 'coordinator', canManageFinances: true,
    vendors: [vendor], budgets: [budget], milestones: [],
  } }));
  await page.goto('/dashboard/' + wedding.id + '/planner?tab=budget');
  await expect(page.getByLabel('Whole wedding budget amount')).toBeDisabled();
  await expect(page.getByLabel('Guest target', { exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Budget currency' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Starter Budget' })).toHaveCount(0);
  await page.locator('summary').filter({ hasText: 'Installments · Paid' }).first().click();
  await expect(page.getByRole('button', { name: 'Add installment' })).toBeEnabled();
});
