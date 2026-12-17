import { Guide, NoMatches } from './components/guide';
import { RowEdit, RowDelete } from './components/ui/row-actions';
import { useWriteMutation } from './use-write-mutation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ChevronLeft, ChevronRight, ClipboardList, Download, Dumbbell, HeartHandshake, Save, Search, UserPlus, UserRound } from 'lucide-react';
import { isAxiosError } from 'axios';
import { lazy, Suspense, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { api } from './config';
import { Memberships, Payments, usePlans } from './finance';
import { WorkoutAssignments } from './workouts';
import { MealAssignments } from './nutrition';
import { Attendance, MemberQR } from './attendance';
import { Button } from './components/ui/button';
import { ConfirmAction } from './components/ui/alert-dialog';
import { Input } from './components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './components/ui/tabs';
import { AuditLog } from './settings';
import { ImageUploader } from './media';
import { useBusinessDefaults, useGymSettings } from './api-ui';
import { useUnsavedChanges } from './use-unsaved-changes';
import { Textarea } from './components/ui/textarea';
import { Card } from './components/ui/card';
import { Badge } from './components/ui/badge';
import { TableContainer, Table, TableCaption, TableHeader, TableRow, TableHead, TableBody, TableCell } from './components/ui/table';
import { NativeSelect } from './components/ui/native-select';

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
  const [limit, setLimit] = useState(20);
  const [cursors, setCursors] = useState<string[]>([]);
  const cursor = cursors.at(-1);
  const members = useQuery({
    queryKey: ['members', search, status, sort, cursor, limit],
    queryFn: async () => (await api.get<MemberPage>('/members', { params: { search, status, sort, cursor, limit } })).data,
  });
  const cache = useQueryClient();
  const archive = useWriteMutation({
    successMessage: (member) => member.isDeleted ? 'Member restored.' : 'Member archived.',
    mutationFn: (member: Member) => member.isDeleted
      ? api.post('/members/' + member.id + '/restore')
      : api.delete('/members/' + member.id),
    onSuccess: (_, member) => {
      if (cursor && members.data?.data.length === 1) setCursors((pages) => pages.slice(0, -1));
      void cache.invalidateQueries({ queryKey: ['member', member.id] });
      void cache.invalidateQueries({ queryKey: ['members'] });
      void cache.invalidateQueries({ queryKey: ['dashboard'] });
    },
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
  const rows = members.data?.data ?? [];
  const firstRow = cursors.length * limit + 1;
  return <main className="content members-directory">
    <div className="page-heading">
      <h1>{trainer ? 'Assigned members' : 'Members'}</h1>
      {!trainer && <Button asChild><Link to="/members/new"><UserPlus size={17} aria-hidden="true" />Add member</Link></Button>}
    </div>
    <section className="directory-card" aria-label="Member directory">
      <div className="member-filters directory-toolbar">
        <form key={search} onSubmit={(event) => {
          event.preventDefault();
          setSearch(String(new FormData(event.currentTarget).get('search')).trim());
          setCursors([]);
        }}>
          <label>Name or member ID<Input name="search" type="search" defaultValue={search} maxLength={160} placeholder="Search members" /></label>
          <Button type="submit" variant="outline"><Search size={16} aria-hidden="true" />Search</Button>
        </form>
        <label>Status<NativeSelect value={status} onChange={(event) => { setStatus(event.target.value); setCursors([]); }}>
          <option value="current">Current</option><option value="active">Active</option>
          <option value="inactive">Inactive</option>{!trainer && <option value="archived">Archived</option>}
        </NativeSelect></label>
        <label>Sort<NativeSelect value={sort} onChange={(event) => { setSort(event.target.value); setCursors([]); }}>
          <option value="asc">Ascending</option><option value="desc">Descending</option>
        </NativeSelect></label>
        {!trainer && <Button variant="outline" className="directory-export" disabled={download.isPending} onClick={() => download.mutate()}>
          <Download size={16} aria-hidden="true" />{download.isPending ? 'Exporting...' : 'Export CSV'}
        </Button>}
      </div>
      {download.isError && <p className="directory-feedback" role="alert">{errorText(download.error)}</p>}
      {members.isPending && <p className="directory-feedback" role="status">Loading members...</p>}
      {members.isError && <p className="directory-feedback" role="alert">{errorText(members.error)} <Button variant="outline" onClick={() => void members.refetch()}>Retry</Button></p>}
      {members.isSuccess && !rows.length && (search || status !== 'current' || cursor ?
        <NoMatches subject="members" reset={() => { setSearch(''); setStatus('current'); setCursors([]); }} /> :
        <Guide title={trainer ? 'No members assigned' : 'Register your first member'}>{trainer ? 'Members linked to you as their trainer appear here.' : 'Choose Add member to save contact details and assign a membership. Open a name here to see attendance, payments and training.'}</Guide>)}
      {!!rows.length && <TableContainer className="directory-table" tabIndex={0} role="region" aria-label="Member results">
        <Table>
          <TableCaption className="sr-only">Member search results</TableCaption>
          <TableHeader><TableRow>
            <TableHead scope="col">Name</TableHead><TableHead scope="col">Member ID</TableHead>{!trainer && <TableHead scope="col">Phone</TableHead>}
            <TableHead scope="col" className="member-age">Age</TableHead><TableHead scope="col">Status</TableHead>
            {!trainer && <TableHead scope="col" className="member-actions">Actions</TableHead>}
          </TableRow></TableHeader>
          <TableBody>{rows.map((member) => {
            const name = [member.firstName, member.lastName, member.reference].filter(Boolean).join(' ');
            const state = member.isDeleted ? 'Archived' : member.isActive ? 'Active' : 'Inactive';
            return <TableRow key={member.id}>
              <TableCell><Link className="member-table-name" to={`/members/${member.id}`}>
                <span className="member-initials" aria-hidden="true">{member.firstName[0]}{member.lastName[0]}</span>
                <span>{member.firstName} {member.lastName}</span>
              </Link></TableCell>
              <TableCell className="member-reference">{member.reference}</TableCell>
              {!trainer && <TableCell className="member-phone">{member.phone}</TableCell>}
              <TableCell className="member-age">{member.age}</TableCell>
              <TableCell><Badge data-status={state.toLowerCase()}>{state}</Badge></TableCell>
              {!trainer && <TableCell className="member-actions"><div className="actions">
                {member.isDeleted
                  ? <Button variant="outline" disabled={archive.isPending} onClick={() => archive.mutate(member)}>Restore</Button>
                  : <>
                    <RowEdit name={name} to={'/members/' + member.id + '/edit'} disabled={archive.isPending} />
                    <RowDelete name={name} description="This member will move to Archived. You can restore their profile later."
                      disabled={archive.isPending} onConfirm={() => archive.mutate(member)} />
                  </>}
              </div></TableCell>}
            </TableRow>;
          })}</TableBody>
        </Table>
      </TableContainer>}
      <nav className="directory-pagination" aria-label="Member pagination">
        <label>Rows per page<NativeSelect value={limit} onChange={(event) => {
          setLimit(Number(event.target.value));
          setCursors([]);
        }}>
          {[10, 20, 50, 100].map((size) => <option key={size} value={size}>{size}</option>)}
        </NativeSelect></label>
        <div className="directory-page-controls">
          <span className="directory-count" aria-live="polite">{rows.length ? `Showing ${firstRow}–${firstRow + rows.length - 1}` : members.isSuccess ? '0 results on this page' : ''}</span>
          <Button variant="outline" disabled={!cursors.length || members.isPending} onClick={() => setCursors((pages) => pages.slice(0, -1))}>
            <ChevronLeft size={16} aria-hidden="true" />Previous
          </Button>
          <span className="directory-page-number" aria-current="page">Page {cursors.length + 1}</span>
          <Button variant="outline" disabled={!members.data?.pagination.nextCursor || members.isPending} onClick={() => {
            const next = members.data?.pagination.nextCursor;
            if (next) setCursors((pages) => pages.at(-1) === next ? pages : [...pages, next]);
          }}>Next<ChevronRight size={16} aria-hidden="true" /></Button>
        </div>
      </nav>
    </section>
  </main>;
}

const fieldSections = [
  { title: 'Personal details', icon: UserRound, fields: [
      { name: 'firstName', label: 'First name', required: true, maxLength: 80, autoComplete: 'given-name' },
      { name: 'lastName', label: 'Last name', required: true, maxLength: 80, autoComplete: 'family-name' },
      { name: 'dateOfBirth', label: 'Date of birth', required: true, type: 'date' },
      { name: 'registrationDate', label: 'Registration date', type: 'date' },
      { name: 'gender', label: 'Gender', options: ['Male', 'Female'] },
      { name: 'phone', label: 'Phone', required: true, type: 'tel', maxLength: 24, autoComplete: 'tel' },
      { name: 'email', label: 'Email', type: 'email', maxLength: 254, autoComplete: 'email' },
      { name: 'identificationNumber', label: 'Identification number', maxLength: 100 },
      { name: 'address', label: 'Residential address', required: true, maxLength: 300, autoComplete: 'street-address', wide: true },
  ] },
  { title: 'Emergency contact', icon: HeartHandshake, fields: [
      { name: 'emergencyContactName', label: 'Emergency contact name', required: true, maxLength: 120 },
      { name: 'emergencyRelationship', label: 'Emergency contact relationship', required: true, maxLength: 80 },
      { name: 'emergencyPhone', label: 'Emergency contact phone', required: true, type: 'tel', maxLength: 24 },
  ] },
  { title: 'Fitness profile', icon: Dumbbell, fields: [
      { name: 'fitnessGoal', label: 'Fitness goal', maxLength: 100 },
      { name: 'fitnessExperience', label: 'Fitness experience', options: ['beginner', 'intermediate', 'advanced'] },
      { name: 'heightCm', label: 'Height (cm)', type: 'number', maximum: 300 },
      { name: 'weightKg', label: 'Weight (kg)', type: 'number', maximum: 750 },
      { name: 'notes', label: 'Notes', maxLength: 1000, multiline: true },
  ] },
] as const;
type MemberField = typeof fieldSections[number]['fields'][number];
const fields = fieldSections.flatMap<MemberField>(({ fields }) => fields);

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
  const save = useWriteMutation({
    successMessage: member ? 'Member updated successfully.' : 'Member created successfully.',
    mutationFn: async (values: Record<string, FormDataEntryValue | number | null>) => {
      const request = member ? api.patch<{ data: Member }>(`/members/${member.id}`, values)
        : api.post<{ data: Member }>('/members', values);
      return (await request).data.data;
    },
    onSuccess: (data) => {
      unsaved.clear();
      cache.setQueryData(['member', data.id], data);
      void cache.invalidateQueries({ queryKey: ['members'] });
      navigate('/members', { replace: true });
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
      const text = String(value ?? '').trim();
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
  const returnPath = member ? `/members/${member.id}` : '/members';
  return <main className="content member-editor">
    <div className="member-editor-heading">
      <Link className="member-back" to={returnPath} onClick={unsaved.confirm}><ArrowLeft size={16} aria-hidden="true" />
        {member ? 'Back to profile' : 'Back to members'}</Link>
      <h1>{member ? 'Edit member' : 'Add member'}</h1>
      <p>Fields marked with an asterisk (*) are required.</p>
    </div>
    <form className="member-editor-form" onChange={unsaved.mark} onSubmit={submit}>
      <datalist id="member-goals">{Array.isArray(gymSettings.data?.fitnessGoals) &&
        gymSettings.data.fitnessGoals.map((goal) => <option key={goal} value={goal} />)}</datalist>
      {fieldSections.map(({ title, icon: Icon, fields: sectionFields }) => <Card as="section" className="editor-section" key={title}>
        <h2><span className="editor-icon"><Icon size={18} aria-hidden="true" /></span>{title}</h2>
        <div className="editor-fields">
          {sectionFields.map((field) => <label key={field.name} className={'wide' in field || 'multiline' in field ? 'editor-wide' : undefined}>{field.label}{'required' in field ? ' *' : ''}
            {'options' in field ? <NativeSelect name={field.name} defaultValue={member?.[field.name] ?? ''}>
              <option value="">{field.name === 'gender' ? 'Select gender' : 'Unspecified'}</option>
              {field.name === 'gender' && member?.gender && !field.options.some((option) => option === member.gender) &&
                <option value={member.gender}>{member.gender}</option>}
              {field.options.map((option) => <option key={option} value={option}>{option[0].toUpperCase() + option.slice(1)}</option>)}
            </NativeSelect> : 'multiline' in field ? <Textarea name={field.name} defaultValue={member?.[field.name] ?? ''}
              rows={3} maxLength={field.maxLength} />
              : <Input name={field.name} autoComplete={'autoComplete' in field ? field.autoComplete : undefined} type={'type' in field ? field.type : 'text'}
              list={field.name === 'fitnessGoal' ? 'member-goals' : undefined}
              defaultValue={member?.[field.name] ?? (field.name === 'registrationDate' ? today : '')} maxLength={'maxLength' in field ? field.maxLength : undefined}
              pattern={field.name === 'phone' || field.name === 'emergencyPhone' ? '[+0-9][0-9 ()\\-]{6,23}' : !('type' in field) && 'required' in field ? '.*\\S.*' : undefined}
              required={'required' in field} min={'maximum' in field ? 1 : undefined}
              max={'maximum' in field ? field.maximum : 'type' in field && field.type === 'date' ? today : undefined} step={'maximum' in field ? '.01' : undefined} />}
          </label>)}
        </div>
      </Card>)}
      <Card as="section" className="editor-section">
        <h2><span className="editor-icon"><ClipboardList size={18} aria-hidden="true" /></span>Membership setup</h2>
        <div className="editor-fields">
          <div className="editor-field">
            <label>Payment category
              <NativeSelect key={`${paymentCategories.isSuccess}:${selectedPlan?.paymentCategoryId ?? ''}`} name="paymentCategoryId"
                defaultValue={selectedPlan?.paymentCategoryId ?? member?.paymentCategoryId ?? ''} disabled={!paymentCategories.isSuccess || Boolean(selectedPlan)}>
                <option value="">Unassigned</option>
                {paymentCategories.data?.filter(({ id, isActive }) => isActive || id === member?.paymentCategoryId)
                  .map(({ id, name, isActive }) => <option key={id} value={id}>{name}{isActive ? '' : ' (archived)'}</option>)}
              </NativeSelect>
            </label>
            {paymentCategories.isError && <p className="field-warning" role="alert">Payment categories could not be loaded. <Button variant="outline" type="button" onClick={() => void paymentCategories.refetch()}>Retry</Button></p>}
          </div>
          <div className="editor-field">
            <label>Assigned trainer
              <NativeSelect key={String(trainers.isSuccess)} name="trainerId" defaultValue={member?.trainerId ?? ''} disabled={!trainers.isSuccess}>
                <option value="">Unassigned</option>
                {member?.trainerId && trainers.isSuccess && !trainers.data.some(({ id }) => id === member.trainerId) &&
                  <option value={member.trainerId}>Previously assigned trainer</option>}
                {trainers.data?.map(({ id, displayName }) => <option key={id} value={id}>{displayName}</option>)}
              </NativeSelect>
            </label>
            {trainers.isError && <p className="field-warning" role="alert">Trainers could not be loaded. <Button variant="outline" type="button" onClick={() => void trainers.refetch()}>Retry</Button></p>}
          </div>
          {!member && <>
            <div className="editor-field">
              <label>Initial membership plan<NativeSelect value={planId} onChange={(event) => setPlanId(event.target.value)}>
                <option value="">Assign later</option>
                {availablePlans.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
              </NativeSelect></label>
              {plans.hasNextPage && <Button variant="outline" type="button" disabled={plans.isFetchingNextPage} onClick={() => void plans.fetchNextPage()}>Load more membership plans</Button>}
              {plans.isError && <p className="field-warning" role="alert">Membership plans could not be loaded. <Button variant="outline" type="button" onClick={() => void plans.refetch()}>Retry</Button></p>}
            </div>
            {selectedPlan && <label>Membership start date *<Input name="membershipStartDate" type="date" defaultValue={today} required /></label>}
          </>}
        </div>
      </Card>
      {save.isError && <p className="editor-error" role="alert">{errorText(save.error)}</p>}
      <div className="editor-footer">
        <Button asChild variant="outline"><Link to={returnPath} onClick={unsaved.confirm}>Cancel</Link></Button>
        <Button type="submit" disabled={save.isPending}><Save size={17} aria-hidden="true" />{save.isPending ? 'Saving...' : 'Save member'}</Button>
      </div>
    </form>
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
  return <ImageUploader key={member.id} route={`/members/${member.id}/photo`} label="Profile photo"
    alt={`Profile photo of ${member.firstName} ${member.lastName}`} hasImage={member.hasPhoto}
    fieldName="photo" saveLabel="Upload photo" readOnly={member.isDeleted}
    onUploaded={() => void cache.invalidateQueries({ queryKey: ['member', member.id] })} />;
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
  const save = useWriteMutation({
    successMessage: 'Health information saved.',
    mutationFn: async (values: Health) => (await api.patch<{ data: Health }>(path, values)).data.data,
    onSuccess: (values) => cache.setQueryData(key, values),
  });
  return <Card as="section" className="health-panel">
    <h2>Health information</h2>
    {query.isPending && <p role="status">Loading health information…</p>}
    {query.isError && <p role="alert">{errorText(query.error)} <Button variant="outline" onClick={() => void query.refetch()}>Retry</Button></p>}
    {save.isError && <p role="alert">{errorText(save.error)}</p>}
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
        <label>Restrictions<Textarea name="restrictions" maxLength={500} defaultValue={query.data.restrictions} /></label>
        <label>Injuries<Textarea name="injuries" maxLength={500} defaultValue={query.data.injuries} /></label>
        <label>Allergies<Textarea name="allergies" maxLength={500} defaultValue={query.data.allergies} /></label>
        {!query.data.consent && <label className="check"><Input type="checkbox" required /> The member consented to recording these details.</label>}
        <div className="actions">
          <Button type="submit">{save.isPending ? 'Saving…' : 'Save health information'}</Button>
          {query.data.consent && <ConfirmAction label="Revoke consent" title="Revoke consent?"
            description="This removes the stored health information for this member."
            destructive disabled={save.isPending} onConfirm={() => save.mutate({ consent: false })} />}
        </div>
      </fieldset>
    </form>}
  </Card>;
}

export function MemberProfile({ edit = false, allowHealth = false, trainer = false }: {
  edit?: boolean; allowHealth?: boolean; trainer?: boolean;
}) {
  const { id } = useParams();
  const cache = useQueryClient();
  const paymentCategories = usePaymentCategories(!trainer);
  const trainers = useTrainers(!trainer);
  const member = useQuery({
    queryKey: ['member', id],
    queryFn: async () => (await api.get<{ data: Member }>(`/members/${id}`)).data.data,
  });
  const navigate = useNavigate();
  const status = useWriteMutation({
    successMessage: (action) => action === 'archive' ? 'Member archived.' : action === 'restore' ? 'Member restored.' : 'Member status updated.',
    mutationFn: (action: 'archive' | 'restore' | 'toggle') => {
      const path = `/members/${id}`;
      if (action === 'archive') return api.delete(path);
      if (action === 'restore') return api.post(`${path}/restore`);
      return api.patch(path, { isActive: !member.data?.isActive });
    },
    onSuccess: (response, action) => {
      cache.setQueryData(['member', id], response.data.data);
      if (action !== 'toggle') navigate('/members', { replace: true });
      void cache.invalidateQueries({ queryKey: ['members'] });
    },
  });
  if (member.isPending) return <main className="content"><p role="status">Loading member…</p></main>;
  if (member.isError) return <main className="content"><p role="alert">{errorText(member.error)}</p><Link to="/members">Return to members</Link></main>;
  const data = member.data;
  if (edit && !data.isDeleted) return <MemberForm member={data} />;
  const profileDetails = (overview: boolean) => (
    <Card as="section">
      <h2>{overview ? 'Member details' : 'Personal information'}</h2>
      {!trainer && overview && <MemberPhoto member={data} />}
      {!trainer && overview && !data.isDeleted && <MemberQR memberId={data.id} reference={data.reference} />}
      <dl className="member-details">
        <div><dt>Age</dt><dd>{data.age}</dd></div>
        <div><dt>Age category</dt><dd>{data.ageCategoryName ?? 'Unassigned'}</dd></div>
        {!trainer && overview && <div><dt>Registration date</dt><dd>{data.registrationDate ?? 'Unavailable'}</dd></div>}
        {!trainer && overview && <div><dt>Payment category</dt><dd>{data.paymentCategoryId
          ? paymentCategories.data?.find(({ id }) => id === data.paymentCategoryId)?.name ?? 'Unavailable'
          : 'Unassigned'}</dd></div>}
        {!trainer && overview && <div><dt>Assigned trainer</dt><dd>{data.trainerId
          ? trainers.data?.find(({ id }) => id === data.trainerId)?.displayName ?? 'Unavailable'
          : 'Unassigned'}</dd></div>}
        {overview && <div><dt>BMI</dt><dd>{data.bmi ?? 'Unavailable'}</dd></div>}
        {fields.filter(({ name }) => overview
          ? ['fitnessGoal', 'fitnessExperience', 'heightCm', 'weightKg'].includes(name)
          : !['firstName', 'lastName', 'fitnessGoal', 'fitnessExperience', 'heightCm', 'weightKg'].includes(name)).map(({ name, label }) =>
          <div key={name}><dt>{label}</dt><dd>{data[name] ?? 'Unavailable'}</dd></div>)}
      </dl>
      {status.isError && <p role="alert">{errorText(status.error)}</p>}
      {!trainer && overview && <div className="actions">
        {!data.isDeleted && <Button variant="outline" disabled={status.isPending} onClick={() => status.mutate('toggle')}>{data.isActive ? 'Deactivate' : 'Activate'}</Button>}
        {data.isDeleted
          ? <Button variant="outline" disabled={status.isPending} onClick={() => status.mutate('restore')}>Restore member</Button>
          : <ConfirmAction label="Archive member" title={`Archive ${data.firstName} ${data.lastName}?`}
              description="The member will move to Archived. You can restore their profile later."
              destructive disabled={status.isPending} onConfirm={() => status.mutate('archive')} />}
      </div>}
    </Card>
  );
  const sections = [
    { value: 'overview', label: 'Overview', content: profileDetails(true) },
    !trainer && { value: 'personal', label: 'Personal Information', content: profileDetails(false) },
    !trainer && { value: 'membership', label: 'Membership', content: <Memberships memberId={data.id} canAssign={data.isActive && !data.isDeleted} /> },
    !trainer && { value: 'payments', label: 'Payments', content: <Payments memberId={data.id} /> },
    { value: 'workout', label: 'Workout Schedules', content: <WorkoutAssignments memberId={data.id} editable={allowHealth || trainer} /> },
    { value: 'meal', label: 'Meal Plans', content: <MealAssignments memberId={data.id} editable={allowHealth || trainer} /> },
    !trainer && { value: 'attendance', label: 'Attendance', content: <Attendance memberId={data.id} /> },
    (trainer || allowHealth) && { value: 'progress', label: 'Fitness Progress', content: (
      <Suspense fallback={<p role="status">Loading progress?</p>}><FitnessProgress memberId={data.id} canRecord={!data.isDeleted} /></Suspense>
    ) },
    allowHealth && { value: 'audit', label: 'Activity History', content: <AuditLog memberId={data.id} /> },
    allowHealth && { value: 'health', label: 'Health Information', content: <HealthInformation member={data} /> },
  ].filter((section) => section !== false);

  return <main className="content">
    <div className="page-heading member-profile-heading">
      <div>
        <h1>{data.firstName} {data.lastName}</h1>
        <div className="member-profile-meta">
          <span>{data.reference}</span>
          <Badge data-status={data.isDeleted ? 'archived' : data.isActive ? 'active' : 'inactive'}>
            {data.isDeleted ? 'Archived' : data.isActive ? 'Active' : 'Inactive'}
          </Badge>
        </div>
      </div>
      {!trainer && !data.isDeleted && <Button asChild variant="outline"><Link to={`/members/${id}/edit`}>Edit</Link></Button>}
    </div>
    <Tabs defaultValue="overview" activationMode="manual">
      <TabsList aria-label="Member profile">
        {sections.map(({ value, label }) => <TabsTrigger key={value} value={value}>{label}</TabsTrigger>)}
      </TabsList>
      {sections.map(({ value, content }) => <TabsContent key={value} value={value}>{content}</TabsContent>)}
    </Tabs>
  </main>;
}
