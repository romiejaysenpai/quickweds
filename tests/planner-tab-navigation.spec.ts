import { expect, test } from '@playwright/test';
import { layoutWeddingId, mockPlannerLayout } from './fixtures/planner-layout';

test('visited planner tabs stay usable while revalidating and unvisited tools remain unloaded', async ({ page }) => {
  await mockPlannerLayout(page);
  let progressReads = 0, photoReads = 0, seatingReads = 0;
  let gateProgress = false, gatePhotos = false, gateSeating = false;
  let releaseProgress!: () => void, releasePhotos!: () => void, releaseSeating!: () => void;
  const progressGate = new Promise<void>(resolve => { releaseProgress = resolve; });
  const photosGate = new Promise<void>(resolve => { releasePhotos = resolve; });
  const seatingGate = new Promise<void>(resolve => { releaseSeating = resolve; });
  await page.route('**/api/planner/progress?**', async route => {
    progressReads++;
    const gated = gateProgress;
    if (gated) await progressGate;
    await route.fulfill({ json: { wedding: { id: layoutWeddingId }, planner_tasks: gated ? [{ id: 'new-task', status: 'pending' }] : [], planner_budgets: [], planner_vendors: [], planner_food_drinks: [], planner_gifts: [], planner_payment_milestones: [], planner_activity: [], rsvps: [], seating_assignments: [] } });
  });
  await page.route('**/api/photos/portal?**', async route => {
    photoReads++;
    if (gatePhotos) await photosGate;
    await route.fulfill({ json: { hasPro: true, settings: {}, photos: [], codes: [] } });
  });
  await page.route('**/rest/v1/seating_tables?**', async route => {
    seatingReads++;
    if (gateSeating) await seatingGate;
    await route.fulfill({ json: [] });
  });
  try {
    await page.goto(`/dashboard/${layoutWeddingId}/planner`);
    await expect(page.getByRole('heading', { name: 'Wedding Planner', exact: true })).toBeVisible();
    expect([progressReads, photoReads, seatingReads]).toEqual([0, 0, 0]);
    await page.getByRole('button', { name: 'Overview', exact: true }).click();
    await expect(page.getByText('0 open tasks', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Photos', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Photo Portal', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Seating', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Seating Chart Builder', exact: true })).toBeVisible();

    const progressBefore = progressReads;
    gateProgress = true;
    await page.getByRole('button', { name: 'Overview', exact: true }).click();
    await expect.poll(() => progressReads).toBeGreaterThan(progressBefore);
    await expect(page.getByText('0 open tasks', { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Photo Portal', exact: true })).toBeHidden();
    releaseProgress();
    await expect(page.getByText('1 open tasks', { exact: true })).toBeVisible();
    const photosBefore = photoReads;
    gatePhotos = true;
    await page.getByRole('button', { name: 'Photos', exact: true }).click();
    await expect.poll(() => photoReads).toBeGreaterThan(photosBefore);
    await expect(page.getByRole('heading', { name: 'Photo Portal', exact: true })).toBeVisible();
    releasePhotos();
    const seatingBefore = seatingReads;
    gateSeating = true;
    await page.getByRole('button', { name: 'Seating', exact: true }).click();
    await expect.poll(() => seatingReads).toBeGreaterThan(seatingBefore);
    await expect(page.getByRole('heading', { name: 'Seating Chart Builder', exact: true })).toBeVisible();
    releaseSeating();
  } finally {
    releaseProgress(); releasePhotos(); releaseSeating();
  }
});
