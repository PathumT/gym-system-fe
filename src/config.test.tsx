import { expect, test } from 'vitest';
import { api } from './config';

test('the API client does not require credentials', () => {
  expect(api.defaults.withCredentials).not.toBe(true);
  expect(api.defaults.headers.common.Authorization).toBeUndefined();
  expect(api.getUri({ url: '/dashboard/summary' })).toMatch(/\/dashboard\/summary$/);
});
