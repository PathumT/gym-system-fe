import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { api } from './config';
import { useUnsavedChanges } from './use-unsaved-changes';
import { downloadFile, usePages } from './api-ui';

type Page<T> = { data: T[]; pagination: { nextCursor: string | null } };
type Exercise = {
  id: string; name: string; category: string; muscleGroup: string; equipment?: string;
  difficulty: string; instructions: string; safetyInstructions?: string; imageUrl?: string; videoUrl?: string; isActive: boolean;
};
type Entry = {
  exerciseId?: string | null; name: string; type: 'reps' | 'time'; sets: number; reps?: number | null;
  seconds?: number | null; weightKg?: number | null; restSeconds: number; instructions?: string; order?: number;
};
type Day = { weekday: number; rest: boolean; exercises: Entry[] };
type Workout = {
  id: string; name: string; description?: string; fitnessGoal: string; difficulty: string; weeks: number;
  sessionMinutes: number; versionNumber: number; isActive: boolean; workoutDays: number; createdBy: string; days: Day[];
};
type Assignment = {
  id: string; scheduleId: string; scheduleName: string; versionId: string; versionNumber: number; memberId: string;
  memberName: string; startDate: string; endDate: string; supplemental: boolean; isEnded: boolean; notes: string;
};
type MemberOption = { id: string; firstName: string; lastName: string; reference: string };
const weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const difficulties = ['beginner', 'intermediate', 'advanced'];
const blankExercise = (): Entry => ({ name: '', type: 'reps', sets: 3, reps: 10, restSeconds: 60, instructions: '' });

function failure(error: unknown) {
  if (isAxiosError(error)) {
    const data = error.response?.data;
    if (Array.isArray(data?.errors) && data.errors.length) return data.errors.join('. ');
    if (typeof data?.message === 'string') return data.message;
  }
  return 'FitCore could not complete the workout request.';
}

function More({ available, loading, next }: { available: boolean; loading: boolean; next: () => void }) {
  return available ? <button type="button" disabled={loading} className="pagination" onClick={next}>{loading ? 'Loading…' : 'Load more'}</button> : null;
}

export function ExerciseLibrary({ editable }: { editable: boolean }) {
  const cache = useQueryClient();
  const data = usePages<Exercise>('/exercises');
  const [editing, setEditing] = useState<Exercise | 'new'>();
  const exercise = typeof editing === 'object' ? editing : undefined;
  const save = useMutation({
    mutationFn: ({ target, input }: { target?: string; input: Record<string, unknown> }) =>
      target ? api.patch(`/exercises/${target}`, input) : api.post('/exercises', input),
    onSuccess: () => {
      setEditing(undefined);
      void cache.invalidateQueries({ queryKey: ['/exercises'] });
    },
  });
  const fields = [
    ['name', 'Exercise name', 100], ['category', 'Category', 80], ['muscleGroup', 'Target muscles', 100],
    ['equipment', 'Required equipment', 150], ['imageUrl', 'Image URL', 2048], ['videoUrl', 'Video URL', 2048],
  ] as const;
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (save.isPending) return;
    const form = new FormData(event.currentTarget);
    save.mutate({ target: exercise?.id,
      input: Object.fromEntries([...form].map(([key, value]) => [key, String(value).trim() || (key.endsWith('Url') ? null : '')])),
    });
  }
  const items = data.data?.pages.flatMap((page) => page.data) ?? [];
  return <main className="content">
    <div className="page-heading"><h1>Exercise Library</h1>{editable && <button className="primary" onClick={() => { save.reset(); setEditing('new'); }}>Add exercise</button>}</div>
    {editing && <section className="panel staff-form">
      <h2>{exercise ? 'Edit exercise' : 'New exercise'}</h2>
      <form key={exercise?.id ?? 'new'} onSubmit={submit}>
        {fields.map(([key, label, limit], index) => <label key={key}>{label}{index < 3 ? ' *' : ''}
          <input name={key} type={key.endsWith('Url') ? 'url' : 'text'} maxLength={limit} defaultValue={exercise?.[key] ?? ''} required={index < 3} />
        </label>)}
        <label>Difficulty<select name="difficulty" defaultValue={exercise?.difficulty ?? 'beginner'}>
          {difficulties.map((value) => <option key={value} value={value}>{value}</option>)}
        </select></label>
        <label>Instructions *<textarea name="instructions" required maxLength={2000} defaultValue={exercise?.instructions} /></label>
        <label>Safety instructions<textarea name="safetyInstructions" maxLength={1000} defaultValue={exercise?.safetyInstructions} /></label>
        <div className="actions"><button className="primary" disabled={save.isPending}>Save exercise</button>
          <button type="button" disabled={save.isPending} onClick={() => setEditing(undefined)}>Cancel</button></div>
      </form>
    </section>}
    {(data.isError || save.isError) && <p role="alert">{failure(data.error || save.error)}</p>}
    {data.isPending && <p role="status">Loading exercises…</p>}
    {data.isSuccess && !items.length && <p>No exercises are available.</p>}
    <div className="program-list">{items.map((row) => <section className="panel" key={row.id}>
      <h2>{row.name}</h2><p>{row.category} · {row.muscleGroup} · {row.difficulty}</p>
      <p>{row.instructions}</p>{row.safetyInstructions && <p>{row.safetyInstructions}</p>}
      <div className="actions">
        {row.imageUrl && <a href={row.imageUrl} target="_blank" rel="noreferrer">Image</a>}
        {row.videoUrl && <a href={row.videoUrl} target="_blank" rel="noreferrer">Video</a>}
        {editable && <button onClick={() => { save.reset(); setEditing(row); }}>Edit</button>}
        {editable && <button disabled={save.isPending} onClick={() => {
          if (!row.isActive || window.confirm(`Archive ${row.name}?`)) save.mutate({ target: row.id, input: { isActive: !row.isActive } });
        }}>{row.isActive ? 'Archive' : 'Restore'}</button>}
      </div>
    </section>)}</div>
    <More available={data.hasNextPage} loading={data.isFetchingNextPage} next={() => void data.fetchNextPage()} />
  </main>;
}

