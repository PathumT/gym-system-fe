import { expect, test } from '@playwright/test';

for (const width of [390, 1440]) {
  test('first membership and payment at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const member = { id: 'm1', firstName: 'Sasha', lastName: 'Perera', reference: 'GYM-M001' };
    const plan = { id: 'p1', name: 'Monthly Fitness', durationValue: 1, durationUnit: 'month', feeMinor: 250050 };
    const record = {
      id: 's1', memberId: member.id, memberName: 'Sasha Perera', memberReference: member.reference,
      planId: plan.id, planName: plan.name, startDate: '2026-12-01', endDate: '2027-01-01', status: 'active',
      outstandingMinor: plan.feeMinor, totalMinor: plan.feeMinor, currency: 'LKR',
    };
    const writes: Record<string, unknown>[] = [];
    await page.route('**/api/v1/**', async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      const path = url.pathname.split('/').pop();
      if (request.method() === 'POST') {
        writes.push(request.postDataJSON());
        if (path === 'payments') record.outstandingMinor = 0;
        return route.fulfill({ json: { success: true } });
      }
      const data = path === 'settings' ? { currency: 'LKR' }
        : path === 'payment-categories' ? [{ id: 'monthly', name: 'Monthly', isActive: true }]
        : path === 'members' ? [member]
        : path === 'membership-plans' && writes.length ? [plan]
        : path === 'memberships' && writes.length >= 2 && url.searchParams.get('status') === 'all' ? [record] : [];
      return route.fulfill({ json: { data, pagination: { nextCursor: null } } });
    });
    await page.goto('/memberships');
    const click = (name: string) => page.getByRole('button', { name, exact: true }).click();
    await click('Create plan');
    await page.getByLabel('Plan name').fill(plan.name);
    await page.getByLabel('Payment category').selectOption('monthly');
    await page.getByLabel('Membership fee').fill('2500.50');
    await click('Save plan');
    await page.getByRole('button', { name: /Sasha Perera/ }).click();
    await page.getByRole('combobox', { name: 'Plan', exact: true }).selectOption('p1');
    await click('Assign membership');
    await expect(page.getByText('Membership assigned.')).toBeVisible();
    await click('Expired');
    await click('Show all memberships');
    await click('Record payment');
    await expect(page.getByLabel('Amount received')).toHaveValue('2500.5');
    await click('Record payment');
    await expect(page.getByText('Paid', { exact: true })).toBeVisible();
    expect(writes[0]).toMatchObject({ feeMinor: 250050, paymentCategoryId: 'monthly' });
    expect(writes[1]).toMatchObject({ memberId: member.id, planId: plan.id });
    expect(writes[2]).toMatchObject({ membershipId: record.id, amountMinor: 250050 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}
