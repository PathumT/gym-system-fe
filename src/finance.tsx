import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { useRef, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router';
import { api } from './config';
import { displayDate, useBusinessDefaults } from './api-ui';

const appCurrency = import.meta.env.VITE_DEFAULT_CURRENCY || 'LKR';
const methods: Record<string, string> = { cash: 'Cash', bankTransfer: 'Bank transfer', card: 'Card', online: 'Online payment', other: 'Other' };
const money = (amount: number, currency = appCurrency) => {
  const formatter = new Intl.NumberFormat(undefined, { style: 'currency', currency });
  return formatter.format(amount / 10 ** (formatter.resolvedOptions().maximumFractionDigits ?? 2));
};

type Page<T> = { data: T[]; pagination: { nextCursor: string | null } };
type Plan = {
  id: string; name: string; paymentCategoryId: string; durationValue: number; durationUnit: string;
  feeMinor: number; registrationFeeMinor: number; discountMinor: number; graceDays: number;
  description?: string; facilities?: string[]; isActive: boolean;
};
type Membership = {
  id: string; memberId: string; memberName: string; memberReference: string; planId: string; planName: string;
  startDate: string; endDate: string; status: string; outstandingMinor: number; paidMinor: number; totalMinor: number; currency: string;
};
type Payment = {
  id: string; receiptNumber: string; membershipId: string; memberId: string; memberName: string;
  planName: string; paymentDate: string; amountMinor: number; adjustedMinor: number; currency: string; method: string; status: string;
};

function errorText(error: unknown) {
  if (isAxiosError(error)) {
    const data = error.response?.data;
    if (Array.isArray(data?.errors) && data.errors.length) return data.errors.join('. ');
    if (typeof data?.message === 'string') return data.message;
  }
  return 'FitCore could not complete the request.';
}

function More({ more, pending, onClick }: { more?: boolean; pending: boolean; onClick: () => void }) {
  return more ? <button type="button" className="pagination" disabled={pending} onClick={onClick}>{pending ? 'Loading…' : 'Load more'}</button> : null;
}

export function usePlans(active?: boolean, enabled = true) {
  return useInfiniteQuery({
    queryKey: ['membership-plans', active],
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam }) => (await api.get<Page<Plan>>('/membership-plans', { params: { active, cursor: pageParam } })).data,
    getNextPageParam: (page) => page.pagination.nextCursor ?? undefined,
    enabled,
  });
}

function PlanFields({ plan, close }: { plan?: Plan; close: () => void }) {
  const cache = useQueryClient();
  const defaults = useBusinessDefaults();
  const categories = useQuery({
    queryKey: ['payment-categories'],
    queryFn: async () => (await api.get<{ data: { id: string; name: string; isActive: boolean }[] }>('/payment-categories')).data.data,
  });
  const save = useMutation({
    mutationFn: (input: Record<string, unknown>) => plan ? api.patch(`/membership-plans/${plan.id}`, input) : api.post('/membership-plans', input),
    onSuccess: () => {
      void cache.invalidateQueries({ queryKey: ['membership-plans'] });
      close();
    },
  });
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (save.isPending) return;
    const values = new FormData(event.currentTarget);
    const text = (name: string) => String(values.get(name) ?? '').trim();
    save.mutate({
      name: text('name'), paymentCategoryId: text('paymentCategoryId'),
      feeMinor: Number(text('feeMinor')), registrationFeeMinor: Number(text('registrationFeeMinor')),
      discountMinor: Number(text('discountMinor')), graceDays: Number(text('graceDays')),
      description: text('description'), facilities: text('facilities').split('\n').map((line) => line.trim()).filter(Boolean),
    });
  }
  return <section className="panel staff-form">
    <h2>{plan ? 'Edit plan' : 'Create plan'}</h2>
    {categories.isError ? <p role="alert">{errorText(categories.error)}</p> : categories.isPending ? <p role="status">Loading categories…</p> :
      <form onSubmit={submit}>
        <label>Plan name *<input name="name" maxLength={100} defaultValue={plan?.name} required /></label>
        <label>Payment category *<select name="paymentCategoryId" defaultValue={plan?.paymentCategoryId ?? ''} required>
          <option value="">Select category</option>
          {categories.data.filter(({ id, isActive }) => isActive || id === plan?.paymentCategoryId)
            .map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
        </select></label>
        <p>Enter fees and discounts in {defaults.currency} minor units. {money(100, defaults.currency)} equals 100 minor units.</p>
        <label>Membership fee *<input type="number" name="feeMinor" defaultValue={plan?.feeMinor ?? 0} min={0} max={100000000} required /></label>
        <label>Registration fee *<input type="number" name="registrationFeeMinor" defaultValue={plan?.registrationFeeMinor ?? defaults.registrationFeeMinor} min={0} max={100000000} required /></label>
        <label>Discount<input type="number" name="discountMinor" defaultValue={plan?.discountMinor ?? 0} min={0} max={100000000} /></label>
        <label>Grace period (days)<input type="number" name="graceDays" defaultValue={plan?.graceDays ?? 0} min={0} max={365} /></label>
        <label>Description<textarea name="description" maxLength={1000} defaultValue={plan?.description} /></label>
        <label>Facilities (one per line)<textarea name="facilities" maxLength={3000} defaultValue={plan?.facilities?.join('\n')} /></label>
        {save.isError && <p role="alert">{errorText(save.error)}</p>}
        <div className="actions">
          <button className="primary" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save plan'}</button>
          <button type="button" disabled={save.isPending} onClick={close}>Cancel</button>
        </div>
      </form>}
  </section>;
}

