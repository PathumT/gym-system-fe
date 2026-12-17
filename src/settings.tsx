import { Guide, NoMatches } from './components/guide';
import { useWriteMutation } from './use-write-mutation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, Search } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { api } from './config';
import { requestError as inventoryError, useGymSettings, usePages, type Settings } from './api-ui';
import { ImageUploader } from './media';
import { Button } from './components/ui/button';
import { Input } from './components/ui/input';
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from './components/ui/popover';
import { TableContainer, Table, TableCaption, TableHeader, TableRow, TableHead, TableBody, TableCell } from './components/ui/table';
import { NativeSelect } from './components/ui/native-select';
import { Textarea } from './components/ui/textarea';
import { Card } from './components/ui/card';

type Preferences = { membership: boolean; inventory: boolean; assignments: boolean };
type Notice = { id: string; title: string; message: string; link: string; priority: string; createdAt: string; isRead: boolean };
type NoticeResponse = { data: Notice[]; unreadCount: number; pagination: { nextCursor: string | null } };

type SettingField = readonly [string, string, 'text' | 'email' | 'url' | 'number' | 'checkbox' | 'select' | 'textarea'];
const groups: { title: string; fields: readonly SettingField[] }[] = [
  { title: 'Gym Information', fields: [
    ['gymName', 'Gym name', 'text'], ['businessRegistration', 'Business registration', 'text'], ['phone', 'Phone', 'text'],
    ['email', 'Email', 'email'], ['website', 'Website', 'url'], ['address', 'Address', 'text'], ['openingHours', 'Opening hours', 'text'],
  ] },
  { title: 'Financial Settings', fields: [
    ['currency', 'Currency code', 'text'], ['currencySymbol', 'Currency symbol', 'text'],
    ['defaultRegistrationFeeMinor', 'Default registration fee (minor units)', 'number'],
    ['taxEnabled', 'Enable sales tax', 'checkbox'], ['taxBasisPoints', 'Tax rate (basis points)', 'number'],
    ['receiptPrefix', 'Receipt prefix', 'text'], ['invoicePrefix', 'Invoice prefix', 'text'],
  ] },
  { title: 'Application Settings', fields: [
    ['timeZone', 'Time zone', 'text'], ['expiryWarningDays', 'Membership expiration warning (days)', 'number'],
    ['lowStockThreshold', 'Default low-stock threshold', 'number'], ['dateFormat', 'Date format', 'select'],
    ['defaultTheme', 'Default theme', 'select'], ['requireActiveMembership', 'Require an active membership at check-in', 'checkbox'],
    ['allowMembershipGrace', 'Allow the membership grace period', 'checkbox'], ['notificationsEnabled', 'Enable in-app notifications', 'checkbox'],
    ['fitnessGoals', 'Fitness goals (one per line)', 'textarea'],
  ] },
  { title: 'Receipts and Invoices', fields: [
    ['receiptLayout', 'Default print layout', 'select'], ['receiptFooter', 'Receipt footer', 'text'], ['receiptTerms', 'Terms and conditions', 'textarea'],
  ] },
];
const selectOptions: Record<string, string[]> = {
  defaultTheme: ['dark', 'light'], dateFormat: ['yyyy-MM-dd', 'dd/MM/yyyy', 'MM/dd/yyyy'], receiptLayout: ['a4', 'thermal'],
};

