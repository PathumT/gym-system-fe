import { useRef } from 'react';
import { Guide, NoMatches } from './components/guide';
import { useInfiniteQuery, useMutation } from '@tanstack/react-query';
import { ChevronDown, Download, FileSpreadsheet, FileText, Printer } from 'lucide-react';
import { useState } from 'react';
import { api } from './config';
import { price, requestError as inventoryError, useBusinessDefaults } from './api-ui';
import { TableContainer, Table, TableCaption, TableHeader, TableRow, TableHead, TableBody, TableCell } from './components/ui/table';
import { Button } from './components/ui/button';
import { Input } from './components/ui/input';
import { NativeSelect } from './components/ui/native-select';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from './components/ui/dropdown-menu';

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

function reportSource(kind: string): [string, string] {
  if (kind === 'members') return ['/members', 'Members'];
  if (kind === 'memberships') return ['/memberships', 'Memberships'];
  if (['payments', 'payment-methods', 'revenue'].includes(kind)) return ['/payments', 'Payments'];
  if (['attendance', 'attendance-patterns', 'member-frequency'].includes(kind)) return ['/attendance', 'Attendance'];
  if (['stock-movements', 'purchases', 'product-expiry'].includes(kind)) return ['/inventory/stock', 'Manage stock'];
  if (kind.startsWith('inventory')) return ['/products', 'Products'];
  return ['/sales', 'Sales history'];
}

export function Reports({ role }: { role: string }) {
  const { currency } = useBusinessDefaults();
  const visible = definitions.filter(([, , scope]) => role === 'administrator' || scope === 'all' || scope === (role === 'cashier' ? 'stock' : 'member'));
  const filtersForm = useRef<HTMLFormElement>(null);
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
    <p className="no-print">Choose a report, narrow the results by date or status, then export a CSV or PDF.</p>
    <form className="finance-filters no-print" key={kind} ref={filtersForm} onSubmit={(event) => {
      event.preventDefault();
      setFilters(Object.fromEntries([...new FormData(event.currentTarget)].filter(([, value]) => value).map(([key, value]) => [key, String(value)])));
    }}>
      <label>Report<NativeSelect value={kind} onChange={(event) => { setKind(event.target.value); setFilters({}); }}>
        {visible.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </NativeSelect></label>
      {!['inventory', 'inventory-value'].includes(kind) && <><label>From<Input name="from" type="date" /></label><label>To<Input name="to" type="date" /></label></>}
      {availableStatus.length > 0 && <label>Status<NativeSelect name="status"><option value="">All</option>
        {availableStatus.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </NativeSelect></label>}
      <Button variant="outline" type="submit">Apply filters</Button>
    </form>
    <div className="page-heading"><h2>{definitions.find(([name]) => kind === name)?.[1]}</h2>
      <div className="actions no-print">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" disabled={!first}><Download size={16} aria-hidden="true" />Export report<ChevronDown size={14} aria-hidden="true" /></Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem disabled={download.isPending} onSelect={() => download.mutate('csv')}><FileSpreadsheet size={16} aria-hidden="true" />Export CSV</DropdownMenuItem>
            <DropdownMenuItem disabled={download.isPending} onSelect={() => download.mutate('pdf')}><FileText size={16} aria-hidden="true" />Download PDF</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => window.print()}><Printer size={16} aria-hidden="true" />Print loaded rows</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
    {(query.isError || download.isError) && <p role="alert">{inventoryError(query.error || download.error)}</p>}
    {query.isPending && <p role="status">Loading report…</p>}
    {first?.rowCount !== undefined && <p>{first.rowCount} records</p>}
    {query.isSuccess && !rows.length && (Object.keys(filters).length ?
      <NoMatches subject="records" reset={() => { setFilters({}); filtersForm.current?.reset(); }} /> :
      <Guide title="No records for this report" link={reportSource(kind)}>
        Reports use saved gym activity. Open the related page to review or add records, or choose another report above.
      </Guide>)}
    {rows.length > 0 && <TableContainer><Table>
      <TableCaption className="sr-only">{kind} report results</TableCaption>
      <TableHeader><TableRow>{columns.map(([key, label]) => <TableHead key={key}>{label}</TableHead>)}</TableRow></TableHeader>
      <TableBody>{rows.map((row, index) => <TableRow key={index}>{columns.map(([key]) => {
        const value = row[key];
        return <TableCell key={key}>{value == null ? '—' : typeof value === 'boolean' ? (value ? 'Yes' : 'No') :
          typeof value === 'number' && key.endsWith('Minor') ? price(value, currency) : value}</TableCell>;
      })}</TableRow>)}</TableBody>
    </Table></TableContainer>}
    {query.hasNextPage && <Button variant="outline" className="no-print pagination" disabled={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>Load more rows</Button>}
  </main>;
}