export function Workouts({ editable }: { editable: boolean }) {
  const [active, setActive] = useState('true');
  const data = usePages<Workout>('/workout-schedules', active ? { active } : undefined);
  const items = data.data?.pages.flatMap((page) => page.data) ?? [];
  return <main className="content">
    <div className="page-heading"><h1>Workout Schedules</h1>{editable && <Link className="button primary" to="/workout-schedules/new">Create schedule</Link>}</div>
    <label className="staff-form">Status<select value={active} onChange={(event) => setActive(event.target.value)}>
      <option value="true">Active</option><option value="false">Archived</option><option value="">All</option>
    </select></label>
    {data.isPending && <p role="status">Loading workouts…</p>}
    {data.isError && <p role="alert">{failure(data.error)}</p>}
    {data.isSuccess && !items.length && <p>No workout schedules match this view.</p>}
    <div className="program-list">{items.map((workout) => <article key={workout.id} className="panel">
      <h2><Link to={`/workout-schedules/${workout.id}`}>{workout.name}</Link></h2>
      <p>{workout.fitnessGoal} · {workout.difficulty}</p><p>{workout.weeks} weeks · {workout.workoutDays} days per week</p>
    </article>)}</div>
    <More available={data.hasNextPage} loading={data.isFetchingNextPage} next={() => void data.fetchNextPage()} />
  </main>;
}