export function SystemSettings() {
  const settings = useGymSettings();
  const cache = useQueryClient();
  const update = useWriteMutation({
    successMessage: 'Gym settings saved.',
    mutationFn: (values: Settings) => api.patch('/settings', values),
    onSuccess: async () => {
      await cache.invalidateQueries({ queryKey: ['gym-settings'] });
      void cache.invalidateQueries({ queryKey: ['sales-config'] });
      void cache.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
  if (settings.isPending) return <main className="content"><p role="status">Loading settings…</p><NoticePreferences />
  </main>;
  if (settings.isError) return <main className="content"><p role="alert">{inventoryError(settings.error)}</p></main>;
  const saved = settings.data;
  return <main className="content">
    <h1>Settings</h1>
    <p>Update gym details, local time and billing defaults here. Save notification preferences separately.</p>
    <Card as="section" className="staff-form">
      <ImageUploader route="/settings/logo" label="Gym logo" alt="Gym logo" heading="h2" hasImage={saved.hasLogo === true} allowWebp={false}
        onUploaded={() => void cache.invalidateQueries({ queryKey: ['gym-settings'] })} />
    </Card>
    <form onSubmit={(event) => {
      event.preventDefault();
      if (update.isPending) return;
      const form = new FormData(event.currentTarget);
      const values: Settings = {};
      for (const [key, , type] of groups.flatMap((group) => group.fields)) {
        const value = String(form.get(key) ?? '').trim();
        if (type === 'checkbox') values[key] = form.has(key);
        else if (type === 'number') values[key] = Number(value);
        else if (key === 'fitnessGoals') values[key] = [...new Set(value.split('\n').map((line) => line.trim()).filter(Boolean))];
        else values[key] = ['email', 'website'].includes(key) && !value ? null : value;
      }
      update.mutate(values);
    }}>
      {groups.map(({ title, fields }) => <Card as="section" key={title}>
        <h2>{title}</h2>
        <div className="member-form">{fields.map(([key, label, type]) => type === 'checkbox'
          ? <label className="check" key={key}><Input type="checkbox" name={key} defaultChecked={saved[key] === true} /> {label}</label>
          : <label key={key}>{label}
            {type === 'textarea' ? <Textarea name={key} defaultValue={Array.isArray(saved[key]) ? saved[key].join('\n') : String(saved[key] ?? '')}
              maxLength={key === 'fitnessGoals' ? 4000 : 1000} />
              : type === 'select' ? <NativeSelect name={key} defaultValue={String(saved[key] ?? '')}>
                {selectOptions[key].map((value) => <option key={value}>{value}</option>)}</NativeSelect>
              : <Input name={key} type={type} min={type === 'number' ? 0 : undefined} defaultValue={String(saved[key] ?? '')}
                required={['gymName', 'currency', 'timeZone', 'invoicePrefix', 'receiptPrefix'].includes(key)} />}
          </label>)}</div>
      </Card>)}
      {update.isError && <p role="alert">{inventoryError(update.error)}</p>}
      <div className="actions"><Button type="submit" disabled={update.isPending}>{update.isPending ? 'Saving…' : 'Save settings'}</Button>
        <Button variant="outline" type="reset" disabled={update.isPending}>Reset form</Button>
      </div>
    </form>
  </main>;
}

function useNotices(state = 'all', cursor?: string) {
  return useQuery({
    queryKey: ['notifications', state, cursor],
    queryFn: async () => (await api.get<NoticeResponse>('/notifications', { params: { state, cursor } })).data,
    refetchInterval: 30_000,
    staleTime: 15_000,
  });
}

export function NotificationDropdown() {
  const query = useNotices('unread');
  const count = query.data?.unreadCount ?? 0;
  return <Popover>
    <PopoverTrigger asChild>
      <Button variant="outline" className="notification-trigger" aria-label={`Notifications, ${count} unread`}>
        <Bell size={18} aria-hidden="true" />{count > 0 && <span className="notification-count">{count > 99 ? '99+' : count}</span>}
      </Button>
    </PopoverTrigger>
    <PopoverContent aria-label="Notifications"><h2>Notifications</h2>
      {query.isPending && <p role="status">Loading notifications…</p>}
      {query.isError && <p role="alert">{inventoryError(query.error)}</p>}
      {query.isSuccess && count === 0 && <p>No unread notifications.</p>}
      {!!query.data?.data.length && <ul className="toolbar-results">
        {query.data.data.slice(0, 5).map((notice) => <li key={notice.id}><strong>{notice.title}</strong><p>{notice.message}</p></li>)}
      </ul>}
      <PopoverClose asChild><Button asChild variant="outline"><Link to="/notifications">Open notifications</Link></Button></PopoverClose>
    </PopoverContent>
  </Popover>;
}

export function Notifications({ admin }: { admin: boolean }) {
  const [state, setState] = useState('all');
  const [pages, setPages] = useState<string[]>([]);
  const data = useNotices(state, pages.at(-1));
  const cache = useQueryClient();
  const update = useWriteMutation({
    successMessage: (id) => id ? 'Notification marked as read.' : 'All notifications marked as read.',
    mutationFn: (id?: string) => id ? api.patch(`/notifications/${id}/read`) : api.post('/notifications/read-all'),
    onSuccess: () => { void cache.invalidateQueries({ queryKey: ['notifications'] }); },
  });
  const generate = useWriteMutation({
    successMessage: (_, result) => result.created + ' new notifications generated.',
    mutationFn: async () => (await api.post<{ data: { created: number } }>('/notifications/generate')).data.data,
    onSuccess: () => {
      void cache.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
  return <main className="content">
    <div className="page-heading"><h1>Notifications</h1><div className="actions">
      {admin && <Button variant="outline" disabled={generate.isPending} onClick={() => generate.mutate()}>Check for alerts</Button>}
      <Button variant="outline" disabled={update.isPending || !data.data?.unreadCount} onClick={() => update.mutate(undefined)}>Mark all as read</Button>
    </div></div>
    <label className="staff-form">Status<NativeSelect value={state} onChange={(event) => { setState(event.target.value); setPages([]); }}>
      <option value="all">All</option><option value="unread">Unread</option><option value="read">Read</option>
    </NativeSelect></label>
    {(data.isError || update.isError || generate.isError) && <p role="alert">{inventoryError(data.error || update.error || generate.error)}</p>}
    {data.isPending && <p role="status">Loading notifications…</p>}
    {data.isSuccess && !data.data.data.length && (state !== 'all' || pages.length ?
      <NoMatches subject="notifications" reset={() => { setState('all'); setPages([]); }} /> :
      <Guide title="No alerts right now" link={['/settings', 'Notification preferences']}>
        {admin ? 'Choose Check for alerts to look for upcoming membership expirations, unpaid balances and stock issues.' : 'Alerts about membership and stock changes appear here.'}
      </Guide>)}
    <div className="program-list">{data.data?.data.map((notice) => <Card as="article" key={notice.id}>
      <h2>{notice.title}</h2><p>{notice.message}</p>
      <p>{new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(notice.createdAt))}</p>
      <div className="actions">
        <Link to={notice.link}>View record</Link>
        {!notice.isRead && <Button variant="outline" disabled={update.isPending} onClick={() => update.mutate(notice.id)}>Mark read</Button>}
      </div>
    </Card>)}</div>
    {data.data && <div className="actions pagination">
      <Button variant="outline" disabled={!pages.length} onClick={() => setPages(pages.slice(0, -1))}>Previous</Button>
      <Button variant="outline" disabled={!data.data.pagination.nextCursor} onClick={() => {
        const next = data.data.pagination.nextCursor;
        if (next) setPages([...pages, next]);
      }}>Next</Button>
    </div>}
  </main>;
}

export function NoticePreferences() {
  const cache = useQueryClient();
  const data = useQuery({
    queryKey: ['notification-preferences'],
    queryFn: async () => (await api.get<{ data: Preferences }>('/notifications/preferences')).data.data,
  });
  const save = useWriteMutation({
    successMessage: 'Notification preferences saved.',
    mutationFn: (preferences: Preferences) => api.patch('/notifications/preferences', preferences),
    onSuccess: () => { void cache.invalidateQueries({ queryKey: ['notification-preferences'] }); },
  });
  const values = data.data;
  return <Card as="section" className="staff-form">
    <h2>Notification preferences</h2>
    {(data.isError || save.isError) && <p role="alert">{inventoryError(data.error || save.error)}</p>}
    {data.isPending && <p role="status">Loading preferences…</p>}
    {values && <form onSubmit={(event) => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      save.mutate({ membership: form.has('membership'), inventory: form.has('inventory'), assignments: form.has('assignments') });
    }}>
      <label className="check"><Input type="checkbox" name="membership" defaultChecked={values.membership} /> Membership and payment notices</label>
      <label className="check"><Input type="checkbox" name="inventory" defaultChecked={values.inventory} /> Inventory notices</label>
      <label className="check"><Input type="checkbox" name="assignments" defaultChecked={values.assignments} /> Workout and meal plan assignments</label>
      <Button type="submit" disabled={save.isPending}>Save preferences</Button>
    </form>}
  </Card>;
}

type AuditEntry = { id: string; timestamp: string; action: string; entityType: string; entityId: string; userId: string };

export function AuditLog({ memberId }: { memberId?: string }) {
  const [entity, setEntity] = useState('');
  const route = memberId ? `/members/${memberId}/activity` : '/audit-logs';
  const data = usePages<AuditEntry>(route, !memberId && entity ? { entityType: entity } : undefined);
  const rows = data.data?.pages.flatMap((page) => page.data) ?? [];
  const content = <>
    {memberId ? <h2>Activity History</h2> : <><h1>Audit Logs</h1><p>Review what changed, when it happened and which account made the change.</p></>}
    {!memberId && <label className="staff-form">Record type<NativeSelect value={entity} onChange={(event) => setEntity(event.target.value)}>
      <option value="">All</option>{['member', 'user', 'membership', 'membershipPlan', 'payment', 'attendance',
        'fitnessProgress', 'product', 'sale', 'workoutAssignment', 'mealPlanAssignment', 'settings'].map((type) =>
        <option key={type} value={type}>{type.replace(/([A-Z])/g, ' $1').replace(/^./, (letter) => letter.toUpperCase())}</option>)}
    </NativeSelect></label>}
    {data.isPending && <p role="status">Loading audit history…</p>}
    {data.isError && <p role="alert">{inventoryError(data.error)}</p>}
    {data.isSuccess && !rows.length && (entity ? <NoMatches subject="events" reset={() => setEntity('')} /> :
      <Guide title="No activity recorded">Changes are logged automatically. {memberId ? 'Updates to this member will appear here.' : 'After a record is created or updated, filter by record type to review its history.'}</Guide>)}
    {rows.length > 0 && <TableContainer><Table>
      <TableCaption className="sr-only">Audit events</TableCaption>
      <TableHeader><TableRow><TableHead>Timestamp</TableHead><TableHead>Action</TableHead><TableHead>Entity</TableHead><TableHead>Staff ID</TableHead></TableRow></TableHeader>
      <TableBody>{rows.map((row) => <TableRow key={row.id}><TableCell>{row.timestamp}</TableCell><TableCell>{row.action}</TableCell>
        <TableCell>{row.entityType} · {row.entityId}</TableCell><TableCell>{row.userId}</TableCell></TableRow>)}</TableBody>
    </Table></TableContainer>}
    {data.hasNextPage && <Button variant="outline" className="pagination" disabled={data.isFetchingNextPage} onClick={() => void data.fetchNextPage()}>Load more events</Button>}
  </>;
  return memberId ? <section>{content}</section> : <main className="content">{content}</main>;
}

export function GlobalSearch({ members, products }: { members: boolean; products: boolean }) {
  const [text, setText] = useState('');
  const [term, setTerm] = useState('');
  const data = useQuery({
    queryKey: ['global-search', members, products, term],
    enabled: Boolean(term) && (members || products),
    queryFn: async () => {
      const results: { name: string; detail: string; path: string }[] = [];
      const [people, stock] = await Promise.all([
        members ? api.get<{ data: { id: string; firstName: string; lastName: string; reference: string }[] }>('/members', { params: { search: term } }) : undefined,
        products ? api.get<{ data: { id: string; name: string; sku: string }[] }>('/products', { params: { search: term } }) : undefined,
      ]);
      for (const row of people?.data.data.slice(0, 4) ?? []) results.push({ name: `${row.firstName} ${row.lastName}`, detail: row.reference, path: `/members/${row.id}` });
      for (const row of stock?.data.data.slice(0, 4) ?? []) results.push({ name: row.name, detail: row.sku, path: `/inventory/stock?product=${row.id}` });
      return results;
    },
  });
  return <Popover>
    <PopoverTrigger asChild>
      <Button variant="outline" className="search-trigger" aria-label="Global search"><Search size={18} aria-hidden="true" /><span>Search records</span></Button>
    </PopoverTrigger>
    <PopoverContent aria-label="Global search"><form className="toolbar-search-form" onSubmit={(event) => { event.preventDefault(); setTerm(text.trim()); }}>
      <label>Search records<Input value={text} onChange={(event) => setText(event.target.value)} type="search" maxLength={120} required /></label>
      <Button type="submit">Search</Button>
    </form>
    {term && data.isPending && <p role="status">Searching…</p>}
    {data.isError && <p role="alert">{inventoryError(data.error)}</p>}
    {data.data?.length === 0 && <p>No matching records. Try a shorter name or check the ID.</p>}
    {!!data.data?.length && <ul className="toolbar-results">
      {data.data.map((row) => <li key={row.path}>
        <PopoverClose asChild><Link className="search-result" to={row.path}><strong>{row.name}</strong><span>{row.detail}</span></Link></PopoverClose>
      </li>)}
    </ul>}
    </PopoverContent>
  </Popover>;
}
