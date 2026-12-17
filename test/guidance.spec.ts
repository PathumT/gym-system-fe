import { expect, test, type Page } from '@playwright/test';

async function emptyApi(page: Page) {
  await page.route('**/api/v1/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    const data = path.endsWith('/settings') ? { timeZone: 'Asia/Colombo' } :
      path.includes('/reports/') ? { columns: {}, rows: [] } :
      path.endsWith('/sales/config') ? { currency: 'LKR', taxBasisPoints: 0 } : [];
    return route.fulfill({ json: { data, unreadCount: 0, pagination: { nextCursor: null } } });
  });
}

for (const routes of [
  ['workout-assignments', 'meal-plan-assignments', 'foods', 'exercises', 'meal-plans', 'workout-schedules'],
  ['members', 'users', 'age-categories', 'payment-categories', 'membership-plans', 'payments'],
  ['products', 'product-categories', 'suppliers', 'inventory/stock', 'sales', 'sales/new'],
  ['reports', 'notifications', 'audit-logs', 'suppliers/test/purchases'],
]) {
  test('first-use guidance starting at ' + routes[0], async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await emptyApi(page);
    for (const route of routes) {
      await page.goto('/' + route);
      const guide = page.locator('.task-guide');
      await expect(guide.getByRole('heading'), route).toBeVisible();
      await expect(guide.locator('p'), route).not.toBeEmpty();
      expect(await page.evaluate(() => document.documentElement.scrollWidth), route).toBeLessThanOrEqual(390);
    }
  });
}

for (const meal of [false, true]) {
  const name = meal ? 'meal plan' : 'workout';
  test('start and complete a ' + name + ' assignment', async ({ page }) => {
    await page.setViewportSize({ width: meal ? 390 : 1440, height: 900 });
    await emptyApi(page);
    const route = meal ? '/meal-plan-assignments' : '/workout-assignments';
    const plans = meal ? '/meal-plans' : '/workout-schedules';
    const library = meal ? '/foods' : '/exercises';
    await page.goto(route);
    const guide = page.locator('.task-guide');
    await expect(guide.locator('li span')).toHaveText(['1', '2', '3']);
    await expect(guide.getByRole('link', { name: /library/i })).toHaveAttribute('href', library);
    const available = (path: string, data: object[]) => page.route('**/api/v1' + path + '**',
      (request) => request.fulfill({ json: { data, pagination: { nextCursor: null } } }));
    await available(library, [{ id: 'entry' }]);
    await page.reload();
    await expect(guide.getByRole('link').first()).toHaveAttribute('href', plans + '/new');
    await available(plans, [{ id: 'starter', name: 'Starter' }]);
    await available('/members/assignment-candidates', [{ id: 'm1', firstName: 'Sasha', lastName: 'Perera', reference: 'GYM-M001' }]);
    await page.reload();
    await page.getByRole('combobox').selectOption('starter');
    await page.getByRole('checkbox', { name: /Sasha/ }).check();
    await page.getByLabel('Start date').fill('2026-12-15');
    await page.getByLabel('End date').fill('2027-01-15');
    const submit = page.getByRole('button', { name: 'Assign to selected members' });
    if (meal) {
      await submit.click();
      await page.getByLabel(/I reviewed/).check();
    }
    const request = page.waitForRequest('**/api/v1' + plans + '/starter/assign');
    await submit.click();
    expect((await request).postDataJSON()).toMatchObject({ memberIds: ['m1'], startDate: '2026-12-15', endDate: '2027-01-15', ...(meal ? { reviewed: true } : {}) });
    await expect(page.locator('.write-toast')).toContainText('assigned');
  });
}

test('filtered results return to setup when cleared', async ({ page }) => {
  await emptyApi(page);
  await page.goto('/payments');
  await page.getByLabel('Receipt number').fill('GYM-REC-001');
  await page.getByRole('button', { name: 'Apply filters' }).click();
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(page.getByLabel('Receipt number')).toHaveValue('');
  await expect(page.getByRole('link', { name: 'Open memberships' })).toHaveAttribute('href', '/memberships');
});
