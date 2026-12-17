import { Guide, NoMatches } from './components/guide';
import { CalendarClock, Check, ChevronRight, CreditCard, Layers, Plus, Search, UserPlus } from 'lucide-react';
import './memberships.css';
import { RowEdit, RowDelete } from './components/ui/row-actions';
import { useWriteMutation } from './use-write-mutation';
import { RecordUnavailable } from './components/record-unavailable';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router';
import { api } from './config';
import { displayDate, useBusinessDefaults, usePages } from './api-ui';
import { TableContainer, Table, TableCaption, TableHeader, TableRow, TableHead, TableBody, TableCell } from './components/ui/table';
import { Textarea } from './components/ui/textarea';
import { NativeSelect } from './components/ui/native-select';
import { Input } from './components/ui/input';
import { Card } from './components/ui/card';
import { Button } from './components/ui/button';
import { Badge } from './components/ui/badge';

const appCurrency = import.meta.env.VITE_DEFAULT_CURRENCY || 'LKR';
const methods: Record<string, string> = { cash: 'Cash', bankTransfer: 'Bank transfer', card: 'Card', online: 'Online payment', other: 'Other' };
const money = (amount: number, currency = appCurrency) => {
  const formatter = new Intl.NumberFormat(undefined, { style: 'currency', currency });
  return formatter.format(amount / 10 ** (formatter.resolvedOptions().maximumFractionDigits ?? 2));
};

