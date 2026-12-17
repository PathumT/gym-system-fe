import { expect, test } from '@playwright/test';

test('keeps failed member submissions editable and returns to the list after retry', async ({ page }) => {
  let saved = false;
  let attempts = 0;
  const member = { id: 'test', firstName: 'Sasha', lastName: 'Perera', isActive: true };
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path.endsWith('/members') && request.method() === 'POST') {
      if (++attempts === 1) return route.fulfill({ status: 409, json: { message: 'Phone already registered.' } });
      saved = true;
      return route.fulfill({ json: { data: member } });
    }
    const data = path.endsWith('/settings') ? {} : saved && path.endsWith('/members') ? [member] : [];
    return route.fulfill({ json: { data, pagination: { nextCursor: null } } });
  });
  await page.goto('/members/new');
  await page.getByLabel('First name').fill('Sasha');
  await page.getByLabel('Last name').fill('Perera');
  await page.getByLabel('Date of birth').fill('1995-04-03');
  await page.getByLabel('Phone *', { exact: true }).fill('0712345678');
  await page.getByLabel('Residential address').fill('Colombo');
  await page.getByLabel('Emergency contact name').fill('Jamie Perera');
  await page.getByLabel('Emergency contact relationship').fill('Sibling');
  await page.getByLabel('Emergency contact phone').fill('0712345679');
  await page.getByRole('button', { name: 'Save member' }).click();
  await expect(page.locator('.write-toast[role="alert"]')).toHaveText('Phone already registered.');
  await expect(page).toHaveURL('/members/new');
  await expect(page.getByLabel('First name')).toHaveValue('Sasha');
  await page.getByLabel('Phone *', { exact: true }).fill('0712345680');
  await page.getByRole('button', { name: 'Save member' }).click();
  await expect(page).toHaveURL('/members');
  await expect(page.locator('.write-toast[role="alert"]')).toHaveCount(0);
  await expect(page.getByText('Member created successfully.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Sasha Perera', exact: true })).toBeVisible();
});
