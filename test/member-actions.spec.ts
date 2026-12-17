import { expect, test } from '@playwright/test';

test('member actions target the selected ID, confirm, handle failure and restore', async ({ page }) => {
  const members = ['001', '002'].map((id) => ({
    id, reference: 'GYM-M' + id, firstName: 'Sasha', lastName: 'Perera', isDeleted: false, isActive: true,
  }));
  const writes: string[] = [];
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() !== 'GET') {
      writes.push(request.method() + ' ' + url.pathname);
      if (writes.length === 1) return route.fulfill({ status: 409, json: { message: 'Member is checked in.' } });
      members[1].isDeleted = request.method() === 'DELETE';
      return route.fulfill({ json: { data: members[1] } });
    }
    const archived = url.searchParams.get('status') === 'archived';
    const data = url.pathname.endsWith('/members') ? members.filter((member) => member.isDeleted === archived) : {};
    return route.fulfill({ json: { data, pagination: { nextCursor: null } } });
  });
  await page.goto('/members');
  const row = page.getByRole('row').filter({ hasText: 'GYM-M002' });
  await expect(row.getByRole('link', { name: /Edit Sasha/ })).toHaveAttribute('href', '/members/002/edit');
  const remove = row.getByRole('button', { name: 'Delete Sasha Perera GYM-M002' });
  const dialog = page.getByRole('alertdialog');
  await remove.click();
  await expect(dialog).toContainText('GYM-M002');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  expect(writes).toEqual([]);
  await remove.click();
  await dialog.getByRole('button', { name: 'Delete' }).click();
  await expect(page.locator('.write-toast')).toHaveText('Member is checked in.');
  await remove.click();
  await dialog.getByRole('button', { name: 'Delete' }).click();
  await expect(page.locator('.write-toast')).toHaveText('Member archived.');
  await expect(row).toHaveCount(0);
  await expect(page.getByText('GYM-M001')).toBeVisible();
  await page.getByRole('combobox', { name: 'Status' }).selectOption('archived');
  await row.getByRole('button', { name: 'Restore' }).click();
  await expect(page.locator('.write-toast')).toHaveText('Member restored.');
  await expect(row).toHaveCount(0);
  expect(writes).toEqual(['DELETE /api/v1/members/002', 'DELETE /api/v1/members/002', 'POST /api/v1/members/002/restore']);
});
