import { expect, test } from '@playwright/test';

for (const width of [390, 1440]) {
  test('attendance desk at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const member = { id: 'm1', firstName: 'Sasha', lastName: 'Perera', reference: 'GYM-M001' };
    let checkedIn = false;
    const writes: string[] = [];
    await page.route('**/api/v1/**', async (route) => {
      const request = route.request();
      const { pathname } = new URL(request.url());
      if (request.method() === 'POST') {
        writes.push(pathname);
        checkedIn = pathname.endsWith('/check-in');
        return route.fulfill({ json: { success: true } });
      }
      const data = pathname.endsWith('/settings') ? { timeZone: 'Asia/Colombo' }
        : pathname.endsWith('/lookup') ? { ...member, name: 'Sasha Perera', checkedIn }
        : pathname.endsWith('/members') ? [member]
        : checkedIn && pathname.includes('/attendance') ? [{
          id: 'visit', memberName: 'Sasha Perera', memberId: member.id, memberReference: member.reference,
          checkInAt: '2026-12-13T08:00:00Z', isOpen: true, method: 'staff',
        }] : [];
      return route.fulfill({ json: { data, pagination: { nextCursor: null } } });
    });
    await page.goto('/attendance');
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    const search = page.getByRole('searchbox', { name: 'Find a member' });
    await expect(page.getByText('No check-ins yet today')).toBeVisible();
    await button('QR image').click();
    await expect(page.getByText('Choose file')).toBeVisible();
    await button('QR image').click();
    await search.fill('Sasha');
    await page.getByRole('button', { name: /Sasha Perera/ }).click();
    await button('Check in').click();
    await expect(page.getByText('Member checked in.')).toBeVisible();
    await button('Checked in').click();
    await expect(page.getByRole('table')).toBeVisible();
    await expect(page.getByRole('table').getByRole('button', { name: 'Check out' })).toBeInViewport();
    await search.fill('fitcore:GYM-M001');
    await search.press('Enter');
    await page.locator('.desk-session').getByRole('button', { name: 'Check out' }).click();
    await expect(page.getByText('Nobody is checked in')).toBeVisible();
    await button('History').click();
    await page.getByLabel('From', { exact: true }).fill('2026-12-01');
    await button('Apply dates').click();
    await button('Reset').click();
    await expect(page.getByLabel('From', { exact: true })).toHaveValue('');
    expect(writes).toEqual(['/api/v1/attendance/check-in', '/api/v1/attendance/check-out']);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}