export function MembershipPlans({ admin }: { admin: boolean }) {
  const { currency } = useBusinessDefaults();
  const cache = useQueryClient();
  const plans = usePlans();
  const [editing, setEditing] = useState<Plan | 'new'>();
  const archive = useMutation({
    mutationFn: (plan: Plan) => plan.isActive ? api.delete(`/membership-plans/${plan.id}`)
      : api.patch(`/membership-plans/${plan.id}`, { isActive: true }),
    onSuccess: () => { void cache.invalidateQueries({ queryKey: ['membership-plans'] }); },
  });
  const rows = plans.data?.pages.flatMap((page) => page.data) ?? [];
  return <main className="content">
    <div className="page-heading"><h1>Membership Plans</h1>{admin && <button className="primary" onClick={() => setEditing('new')}>Add plan</button>}</div>
    {editing && <PlanFields key={editing === 'new' ? 'new' : editing.id} plan={editing === 'new' ? undefined : editing} close={() => setEditing(undefined)} />}
    {(plans.isError || archive.isError) && <p role="alert">{errorText(plans.error ?? archive.error)}</p>}
    {plans.isPending && <p role="status">Loading plans…</p>}
    {plans.isSuccess && !rows.length && <p>No membership plans are available.</p>}
    {rows.length > 0 && <div className="table-wrap"><table>
      <caption className="sr-only">Membership plans</caption>
      <thead><tr><th>Plan</th><th>Duration</th><th>Membership fee</th><th>Status</th>{admin && <th>Actions</th>}</tr></thead>
      <tbody>{rows.map((plan) => <tr key={plan.id}>
        <td>{plan.name}</td><td>{plan.durationValue} {plan.durationUnit}</td><td>{money(plan.feeMinor, currency)}</td><td>{plan.isActive ? 'Active' : 'Archived'}</td>
        {admin && <td><div className="actions">
          <button onClick={() => setEditing(plan)}>Edit</button>
          <button disabled={archive.isPending} onClick={() => {
            if (!plan.isActive || window.confirm(`Archive ${plan.name}?`)) archive.mutate(plan);
          }}>{plan.isActive ? 'Archive' : 'Restore'}</button>
        </div></td>}
      </tr>)}</tbody>
    </table></div>}
    <More more={plans.hasNextPage} pending={plans.isFetchingNextPage} onClick={() => void plans.fetchNextPage()} />
  </main>;
}

type MembershipAction = { type: 'assign' } | { type: 'renew' | 'cancel' | 'pay' | 'change-plan'; record: Membership };

