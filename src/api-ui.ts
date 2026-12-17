import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { api } from './config';

type Page<T> = { data: T[]; pagination: { nextCursor: string | null } };
export type Settings = Record<string, string | boolean | number | string[] | null>;

export function useGymSettings() {
  return useQuery({ queryKey: ['gym-settings'], staleTime: 30_000,
    queryFn: async () => (await api.get<{ data: Settings }>('/settings')).data.data,
  });
}

export function gymLocalDate(timeZone: string) {
  const parts = new Intl.DateTimeFormat('en', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts();
  const fields = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${fields.year}-${fields.month}-${fields.day}`;
}

export function displayDate(value: string, format: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || format === 'yyyy-MM-dd') return value;
  const [year, month, day] = value.split('-');
  return format === 'dd/MM/yyyy' ? `${day}/${month}/${year}` : `${month}/${day}/${year}`;
}

export function useBusinessDefaults() {
  const { data } = useGymSettings();
  const timeZone = String(data?.timeZone ?? import.meta.env.VITE_DEFAULT_TIMEZONE ?? 'Asia/Colombo');
  return {
    currency: String(data?.currency ?? import.meta.env.VITE_DEFAULT_CURRENCY ?? 'LKR'),
    timeZone,
    today: gymLocalDate(timeZone),
    dateFormat: String(data?.dateFormat ?? 'yyyy-MM-dd'),
    registrationFeeMinor: Number(data?.defaultRegistrationFeeMinor ?? 0),
    lowStockThreshold: Number(data?.lowStockThreshold ?? 5),
    receiptLayout: String(data?.receiptLayout ?? 'a4'),
  };
}

export function usePages<T>(path: string, filters?: Record<string, string | boolean>, enabled = true) {
  return useInfiniteQuery({
    queryKey: [path, filters],
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam }) => (await api.get<Page<T>>(path, { params: { ...filters, cursor: pageParam } })).data,
    getNextPageParam: (page) => page.pagination.nextCursor ?? undefined,
    enabled,
  });
}

export function requestError(error: unknown) {
  if (isAxiosError(error)) {
    if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') return 'The API took too long to respond. Check the backend connection and try again.';
    if (!error.response) return 'The API is unreachable. Check that the backend is running and the frontend API URL is correct.';
    const problem = error.response.data;
    if (Array.isArray(problem?.errors) && problem.errors.length) return problem.errors.join('. ');
    if (typeof problem?.message === 'string') return problem.message;
  }
  return 'FitCore could not complete the request.';
}

export function price(minor: number, currency = import.meta.env.VITE_DEFAULT_CURRENCY || 'LKR') {
  const formatter = new Intl.NumberFormat(undefined, { style: 'currency', currency });
  return formatter.format(minor / 10 ** (formatter.resolvedOptions().maximumFractionDigits ?? 2));
}

export async function downloadFile(path: string, filename: string, params?: Record<string, string | undefined>) {
  const { data } = await api.get<Blob>(path, { params, responseType: 'blob' });
  const url = URL.createObjectURL(data);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