function currencyScale(currency: string) {
  const digits = new Intl.NumberFormat(undefined, { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2;
  return 10 ** digits;
}

function AmountField({ label, name, currency, value, max = 100000000, positive = false }: {
  label: string; name: string; currency: string; value: number; max?: number; positive?: boolean;
}) {
  const scale = currencyScale(currency);
  return <label>{label} ({currency})<Input name={name} type="number" inputMode="decimal"
    step={1 / scale} min={positive ? 1 / scale : 0} max={max / scale} defaultValue={value / scale} required /></label>;
}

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
  return more ? <Button variant="outline" type="button" className="pagination" disabled={pending} onClick={onClick}>{pending ? 'Loading…' : 'Load more'}</Button> : null;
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

function PlanFields({ plan, close, saved = close }: { plan?: Plan; close: () => void; saved?: () => void }) {
  const cache = useQueryClient();
  const defaults = useBusinessDefaults();
  const categories = useQuery({
    queryKey: ['payment-categories'],
    queryFn: async () => (await api.get<{ data: { id: string; name: string; isActive: boolean }[] }>('/payment-categories')).data.data,
  });
  const save = useWriteMutation({
    successMessage: plan ? 'Membership plan updated.' : 'Membership plan created.',
    mutationFn: (input: Record<string, unknown>) => plan ? api.patch(`/membership-plans/${plan.id}`, input) : api.post('/membership-plans', input),
    onSuccess: () => {
      void cache.invalidateQueries({ queryKey: ['membership-plans'] });
      saved();
    },
  });
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (save.isPending) return;
    const values = new FormData(event.currentTarget);
    const text = (name: string) => String(values.get(name) ?? '').trim();
    const minor = (key: string) => Math.round(Number(text(key)) * currencyScale(defaults.currency));
    save.mutate({
      name: text('name'), paymentCategoryId: text('paymentCategoryId'),
      feeMinor: minor('feeMinor'), registrationFeeMinor: minor('registrationFeeMinor'),
      discountMinor: minor('discountMinor'), graceDays: Number(text('graceDays')),
      description: text('description'), facilities: text('facilities').split('\n').map((line) => line.trim()).filter(Boolean),
    });
  }
  return <Card as="section" className="staff-form">
    <h2>{plan ? 'Edit plan' : 'Create plan'}</h2>
    {categories.isError ? <p role="alert">{errorText(categories.error)}</p> : categories.isPending ? <p role="status">Loading categories…</p> :
      !categories.data.some((category) => category.isActive || category.id === plan?.paymentCategoryId) ?
        <><p>Create a payment category to set the plan duration first.</p>
          <div className="actions"><Button asChild><Link to="/payment-categories">Payment categories</Link></Button>
          <Button variant="outline" onClick={close}>Back</Button></div></> :
      <form onSubmit={submit}>
        <label>Plan name *<Input name="name" maxLength={100} defaultValue={plan?.name} required /></label>
        <label>Payment category *<NativeSelect name="paymentCategoryId" defaultValue={plan?.paymentCategoryId ?? ''} required>
          <option value="">Select category</option>
          {categories.data.filter(({ id, isActive }) => isActive || id === plan?.paymentCategoryId)
            .map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
        </NativeSelect></label>
        <AmountField label="Membership fee" name="feeMinor" currency={defaults.currency} value={plan?.feeMinor ?? 0} />
        <AmountField label="Registration fee" name="registrationFeeMinor" currency={defaults.currency} value={plan?.registrationFeeMinor ?? defaults.registrationFeeMinor} />
        <AmountField label="Discount" name="discountMinor" currency={defaults.currency} value={plan?.discountMinor ?? 0} />
        <label>Grace period (days)<Input type="number" name="graceDays" defaultValue={plan?.graceDays ?? 0} min={0} max={365} /></label>
        <label>Description<Textarea name="description" maxLength={1000} defaultValue={plan?.description} /></label>
        <label>Facilities (one per line)<Textarea name="facilities" maxLength={3000} defaultValue={plan?.facilities?.join('\n')} /></label>
        {save.isError && <p role="alert">{errorText(save.error)}</p>}
        <div className="actions">
          <Button type="submit" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save plan'}</Button>
          <Button variant="outline" type="button" disabled={save.isPending} onClick={close}>Cancel</Button>
        </div>
      </form>}
  </Card>;
}

export function MembershipPlans({ admin }: { admin: boolean }) {
  const { currency } = useBusinessDefaults();
  const cache = useQueryClient();
  const plans = usePlans();
  const [editing, setEditing] = useState<Plan | 'new'>();
  const archive = useWriteMutation({
    successMessage: (row) => row.isActive ? 'Membership plan archived.' : 'Membership plan restored.',
    mutationFn: (plan: Plan) => plan.isActive ? api.delete(`/membership-plans/${plan.id}`)
      : api.patch(`/membership-plans/${plan.id}`, { isActive: true }),
    onSuccess: () => { void cache.invalidateQueries({ queryKey: ['membership-plans'] }); },
  });
  const rows = plans.data?.pages.flatMap((page) => page.data) ?? [];
  return <main className="content">
    <div className="page-heading"><h1>Membership Plans</h1>{admin && <Button onClick={() => setEditing('new')}>Add plan</Button>}</div>
    <p>Set the price and duration for each plan. <Link to="/memberships">Go to Memberships</Link> to assign a plan to a member.</p>
    {editing && <PlanFields key={editing === 'new' ? 'new' : editing.id} plan={editing === 'new' ? undefined : editing} close={() => setEditing(undefined)} />}
    {(plans.isError || archive.isError) && <p role="alert">{errorText(plans.error ?? archive.error)}</p>}
    {plans.isPending && <p role="status">Loading plans…</p>}
    {plans.isSuccess && !rows.length && !editing && <Guide title="Create a package for your members" link={['/payment-categories', 'Payment categories']}>Set up a payment category such as Monthly, then choose Add plan to enter the fee and included facilities.</Guide>}
    {rows.length > 0 && <TableContainer><Table>
      <TableCaption className="sr-only">Membership plans</TableCaption>
      <TableHeader><TableRow><TableHead>Plan</TableHead><TableHead>Duration</TableHead><TableHead>Membership fee</TableHead><TableHead>Status</TableHead>{admin && <TableHead>Actions</TableHead>}</TableRow></TableHeader>
      <TableBody>{rows.map((plan) => <TableRow key={plan.id}>
        <TableCell>{plan.name}</TableCell><TableCell>{plan.durationValue} {plan.durationUnit}</TableCell><TableCell>{money(plan.feeMinor, currency)}</TableCell>
        <TableCell><Badge data-status={plan.isActive ? 'active' : 'archived'}>{plan.isActive ? 'Active' : 'Archived'}</Badge></TableCell>
        {admin && <TableCell><div className="actions">
          <RowEdit name={plan.name} onClick={() => setEditing(plan)} />
          {plan.isActive
            ? <RowDelete name={plan.name}
                description="The plan will move to Archived. You can restore it later."
                disabled={archive.isPending} onConfirm={() => archive.mutate(plan)} />
            : <Button variant="outline" disabled={archive.isPending} onClick={() => archive.mutate(plan)}>Restore</Button>}
        </div></TableCell>}
      </TableRow>)}</TableBody>
    </Table></TableContainer>}
    <More more={plans.hasNextPage} pending={plans.isFetchingNextPage} onClick={() => void plans.fetchNextPage()} />
  </main>;
}

type MemberChoice = { id: string; firstName: string; lastName: string; reference: string };

function MemberPicker({ choose, close }: { choose: (member: MemberChoice) => void; close: () => void }) {
  const [term, setTerm] = useState('');
  const [search, setSearch] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setSearch(term.trim()), 250);
    return () => clearTimeout(timer);
  }, [term]);
  const members = usePages<MemberChoice>('/members', { search, status: 'active' });
  const rows = members.data?.pages.flatMap((page) => page.data) ?? [];
  return <Card as="section" className="enrol-picker">
    <div className="page-heading"><h2>Choose a member</h2><Button variant="outline" onClick={close}>Cancel</Button></div>
    <label><Search size={17} aria-hidden="true" /><Input type="search" aria-label="Find an active member" placeholder="Name or member ID"
      maxLength={160} value={term} onChange={(event) => setTerm(event.target.value)} /></label>
    {search !== term.trim() || members.isPending ? <p role="status">Finding members...</p> :
      members.isError ? <p role="alert">{errorText(members.error)}</p> :
      !rows.length ? <p>{search ? 'No active members match your search.' : 'Add or activate a member first.'}</p> :
      <div className="enrol-choices">{rows.map((member) =>
        <Button variant="ghost" key={member.id} onClick={() => choose(member)}>
          <strong>{member.firstName} {member.lastName}</strong><span>{member.reference}</span><ChevronRight size={16} />
        </Button>)}
        <More more={members.hasNextPage} pending={members.isFetchingNextPage} onClick={() => void members.fetchNextPage()} />
      </div>}
    <Link to="/members/new">Add a new member</Link>
  </Card>;
}