function MembershipForm({ memberId, action, close }: { memberId: string; action: MembershipAction; close: () => void }) {
  const { currency, today } = useBusinessDefaults();
  const cache = useQueryClient();
  const plans = usePlans(true);
  const idempotency = useRef<{ value: string; signature: string } | undefined>(undefined);
  const save = useMutation({
    mutationFn: async (input: Record<string, unknown>) => {
      if (action.type === 'assign') {
        await api.post('/memberships', { ...input, memberId });
        return;
      }
      const base = `/memberships/${action.record.id}`;
      if (action.type === 'renew' || action.type === 'cancel' || action.type === 'change-plan') {
        await api.post(`${base}/${action.type}`, input);
        return;
      }
      const body = { ...input, membershipId: action.record.id };
      const signature = JSON.stringify(body);
      if (idempotency.current?.signature !== signature) idempotency.current = { signature, value: crypto.randomUUID() };
      await api.post('/payments', body, { headers: { 'Idempotency-Key': idempotency.current.value } });
    },
    onSuccess: () => {
      void cache.invalidateQueries({ queryKey: ['memberships'] });
      void cache.invalidateQueries({ queryKey: ['payments'] });
      close();
    },
  });
  const formName = { assign: 'Assign membership', renew: 'Renew membership', cancel: 'Cancel membership', pay: 'Record payment', 'change-plan': 'Change plan' }[action.type];
  const options = plans.data?.pages.flatMap((page) => page.data) ?? [];
  const selectsPlan = action.type === 'assign' || action.type === 'renew' || action.type === 'change-plan';
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (save.isPending) return;
    const values = new FormData(event.currentTarget);
    const read = (key: string) => String(values.get(key) ?? '').trim();
    if (action.type === 'cancel') return save.mutate({ reason: read('reason') });
    if (action.type === 'pay') return save.mutate({
      amountMinor: Number(read('amountMinor')), method: read('method'), paymentDate: read('paymentDate'),
      reference: read('reference'), notes: read('notes'),
    });
    const planId = read('planId');
    save.mutate({ startDate: read('startDate'), ...(planId ? { planId } : {}),
      ...(action.type === 'change-plan' ? { reason: read('reason') } : {}),
    });
  }
  return <section className="panel staff-form">
    <h2>{formName}</h2>
    <form onSubmit={submit}>
      {selectsPlan && <>
        <label>Plan <select name="planId" defaultValue="" required={action.type !== 'renew'} disabled={plans.isPending}>
          <option value="">{action.type === 'renew' ? 'Current plan' : 'Select plan'}</option>
          {options.map((plan) => <option key={plan.id} value={plan.id}>{plan.name} · {money(plan.feeMinor, currency)}</option>)}
        </select></label>
        <More more={plans.hasNextPage} pending={plans.isFetchingNextPage} onClick={() => void plans.fetchNextPage()} />
        {plans.isError && <p role="alert">{errorText(plans.error)}</p>}
        <label>Start date *<input name="startDate" type="date" defaultValue={today} readOnly={action.type === 'change-plan'} required /></label>
      </>}
      {action.type === 'cancel' && <label>Cancellation reason *<textarea name="reason" minLength={3} maxLength={300} required /></label>}
      {action.type === 'change-plan' && <label>Reason for changing plan *<textarea name="reason" minLength={3} maxLength={300} required /></label>}
      {action.type === 'pay' && <>
        <p>Outstanding {money(action.record.outstandingMinor, action.record.currency)}</p>
        <label>Amount received (minor units) *<input name="amountMinor" type="number" min={1} max={action.record.outstandingMinor} defaultValue={action.record.outstandingMinor} required /></label>
        <label>Payment method<select name="method">{Object.entries(methods).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        <label>Payment date *<input name="paymentDate" type="date" defaultValue={today} max={today} required /></label>
        <label>Transaction reference<input name="reference" maxLength={120} /></label>
        <label>Notes<textarea name="notes" maxLength={500} /></label>
      </>}
      {save.isError && <p role="alert">{errorText(save.error)}</p>}
      <div className="actions">
        <button className="primary" disabled={save.isPending}>{save.isPending ? 'Saving…' : formName}</button>
        <button type="button" disabled={save.isPending} onClick={close}>Back</button>
      </div>
    </form>
  </section>;
}

