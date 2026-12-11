import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { lazy, Suspense, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { api } from './config';
import { Memberships, Payments, usePlans } from './finance';
import { WorkoutAssignments } from './workouts';
import { MealAssignments } from './nutrition';
import { Attendance, MemberQR } from './attendance';
import { AuditLog } from './settings';
import { useBusinessDefaults, useGymSettings } from './api-ui';
import { useUnsavedChanges } from './use-unsaved-changes';

const FitnessProgress = lazy(() => import('./progress').then((module) => ({ default: module.FitnessProgress })));

type Member = {
  id: string; reference: string; firstName: string; lastName: string; dateOfBirth: string;
  phone: string; email?: string; address: string; emergencyContactName: string;
  emergencyRelationship: string; emergencyPhone: string; fitnessGoal?: string;
  heightCm?: number; weightKg?: number; isActive: boolean; isDeleted: boolean; age: number; bmi: number | null;
  ageCategoryName: string | null;
  paymentCategoryId?: string | null;
  hasPhoto: boolean;
  trainerId?: string | null;
  registrationDate?: string;
  gender?: string;
  identificationNumber?: string;
  fitnessExperience?: string;
  notes?: string;
};

type MemberPage = { data: Member[]; pagination: { nextCursor: string | null } };

function errorText(error: unknown) {
  if (isAxiosError(error)) {
    const response = error.response?.data;
    if (Array.isArray(response?.errors) && response.errors.length) return response.errors.join('. ');
    if (typeof response?.message === 'string') return response.message;
  }
  return 'FitCore could not complete the member request.';
}

export function Members({ trainer = false }: { trainer?: boolean }) {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('current');
  const [sort, setSort] = useState('asc');
  const [cursors, setCursors] = useState<string[]>([]);
  const cursor = cursors.at(-1);
  const members = useQuery({
    queryKey: ['members', search, status, sort, cursor],
    queryFn: async () => (await api.get<MemberPage>('/members', { params: { search, status, sort, cursor } })).data,
  });
  const download = useMutation({
    mutationFn: async () => {
      const { data } = await api.get<Blob>('/members/export', { params: { search, status, sort }, responseType: 'blob' });
      const url = URL.createObjectURL(data);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'fitcore-members.csv';
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
  });
  return <main className="content">
    <div className="page-heading"><h1>{trainer ? 'Assigned members' : 'Members'}</h1>
      {!trainer && <Link className="button primary" to="/members/new">Add member</Link>}
    </div>
    <div className="member-filters">
      <form onSubmit={(event) => {
        event.preventDefault();
        setSearch(String(new FormData(event.currentTarget).get('search')).trim());
        setCursors([]);
      }}>
        <label>Name or member ID<input name="search" type="search" maxLength={160} /></label>
        <button>Search</button>
      </form>
      <label>Status<select value={status} onChange={(event) => { setStatus(event.target.value); setCursors([]); }}>
        <option value="current">Current</option><option value="active">Active</option>
        <option value="inactive">Inactive</option>{!trainer && <option value="archived">Archived</option>}
      </select></label>
      <label>Sort<select value={sort} onChange={(event) => { setSort(event.target.value); setCursors([]); }}>
        <option value="asc">Ascending</option><option value="desc">Descending</option>
      </select></label>
      {!trainer && <button disabled={download.isPending} onClick={() => download.mutate()}>{download.isPending ? 'Exporting…' : 'Export CSV'}</button>}
    </div>
    {download.isError && <p role="alert">{errorText(download.error)}</p>}
    {members.isPending && <p role="status">Loading members…</p>}
    {members.isError && <p role="alert">{errorText(members.error)} <button onClick={() => void members.refetch()}>Retry</button></p>}
    {members.data?.data.length === 0 && <p>No members match these filters.</p>}
    {Boolean(members.data?.data.length) && <div className="table-wrap"><table>
      <caption className="sr-only">Member search results</caption>
      <thead><tr><th>Member ID</th><th>Name</th>{!trainer && <th>Phone</th>}<th>Age</th><th>Status</th></tr></thead>
      <tbody>{members.data?.data.map((member) => <tr key={member.id}>
        <td>{member.reference}</td>
        <td><Link to={`/members/${member.id}`}>{member.firstName} {member.lastName}</Link></td>
        {!trainer && <td>{member.phone}</td>}<td>{member.age}</td>
        <td>{member.isDeleted ? 'Archived' : member.isActive ? 'Active' : 'Inactive'}</td>
      </tr>)}</tbody>
    </table></div>}
    {members.data && <div className="actions pagination">
      <button disabled={!cursors.length} onClick={() => setCursors(cursors.slice(0, -1))}>Previous</button>
      <button disabled={!members.data.pagination.nextCursor} onClick={() => {
        const next = members.data.pagination.nextCursor;
        if (next) setCursors([...cursors, next]);
      }}>Next</button>
    </div>}
  </main>;
}

const fields = [
  { name: 'firstName', label: 'First name', required: true, maxLength: 80 },
  { name: 'lastName', label: 'Last name', required: true, maxLength: 80 },
  { name: 'dateOfBirth', label: 'Date of birth', required: true, type: 'date' },
  { name: 'registrationDate', label: 'Registration date', type: 'date' },
  { name: 'gender', label: 'Gender', maxLength: 60 },
  { name: 'phone', label: 'Phone', required: true, type: 'tel', maxLength: 24 },
  { name: 'email', label: 'Email', type: 'email', maxLength: 254 },
  { name: 'identificationNumber', label: 'Identification number', maxLength: 100 },
  { name: 'address', label: 'Residential address', required: true, maxLength: 300 },
  { name: 'emergencyContactName', label: 'Emergency contact name', required: true, maxLength: 120 },
  { name: 'emergencyRelationship', label: 'Emergency contact relationship', required: true, maxLength: 80 },
  { name: 'emergencyPhone', label: 'Emergency contact phone', required: true, type: 'tel', maxLength: 24 },
  { name: 'fitnessGoal', label: 'Fitness goal', maxLength: 100 },
  { name: 'fitnessExperience', label: 'Fitness experience', options: ['beginner', 'intermediate', 'advanced'] },
  { name: 'heightCm', label: 'Height (cm)', type: 'number', maximum: 300 },
  { name: 'weightKg', label: 'Weight (kg)', type: 'number', maximum: 750 },
  { name: 'notes', label: 'Notes', maxLength: 1000 },
] as const;

function MemberForm({ member }: { member?: Member }) {
  const unsaved = useUnsavedChanges();
  const cache = useQueryClient();
  const navigate = useNavigate();
  const paymentCategories = usePaymentCategories();
  const trainers = useTrainers();
  const gymSettings = useGymSettings();
  const plans = usePlans(true, !member);
  const [planId, setPlanId] = useState('');
  const availablePlans = plans.data?.pages.flatMap((page) => page.data) ?? [];
  const selectedPlan = availablePlans.find(({ id }) => id === planId);
  const { today } = useBusinessDefaults();
  const save = useMutation({
    mutationFn: async (values: Record<string, FormDataEntryValue | number | null>) => {
      const request = member ? api.patch<{ data: Member }>(`/members/${member.id}`, values)
        : api.post<{ data: Member }>('/members', values);
      return (await request).data.data;
    },
    onSuccess: (data) => {
      unsaved.clear();
      cache.setQueryData(['member', data.id], data);
      void cache.invalidateQueries({ queryKey: ['members'] });
      navigate(`/members/${data.id}`, { replace: true });
    },
  });
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (save.isPending) return;
    const values: Record<string, string | number | null> = {};
    const form = new FormData(event.currentTarget);
    for (const field of fields) {
      const key = field.name;
      const value = form.get(key);
      const text = String(value).trim();
      if (!text && !('required' in field)) {
        if (key === 'registrationDate') continue;
        if (member) values[key] = null;
        continue;
      }
      values[key] = key === 'heightCm' || key === 'weightKg' ? Number(text) : text;
    }
    const category = form.get('paymentCategoryId');
    if (category !== null) values.paymentCategoryId = String(category) || null;
    const trainer = form.get('trainerId');
    if (trainer !== null) values.trainerId = String(trainer) || null;
    if (!member && planId) {
      values.membershipPlanId = planId;
      values.membershipStartDate = String(form.get('membershipStartDate'));
    }
    save.mutate(values);
  }
  return <main className="content">
    <h1>{member ? 'Edit member' : 'Add member'}</h1>
    <section className="panel"><form className="member-form" onChange={unsaved.mark} onSubmit={submit}>
      <datalist id="member-goals">{Array.isArray(gymSettings.data?.fitnessGoals) &&
        gymSettings.data.fitnessGoals.map((goal) => <option key={goal} value={goal} />)}</datalist>
      {fields.map((field) => <label key={field.name}>{field.label}{'required' in field ? ' *' : ''}
        {'options' in field ? <select name={field.name} defaultValue={member?.[field.name] ?? ''}>
          <option value="">Unspecified</option>
          {field.options.map((option) => <option key={option} value={option}>{option[0].toUpperCase() + option.slice(1)}</option>)}
        </select> : <input name={field.name} type={'type' in field ? field.type : 'text'}
          list={field.name === 'fitnessGoal' ? 'member-goals' : undefined}
          defaultValue={member?.[field.name] ?? (field.name === 'registrationDate' ? today : '')} maxLength={'maxLength' in field ? field.maxLength : undefined}
          pattern={field.name === 'phone' || field.name === 'emergencyPhone' ? '[+0-9][0-9 ()\\-]{6,23}' : !('type' in field) && 'required' in field ? '.*\\S.*' : undefined}
          required={'required' in field} min={'maximum' in field ? 1 : undefined}
          max={'maximum' in field ? field.maximum : 'type' in field && field.type === 'date' ? today : undefined} step={'maximum' in field ? '.01' : undefined} />}
      </label>)}
      <label>Payment category
        <select key={`${paymentCategories.isSuccess}:${selectedPlan?.paymentCategoryId ?? ''}`} name="paymentCategoryId"
          defaultValue={selectedPlan?.paymentCategoryId ?? member?.paymentCategoryId ?? ''} disabled={!paymentCategories.isSuccess || Boolean(selectedPlan)}>
          <option value="">Unassigned</option>
          {paymentCategories.data?.filter(({ id, isActive }) => isActive || id === member?.paymentCategoryId)
            .map(({ id, name, isActive }) => <option key={id} value={id}>{name}{isActive ? '' : ' (archived)'}</option>)}
        </select>
      </label>
      {paymentCategories.isError && <p role="alert">Payment categories could not be loaded. <button type="button" onClick={() => void paymentCategories.refetch()}>Retry</button></p>}
      <label>Assigned trainer
        <select key={String(trainers.isSuccess)} name="trainerId" defaultValue={member?.trainerId ?? ''} disabled={!trainers.isSuccess}>
          <option value="">Unassigned</option>
          {member?.trainerId && trainers.isSuccess && !trainers.data.some(({ id }) => id === member.trainerId) &&
            <option value={member.trainerId}>Previously assigned trainer</option>}
          {trainers.data?.map(({ id, displayName }) => <option key={id} value={id}>{displayName}</option>)}
        </select>
      </label>
      {trainers.isError && <p role="alert">Trainers could not be loaded. <button type="button" onClick={() => void trainers.refetch()}>Retry</button></p>}
      {!member && <>
        <label>Initial membership plan<select value={planId} onChange={(event) => setPlanId(event.target.value)}>
          <option value="">Assign later</option>
          {availablePlans.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
        </select></label>
        {selectedPlan && <label>Membership start date *<input name="membershipStartDate" type="date" defaultValue={today} required /></label>}
        {plans.hasNextPage && <button type="button" disabled={plans.isFetchingNextPage} onClick={() => void plans.fetchNextPage()}>Load more membership plans</button>}
        {plans.isError && <p role="alert">Membership plans could not be loaded. <button type="button" onClick={() => void plans.refetch()}>Retry</button></p>}
      </>}
      {save.isError && <p role="alert">{errorText(save.error)}</p>}
      <div className="actions">
        <button className="primary" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save member'}</button>
        <Link className="button" to={member ? `/members/${member.id}` : '/members'} onClick={unsaved.confirm}>Cancel</Link>
      </div>
    </form></section>
  </main>;
}

export function AddMember() {
  return <MemberForm />;
}

function usePaymentCategories(enabled = true) {
  return useQuery({
    queryKey: ['payment-categories'],
    queryFn: async () => (await api.get<{ data: { id: string; name: string; isActive: boolean }[] }>('/payment-categories')).data.data,
    enabled,
  });
}

function useTrainers(enabled = true) {
  return useQuery({
    queryKey: ['active-trainers'],
    queryFn: async () => (await api.get<{ data: { id: string; displayName: string }[] }>('/members/trainers')).data.data,
    enabled,
  });
}

function MemberPhoto({ member }: { member: Member }) {
  const cache = useQueryClient();
  const [url, setUrl] = useState<string>();
  const path = `/members/${member.id}/photo`;
  const photo = useQuery({
    queryKey: ['member-photo', member.id],
    queryFn: async () => (await api.get<Blob>(path, { responseType: 'blob' })).data,
    enabled: member.hasPhoto,
  });
  useEffect(() => {
    if (!photo.data) return;
    const object = URL.createObjectURL(photo.data);
    setUrl(object);
    return () => URL.revokeObjectURL(object);
  }, [photo.data]);
  const upload = useMutation({
    mutationFn: (form: FormData) => api.post(path, form),
    onSuccess: () => {
      void cache.invalidateQueries({ queryKey: ['member-photo', member.id] });
      void cache.invalidateQueries({ queryKey: ['member', member.id] });
    },
  });
  return <section className="member-photo">
    {url && <img src={url} width={96} height={96} alt={`Profile photo of ${member.firstName} ${member.lastName}`} />}
    {photo.isError && <p role="alert">The member photo could not be loaded.</p>}
    {!member.isDeleted && <form onSubmit={(event) => {
      event.preventDefault();
      if (upload.isPending) return;
      const form = event.currentTarget;
      upload.mutate(new FormData(form), { onSuccess: () => form.reset() });
    }}>
      <label>Profile photo (up to 3 MB)<input type="file" name="photo" accept="image/jpeg,image/png,image/webp" required /></label>
      <button disabled={upload.isPending}>{upload.isPending ? 'Uploading…' : 'Upload photo'}</button>
    </form>}
    {upload.isSuccess && <p role="status">Profile photo updated.</p>}
    {upload.isError && <p role="alert">{errorText(upload.error)}</p>}
  </section>;
}

type Health = { consent: boolean; restrictions?: string; injuries?: string; allergies?: string };

function HealthInformation({ member }: { member: Member }) {
  const cache = useQueryClient();
  const path = `/members/${member.id}/health`;
  const key = ['member-health', member.id];
  const query = useQuery({
    queryKey: key,
    queryFn: async () => (await api.get<{ data: Health }>(path)).data.data,
  });
  const save = useMutation({
    mutationFn: async (values: Health) => (await api.patch<{ data: Health }>(path, values)).data.data,
    onSuccess: (values) => cache.setQueryData(key, values),
  });
  return <section className="panel health-panel">
    <h2>Health information</h2>
    {query.isPending && <p role="status">Loading health information…</p>}
    {query.isError && <p role="alert">{errorText(query.error)} <button onClick={() => void query.refetch()}>Retry</button></p>}
    {save.isError && <p role="alert">{errorText(save.error)}</p>}
    {save.isSuccess && <p role="status">Health information updated.</p>}
    {query.data && <form key={String(query.data.consent)} onSubmit={(event) => {
      event.preventDefault();
      if (save.isPending) return;
      const data = new FormData(event.currentTarget);
      save.mutate({
        consent: true, restrictions: String(data.get('restrictions') ?? ''),
        injuries: String(data.get('injuries') ?? ''), allergies: String(data.get('allergies') ?? ''),
      });
    }}>
      <p>{query.data.consent ? 'Member consent recorded.' : 'No consent recorded.'}</p>
      <fieldset disabled={member.isDeleted || save.isPending}>
        <legend>Member-provided details</legend>
        <label>Restrictions<textarea name="restrictions" maxLength={500} defaultValue={query.data.restrictions} /></label>
        <label>Injuries<textarea name="injuries" maxLength={500} defaultValue={query.data.injuries} /></label>
        <label>Allergies<textarea name="allergies" maxLength={500} defaultValue={query.data.allergies} /></label>
        {!query.data.consent && <label className="check"><input type="checkbox" required /> The member consented to recording these details.</label>}
        <div className="actions">
          <button className="primary">{save.isPending ? 'Saving…' : 'Save health information'}</button>
          {query.data.consent && <button type="button" onClick={() => {
            if (window.confirm('Revoke consent and remove the stored health information?')) save.mutate({ consent: false });
          }}>Revoke consent</button>}
        </div>
      </fieldset>
    </form>}
  </section>;
}

export function MemberProfile({ edit = false, allowHealth = false, trainer = false }: {
  edit?: boolean; allowHealth?: boolean; trainer?: boolean;
}) {
  const { id } = useParams();
  const [tab, setTab] = useState<'overview' | 'personal' | 'health' | 'membership' | 'payments' | 'workout' | 'meal' | 'attendance' | 'progress' | 'audit'>('overview');
  const cache = useQueryClient();
  const paymentCategories = usePaymentCategories(!trainer);
  const trainers = useTrainers(!trainer);
  const member = useQuery({
    queryKey: ['member', id],
    queryFn: async () => (await api.get<{ data: Member }>(`/members/${id}`)).data.data,
  });
  const status = useMutation({
    mutationFn: (action: 'archive' | 'restore' | 'toggle') => {
      const path = `/members/${id}`;
      if (action === 'archive') return api.delete(path);
      if (action === 'restore') return api.post(`${path}/restore`);
      return api.patch(path, { isActive: !member.data?.isActive });
    },
    onSuccess: (response) => {
      cache.setQueryData(['member', id], response.data.data);
      void cache.invalidateQueries({ queryKey: ['members'] });
    },
  });
  if (member.isPending) return <main className="content"><p role="status">Loading member…</p></main>;
  if (member.isError) return <main className="content"><p role="alert">{errorText(member.error)}</p><Link to="/members">Return to members</Link></main>;
  const data = member.data;
  if (edit && !data.isDeleted) return <MemberForm member={data} />;
  return <main className="content">
    <div className="page-heading"><h1>{data.firstName} {data.lastName}</h1>
      {!trainer && !data.isDeleted && <Link className="button" to={`/members/${id}/edit`}>Edit</Link>}
    </div>
    <nav className="profile-nav" aria-label="Member profile">
      <button aria-pressed={tab === 'overview'} onClick={() => setTab('overview')}>Overview</button>
      {!trainer && <button aria-pressed={tab === 'personal'} onClick={() => setTab('personal')}>Personal Information</button>}
      {!trainer && <button aria-pressed={tab === 'membership'} onClick={() => setTab('membership')}>Membership</button>}
      {!trainer && <button aria-pressed={tab === 'payments'} onClick={() => setTab('payments')}>Payments</button>}
      <button aria-pressed={tab === 'workout'} onClick={() => setTab('workout')}>Workout Schedules</button>
      <button aria-pressed={tab === 'meal'} onClick={() => setTab('meal')}>Meal Plans</button>
      {!trainer && <button aria-pressed={tab === 'attendance'} onClick={() => setTab('attendance')}>Attendance</button>}
      {(trainer || allowHealth) && <button aria-pressed={tab === 'progress'} onClick={() => setTab('progress')}>Fitness Progress</button>}
      {allowHealth && <button aria-pressed={tab === 'audit'} onClick={() => setTab('audit')}>Activity History</button>}
      {allowHealth && <button aria-pressed={tab === 'health'} onClick={() => setTab('health')}>Health Information</button>}
    </nav>
    {tab === 'health' && allowHealth ? <HealthInformation member={data} /> :
    tab === 'membership' ? <Memberships memberId={data.id} canAssign={data.isActive && !data.isDeleted} /> :
    tab === 'payments' ? <Payments memberId={data.id} /> :
    tab === 'workout' ? <WorkoutAssignments memberId={data.id} editable={allowHealth || trainer} /> :
    tab === 'meal' ? <MealAssignments memberId={data.id} editable={allowHealth || trainer} /> :
    tab === 'attendance' ? <Attendance memberId={data.id} /> :
    tab === 'progress' ? <Suspense fallback={<p role="status">Loading progress…</p>}><FitnessProgress memberId={data.id} canRecord={!data.isDeleted} /></Suspense> :
    tab === 'audit' ? <AuditLog memberId={data.id} /> :
    <section className="panel">
      <h2>{data.reference}</h2>
      <p>{data.isDeleted ? 'Archived' : data.isActive ? 'Active' : 'Inactive'}</p>
      {!trainer && tab === 'overview' && <MemberPhoto member={data} />}
      {!trainer && tab === 'overview' && !data.isDeleted && <MemberQR memberId={data.id} reference={data.reference} />}
      <dl className="member-details">
        <div><dt>Age</dt><dd>{data.age}</dd></div>
        <div><dt>Age category</dt><dd>{data.ageCategoryName ?? 'Unassigned'}</dd></div>
        {!trainer && tab === 'overview' && <div><dt>Registration date</dt><dd>{data.registrationDate ?? 'Unavailable'}</dd></div>}
        {!trainer && tab === 'overview' && <div><dt>Payment category</dt><dd>{data.paymentCategoryId
          ? paymentCategories.data?.find(({ id }) => id === data.paymentCategoryId)?.name ?? 'Unavailable'
          : 'Unassigned'}</dd></div>}
        {!trainer && tab === 'overview' && <div><dt>Assigned trainer</dt><dd>{data.trainerId
          ? trainers.data?.find(({ id }) => id === data.trainerId)?.displayName ?? 'Unavailable'
          : 'Unassigned'}</dd></div>}
        {tab === 'overview' && <div><dt>BMI</dt><dd>{data.bmi ?? 'Unavailable'}</dd></div>}
        {fields.filter(({ name }) => tab === 'overview'
          ? ['fitnessGoal', 'fitnessExperience', 'heightCm', 'weightKg'].includes(name)
          : !['firstName', 'lastName', 'fitnessGoal', 'fitnessExperience', 'heightCm', 'weightKg'].includes(name)).map(({ name, label }) =>
          <div key={name}><dt>{label}</dt><dd>{data[name] ?? 'Unavailable'}</dd></div>)}
      </dl>
      {status.isError && <p role="alert">{errorText(status.error)}</p>}
      {!trainer && tab === 'overview' && <div className="actions">
        {!data.isDeleted && <button disabled={status.isPending} onClick={() => status.mutate('toggle')}>{data.isActive ? 'Deactivate' : 'Activate'}</button>}
        <button disabled={status.isPending} onClick={() => {
          if (data.isDeleted || window.confirm(`Archive ${data.firstName} ${data.lastName}?`)) {
            status.mutate(data.isDeleted ? 'restore' : 'archive');
          }
        }}>{data.isDeleted ? 'Restore member' : 'Archive member'}</button>
      </div>}
    </section>}
  </main>;
}
