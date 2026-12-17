import { expect, test } from '@playwright/test';

test('opens the dashboard without authentication', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
  await page.getByRole('button', { name: 'Toggle navigation' }).click();
  const workspace = page.getByRole('navigation', { name: 'Workspace' });
  await workspace.getByText('Administration', { exact: true }).click();
  await workspace.getByRole('link', { name: 'Staff Directory' }).click();
  await expect(page.getByRole('heading', { name: 'Staff Directory' })).toBeVisible();
  await expect(workspace).toBeHidden();
  await expect(page.getByRole('button', { name: /sign in|sign out/i })).toHaveCount(0);
});

test('old login links lead directly to the dashboard', async ({ page }) => {
  await page.goto('/login');
  await expect(page).toHaveURL('/');
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
});

test('shows a connection error and recovers when the backend responds', async ({ page }) => {
  let online = false;
  await page.route('**/api/v1/settings', async (route) => {
    if (!online) await route.abort('connectionrefused');
    else await route.fulfill({ json: { data: { gymName: 'FitCore Test Gym' } } });
  });
  await page.route('**/api/v1/dashboard/**', (route) => route.fulfill({
    json: { data: route.request().url().endsWith('/summary') ? { totalMembers: 7 } : [] },
  }));
  await page.goto('/members');
  const connectionNotice = page.getByRole('alert').filter({ hasText: 'Workspace connection unavailable' });
  await expect(connectionNotice.getByText(/The API is unreachable/)).toBeVisible();
  online = true;
  await page.getByRole('button', { name: 'Retry connection' }).click();
  await expect(connectionNotice).toBeHidden();
  await expect(page.getByRole('link', { name: 'FitCore Test Gym' }).first()).toBeVisible();
});
