import { expect, test } from '@playwright/test';

test.use({ trace: 'off', screenshot: 'off', video: 'off' });

test.skip(
  process.env.JARVIS_E2E_AUTH !== 'true',
  'Requires a build configured for an isolated staging Supabase project.',
);

test('protects workspace routes and persists a verified session until sign-out', async ({ page }) => {
  const email = process.env.JARVIS_E2E_EMAIL;
  const password = process.env.JARVIS_E2E_PASSWORD;
  if (!email || !password)
    throw new Error('Set the dedicated staging account credentials before running this check.');
  await page.goto('/finances');
  await expect(page).toHaveURL(/\/auth$/);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password + '-incorrect');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Sign-in failed');
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(/\/(onboarding)?$/);
  const skip = page.getByRole('button', { name: 'Skip setup' });
  if (await skip.isVisible()) await skip.click();
  await page.goto('/settings');
  await expect(page.getByText(email, { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText(email, { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Profile menu' }).click();
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await expect(page).toHaveURL(/\/auth$/);
});