type MembershipAction = { type: 'assign'; member?: MemberChoice } | { type: 'renew' | 'cancel' | 'pay' | 'change-plan'; record: Membership };

function MembershipForm({ memberId, action, close, saved }: { memberId: string; action: MembershipAction; close: () => void; saved: () => void }) {
  const { currency, today } = useBusinessDefaults();
  const cache = useQueryClient();
  const plans = usePlans(true);
  const idempotency = useRef<{ value: string; signature: string } | undefined>(undefined);
  const save = useWriteMutation({
    successMessage: { assign: 'Membership assigned.', renew: 'Membership renewed.', cancel: 'Membership cancelled.', pay: 'Payment recorded.', 'change-plan': 'Membership plan changed.' }[action.type],
    mutationFn: async (input: Record<string, unknown>) => {
      if (action.type === 'assign') {
        if (!memberId) throw new Error('Select a member');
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
      void cache.invalidateQueries({ queryKey: ['dashboard'] });
      saved();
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
      amountMinor: Math.round(Number(read('amountMinor')) * currencyScale(action.record.currency)), method: read('method'), paymentDate: read('paymentDate'),
      reference: read('reference'), notes: read('notes'),
    });
    const planId = read('planId');
    save.mutate({ startDate: read('startDate'), ...(planId ? { planId } : {}),
      ...(action.type === 'change-plan' ? { reason: read('reason') } : {}),
    });
  }
  return <Card as="section" className="staff-form">
    <h2>{formName}</h2>
    {action.type === 'assign' ? action.member && <p>{action.member.firstName} {action.member.lastName} &middot; {action.member.reference}</p>
      : <p>{action.record.memberName} &middot; {action.record.memberReference} &middot; {action.record.planName}</p>}
    <form onSubmit={submit}>
      {selectsPlan && <>
        <label>Plan <NativeSelect name="planId" defaultValue="" required={action.type !== 'renew'} disabled={plans.isPending}>
          <option value="">{action.type === 'renew' ? 'Current plan' : 'Select plan'}</option>
          {options.map((plan) => <option key={plan.id} value={plan.id}>{plan.name} &middot; {plan.durationValue} {plan.durationUnit} &middot; {money(plan.feeMinor, currency)}</option>)}
        </NativeSelect></label>
        <More more={plans.hasNextPage} pending={plans.isFetchingNextPage} onClick={() => void plans.fetchNextPage()} />
        {plans.isError && <p role="alert">{errorText(plans.error)}</p>}
        {plans.isSuccess && !options.length && <p>No active plans. <Link to="/membership-plans">Create or restore a plan</Link></p>}
        <label>Start date *<Input name="startDate" type="date" defaultValue={action.type === 'renew' && action.record.endDate > today ? action.record.endDate : today} readOnly={action.type === 'change-plan'} required /></label>
      </>}
      {action.type === 'cancel' && <label>Cancellation reason *<Textarea name="reason" minLength={3} maxLength={300} required /></label>}
      {action.type === 'change-plan' && <label>Reason for changing plan *<Textarea name="reason" minLength={3} maxLength={300} required /></label>}
      {action.type === 'pay' && <>
        <p>Outstanding {money(action.record.outstandingMinor, action.record.currency)}</p>
        <AmountField label="Amount received" name="amountMinor" currency={action.record.currency} positive
          max={action.record.outstandingMinor} value={action.record.outstandingMinor} />
        <label>Payment method<NativeSelect name="method">{Object.entries(methods).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</NativeSelect></label>
        <label>Payment date *<Input name="paymentDate" type="date" defaultValue={today} max={today} required /></label>
        <label>Transaction reference<Input name="reference" maxLength={120} /></label>
        <label>Notes<Textarea name="notes" maxLength={500} /></label>
      </>}
      {save.isError && <p role="alert">{errorText(save.error)}</p>}
      <div className="actions">
        <Button type="submit" disabled={save.isPending}>{save.isPending ? 'Saving…' : formName}</Button>
        <Button variant="outline" type="button" disabled={save.isPending} onClick={close}>Back</Button>
      </div>
    </form>
  </Card>;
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
  const plans = usePlans(true, !memberId);
  const [creating, setCreating] = useState(false);
  const hasPlan = Boolean(plans.data?.pages[0].data.length);
  const firstVisit = !memberId && records.isSuccess && !rows.length && status === 'all';
  const editor = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (action || creating) editor.current?.focus();
  }, [action, creating]);
  const assign = () => setAction({ type: 'assign' });
  const close = () => setAction(undefined);
  const controls = <>
    {memberId ? <div className="page-heading"><h2>Membership history</h2>
      {canAssign && !action && <Button onClick={assign}>Assign membership</Button>}
    </div> : <header className="membership-heading">
      <div><h1>Memberships</h1>
        <p>See who has gym access, when each plan expires and how much each member owes.</p>
      </div>
      {!action && !creating && <div className="actions">
        <Button asChild variant="outline"><Link to="/membership-plans"><Layers size={17} />Manage plans</Link></Button>
        {!firstVisit && plans.isSuccess && canAssign && (hasPlan
          ? <Button onClick={assign}><UserPlus size={17} />Assign membership</Button>
          : <Button onClick={() => setCreating(true)}><Plus size={17} />Create plan</Button>)}
      </div>}
    </header>}
    {!memberId && plans.isError && <p role="alert">{errorText(plans.error)} <Button variant="outline" onClick={() => void plans.refetch()}>Retry plans</Button></p>}
    {(creating || action) && <div className="membership-editor" ref={editor} tabIndex={-1}>
      {creating && <PlanFields close={() => setCreating(false)} saved={() => { setCreating(false); assign(); }} />}
      {action && (action.type === 'assign' && !memberId && !action.member
        ? <MemberPicker choose={(member) => setAction({ type: 'assign', member })} close={close} />
        : <MembershipForm memberId={action.type === 'assign' ? memberId ?? action.member?.id ?? '' : action.record.memberId}
          action={action} close={action.type === 'assign' && action.member ? assign : close}
          saved={() => { if (action.type === 'assign') setStatus('all'); close(); }} />)}
    </div>}
    {!creating && !action && <>
      {firstVisit && plans.isSuccess && <Card as="section" className="membership-start">
        <div className="membership-intro">
          <h2>{hasPlan ? 'Assign your first membership' : 'Start with a membership plan'}</h2>
          <p>A plan sets the price and duration, such as one month of gym access. Assign it to a member to start their membership.</p>
          {canAssign && (hasPlan ? <Button onClick={assign}><UserPlus size={18} />Assign membership</Button> :
            <Button onClick={() => setCreating(true)}><Plus size={18} />Create plan</Button>)}
        </div>
        <ol>
          <li>{hasPlan ? <Check /> : <Layers />}<div><strong>{hasPlan ? 'Active plan available' : 'Create a plan'}</strong><span>Choose a payment category and set the fee.</span></div></li>
          <li><UserPlus /><div><strong>Assign a membership</strong><span>Choose an active member, a plan and a start date.</span></div></li>
          <li><CreditCard /><div><strong>Record payments</strong><span>Enter what the member paid and track the balance here.</span></div></li>
        </ol>
      </Card>}
      {!memberId && !firstVisit && <div className="membership-views" role="group" aria-label="Filter memberships by status">
        {Object.entries({ all: 'All', active: 'Active', expiring: 'Expiring soon', expired: 'Expired', scheduled: 'Scheduled', cancelled: 'Cancelled' }).map(([key, label]) =>
          <Button variant="ghost" key={key} aria-pressed={status === key} onClick={() => setStatus(key)}>{label}</Button>)}
      </div>}
      {(records.isPending || (firstVisit && plans.isPending)) && <p role="status">Loading memberships...</p>}
      {records.isError && <p role="alert">{errorText(records.error)} <Button variant="outline" onClick={() => void records.refetch()}>Retry</Button></p>}
      {records.isSuccess && !rows.length && !firstVisit && (memberId ? <p>No plan has been assigned to this member yet.</p> :
        <div className="membership-empty"><CalendarClock size={26} /><strong>No {status} memberships</strong>
          <Button variant="outline" onClick={() => setStatus('all')}>Show all memberships</Button></div>)}
    {rows.length > 0 && <TableContainer className="membership-records"><Table>
      <TableCaption className="sr-only">Membership periods</TableCaption>
      <TableHeader><TableRow>{!memberId && <TableHead>Member</TableHead>}<TableHead>Plan</TableHead><TableHead>Start</TableHead><TableHead>Expires</TableHead><TableHead>Status</TableHead><TableHead>Balance due</TableHead><TableHead>Actions</TableHead></TableRow></TableHeader>
      <TableBody>{rows.map((row) => <TableRow key={row.id}>
        {!memberId && <TableCell><Link to={`/members/${row.memberId}`}>{row.memberName}</Link><small>{row.memberReference}</small></TableCell>}
        <TableCell data-label="Plan">{row.planName}</TableCell><TableCell data-label="Start">{displayDate(row.startDate, dateFormat)}</TableCell><TableCell data-label="Expires">{displayDate(row.endDate, dateFormat)}</TableCell>
        <TableCell data-label="Status"><Badge className="role" data-status={row.status}>{row.status}</Badge></TableCell>
        <TableCell data-label="Balance due">{row.outstandingMinor ? money(row.outstandingMinor, row.currency) : row.totalMinor ? 'Paid' : 'No charge'}</TableCell>
        <TableCell>{row.status !== 'cancelled' && <div className="actions">
          {row.outstandingMinor > 0 && <Button variant="outline" onClick={() => setAction({ type: 'pay', record: row })}>Record payment</Button>}
          <Button variant="outline" onClick={() => setAction({ type: 'renew', record: row })}>Renew</Button>
          {['active', 'expiring'].includes(row.status) && <Button variant="outline" onClick={() => setAction({ type: 'change-plan', record: row })}>Change plan</Button>}
          <Button variant="outline" onClick={() => setAction({ type: 'cancel', record: row })}>Cancel membership</Button>
        </div>}</TableCell>
      </TableRow>)}</TableBody>
    </Table></TableContainer>}
    <More more={records.hasNextPage} pending={records.isFetchingNextPage} onClick={() => void records.fetchNextPage()} />
    </>}
  </>;
  return memberId ? <section>{controls}</section> : <main className="content memberships-page">{controls}</main>;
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
    {memberId ? <h2>Payment history</h2> : <><h1>Payments</h1><p>Find a receipt to print it, issue a refund or void a payment. Record new payments in <Link to="/memberships">Memberships</Link>.</p></>}
    {!memberId && <form key={JSON.stringify(filter)} className="finance-filters" onSubmit={(event) => {
      event.preventDefault();
      const entries = [...new FormData(event.currentTarget)].map(([key, value]) => [key, String(value).trim()] as const);
      setFilter(Object.fromEntries(entries.filter(([, value]) => value)));
    }}>
      <label>Receipt number<Input name="receipt" defaultValue={filter.receipt} placeholder="GYM-REC-000001" /></label>
      <label>Method<NativeSelect name="method" defaultValue={filter.method}><option value="">All</option>
        {Object.entries(methods).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </NativeSelect></label>
      <label>From<Input name="from" defaultValue={filter.from} type="date" /></label>
      <label>To<Input name="to" defaultValue={filter.to} type="date" /></label>
      <Button variant="outline" type="submit">Apply filters</Button>
    </form>}
    {payments.isPending && <p role="status">Loading payments…</p>}
    {payments.isError && <p role="alert">{errorText(payments.error)}</p>}
    {payments.isSuccess && !rows.length && (Object.keys(filter).length ? <NoMatches subject="payments" reset={() => setFilter({})} /> :
      <Guide title="No payments recorded" link={memberId ? undefined : ['/memberships', 'Open memberships']}>
        {memberId ? 'Open the Membership tab and choose Record payment on a balance due. The receipt will appear here.' : 'Choose a membership with a balance due and select Record payment. Each payment creates a receipt here.'}
      </Guide>)}
    {rows.length > 0 && <TableContainer><Table>
      <TableCaption className="sr-only">Recorded payments</TableCaption>
      <TableHeader><TableRow><TableHead>Receipt</TableHead>{!memberId && <TableHead>Member</TableHead>}<TableHead>Date</TableHead><TableHead>Method</TableHead><TableHead>Received</TableHead><TableHead>Reversed</TableHead></TableRow></TableHeader>
      <TableBody>{rows.map((row) => <TableRow key={row.id}>
        <TableCell><Link to={`/payments/${row.id}`}>{row.receiptNumber}</Link></TableCell>{!memberId && <TableCell>{row.memberName}</TableCell>}
        <TableCell>{displayDate(row.paymentDate, dateFormat)}</TableCell><TableCell>{methods[row.method]}</TableCell><TableCell>{money(row.amountMinor, row.currency)}</TableCell><TableCell>{money(row.adjustedMinor, row.currency)}</TableCell>
      </TableRow>)}</TableBody>
    </Table></TableContainer>}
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
  const adjust = useWriteMutation({
    successMessage: action === 'refund' ? 'Payment refunded.' : 'Payment voided.',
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
  if (data.isError) return <RecordUnavailable title="Payment receipt" error={data.error} returnTo="/payments"
    returnLabel="Back to payments" retry={() => void data.refetch()} />;
  const receipt = data.data;
  return <main className="content">
    <h1>{receipt.receiptNumber}</h1>
    <Card as="section" className="staff-form">
      <h2>{receipt.memberName}</h2>
      <p>{receipt.planName} · {receipt.paymentDate}</p>
      <p>{methods[receipt.method]} · {money(receipt.amountMinor, receipt.currency)} received</p>
      <p>{money(receipt.adjustedMinor, receipt.currency)} reversed</p>
      <label>Receipt layout<NativeSelect value={layout} onChange={(event) => setLayout(event.target.value)}>
        <option value="a4">A4</option><option value="thermal">80 mm thermal</option>
      </NativeSelect></label>
      <div className="actions pagination">
        <Button variant="outline" disabled={documentRequest.isPending} onClick={() => documentRequest.mutate('download')}>Download PDF</Button>
        <Button variant="outline" disabled={documentRequest.isPending} onClick={() => documentRequest.mutate('open')}>Open for printing</Button>
      </div>
      {documentRequest.isError && <p role="alert">{isAxiosError(documentRequest.error) ? errorText(documentRequest.error) : documentRequest.error.message}</p>}
    </Card>
    {admin && receipt.adjustedMinor < receipt.amountMinor && <Card as="section" className="staff-form">
      <h2>Payment adjustments</h2>
      {!action && <div className="actions"><Button variant="outline" onClick={() => setAction('refund')}>Refund</Button><Button variant="outline" onClick={() => setAction('void')}>Void</Button></div>}
      {action && <form key={action} onSubmit={(event) => {
        event.preventDefault();
        if (adjust.isPending) return;
        const values = new FormData(event.currentTarget);
        const amount = String(values.get('amount') ?? '');
        adjust.mutate({ reason: String(values.get('reason')).trim(), ...(amount ? { amountMinor: Math.round(Number(amount) * currencyScale(receipt.currency)) } : {}) });
      }}>
        {action === 'refund' && <AmountField label="Refund amount" name="amount" currency={receipt.currency} positive max={receipt.amountMinor - receipt.adjustedMinor} value={receipt.amountMinor - receipt.adjustedMinor} />}
        <label>Reason *<Textarea name="reason" minLength={3} maxLength={300} required /></label>
        {adjust.isError && <p role="alert">{errorText(adjust.error)}</p>}
        <div className="actions">
          <Button type="submit" disabled={adjust.isPending}>{action === 'refund' ? 'Confirm refund' : 'Confirm void'}</Button>
          <Button variant="outline" type="button" disabled={adjust.isPending} onClick={() => { adjust.reset(); setAction(undefined); }}>Cancel</Button>
        </div>
      </form>}
    </Card>}
  </main>;
}
