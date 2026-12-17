import axios from 'axios';

export const appName = import.meta.env.VITE_APP_NAME || 'FitCore';
export const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:4000/api/v1',
  timeout: 15_000,
});