export function Memberships({ memberId, canAssign = true }: { memberId?: string; canAssign?: boolean }) {
  const { dateFormat } = useBusinessDefaults();
  const [status, setStatus] = useState('all');
  const [action, setAction] = useState<MembershipAction>();
  const records = useInfiniteQuery({
    queryKey: ['memberships', memberId, status],
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam }) => (await api.get<Page<Membership>>(
      memberId ? `/members/${memberId}/memberships` : '/memberships', { params: { status, cursor: pageParam } },
    )).data,
    getNextPageParam: (page) => page.pagination.nextCursor ?? undefined,
  });
  const rows = records.data?.pages.flatMap((page) => page.data) ?? [];
  const controls = <>
    <div className="page-heading"><h2>{memberId ? 'Membership history' : 'Memberships'}</h2>
      {memberId && canAssign && <button className="primary" onClick={() => setAction({ type: 'assign' })}>Assign membership</button>}
    </div>
    {!memberId && <label className="staff-form">Status<select value={status} onChange={(event) => setStatus(event.target.value)}>
      {['all', 'active', 'expiring', 'expired', 'scheduled', 'cancelled'].map((value) => <option key={value} value={value}>{value[0].toUpperCase() + value.slice(1)}</option>)}
    </select></label>}
    {action && <MembershipForm key={action.type === 'assign' ? 'assign' : `${action.type}-${action.record.id}`}
      memberId={action.type === 'assign' ? memberId ?? '' : action.record.memberId} action={action} close={() => setAction(undefined)} />}
    {records.isPending && <p role="status">Loading memberships…</p>}
    {records.isError && <p role="alert">{errorText(records.error)}</p>}
    {records.isSuccess && !rows.length && <p>No memberships match this view.</p>}
    {rows.length > 0 && <div className="table-wrap"><table>
      <caption className="sr-only">Membership periods</caption>
      <thead><tr>{!memberId && <th>Member</th>}<th>Plan</th><th>Start</th><th>Expires</th><th>Status</th><th>Outstanding</th><th>Actions</th></tr></thead>
      <tbody>{rows.map((row) => <tr key={row.id}>
        {!memberId && <td><Link to={`/members/${row.memberId}`}>{row.memberName}</Link></td>}
        <td>{row.planName}</td><td>{displayDate(row.startDate, dateFormat)}</td><td>{displayDate(row.endDate, dateFormat)}</td><td className="role">{row.status}</td>
        <td>{money(row.outstandingMinor, row.currency)}</td>
        <td>{row.status !== 'cancelled' && <div className="actions">
          {row.outstandingMinor > 0 && <button onClick={() => setAction({ type: 'pay', record: row })}>Record payment</button>}
          <button onClick={() => setAction({ type: 'renew', record: row })}>Renew</button>
          {['active', 'expiring'].includes(row.status) && <button onClick={() => setAction({ type: 'change-plan', record: row })}>Change plan</button>}
          <button onClick={() => setAction({ type: 'cancel', record: row })}>Cancel</button>
        </div>}</td>
      </tr>)}</tbody>
    </table></div>}
    <More more={records.hasNextPage} pending={records.isFetchingNextPage} onClick={() => void records.fetchNextPage()} />
  </>;
  return memberId ? <section>{controls}</section> : <main className="content">{controls}</main>;
}

export function Payments({ memberId }: { memberId?: string }) {
  const { dateFormat } = useBusinessDefaults();
  const [filter, setFilter] = useState<Record<string, string>>({});
  const payments = useInfiniteQuery({
    queryKey: ['payments', memberId, filter],
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam }) => (await api.get<Page<Payment>>(
      memberId ? `/members/${memberId}/payments` : '/payments', { params: { ...filter, cursor: pageParam } },
    )).data,
    getNextPageParam: (page) => page.pagination.nextCursor ?? undefined,
  });
  const rows = payments.data?.pages.flatMap((page) => page.data) ?? [];
  const content = <>
    <h2>{memberId ? 'Payment history' : 'Payments'}</h2>
    {!memberId && <form className="finance-filters" onSubmit={(event) => {
      event.preventDefault();
      const entries = [...new FormData(event.currentTarget)].map(([key, value]) => [key, String(value).trim()] as const);
      setFilter(Object.fromEntries(entries.filter(([, value]) => value)));
    }}>
      <label>Receipt number<input name="receipt" placeholder="GYM-REC-000001" /></label>
      <label>Method<select name="method"><option value="">All</option>
        {Object.entries(methods).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
      <label>From<input name="from" type="date" /></label>
      <label>To<input name="to" type="date" /></label>
      <button>Apply filters</button>
    </form>}
    {payments.isPending && <p role="status">Loading payments…</p>}
    {payments.isError && <p role="alert">{errorText(payments.error)}</p>}
    {payments.isSuccess && !rows.length && <p>No payments match this view.</p>}
    {rows.length > 0 && <div className="table-wrap"><table>
      <caption className="sr-only">Recorded payments</caption>
      <thead><tr><th>Receipt</th>{!memberId && <th>Member</th>}<th>Date</th><th>Method</th><th>Received</th><th>Reversed</th></tr></thead>
      <tbody>{rows.map((row) => <tr key={row.id}>
        <td><Link to={`/payments/${row.id}`}>{row.receiptNumber}</Link></td>{!memberId && <td>{row.memberName}</td>}
        <td>{displayDate(row.paymentDate, dateFormat)}</td><td>{methods[row.method]}</td><td>{money(row.amountMinor, row.currency)}</td><td>{money(row.adjustedMinor, row.currency)}</td>
      </tr>)}</tbody>
    </table></div>}
    <More more={payments.hasNextPage} pending={payments.isFetchingNextPage} onClick={() => void payments.fetchNextPage()} />
  </>;
  return memberId ? <section>{content}</section> : <main className="content">{content}</main>;
}

