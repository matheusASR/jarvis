import { expect, test } from '@playwright/test';
import { createSampleWorkspace } from './fixtures/sample-workspace';

test.skip(
  process.env.JARVIS_E2E_AUTH === 'true',
  'Local checks use a build without Supabase variables.',
);

test('starts with empty personal records even when older demo records exist', async ({ page }) => {
  await page.addInitScript((workspace) => {
    localStorage.setItem('jarvis.demo.v1', JSON.stringify({ workspace, receipts: [] }));
  }, createSampleWorkspace());

  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Overview', exact: true })).toBeVisible();
  await expect(page.getByText('Local workspace', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Saved locally', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Start with your first transaction', { exact: true })).toBeVisible();
  await expect(page.getByText('No activities today', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Daily nutrition' })).toHaveCount(0);

  const counts = await page.evaluate(() => {
    const workspace = JSON.parse(localStorage.getItem('jarvis.personal.v1') ?? '{}').workspace;
    return Object.fromEntries(
      Object.entries(workspace).map(([table, rows]) => [table, (rows as unknown[]).length]),
    );
  });
  expect(Object.values(counts)).toEqual(Object.values(counts).map(() => 0));
  expect(counts).toMatchObject({
    profiles: 0,
    transactions: 0,
    routine_activities: 0,
    meals: 0,
    workout_checkins: 0,
    financial_goals: 0,
  });

  await page.getByRole('button', { name: 'Add Expense', exact: true }).click();
  const form = page.getByRole('dialog');
  await form.getByLabel('Description').fill('First expense');
  await form.getByLabel('Amount', { exact: true }).fill('2.50');
  await form.getByRole('button', { name: 'Save' }).click();
  await page.goto('/finances?tab=transactions');
  await expect(page.getByText('First expense', { exact: true })).toBeVisible();
  await expect(page.getByText('Monthly rent', { exact: true })).toHaveCount(0);
});
