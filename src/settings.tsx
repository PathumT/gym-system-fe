import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, Search, UserCircle } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { api } from './config';
import { requestError as inventoryError, useGymSettings, usePages, type Settings } from './api-ui';
import { ImageUploader, PrivateImage } from './media';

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
  const update = useMutation({
    mutationFn: (values: Settings) => api.patch('/settings', values),
    onSuccess: async () => {
      await cache.invalidateQueries({ queryKey: ['gym-settings'] });
      void cache.invalidateQueries({ queryKey: ['sales-config'] });
      void cache.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
  if (settings.isPending) return <main className="content"><p role="status">Loading settings…</p></main>;
  if (settings.isError) return <main className="content"><p role="alert">{inventoryError(settings.error)}</p></main>;
  const saved = settings.data;
  return <main className="content">
    <h1>Settings</h1>
    <section className="panel staff-form">
      <h2>Gym Logo</h2>
      <PrivateImage route="/settings/logo" alt="Gym logo" enabled={saved.hasLogo === true} />
      <ImageUploader route="/settings/logo" label="Logo (PNG or JPEG)" allowWebp={false}
        onUploaded={() => void cache.invalidateQueries({ queryKey: ['gym-settings'] })} />
    </section>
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
      {groups.map(({ title, fields }) => <section className="panel" key={title}>
        <h2>{title}</h2>
        <div className="member-form">{fields.map(([key, label, type]) => type === 'checkbox'
          ? <label className="check" key={key}><input type="checkbox" name={key} defaultChecked={saved[key] === true} /> {label}</label>
          : <label key={key}>{label}
            {type === 'textarea' ? <textarea name={key} defaultValue={Array.isArray(saved[key]) ? saved[key].join('\n') : String(saved[key] ?? '')}
              maxLength={key === 'fitnessGoals' ? 4000 : 1000} />
              : type === 'select' ? <select name={key} defaultValue={String(saved[key] ?? '')}>
                {selectOptions[key].map((value) => <option key={value}>{value}</option>)}</select>
              : <input name={key} type={type} min={type === 'number' ? 0 : undefined} defaultValue={String(saved[key] ?? '')}
                required={['gymName', 'currency', 'timeZone', 'invoicePrefix', 'receiptPrefix'].includes(key)} />}
          </label>)}</div>
      </section>)}
      {update.isError && <p role="alert">{inventoryError(update.error)}</p>}
      {update.isSuccess && <p role="status">Settings saved.</p>}
      <div className="actions"><button className="primary" disabled={update.isPending}>{update.isPending ? 'Saving…' : 'Save settings'}</button>
        <button type="reset" disabled={update.isPending}>Reset form</button>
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
  return <details className="top-details">
    <summary className="button" aria-label={`Notifications, ${count} unread`}><Bell size={18} aria-hidden="true" />{count > 0 && <span>{count > 99 ? '99+' : count}</span>}</summary>
    <div className="top-popover"><h2>Notifications</h2>
      {query.isPending && <p role="status">Loading notifications…</p>}
      {query.isError && <p role="alert">{inventoryError(query.error)}</p>}
      {query.isSuccess && count === 0 && <p>No unread notifications.</p>}
      {query.data?.data.slice(0, 5).map((notice) => <p key={notice.id}><strong>{notice.title}</strong><br />{notice.message}</p>)}
      <Link to="/notifications" onClick={(event) => { const details = event.currentTarget.closest('details'); if (details) details.open = false; }}>Open notifications</Link>
    </div>
  </details>;
}

export function Notifications({ admin }: { admin: boolean }) {
  const [state, setState] = useState('all');
  const [pages, setPages] = useState<string[]>([]);
  const [message, setMessage] = useState('');
  const data = useNotices(state, pages.at(-1));
  const cache = useQueryClient();
  const update = useMutation({
    mutationFn: (id?: string) => id ? api.patch(`/notifications/${id}/read`) : api.post('/notifications/read-all'),
    onSuccess: () => { void cache.invalidateQueries({ queryKey: ['notifications'] }); },
  });
  const generate = useMutation({
    mutationFn: async () => (await api.post<{ data: { created: number } }>('/notifications/generate')).data.data,
    onSuccess: ({ created }) => {
      setMessage(`${created} new notifications generated.`);
      void cache.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
  return <main className="content">
    <div className="page-heading"><h1>Notifications</h1><div className="actions">
      {admin && <button disabled={generate.isPending} onClick={() => generate.mutate()}>Check for alerts</button>}
      <button disabled={update.isPending || !data.data?.unreadCount} onClick={() => update.mutate(undefined)}>Mark all as read</button>
    </div></div>
    <label className="staff-form">Status<select value={state} onChange={(event) => { setState(event.target.value); setPages([]); }}>
      <option value="all">All</option><option value="unread">Unread</option><option value="read">Read</option>
    </select></label>
    {message && <p role="status">{message}</p>}
    {(data.isError || update.isError || generate.isError) && <p role="alert">{inventoryError(data.error || update.error || generate.error)}</p>}
    {data.isPending && <p role="status">Loading notifications…</p>}
    {data.isSuccess && !data.data.data.length && <p>No notifications match this view.</p>}
    <div className="program-list">{data.data?.data.map((notice) => <article className="panel" key={notice.id}>
      <h2>{notice.title}</h2><p>{notice.message}</p>
      <p>{new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(notice.createdAt))}</p>
      <div className="actions">
        <Link to={notice.link}>View record</Link>
        {!notice.isRead && <button disabled={update.isPending} onClick={() => update.mutate(notice.id)}>Mark read</button>}
      </div>
    </article>)}</div>
    {data.data && <div className="actions pagination">
      <button disabled={!pages.length} onClick={() => setPages(pages.slice(0, -1))}>Previous</button>
      <button disabled={!data.data.pagination.nextCursor} onClick={() => {
        const next = data.data.pagination.nextCursor;
        if (next) setPages([...pages, next]);
      }}>Next</button>
    </div>}
  </main>;
}

export function NoticePreferences() {
  const cache = useQueryClient();
  const data = useQuery({
    queryKey: ['notification-preferences'],
    queryFn: async () => (await api.get<{ data: Preferences }>('/notifications/preferences')).data.data,
  });
  const save = useMutation({
    mutationFn: (preferences: Preferences) => api.patch('/notifications/preferences', preferences),
    onSuccess: () => { void cache.invalidateQueries({ queryKey: ['notification-preferences'] }); },
  });
  const values = data.data;
  return <section className="panel staff-form">
    <h2>Notification preferences</h2>
    {(data.isError || save.isError) && <p role="alert">{inventoryError(data.error || save.error)}</p>}
    {data.isPending && <p role="status">Loading preferences…</p>}
    {save.isSuccess && <p role="status">Preferences saved.</p>}
    {values && <form onSubmit={(event) => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      save.mutate({ membership: form.has('membership'), inventory: form.has('inventory'), assignments: form.has('assignments') });
    }}>
      <label className="check"><input type="checkbox" name="membership" defaultChecked={values.membership} /> Membership and payment notices</label>
      <label className="check"><input type="checkbox" name="inventory" defaultChecked={values.inventory} /> Inventory notices</label>
      <label className="check"><input type="checkbox" name="assignments" defaultChecked={values.assignments} /> Workout and meal plan assignments</label>
      <button className="primary" disabled={save.isPending}>Save preferences</button>
    </form>}
  </section>;
}

type AuditEntry = { id: string; timestamp: string; action: string; entityType: string; entityId: string; userId: string };

export function AuditLog({ memberId }: { memberId?: string }) {
  const [entity, setEntity] = useState('');
  const route = memberId ? `/members/${memberId}/activity` : '/audit-logs';
  const data = usePages<AuditEntry>(route, !memberId && entity ? { entityType: entity } : undefined);
  const rows = data.data?.pages.flatMap((page) => page.data) ?? [];
  const content = <>
    <h2>{memberId ? 'Activity History' : 'Audit Logs'}</h2>
    {!memberId && <label className="staff-form">Entity type<select value={entity} onChange={(event) => setEntity(event.target.value)}>
      <option value="">All</option>{['member', 'user', 'membership', 'membershipPlan', 'payment', 'attendance',
        'fitnessProgress', 'product', 'sale', 'workoutAssignment', 'mealPlanAssignment', 'settings'].map((type) =>
        <option key={type} value={type}>{type}</option>)}
    </select></label>}
    {data.isPending && <p role="status">Loading audit history…</p>}
    {data.isError && <p role="alert">{inventoryError(data.error)}</p>}
    {data.isSuccess && !rows.length && <p>No matching audit events.</p>}
    {rows.length > 0 && <div className="table-wrap"><table>
      <caption className="sr-only">Audit events</caption>
      <thead><tr><th>Timestamp</th><th>Action</th><th>Entity</th><th>Staff ID</th></tr></thead>
      <tbody>{rows.map((row) => <tr key={row.id}><td>{row.timestamp}</td><td>{row.action}</td>
        <td>{row.entityType} · {row.entityId}</td><td>{row.userId}</td></tr>)}</tbody>
    </table></div>}
    {data.hasNextPage && <button className="pagination" disabled={data.isFetchingNextPage} onClick={() => void data.fetchNextPage()}>Load more events</button>}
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
  return <details className="top-details">
    <summary className="button" aria-label="Global search"><Search size={18} aria-hidden="true" /></summary>
    <div className="top-popover"><form onSubmit={(event) => { event.preventDefault(); setTerm(text.trim()); }}>
      <label>Search records<input value={text} onChange={(event) => setText(event.target.value)} type="search" maxLength={120} required /></label>
      <button>Search</button>
    </form>
    {term && data.isPending && <p role="status">Searching…</p>}
    {data.isError && <p role="alert">{inventoryError(data.error)}</p>}
    {data.data?.length === 0 && <p>No matching records.</p>}
    {data.data?.map((row) => <p key={row.path}><Link to={row.path} onClick={(event) => {
      const details = event.currentTarget.closest('details'); if (details) details.open = false;
    }}>{row.name}</Link> · {row.detail}</p>)}</div>
  </details>;
}

export function ProfileMenu({ name, email, logout }: { name: string; email: string; logout: () => void }) {
  return <details className="top-details profile-menu">
    <summary className="button" aria-label="Account menu"><UserCircle size={20} aria-hidden="true" /><span>{name || email}</span></summary>
    <div className="top-popover"><h2>{name}</h2><p>{email}</p><div className="actions">
      <Link to="/account" onClick={(event) => { const details = event.currentTarget.closest('details'); if (details) details.open = false; }}>Account</Link>
      <button onClick={logout}>Sign out</button>
    </div></div>
  </details>;
}
