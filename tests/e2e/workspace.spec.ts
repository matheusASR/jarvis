import { expect, test } from '@playwright/test';
import { createSampleWorkspace } from './fixtures/sample-workspace';

test.skip(
  process.env.JARVIS_E2E_AUTH === 'true',
  'Local checks use a build without Supabase variables.',
);

test.beforeEach(async ({ page }) => {
  await page.addInitScript((workspace) => {
    const key = 'jarvis.personal.v1';
    if (!localStorage.getItem(key))
      localStorage.setItem(key, JSON.stringify({ workspace, receipts: [] }));
  }, createSampleWorkspace());
});

test('supports editing and deleting a transaction from monthly history', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Add Expense', exact: true }).click();
  const form = page.getByRole('dialog');
  await form.getByLabel('Description').fill('Weekend groceries');
  await form.getByLabel('Amount', { exact: true }).fill('14.32');
  await form.getByRole('button', { name: 'Save' }).click();
  await page.goto('/finances?tab=transactions');
  await page.getByLabel('Search').fill('Weekend groceries');
  await expect(page.getByText('Weekend groceries', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Edit Weekend groceries' }).click();
  await form.getByLabel('Amount', { exact: true }).fill('18.50');
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('−$18.50', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Edit Weekend groceries' }).click();
  await form.getByRole('button', { name: 'Delete', exact: true }).click();
  await form.getByRole('button', { name: 'Confirm removal' }).click();
  await expect(page.getByText('No matching transactions')).toBeVisible();
});

test('creates a goal, adds a contribution, and shows the result on Home', async ({ page }) => {
  await page.goto('/finances?tab=goals');
  await page.getByRole('button', { name: 'Create goal' }).click();
  const form = page.getByRole('dialog');
  await form.getByLabel('Goal name').fill('New desk');
  await form.getByLabel('Target amount').fill('500');
  await form.getByRole('button', { name: 'Save' }).click();
  const goal = page.getByRole('heading', { name: 'New desk' }).locator('xpath=../..').locator('..');
  await goal.getByRole('button', { name: 'Add contribution' }).click();
  await form.getByLabel('Amount', { exact: true }).fill('125');
  await form.getByRole('button', { name: 'Save' }).click();
  await page.goto('/');
  await expect(page.getByRole('progressbar', { name: 'New desk' })).toHaveAttribute(
    'aria-valuenow',
    '25',
  );
});

test('logs a meal and updates the daily nutrition summary', async ({ page }) => {
  await page.goto('/health?tab=nutrition');
  await page.getByRole('button', { name: 'Log meal', exact: true }).first().click();
  const form = page.getByRole('dialog');
  await form.getByLabel('Meal name').fill('Greek yogurt');
  await form.getByLabel('Calories (kcal)').fill('150');
  await form.getByLabel('Protein (g)').fill('17');
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Greek yogurt', { exact: true })).toBeVisible();
  await expect(page.getByText('1,570 kcal', { exact: true })).toBeVisible();
});

test('logs a past workout once and removes the check-in', async ({ page }) => {
  await page.goto('/health');
  const calendar = page.getByRole('group', { name: 'Workout calendar' });
  await expect(calendar).toBeVisible();
  const available = calendar.locator('button:not(.outside):not(.marked):enabled');
  if ((await available.count()) === 0)
    await page.getByRole('button', { name: 'Previous month' }).click();
  const option = available.first();
  const label = await option.getAttribute('aria-label');
  await option.click();
  await page.getByRole('button', { name: 'Log workout', exact: true }).click();
  await calendar.getByRole('button', { name: label + ', 1 workout', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Workout logged' })).toBeVisible();
  await page.getByRole('button', { name: 'Remove check-in' }).click();
  await expect(calendar.getByRole('button', { name: label ?? '', exact: true })).toBeVisible();
});

test('creates and edits a routine activity', async ({ page }) => {
  await page.goto('/routine');
  await page.getByRole('button', { name: 'Add activity', exact: true }).first().click();
  const form = page.getByRole('dialog');
  await form.getByLabel('Title', { exact: true }).fill('Read for a while');
  await form.getByRole('button', { name: 'Save' }).click();
  await page.getByRole('button', { name: 'Edit Read for a while' }).click();
  await form.getByLabel('Title', { exact: true }).fill('Read a book');
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('button', { name: 'Complete Read a book' })).toBeVisible();
});

test('keeps the application shell and local edits available offline', async ({ page, context }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Overview', exact: true })).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  await context.setOffline(true);
  await page.getByRole('button', { name: 'Add Expense', exact: true }).click();
  const form = page.getByRole('dialog');
  await form.getByLabel('Description').fill('Offline snack');
  await form.getByLabel('Amount', { exact: true }).fill('1.05');
  await form.getByRole('button', { name: 'Save' }).click();
  await page.reload();
  await page.goto('/finances?tab=transactions');
  await expect(page.getByText('Offline snack', { exact: true })).toBeVisible();
});

test('updates a category budget and reports an explicit zero daily limit', async ({ page }) => {
  await page.goto('/finances?tab=budgets');
  const form = page.getByRole('dialog');
  await page.getByRole('button', { name: 'Edit Groceries budget', exact: true }).click();
  await form.getByLabel('Planned amount').fill('500');
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('$500.00 planned')).toBeVisible();
  const date = await page.getByLabel('Review date').inputValue();
  await page.getByRole('button', { name: 'Add limit', exact: true }).click();
  await form.getByLabel('Weekday').selectOption(String(new Date(date + 'T12:00:00Z').getUTCDay()));
  await form
    .getByRole('combobox', { name: 'Category', exact: true })
    .selectOption({ label: 'Groceries' });
  await form.getByLabel('Spending limit', { exact: true }).fill('0');
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText(/^Daily limit \$0\.00 · Spent \$.+ · Remaining \$0\.00$/)).toBeVisible();
  await expect(page.getByText(/^\$.+ above limit$/)).toBeVisible();
  await page.getByRole('button', { name: 'Overview', exact: true }).click();
  await expect(
    page.getByRole('list', { name: 'Spending categories' }).getByText('Groceries', { exact: true }),
  ).toBeVisible();
});

for (const width of [320, 375, 390, 430, 768, 1024, 1440]) {
  test('fits overview and native date fields within ' + width + 'px', async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Overview', exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width + 1,
    );
    await page.getByRole('button', { name: 'Add Expense', exact: true }).click();
    const form = page.getByRole('dialog');
    const date = await form.getByLabel('Date', { exact: true }).boundingBox();
    const dialog = await form.boundingBox();
    expect(date).toBeTruthy();
    expect(dialog).toBeTruthy();
    expect(date!.x + date!.width).toBeLessThanOrEqual(dialog!.x + dialog!.width + 1);
    if (width <= 430) expect(dialog!.y + dialog!.height).toBeGreaterThan(850);
    await page.keyboard.press('Escape');
    await expect(form).toHaveCount(0);
  });
}
