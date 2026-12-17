import { expect, test } from '@playwright/test';

test('records stock and completes a walk-in sale', async ({ page, request }) => {
  test.skip(!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_STORAGE_EMULATOR_HOST,
    'Requires the Firebase Emulator Suite');

  const api = 'http://127.0.0.1:14000/api/v1';
  const category = await request.post(`${api}/product-categories`, { data: { name: 'Browser shop' } });
  expect(category.ok()).toBeTruthy();
  const { data: { id: categoryId } } = await category.json();
  const makeProduct = async (name: string, sku: string, unitCostMinor: number) => {
    const response = await request.post(`${api}/products`, {
      data: { name, sku, categoryId, brand: 'FitCore', unitCostMinor, priceMinor: 10000, unit: 'bottle', minimumStock: 1, trackExpiry: false },
    });
    expect(response.ok(), await response.text()).toBeTruthy();
    return (await response.json()).data.id as string;
  };
  const first = await makeProduct('Sports drink', 'BROWSER-DRINK', 3000);
  const second = await makeProduct('Spring water', 'BROWSER-WATER', 1200);
  await page.goto(`/inventory/stock?product=${first}`);
  await expect(page.getByLabel('Unit cost')).toHaveValue('3000');
  await page.getByLabel('Global search', { exact: true }).click();
  await page.getByLabel('Search records').fill('Spring water');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await page.getByRole('link', { name: 'Spring water' }).click();
  await expect(page.getByLabel('Product *')).toHaveValue(second);
  await expect(page.getByLabel('Unit cost')).toHaveValue('1200');
  await page.getByLabel('Quantity').fill('5');
  await page.getByLabel('Reason').fill('Browser test opening stock');
  await page.getByRole('button', { name: 'Record movement' }).click();
  await expect(page.getByText('Stock movement recorded.', { exact: true })).toBeVisible();

  await page.goto('/sales/new');
  const product = page.getByRole('article').filter({ has: page.getByRole('heading', { name: 'Spring water' }) });
  await product.getByRole('button', { name: 'Add to cart' }).click();
  await page.getByRole('button', { name: 'Complete sale' }).click();
  await expect(page).toHaveURL('/sales');
  await expect(page.getByText('Sale completed successfully.')).toBeVisible();
  await expect(page.getByRole('link', { name: /^GYM-INV-/ }).first()).toBeVisible();
  const stock = await request.get(`${api}/products/${second}`);
  expect((await stock.json()).data.quantity).toBe(4);
});
