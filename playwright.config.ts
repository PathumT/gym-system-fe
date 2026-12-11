import { defineConfig } from '@playwright/test';
import { resolve } from 'node:path';

const fullStack = Boolean(process.env.FIREBASE_AUTH_EMULATOR_HOST && process.env.FIRESTORE_EMULATOR_HOST && process.env.FIREBASE_STORAGE_EMULATOR_HOST);
const frontend = {
  command: 'npm run dev -- --host 127.0.0.1 --port 5174',
  url: 'http://127.0.0.1:5174',
  env: {
    VITE_FIREBASE_API_KEY: 'demo-key',
    VITE_FIREBASE_PROJECT_ID: 'demo-fitcore',
    VITE_FIREBASE_AUTH_EMULATOR_URL: 'http://127.0.0.1:9099',
    VITE_API_BASE_URL: 'http://127.0.0.1:14000/api/v1',
  },
};

export default defineConfig({
  testDir: './test',
  use: { baseURL: 'http://127.0.0.1:5174' },
  webServer: fullStack ? [frontend, {
    command: 'npm run build && npm start',
    cwd: resolve('../gym-system-be'),
    url: 'http://127.0.0.1:14000/api/docs',
    env: {
      NODE_ENV: 'test', PORT: '14000', API_PREFIX: 'api/v1',
      FIREBASE_PROJECT_ID: 'demo-fitcore', FIREBASE_STORAGE_BUCKET: 'demo-fitcore.appspot.com',
      FRONTEND_URL: 'http://127.0.0.1:5174',
    },
  }] : frontend,
});
