import { useInfiniteQuery, useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from './config';
import { price, requestError as inventoryError, useBusinessDefaults } from './api-ui';

const definitions = [
  ['members', 'Members', 'member'], ['memberships', 'Memberships', 'member'], ['payments', 'Payments', 'member'],
  ['attendance', 'Attendance', 'member'], ['revenue', 'Collected Revenue', 'all'], ['inventory', 'Inventory', 'stock'],
  ['sales', 'Sales', 'stock'], ['gross-profit', 'Product Gross Profit', 'stock'], ['stock-movements', 'Stock Movements', 'stock'],
  ['purchases', 'Supplier Purchases', 'stock'], ['returns', 'Returns', 'stock'], ['product-expiry', 'Product Expiry', 'stock'],
  ['inventory-value', 'Inventory Valuation', 'stock'], ['product-performance', 'Product Performance', 'stock'],
  ['cashier-sales', 'Sales by Cashier', 'stock'], ['payment-methods', 'Payment Method Breakdown', 'member'],
  ['attendance-patterns', 'Peak Attendance Hours', 'member'], ['member-frequency', 'Most Active Members', 'member'],
] as const;
type Value = string | number | boolean | null;
type Report = { data: { columns: Record<string, string>; rows: Record<string, Value>[]; rowCount?: number }; pagination?: { nextCursor: string | null } };

export function Reports({ role }: { role: string }) {
  const { currency } = useBusinessDefaults();
  const visible = definitions.filter(([, , scope]) => role === 'administrator' || scope === 'all' || scope === (role === 'cashier' ? 'stock' : 'member'));
  const [kind, setKind] = useState<string>(visible[0][0]);
  const [filters, setFilters] = useState<Record<string, string>>({});
  const query = useInfiniteQuery({
    queryKey: ['reports', kind, filters],
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam }) => (await api.get<Report>(`/reports/${kind}`, { params: { ...filters, cursor: pageParam } })).data,
    getNextPageParam: (page) => page.pagination?.nextCursor ?? undefined,
  });
  const download = useMutation({
    mutationFn: async (format: 'csv' | 'pdf') => {
      const { data } = await api.get<Blob>(`/reports/${kind}`, { params: { ...filters, format }, responseType: 'blob' });
      const url = URL.createObjectURL(data);
      const link = document.createElement('a');
      link.href = url;
      link.download = `fitcore-${kind}.${format}`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
  });
  const data = query.data;
  const rows = data?.pages.flatMap((page) => page.data.rows) ?? [];
  const first = data?.pages[0]?.data;
  const columns = Object.entries(first?.columns ?? {});
  const availableStatus = kind === 'members' ? [['active', 'Active'], ['inactive', 'Inactive']] :
    kind === 'memberships' ? [['expired', 'Expired'], ['expiring', 'Expiring']] : kind === 'inventory' ? [['low', 'Low stock'], ['out', 'Out of stock']] : [];
  return <main className="content workout-print">
    <h1>Reports</h1>
    <form className="finance-filters no-print" key={kind} onSubmit={(event) => {
      event.preventDefault();
      setFilters(Object.fromEntries([...new FormData(event.currentTarget)].filter(([, value]) => value).map(([key, value]) => [key, String(value)])));
    }}>
      <label>Report<select value={kind} onChange={(event) => { setKind(event.target.value); setFilters({}); }}>
        {visible.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select></label>
      {!['inventory', 'inventory-value'].includes(kind) && <><label>From<input name="from" type="date" /></label><label>To<input name="to" type="date" /></label></>}
      {availableStatus.length > 0 && <label>Status<select name="status"><option value="">All</option>
        {availableStatus.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>}
      <button>Apply filters</button>
    </form>
    <div className="page-heading"><h2>{definitions.find(([name]) => kind === name)?.[1]}</h2>
      <div className="actions no-print">
        <button disabled={!first || download.isPending} onClick={() => download.mutate('csv')}>Export CSV</button>
        <button disabled={!first || download.isPending} onClick={() => download.mutate('pdf')}>Download PDF</button>
        <button disabled={!first} onClick={() => window.print()}>Print loaded rows</button>
      </div>
    </div>
    {(query.isError || download.isError) && <p role="alert">{inventoryError(query.error || download.error)}</p>}
    {query.isPending && <p role="status">Loading report…</p>}
    {first?.rowCount !== undefined && <p>{first.rowCount} records</p>}
    {query.isSuccess && !rows.length && <p>No records match the report filters.</p>}
    {rows.length > 0 && <div className="table-wrap"><table>
      <caption className="sr-only">{kind} report results</caption>
      <thead><tr>{columns.map(([key, label]) => <th key={key}>{label}</th>)}</tr></thead>
      <tbody>{rows.map((row, index) => <tr key={index}>{columns.map(([key]) => {
        const value = row[key];
        return <td key={key}>{value == null ? '—' : typeof value === 'boolean' ? (value ? 'Yes' : 'No') :
          typeof value === 'number' && key.endsWith('Minor') ? price(value, currency) : value}</td>;
      })}</tr>)}</tbody>
    </table></div>}
    {query.hasNextPage && <button className="no-print pagination" disabled={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>Load more rows</button>}
  </main>;
}
