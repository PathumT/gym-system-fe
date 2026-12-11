import axios from 'axios';
import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth } from 'firebase/auth';

const env = import.meta.env;
const emulator = env.VITE_FIREBASE_AUTH_EMULATOR_URL;
const options = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: env.VITE_FIREBASE_APP_ID,
};

export const appName = env.VITE_APP_NAME || 'FitCore';
export const auth = options.apiKey && options.projectId &&
  (!emulator || (env.DEV && options.projectId.startsWith('demo-')) )
  ? getAuth(initializeApp(options))
  : undefined;
if (auth && emulator) connectAuthEmulator(auth, emulator);

export const api = axios.create({
  baseURL: env.VITE_API_BASE_URL || 'http://localhost:4000/api/v1',
  timeout: 15_000,
});
api.interceptors.request.use(async (request) => {
  const token = await auth?.currentUser?.getIdToken();
  if (token) request.headers.set('Authorization', `Bearer ${token}`);
  return request;
});
