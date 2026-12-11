import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';

test('administrator registers and bills a member through the web app', async ({ page, request }) => {
  const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST;
  test.skip(!authHost || !process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_STORAGE_EMULATOR_HOST,
    'Requires the Firebase Emulator Suite');
  for (const host of [authHost, process.env.FIRESTORE_EMULATOR_HOST, process.env.FIREBASE_STORAGE_EMULATOR_HOST]) {
    expect(host).toMatch(/^(localhost|127\.0\.0\.1):\d+$/);
  }
  const email = `admin-${randomUUID()}@example.test`;
  const password = randomUUID();
  const account = await request.post(`http://${authHost}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-key`, {
    data: { email, password },
  });
  expect(account.ok()).toBeTruthy();
  execFileSync(process.execPath, ['dist/scripts/bootstrap-admin.js'], {
    cwd: resolve('../gym-system-be'),
    env: {
      ...process.env, NODE_ENV: 'test', FIREBASE_PROJECT_ID: 'demo-fitcore',
      FIREBASE_STORAGE_BUCKET: 'demo-fitcore.appspot.com', FITCORE_ADMIN_EMAIL: email,
    },
  });
  await page.goto('/members/new');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Dashboard', exact: true })).toBeVisible();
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
  await expect(page.getByRole('heading', { name: 'Sasha Perera' })).toBeVisible();
  const memberProfile = page.url();
  await expect(page.getByRole('heading', { name: /GYM-M\d+/ })).toBeVisible();
  await page.getByRole('button', { name: 'Personal Information' }).click();
  await expect(page.getByText('Colombo', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Overview' }).click();
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Archive member' }).click();
  await expect(page.getByRole('button', { name: 'Restore member' })).toBeVisible();
  await page.getByRole('button', { name: 'Restore member' }).click();
  await expect(page.getByRole('button', { name: 'Archive member' })).toBeVisible();

  await page.goto('/payment-categories');
  await page.getByRole('button', { name: 'Add category' }).click();
  await page.getByLabel('Name *').fill('Monthly');
  await page.getByLabel('Duration *').fill('1');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('cell', { name: 'Monthly' })).toBeVisible();
  await page.goto('/membership-plans');
  await page.getByRole('button', { name: 'Add plan' }).click();
  await page.getByLabel('Plan name').fill('Monthly Fitness');
  await page.getByLabel('Payment category').selectOption({ label: 'Monthly' });
  await page.getByLabel('Membership fee').fill('100000');
  await page.getByRole('button', { name: 'Save plan' }).click();
  await expect(page.getByRole('cell', { name: 'Monthly Fitness' })).toBeVisible();
  await page.goto(memberProfile);
  await page.getByRole('button', { name: 'Membership', exact: true }).click();
  await page.getByRole('button', { name: 'Assign membership' }).click();
  const planSelect = page.getByLabel('Plan');
  const monthlyPlan = planSelect.locator('option').filter({ hasText: 'Monthly Fitness' });
  await expect(monthlyPlan).toHaveCount(1);
  await planSelect.selectOption(await monthlyPlan.getAttribute('value') ?? '');
  await page.getByRole('button', { name: 'Assign membership' }).last().click();
  await expect(page.getByRole('cell', { name: 'Monthly Fitness' })).toBeVisible();
  await page.getByRole('button', { name: 'Record payment' }).click();
  await page.getByRole('button', { name: 'Record payment' }).first().click();
  await page.getByRole('button', { name: 'Payments', exact: true }).click();
  await page.getByRole('link', { name: /^GYM-REC-/ }).click();
  await expect(page.getByRole('heading', { name: /^GYM-REC-/ })).toBeVisible();
  const [receipt] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download PDF' }).click(),
  ]);
  expect(receipt.suggestedFilename()).toMatch(/^GYM-REC-\d+\.pdf$/);
});
