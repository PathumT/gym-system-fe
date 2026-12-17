import { expect, test } from '@playwright/test';

test('registers and bills a member without signing in', async ({ page }) => {
  test.skip(!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_STORAGE_EMULATOR_HOST,
    'Requires the Firebase Emulator Suite');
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
  await expect(page).toHaveURL('/members');
  await expect(page.getByText('Member created successfully.')).toBeVisible();
  await page.getByRole('link', { name: 'Sasha Perera', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Sasha Perera' })).toBeVisible();
  const memberProfile = page.url();
  await expect(page.getByText(/^GYM-M\d+$/)).toBeVisible();
  await page.getByRole('tab', { name: 'Personal Information' }).click();
  await expect(page.getByText('Colombo', { exact: true })).toBeVisible();
  await page.getByRole('tab', { name: 'Overview' }).click();
  await page.getByRole('button', { name: 'Archive member' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Archive member' }).click();
  await expect(page).toHaveURL('/members');
  await expect(page.getByText('Member archived.')).toBeVisible();
  await page.goto(memberProfile);
  await expect(page.getByRole('button', { name: 'Restore member' })).toBeVisible();
  await page.getByRole('button', { name: 'Restore member' }).click();
  await expect(page).toHaveURL('/members');
  await expect(page.getByText('Member restored.')).toBeVisible();

  await page.goto('/payment-categories');
  await page.getByRole('button', { name: 'Add category' }).click();
  await page.getByLabel('Name *').fill('Monthly');
  await page.getByLabel('Duration *').fill('1');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('cell', { name: 'Monthly', exact: true })).toBeVisible();
  await page.goto('/membership-plans');
  await page.getByRole('button', { name: 'Add plan' }).click();
  await page.getByLabel('Plan name').fill('Monthly Fitness');
  await page.getByLabel('Payment category').selectOption({ label: 'Monthly' });
  await page.getByLabel('Membership fee').fill('1000');
  await page.getByRole('button', { name: 'Save plan' }).click();
  await expect(page.getByRole('cell', { name: 'Monthly Fitness', exact: true })).toBeVisible();
  await page.goto(memberProfile);
  await page.getByRole('tab', { name: 'Membership', exact: true }).click();
  await page.getByRole('button', { name: 'Assign membership' }).click();
  const planSelect = page.getByRole('combobox', { name: 'Plan', exact: true });
  const monthlyPlan = planSelect.locator('option').filter({ hasText: 'Monthly Fitness' });
  await expect(monthlyPlan).toHaveCount(1);
  await planSelect.selectOption(await monthlyPlan.getAttribute('value') ?? '');
  await page.getByRole('button', { name: 'Assign membership' }).last().click();
  await expect(page.getByRole('cell', { name: 'Monthly Fitness', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Record payment' }).click();
  await page.getByRole('button', { name: 'Record payment' }).first().click();
  await expect(page.getByText('Payment recorded.', { exact: true })).toBeVisible();
  await page.getByRole('tab', { name: 'Payments', exact: true }).click();
  await page.getByRole('link', { name: /^GYM-REC-/ }).click();
  await expect(page.getByRole('heading', { name: /^GYM-REC-/ })).toBeVisible();
  const [receipt] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download PDF' }).click(),
  ]);
  expect(receipt.suggestedFilename()).toMatch(/^GYM-REC-\d+\.pdf$/);
});