export function PaymentReceipt({ admin }: { admin: boolean }) {
  const { id } = useParams();
  const cache = useQueryClient();
  const [selectedLayout, setLayout] = useState('');
  const { receiptLayout } = useBusinessDefaults();
  const layout = selectedLayout || receiptLayout;
  const [action, setAction] = useState<'refund' | 'void'>();
  const idempotency = useRef<{ value: string; signature: string } | undefined>(undefined);
  const data = useQuery({
    queryKey: ['payment', id],
    queryFn: async () => (await api.get<{ data: Payment }>(`/payments/${id}`)).data.data,
  });
  const documentRequest = useMutation({
    mutationFn: async (mode: 'download' | 'open') => {
      const tab = mode === 'open' ? window.open('', '_blank') : null;
      if (mode === 'open' && !tab) throw new Error('Allow popups to open the receipt.');
      if (tab) tab.opener = null;
      try {
        const { data: receipt } = await api.get<Blob>(`/payments/${id}/receipt`, { params: { layout }, responseType: 'blob' });
        const url = URL.createObjectURL(receipt);
        if (tab) tab.location.href = url;
        else {
          const link = document.createElement('a');
          link.href = url;
          link.download = `${data.data?.receiptNumber ?? 'receipt'}.pdf`;
          link.click();
        }
        window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      } catch (error) {
        tab?.close();
        throw error;
      }
    },
  });
  const adjust = useMutation({
    mutationFn: (values: { reason: string; amountMinor?: number }) => {
      const signature = JSON.stringify([action, values]);
      if (idempotency.current?.signature !== signature) idempotency.current = { signature, value: crypto.randomUUID() };
      return api.post(`/payments/${id}/${action}`, values, { headers: { 'Idempotency-Key': idempotency.current.value } });
    },
    onSuccess: () => {
      setAction(undefined);
      void cache.invalidateQueries({ queryKey: ['payment', id] });
      void cache.invalidateQueries({ queryKey: ['payments'] });
      void cache.invalidateQueries({ queryKey: ['memberships'] });
    },
  });
  if (data.isPending) return <main className="content"><p role="status">Loading receipt…</p></main>;
  if (data.isError) return <main className="content"><p role="alert">{errorText(data.error)}</p><Link to="/payments">Return to payments</Link></main>;
  const receipt = data.data;
  return <main className="content">
    <h1>{receipt.receiptNumber}</h1>
    <section className="panel staff-form">
      <h2>{receipt.memberName}</h2>
      <p>{receipt.planName} · {receipt.paymentDate}</p>
      <p>{methods[receipt.method]} · {money(receipt.amountMinor, receipt.currency)} received</p>
      <p>{money(receipt.adjustedMinor, receipt.currency)} reversed</p>
      <label>Receipt layout<select value={layout} onChange={(event) => setLayout(event.target.value)}>
        <option value="a4">A4</option><option value="thermal">80 mm thermal</option>
      </select></label>
      <div className="actions pagination">
        <button disabled={documentRequest.isPending} onClick={() => documentRequest.mutate('download')}>Download PDF</button>
        <button disabled={documentRequest.isPending} onClick={() => documentRequest.mutate('open')}>Open for printing</button>
      </div>
      {documentRequest.isError && <p role="alert">{isAxiosError(documentRequest.error) ? errorText(documentRequest.error) : documentRequest.error.message}</p>}
    </section>
    {admin && receipt.adjustedMinor < receipt.amountMinor && <section className="panel staff-form">
      <h2>Payment adjustments</h2>
      {!action && <div className="actions"><button onClick={() => setAction('refund')}>Refund</button><button onClick={() => setAction('void')}>Void</button></div>}
      {action && <form key={action} onSubmit={(event) => {
        event.preventDefault();
        if (adjust.isPending) return;
        const values = new FormData(event.currentTarget);
        const amount = String(values.get('amount') ?? '');
        adjust.mutate({ reason: String(values.get('reason')).trim(), ...(amount ? { amountMinor: Number(amount) } : {}) });
      }}>
        {action === 'refund' && <label>Amount (minor units)<input name="amount" type="number" min={1} max={receipt.amountMinor - receipt.adjustedMinor} defaultValue={receipt.amountMinor - receipt.adjustedMinor} /></label>}
        <label>Reason *<textarea name="reason" minLength={3} maxLength={300} required /></label>
        {adjust.isError && <p role="alert">{errorText(adjust.error)}</p>}
        <div className="actions">
          <button className="primary" disabled={adjust.isPending}>{action === 'refund' ? 'Confirm refund' : 'Confirm void'}</button>
          <button type="button" disabled={adjust.isPending} onClick={() => { adjust.reset(); setAction(undefined); }}>Cancel</button>
        </div>
      </form>}
    </section>}
  </main>;
}