export function WorkoutBuilder({ workout }: { workout?: Workout }) {
  const unsaved = useUnsavedChanges();
  const [days, setDays] = useState<Day[]>(() => workout?.days.map((day) => ({ ...day,
    exercises: day.exercises.map((entry) => ({ ...entry, order: undefined })),
  })) ?? weekdays.map((_, index) => ({ weekday: index + 1, rest: true, exercises: [] })));
  const library = usePages<Exercise>('/exercises', { active: true });
  const exercises = library.data?.pages.flatMap((page) => page.data) ?? [];
  const [copySource, setCopySource] = useState('0');
  const [copyTarget, setCopyTarget] = useState('1');
  const cache = useQueryClient();
  const navigate = useNavigate();
  const save = useMutation({
    mutationFn: async (input: Record<string, unknown>) => (await (workout
      ? api.patch<{ data: Workout }>(`/workout-schedules/${workout.id}`, input)
      : api.post<{ data: Workout }>('/workout-schedules', input))).data.data,
    onSuccess: (value) => {
      unsaved.clear();
      void cache.invalidateQueries({ queryKey: ['/workout-schedules'] });
      void cache.invalidateQueries({ queryKey: ['workout', value.id] });
      navigate(`/workout-schedules/${value.id}`, { replace: true });
    },
  });
  function editDay(index: number, update: (day: Day) => Day) {
    unsaved.mark();
    setDays((state) => state.map((day, position) => position === index ? update(day) : day));
  }
  function entryChange(dayIndex: number, index: number, values: Partial<Entry>) {
    editDay(dayIndex, (day) => ({ ...day, exercises: day.exercises.map((entry, position) => position === index ? { ...entry, ...values } : entry) }));
  }
  function move(dayIndex: number, index: number, direction: number) {
    editDay(dayIndex, (day) => {
      const entries = [...day.exercises];
      [entries[index], entries[index + direction]] = [entries[index + direction], entries[index]];
      return { ...day, exercises: entries };
    });
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (save.isPending) return;
    const values = new FormData(event.currentTarget);
    save.mutate({ ...Object.fromEntries(values), weeks: Number(values.get('weeks')), sessionMinutes: Number(values.get('sessionMinutes')), days });
  }
  return <main className="content">
    <h1>{workout ? 'Edit workout schedule' : 'Create workout schedule'}</h1>
    <form onSubmit={submit} onChange={unsaved.mark}>
      <section className="panel member-form">
        <label>Name *<input name="name" required maxLength={100} defaultValue={workout?.name} /></label>
        <label>Fitness goal *<input name="fitnessGoal" required maxLength={120} defaultValue={workout?.fitnessGoal} /></label>
        <label>Difficulty<select name="difficulty" defaultValue={workout?.difficulty ?? 'beginner'}>
          {difficulties.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
        <label>Weeks *<input name="weeks" type="number" min={1} max={104} defaultValue={workout?.weeks ?? 4} required /></label>
        <label>Session minutes *<input name="sessionMinutes" type="number" min={1} max={720} defaultValue={workout?.sessionMinutes ?? 60} required /></label>
        <label>Description<textarea name="description" maxLength={2000} defaultValue={workout?.description} /></label>
      </section>
      <div className="finance-filters">
        <label>Copy from<select value={copySource} onChange={(event) => setCopySource(event.target.value)}>
          {weekdays.map((day, index) => <option key={day} value={index}>{day}</option>)}</select></label>
        <label>Copy to<select value={copyTarget} onChange={(event) => setCopyTarget(event.target.value)}>
          {weekdays.map((day, index) => <option key={day} value={index}>{day}</option>)}</select></label>
        <button type="button" disabled={copySource === copyTarget} onClick={() => {
          const source = days[Number(copySource)];
          const target = days[Number(copyTarget)];
          if (target.exercises.length && !window.confirm(`Replace the exercises for ${weekdays[Number(copyTarget)]}?`)) return;
          editDay(Number(copyTarget), (day) => ({ ...day, rest: source.rest, exercises: source.exercises.map((exercise) => ({ ...exercise })) }));
        }}>Copy day</button>
        <More available={library.hasNextPage} loading={library.isFetchingNextPage} next={() => void library.fetchNextPage()} />
      </div>
      {library.isError && <p role="alert">{failure(library.error)}</p>}
      {days.map((day, dayIndex) => <section key={day.weekday} className="panel">
        <div className="page-heading"><h2>{weekdays[dayIndex]}</h2>
          <label className="check"><input type="checkbox" checked={day.rest} onChange={(event) => {
            const rest = event.target.checked;
            if (rest && day.exercises.length && !window.confirm('Remove the exercises and mark this as a rest day?')) return;
            editDay(dayIndex, (current) => ({ ...current, rest, exercises: rest ? [] : current.exercises }));
          }} /> Rest day</label>
        </div>
        {!day.rest && <>
          {day.exercises.map((entry, index) => <fieldset className="member-form workout-entry" key={index}>
            <legend>Exercise {index + 1}</legend>
            <label>Exercise library<select value={entry.exerciseId ?? ''} onChange={(event) => {
              const chosen = exercises.find(({ id }) => id === event.target.value);
              entryChange(dayIndex, index, { exerciseId: chosen?.id ?? null, name: chosen?.name ?? entry.name });
            }}>
              <option value="">Custom exercise</option>
              {entry.exerciseId && !exercises.some(({ id }) => id === entry.exerciseId) && <option value={entry.exerciseId}>{entry.name}</option>}
              {exercises.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
            </select></label>
            <label>Exercise name *<input value={entry.name} readOnly={Boolean(entry.exerciseId)} required maxLength={100}
              onChange={(event) => entryChange(dayIndex, index, { name: event.target.value })} /></label>
            <label>Type<select value={entry.type} onChange={(event) => {
              entryChange(dayIndex, index, event.target.value === 'time' ? { type: 'time', reps: null, seconds: 30 } : { type: 'reps', reps: 10, seconds: null });
            }}><option value="reps">Repetitions</option><option value="time">Duration</option></select></label>
            <label>Sets *<input type="number" value={entry.sets || ''} min={1} max={100} required onChange={(event) => entryChange(dayIndex, index, { sets: Number(event.target.value) })} /></label>
            {entry.type === 'reps' ? <label>Reps *<input type="number" value={entry.reps || ''} min={1} max={1000} required onChange={(event) => entryChange(dayIndex, index, { reps: Number(event.target.value) })} /></label>
              : <label>Seconds *<input type="number" value={entry.seconds || ''} min={1} max={14400} required onChange={(event) => entryChange(dayIndex, index, { seconds: Number(event.target.value) })} /></label>}
            <label>Target weight (kg)<input type="number" value={entry.weightKg ?? ''} min={0} max={1000} step=".01" onChange={(event) => entryChange(dayIndex, index, { weightKg: event.target.value === '' ? null : Number(event.target.value) })} /></label>
            <label>Rest (seconds) *<input type="number" value={entry.restSeconds} min={0} max={3600} required onChange={(event) => entryChange(dayIndex, index, { restSeconds: Number(event.target.value) })} /></label>
            <label>Trainer instructions<textarea value={entry.instructions ?? ''} maxLength={1000} onChange={(event) => entryChange(dayIndex, index, { instructions: event.target.value })} /></label>
            <div className="actions">
              <button type="button" disabled={!index} onClick={() => move(dayIndex, index, -1)}>Move up</button>
              <button type="button" disabled={index === day.exercises.length - 1} onClick={() => move(dayIndex, index, 1)}>Move down</button>
              <button type="button" onClick={() => editDay(dayIndex, (current) => ({
                ...current, exercises: current.exercises.filter((_, position) => position !== index),
              }))}>Remove</button>
            </div>
          </fieldset>)}
          <button type="button" disabled={day.exercises.length >= 25} onClick={() => editDay(dayIndex, (current) => ({
            ...current, exercises: [...current.exercises, blankExercise()],
          }))}>Add exercise</button>
        </>}
      </section>)}
      {save.isError && <p role="alert">{failure(save.error)}</p>}
      <div className="actions"><button className="primary" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save schedule'}</button>
        <Link className="button" to={workout ? `/workout-schedules/${workout.id}` : '/workout-schedules'} onClick={unsaved.confirm}>Cancel</Link></div>
    </form>
  </main>;
}

export function AssignProgram({ id, kind = 'workout', close, admin }: { id: string; kind?: 'workout' | 'meal'; close: () => void; admin: boolean }) {
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [members, setMembers] = useState<MemberOption[]>([]);
  const cache = useQueryClient();
  const nutrition = kind === 'meal';
  const path = nutrition ? 'meal-plans' : 'workout-schedules';
  const endpoint = '/members/assignment-candidates';
  const people = usePages<MemberOption>(endpoint, filters);
  const plans = usePages<{ id: string; name: string }>('/membership-plans', { active: true }, admin);
  const ages = useQuery({
    queryKey: ['age-categories'],
    queryFn: async () => (await api.get<{ data: { id: string; name: string; isActive: boolean }[] }>('/age-categories')).data.data,
  });
  const trainers = useQuery({
    queryKey: ['active-trainers'],
    queryFn: async () => (await api.get<{ data: { id: string; displayName: string }[] }>('/members/trainers')).data.data,
    enabled: admin,
  });
  const selectAll = useMutation({
    mutationFn: async () => {
      const all: MemberOption[] = [];
      let cursor: string | null | undefined;
      do {
        const { data } = await api.get<Page<MemberOption>>(endpoint, { params: { ...filters, cursor: cursor ?? undefined } });
        all.push(...data.data);
        if (all.length > 50) throw new Error('More than 50 members match. Narrow the filters or select members individually.');
        cursor = data.pagination.nextCursor;
      } while (cursor);
      return all;
    },
    onSuccess: (selected) => {
      if (selected.length && window.confirm(`Select all ${selected.length} matching members?`)) setMembers(selected);
    },
  });
  const save = useMutation({
    mutationFn: (values: Record<string, unknown>) => api.post(`/${path}/${id}/assign`, values),
    onSuccess: () => {
      void cache.invalidateQueries({ queryKey: [nutrition ? '/meal-plan-assignments' : '/workout-assignments'] });
      for (const selected of members) void cache.invalidateQueries({ queryKey: [`/members/${selected.id}/${path}`] });
      close();
    },
  });
  const candidates = people.data?.pages.flatMap((page) => page.data) ?? [];
  return <section className="panel staff-form">
    <h2>{nutrition ? 'Assign meal plan' : 'Assign workout'}</h2>
    <form onSubmit={(event) => {
      event.preventDefault();
      const fields = [...new FormData(event.currentTarget)].map(([key, value]) => [key, String(value).trim()] as const);
      setFilters(Object.fromEntries(fields.filter(([, value]) => value)));
      selectAll.reset();
    }}>
      <label>Member name or ID<input name="search" type="search" maxLength={160} /></label>
      <label>Fitness goal<input name="goal" maxLength={100} /></label>
      <label>Age category<select name="ageCategoryId"><option value="">All age categories</option>
        {ages.data?.filter(({ isActive }) => isActive).map(({ id: value, name }) => <option key={value} value={value}>{name}</option>)}
      </select></label>
      {admin && <>
        <label>Membership plan<select name="planId"><option value="">All membership plans</option>
          {plans.data?.pages.flatMap((page) => page.data).map(({ id: value, name }) => <option key={value} value={value}>{name}</option>)}
        </select></label>
        <More available={plans.hasNextPage} loading={plans.isFetchingNextPage} next={() => void plans.fetchNextPage()} />
        <label>Trainer<select name="trainerId"><option value="">All trainers</option>
          {trainers.data?.map(({ id: value, displayName }) => <option key={value} value={value}>{displayName}</option>)}
        </select></label>
      </>}
      <button disabled={selectAll.isPending}>Apply member filters</button>
    </form>
    {people.isPending && <p role="status">Loading members…</p>}
    {people.isError && <p role="alert">{failure(people.error)}</p>}
    <p>{members.length} selected</p>
    {selectAll.isError && <p role="alert">{selectAll.error.message}</p>}
    {selectAll.isSuccess && !selectAll.data.length && <p>No members match these filters.</p>}
    <button onClick={() => selectAll.mutate()} disabled={selectAll.isPending}>{selectAll.isPending ? 'Finding matching members…' : 'Select all matches'}</button>
    <ul className="assign-options">{candidates.map((member) => {
      const checked = members.some(({ id }) => member.id === id);
      return <li key={member.id}><label className="check"><input type="checkbox" checked={checked} disabled={!checked && members.length >= 50}
        onChange={() => setMembers(checked ? members.filter(({ id }) => id !== member.id) : [...members, member])} />
        {member.firstName} {member.lastName} · {member.reference}</label></li>;
    })}</ul>
    <More available={people.hasNextPage} loading={people.isFetchingNextPage} next={() => void people.fetchNextPage()} />
    {members.length > 0 && <div className="actions pagination"><button onClick={() => setMembers([])}>Clear selection</button></div>}
    <form className="pagination" onSubmit={(event) => {
      event.preventDefault();
      if (!members.length || save.isPending) return;
      const values = new FormData(event.currentTarget);
      save.mutate({
        memberIds: members.map(({ id }) => id), startDate: String(values.get('startDate')),
        endDate: String(values.get('endDate')), notes: String(values.get('notes')),
        supplemental: values.has('supplemental'), replace: values.has('replace'),
        ...(nutrition ? { reviewed: values.has('reviewed') } : {}),
      });
    }}>
      <label>Start date *<input type="date" name="startDate" required /></label>
      <label>End date (exclusive) *<input type="date" name="endDate" required /></label>
      <label>Trainer notes<textarea name="notes" maxLength={1000} /></label>
      {!nutrition && <label className="check"><input type="checkbox" name="supplemental" /> Supplemental schedule</label>}
      {nutrition && <label className="check"><input type="checkbox" name="reviewed" required /> I reviewed this plan for the selected members.</label>}
      <label className="check"><input type="checkbox" name="replace" /> Replace an overlapping primary assignment</label>
      {save.isError && <p role="alert">{failure(save.error)}</p>}
      <div className="actions"><button className="primary" disabled={!members.length || save.isPending}>Assign to selected members</button>
        <button type="button" disabled={save.isPending} onClick={close}>Cancel</button></div>
    </form>
  </section>;
}

export function WorkoutDetail({ edit, editable, actorId, admin }: { edit?: boolean; editable: boolean; actorId: string; admin: boolean }) {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const versionId = edit ? '' : params.get('version') ?? '';
  const [assign, setAssign] = useState(false);
  const query = useQuery({
    queryKey: ['workout', id, versionId],
    queryFn: async () => (await api.get<{ data: Workout }>(`/workout-schedules/${id}`, { params: { versionId: versionId || undefined } })).data.data,
  });
  const versions = usePages<{ id: string; versionNumber: number }>(`/workout-schedules/${id}/versions`);
  const pdf = useMutation({ mutationFn: () => downloadFile(`/workout-schedules/${id}/pdf`, 'fitcore-workout.pdf', { versionId: versionId || undefined }) });
  const cache = useQueryClient();
  const navigate = useNavigate();
  const action = useMutation({
    mutationFn: async (type: 'duplicate' | 'toggle') => {
      if (type === 'duplicate') {
        const result = await api.post<{ data: Workout }>(`/workout-schedules/${id}/duplicate`);
        return result.data.data.id;
      }
      if (query.data?.isActive) await api.delete(`/workout-schedules/${id}`);
      else await api.patch(`/workout-schedules/${id}`, { isActive: true });
      return undefined;
    },
    onSuccess: (newId) => {
      void cache.invalidateQueries({ queryKey: ['/workout-schedules'] });
      void cache.invalidateQueries({ queryKey: ['workout', id] });
      if (newId) navigate(`/workout-schedules/${newId}`);
    },
  });
  if (query.isPending) return <main className="content"><p role="status">Loading workout…</p></main>;
  if (query.isError) return <main className="content"><p role="alert">{failure(query.error)}</p></main>;
  const workout = query.data;
  const ownsWorkout = editable && (admin || workout.createdBy === actorId);
  if (edit && ownsWorkout) return <WorkoutBuilder workout={workout} />;
  return <main className="content workout-print">
    <h1>{workout.name}</h1><p>{workout.fitnessGoal} · {workout.difficulty} · {workout.weeks} weeks · {workout.sessionMinutes} min per session</p>
    {workout.description && <p>{workout.description}</p>}
    <div className="actions no-print">
      {ownsWorkout && <Link className="button" to={`/workout-schedules/${id}/edit`}>Edit</Link>}
      {editable && <button disabled={action.isPending} onClick={() => action.mutate('duplicate')}>Duplicate</button>}
      {ownsWorkout && <button disabled={action.isPending} onClick={() => {
        if (!workout.isActive || window.confirm(`Archive ${workout.name}?`)) action.mutate('toggle');
      }}>{workout.isActive ? 'Archive' : 'Restore'}</button>}
      {editable && workout.isActive && <button onClick={() => setAssign(!assign)}>{assign ? 'Close assignment' : 'Assign workout'}</button>}
      <button onClick={() => window.print()}>Print</button>
      <button disabled={pdf.isPending} onClick={() => pdf.mutate()}>Download PDF</button>
    </div>
    {action.isError && <p role="alert">{failure(action.error)}</p>}
    {pdf.isError && <p role="alert">{failure(pdf.error)}</p>}
    {assign && <div className="no-print pagination"><AssignProgram id={workout.id} admin={admin} close={() => setAssign(false)} /></div>}
    <div className="finance-filters no-print pagination">
      <label>Version<select value={versionId} onChange={(event) => setParams(event.target.value ? { version: event.target.value } : {})}>
        <option value="">Current</option>
        {versions.data?.pages.flatMap((page) => page.data).map((version) => <option key={version.id} value={version.id}>Version {version.versionNumber}</option>)}
      </select></label>
      <More available={versions.hasNextPage} loading={versions.isFetchingNextPage} next={() => void versions.fetchNextPage()} />
    </div>
    <p>Version {workout.versionNumber}</p>
    <div className="program-list">{workout.days.map((day) => <section className="panel" key={day.weekday}>
      <h2>{weekdays[day.weekday - 1]}</h2>
      {day.rest ? <p>Rest day</p> : <ol>{day.exercises.map((entry, index) => <li key={index}>
        <strong>{entry.name}</strong> · {entry.sets} sets · {entry.type === 'reps' ? `${entry.reps} reps` : `${entry.seconds}s`}
        {entry.weightKg != null && ` · ${entry.weightKg} kg`} · {entry.restSeconds}s rest
        {entry.instructions && <p>{entry.instructions}</p>}
      </li>)}</ol>}
    </section>)}</div>
  </main>;
}

export function WorkoutAssignments({ memberId, editable }: { memberId?: string; editable: boolean }) {
  const route = memberId ? `/members/${memberId}/workout-schedules` : '/workout-assignments';
  const assignments = usePages<Assignment>(route);
  const cache = useQueryClient();
  const [selected, setSelected] = useState<Assignment>();
  const action = useMutation({
    mutationFn: ({ row, end, notes }: { row: Assignment; end?: boolean; notes?: string }) => end
      ? api.delete(`/workout-assignments/${row.id}`) : api.patch(`/workout-assignments/${row.id}`, notes === undefined ? { useLatestVersion: true } : { notes }),
    onSuccess: () => {
      void cache.invalidateQueries({ queryKey: [route] });
      setSelected(undefined);
    },
  });
  const rows = assignments.data?.pages.flatMap((page) => page.data) ?? [];
  const body = <>
    <h2>Assigned Workouts</h2>
    {assignments.isPending && <p role="status">Loading assignments…</p>}
    {(assignments.isError || action.isError) && <p role="alert">{failure(assignments.error || action.error)}</p>}
    {assignments.isSuccess && !rows.length && <p>No workouts have been assigned.</p>}
    {selected && <form className="panel staff-form" onSubmit={(event) => {
      event.preventDefault();
      action.mutate({ row: selected, notes: String(new FormData(event.currentTarget).get('notes')) });
    }}>
      <label>Trainer notes<textarea name="notes" defaultValue={selected.notes} maxLength={1000} /></label>
      <div className="actions"><button disabled={action.isPending}>Save notes</button>
        <button type="button" disabled={action.isPending} onClick={() => setSelected(undefined)}>Cancel</button></div>
    </form>}
    {rows.length > 0 && <div className="table-wrap"><table>
      <caption className="sr-only">Workout assignments</caption>
      <thead><tr>{!memberId && <th>Member</th>}<th>Schedule</th><th>Version</th><th>Period</th><th>Status</th>{editable && <th>Actions</th>}</tr></thead>
      <tbody>{rows.map((row) => <tr key={row.id}>
        {!memberId && <td>{row.memberName}</td>}
        <td><Link to={`/workout-schedules/${row.scheduleId}?version=${row.versionId}`}>{row.scheduleName}</Link></td>
        <td>{row.versionNumber}</td><td>{row.startDate} to {row.endDate}</td><td>{row.isEnded ? 'Ended' : row.supplemental ? 'Supplemental' : 'Primary'}</td>
        {editable && <td>{!row.isEnded && <div className="actions">
          <button disabled={action.isPending} onClick={() => setSelected(row)}>Edit notes</button>
          <button disabled={action.isPending} onClick={() => {
            if (window.confirm('Update this assignment to the latest workout version?')) action.mutate({ row });
          }}>Use latest</button>
          <button disabled={action.isPending} onClick={() => {
            if (window.confirm('End this workout assignment?')) action.mutate({ row, end: true });
          }}>End assignment</button>
        </div>}</td>}
      </tr>)}</tbody>
    </table></div>}
    <More available={assignments.hasNextPage} loading={assignments.isFetchingNextPage} next={() => void assignments.fetchNextPage()} />
  </>;
  return memberId ? <section>{body}</section> : <main className="content">{body}</main>;
}
