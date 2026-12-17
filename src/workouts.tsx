import { Guide, NoMatches } from './components/guide';
import { RowEdit, RowDelete } from './components/ui/row-actions';
import { useWriteMutation } from './use-write-mutation';
import { RecordUnavailable } from './components/record-unavailable';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { api } from './config';
import { useUnsavedChanges } from './use-unsaved-changes';
import { downloadFile, useBusinessDefaults, usePages } from './api-ui';
import { TableContainer, Table, TableCaption, TableHeader, TableRow, TableHead, TableBody, TableCell } from './components/ui/table';
import { Textarea } from './components/ui/textarea';
import { NativeSelect } from './components/ui/native-select';
import { Input } from './components/ui/input';
import { Card } from './components/ui/card';
import { Button } from './components/ui/button';
import { ConfirmAction } from './components/ui/alert-dialog';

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
  return available ? <Button variant="outline" type="button" disabled={loading} className="pagination" onClick={next}>{loading ? 'Loading…' : 'Load more'}</Button> : null;
}

export function ExerciseLibrary({ editable }: { editable: boolean }) {
  const cache = useQueryClient();
  const data = usePages<Exercise>('/exercises');
  const [editing, setEditing] = useState<Exercise | 'new'>();
  const exercise = typeof editing === 'object' ? editing : undefined;
  const save = useWriteMutation({
    successMessage: ({ target }) => target ? 'Exercise updated.' : 'Exercise created.',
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
    <div className="page-heading"><h1>Exercise Library</h1>{editable && <Button onClick={() => { save.reset(); setEditing('new'); }}>Add exercise</Button>}</div>
    {editing && <Card as="section" className="staff-form">
      <h2>{exercise ? 'Edit exercise' : 'New exercise'}</h2>
      <form key={exercise?.id ?? 'new'} onSubmit={submit}>
        {fields.map(([key, label, limit], index) => <label key={key}>{label}{index < 3 ? ' *' : ''}
          <Input name={key} type={key.endsWith('Url') ? 'url' : 'text'} maxLength={limit} defaultValue={exercise?.[key] ?? ''} required={index < 3} />
        </label>)}
        <label>Difficulty<NativeSelect name="difficulty" defaultValue={exercise?.difficulty ?? 'beginner'}>
          {difficulties.map((value) => <option key={value} value={value}>{value}</option>)}
        </NativeSelect></label>
        <label>Instructions *<Textarea name="instructions" required maxLength={2000} defaultValue={exercise?.instructions} /></label>
        <label>Safety instructions<Textarea name="safetyInstructions" maxLength={1000} defaultValue={exercise?.safetyInstructions} /></label>
        <div className="actions"><Button type="submit" disabled={save.isPending}>Save exercise</Button>
          <Button variant="outline" type="button" disabled={save.isPending} onClick={() => setEditing(undefined)}>Cancel</Button></div>
      </form>
    </Card>}
    {(data.isError || save.isError) && <p role="alert">{failure(data.error || save.error)}</p>}
    {data.isPending && <p role="status">Loading exercises…</p>}
    {data.isSuccess && !items.length && !editing && <Guide title="Build your exercise library"
      steps={['Add an exercise and its instructions.', 'Group exercises into a weekly schedule.', 'Assign the schedule to members.']}>
      Save movements once so trainers can reuse them across schedules. Use Add exercise to enter your first movement.
    </Guide>}
    {items.length > 0 && editable && !editing && <p>Use these exercises to <Link to="/workout-schedules/new">build a workout schedule</Link>.</p>}
    <div className="program-list">{items.map((row) => <Card as="section" key={row.id}>
      <h2>{row.name}</h2><p>{row.category} · {row.muscleGroup} · {row.difficulty}</p>
      <p>{row.instructions}</p>{row.safetyInstructions && <p>{row.safetyInstructions}</p>}
      <div className="actions">
        {row.imageUrl && <a href={row.imageUrl} target="_blank" rel="noreferrer">Image</a>}
        {row.videoUrl && <a href={row.videoUrl} target="_blank" rel="noreferrer">Video</a>}
        {editable && <Button variant="outline" onClick={() => { save.reset(); setEditing(row); }}>Edit</Button>}
        {editable && (row.isActive
          ? <ConfirmAction label="Archive" title={`Archive ${row.name}?`}
              description="The exercise will move to Archived. You can restore it later."
              destructive disabled={save.isPending} onConfirm={() => save.mutate({ target: row.id, input: { isActive: false } })} />
          : <Button variant="outline" disabled={save.isPending} onClick={() => save.mutate({ target: row.id, input: { isActive: true } })}>Restore</Button>)}
      </div>
    </Card>)}</div>
    <More available={data.hasNextPage} loading={data.isFetchingNextPage} next={() => void data.fetchNextPage()} />
  </main>;
}

export function Workouts({ editable }: { editable: boolean }) {
  const [active, setActive] = useState('true');
  const data = usePages<Workout>('/workout-schedules', active ? { active } : undefined);
  const items = data.data?.pages.flatMap((page) => page.data) ?? [];
  return <main className="content">
    <div className="page-heading"><h1>Workout Schedules</h1>{editable && <Button asChild><Link to="/workout-schedules/new">Create schedule</Link></Button>}</div>
    <label className="staff-form">Status<NativeSelect value={active} onChange={(event) => setActive(event.target.value)}>
      <option value="true">Active</option><option value="false">Archived</option><option value="">All</option>
    </NativeSelect></label>
    {data.isPending && <p role="status">Loading workouts…</p>}
    {data.isError && <p role="alert">{failure(data.error)}</p>}
    {data.isSuccess && !items.length && (active === 'false' ? <NoMatches subject="schedules" reset={() => setActive('')} /> :
      <Guide title="Build a weekly workout" link={['/exercises', 'Exercise library']}>
        Choose Create schedule to plan training and rest days. Use custom exercises or save movements in the exercise library to reuse them.
      </Guide>)}
    {items.length > 0 && editable && <p>Open a schedule to edit it or <Link to="/workout-assignments">assign workouts to members</Link>.</p>}
    <div className="program-list">{items.map((workout) => <Card as="article" key={workout.id}>
      <h2><Link to={`/workout-schedules/${workout.id}`}>{workout.name}</Link></h2>
      <p>{workout.fitnessGoal} · {workout.difficulty}</p><p>{workout.weeks} weeks · {workout.workoutDays} days per week</p>
    </Card>)}</div>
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
  const save = useWriteMutation({
    successMessage: workout ? 'Workout schedule updated.' : 'Workout schedule created.',
    mutationFn: async (input: Record<string, unknown>) => (await (workout
      ? api.patch<{ data: Workout }>(`/workout-schedules/${workout.id}`, input)
      : api.post<{ data: Workout }>('/workout-schedules', input))).data.data,
    onSuccess: (value) => {
      unsaved.clear();
      void cache.invalidateQueries({ queryKey: ['/workout-schedules'] });
      void cache.invalidateQueries({ queryKey: ['workout', value.id] });
      navigate('/workout-schedules', { replace: true });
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
    {!workout && library.isSuccess && !exercises.length && <Guide title="Plan a training day" link={['/exercises', 'Open exercise library']}>Clear Rest day on a training day, then choose Add exercise. Enter a custom movement or save one in the library to reuse it.</Guide>}
    <h1>{workout ? 'Edit workout schedule' : 'Create workout schedule'}</h1>
    <form onSubmit={submit} onChange={unsaved.mark}>
      <Card as="section" className="member-form">
        <label>Name *<Input name="name" required maxLength={100} defaultValue={workout?.name} /></label>
        <label>Fitness goal *<Input name="fitnessGoal" required maxLength={120} defaultValue={workout?.fitnessGoal} /></label>
        <label>Difficulty<NativeSelect name="difficulty" defaultValue={workout?.difficulty ?? 'beginner'}>
          {difficulties.map((value) => <option key={value} value={value}>{value}</option>)}</NativeSelect></label>
        <label>Weeks *<Input name="weeks" type="number" min={1} max={104} defaultValue={workout?.weeks ?? 4} required /></label>
        <label>Session minutes *<Input name="sessionMinutes" type="number" min={1} max={720} defaultValue={workout?.sessionMinutes ?? 60} required /></label>
        <label>Description<Textarea name="description" maxLength={2000} defaultValue={workout?.description} /></label>
      </Card>
      <div className="finance-filters">
        <label>Copy from<NativeSelect value={copySource} onChange={(event) => setCopySource(event.target.value)}>
          {weekdays.map((day, index) => <option key={day} value={index}>{day}</option>)}</NativeSelect></label>
        <label>Copy to<NativeSelect value={copyTarget} onChange={(event) => setCopyTarget(event.target.value)}>
          {weekdays.map((day, index) => <option key={day} value={index}>{day}</option>)}</NativeSelect></label>
        <Button variant="outline" type="button" disabled={copySource === copyTarget} onClick={() => {
          const source = days[Number(copySource)];
          const target = days[Number(copyTarget)];
          if (target.exercises.length && !window.confirm(`Replace the exercises for ${weekdays[Number(copyTarget)]}?`)) return;
          editDay(Number(copyTarget), (day) => ({ ...day, rest: source.rest, exercises: source.exercises.map((exercise) => ({ ...exercise })) }));
        }}>Copy day</Button>
        <More available={library.hasNextPage} loading={library.isFetchingNextPage} next={() => void library.fetchNextPage()} />
      </div>
      {library.isError && <p role="alert">{failure(library.error)}</p>}
      {days.map((day, dayIndex) => <Card as="section" key={day.weekday}>
        <div className="page-heading"><h2>{weekdays[dayIndex]}</h2>
          <label className="check"><Input type="checkbox" checked={day.rest} onChange={(event) => {
            const rest = event.target.checked;
            if (rest && day.exercises.length && !window.confirm('Remove the exercises and mark this as a rest day?')) return;
            editDay(dayIndex, (current) => ({ ...current, rest, exercises: rest ? [] : current.exercises }));
          }} /> Rest day</label>
        </div>
        {!day.rest && <>
          {day.exercises.map((entry, index) => <fieldset className="member-form workout-entry" key={index}>
            <legend>Exercise {index + 1}</legend>
            <label>Exercise library<NativeSelect value={entry.exerciseId ?? ''} onChange={(event) => {
              const chosen = exercises.find(({ id }) => id === event.target.value);
              entryChange(dayIndex, index, { exerciseId: chosen?.id ?? null, name: chosen?.name ?? entry.name });
            }}>
              <option value="">Custom exercise</option>
              {entry.exerciseId && !exercises.some(({ id }) => id === entry.exerciseId) && <option value={entry.exerciseId}>{entry.name}</option>}
              {exercises.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
            </NativeSelect></label>
            <label>Exercise name *<Input value={entry.name} readOnly={Boolean(entry.exerciseId)} required maxLength={100}
              onChange={(event) => entryChange(dayIndex, index, { name: event.target.value })} /></label>
            <label>Type<NativeSelect value={entry.type} onChange={(event) => {
              entryChange(dayIndex, index, event.target.value === 'time' ? { type: 'time', reps: null, seconds: 30 } : { type: 'reps', reps: 10, seconds: null });
            }}><option value="reps">Repetitions</option><option value="time">Duration</option></NativeSelect></label>
            <label>Sets *<Input type="number" value={entry.sets || ''} min={1} max={100} required onChange={(event) => entryChange(dayIndex, index, { sets: Number(event.target.value) })} /></label>
            {entry.type === 'reps' ? <label>Reps *<Input type="number" value={entry.reps || ''} min={1} max={1000} required onChange={(event) => entryChange(dayIndex, index, { reps: Number(event.target.value) })} /></label>
              : <label>Seconds *<Input type="number" value={entry.seconds || ''} min={1} max={14400} required onChange={(event) => entryChange(dayIndex, index, { seconds: Number(event.target.value) })} /></label>}
            <label>Target weight (kg)<Input type="number" value={entry.weightKg ?? ''} min={0} max={1000} step=".01" onChange={(event) => entryChange(dayIndex, index, { weightKg: event.target.value === '' ? null : Number(event.target.value) })} /></label>
            <label>Rest (seconds) *<Input type="number" value={entry.restSeconds} min={0} max={3600} required onChange={(event) => entryChange(dayIndex, index, { restSeconds: Number(event.target.value) })} /></label>
            <label>Trainer instructions<Textarea value={entry.instructions ?? ''} maxLength={1000} onChange={(event) => entryChange(dayIndex, index, { instructions: event.target.value })} /></label>
            <div className="actions">
              <Button variant="outline" type="button" disabled={!index} onClick={() => move(dayIndex, index, -1)}>Move up</Button>
              <Button variant="outline" type="button" disabled={index === day.exercises.length - 1} onClick={() => move(dayIndex, index, 1)}>Move down</Button>
              <Button variant="outline" type="button" onClick={() => editDay(dayIndex, (current) => ({
                ...current, exercises: current.exercises.filter((_, position) => position !== index),
              }))}>Remove</Button>
            </div>
          </fieldset>)}
          <Button variant="outline" type="button" disabled={day.exercises.length >= 25} onClick={() => editDay(dayIndex, (current) => ({
            ...current, exercises: [...current.exercises, blankExercise()],
          }))}>Add exercise</Button>
        </>}
      </Card>)}
      {save.isError && <p role="alert">{failure(save.error)}</p>}
      <div className="actions"><Button type="submit" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save schedule'}</Button>
        <Button asChild variant="outline"><Link to={workout ? `/workout-schedules/${workout.id}` : '/workout-schedules'} onClick={unsaved.confirm}>Cancel</Link></Button></div>
    </form>
  </main>;
}

export function AssignmentDesk({ meal = false, empty }: { meal?: boolean; empty: boolean }) {
  const path = meal ? '/meal-plans' : '/workout-schedules';
  const library = '/foods';
  const template = meal ? 'meal plan' : 'schedule';
  const programs = usePages<{ id: string; name: string }>(path, { active: 'true' });
  const choices = programs.data?.pages.flatMap((page) => page.data) ?? [];
  const needsProgram = programs.isSuccess && !choices.length;
  const source = usePages<{ id: string }>(library, { active: true }, needsProgram && meal);
  const [selected, setSelected] = useState('');
  const program = choices.find((item) => item.id === selected);
  const reset = () => setSelected('');
  if (programs.isPending || (needsProgram && meal && source.isPending)) return <p role="status">Checking available {template}s...</p>;
  if (programs.isError || (needsProgram && meal && source.isError)) return <p role="alert">
    {failure(programs.error ?? source.error)} <Button variant="outline" onClick={() => void (programs.isError ? programs : source).refetch()}>Retry</Button>
  </p>;
  const ready = !meal || Boolean(source.data?.pages[0].data.length);
  const steps = meal ? ['Add foods with serving sizes and nutrients.', 'Build a weekly meal plan from those foods.', 'Choose members, review the plan and set the dates.']
    : ['Create a schedule with training and rest days.', 'Add custom exercises or choose library exercises.', 'Choose members and set the start and end dates.'];
  if (needsProgram) return <Guide title={ready ? 'Create a ' + template + ' to assign' : 'Start with the food library'}
    steps={steps} link={meal ? [path, 'View meal plans'] : ['/exercises', 'Exercise library']}
    actions={<Button asChild><Link to={ready ? path + '/new' : library}>{ready ? 'Create ' + template : 'Open food library'}</Link></Button>}>
    {meal ? 'An assignment gives members a meal plan for a specific period. Track their dates and update instructions here.'
      : 'Give one or more members a workout schedule. Once assigned, you can see who follows it, check dates and update trainer notes here.'}
  </Guide>;
  return <>
    {!empty && <p>Choose a {template} to start a new assignment, or review dates and update notes below.</p>}
    <div className="assignment-picker">
      <label>{meal ? 'Meal plan' : 'Workout schedule'}
        <NativeSelect value={selected} disabled={Boolean(program)} onChange={(event) => setSelected(event.target.value)}>
          <option value="">Select a {template}</option>
          {choices.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </NativeSelect>
      </label>
      {program && <Button asChild variant="outline"><Link target="_blank" rel="noopener" to={path + '/' + program.id}>Review {template} in new tab</Link></Button>}
      {!program && <>
        <More available={programs.hasNextPage} loading={programs.isFetchingNextPage} next={() => void programs.fetchNextPage()} />
        <Button asChild variant="outline"><Link to={path + '/new'}>Create {template}</Link></Button>
      </>}
    </div>
    {program ? <div className="assignment-editor">
      <AssignProgram kind={meal ? 'meal' : 'workout'} id={program.id} admin close={reset} />
    </div> : empty && <Guide title={meal ? 'Assign a meal plan to members' : 'Assign a workout to members'} steps={['Choose a ' + template + ' above.', 'Select one or more active members.', 'Set the dates and confirm the assignment.']} link={[path, 'Review ' + template + 's']}>
      {meal ? 'Keep track of who follows each plan, when it ends and any special instructions.' :
        'Track who follows each schedule, which version they use and when their training period ends.'}
    </Guide>}
  </>;
}

export function AssignProgram({ id, kind = 'workout', close, admin }: { id: string; kind?: 'workout' | 'meal'; close: () => void; admin: boolean }) {
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [members, setMembers] = useState<MemberOption[]>([]);
  const cache = useQueryClient();
  const { today } = useBusinessDefaults();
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
  const save = useWriteMutation({
    successMessage: nutrition ? 'Meal plan assigned.' : 'Workout assigned.',
    mutationFn: (values: Record<string, unknown>) => api.post(`/${path}/${id}/assign`, values),
    onSuccess: () => {
      void cache.invalidateQueries({ queryKey: [nutrition ? '/meal-plan-assignments' : '/workout-assignments'] });
      for (const selected of members) void cache.invalidateQueries({ queryKey: [`/members/${selected.id}/${path}`] });
      close();
    },
  });
  const candidates = people.data?.pages.flatMap((page) => page.data) ?? [];
  return <Card as="section" className="staff-form">
    <h2>{nutrition ? 'Assign meal plan' : 'Assign workout'}</h2>
    <form onSubmit={(event) => {
      event.preventDefault();
      const fields = [...new FormData(event.currentTarget)].map(([key, value]) => [key, String(value).trim()] as const);
      setFilters(Object.fromEntries(fields.filter(([, value]) => value)));
      selectAll.reset();
    }}>
      <label>Member name or ID<Input name="search" type="search" maxLength={160} /></label>
      <details><summary>More member filters</summary><div className="assignment-filters">
      <label>Fitness goal<Input name="goal" maxLength={100} /></label>
      <label>Age category<NativeSelect name="ageCategoryId"><option value="">All age categories</option>
        {ages.data?.filter(({ isActive }) => isActive).map(({ id: value, name }) => <option key={value} value={value}>{name}</option>)}
      </NativeSelect></label>
      {admin && <>
        <label>Membership plan<NativeSelect name="planId"><option value="">All membership plans</option>
          {plans.data?.pages.flatMap((page) => page.data).map(({ id: value, name }) => <option key={value} value={value}>{name}</option>)}
        </NativeSelect></label>
        <More available={plans.hasNextPage} loading={plans.isFetchingNextPage} next={() => void plans.fetchNextPage()} />
        <label>Trainer<NativeSelect name="trainerId"><option value="">All trainers</option>
          {trainers.data?.map(({ id: value, displayName }) => <option key={value} value={value}>{displayName}</option>)}
        </NativeSelect></label>
      </>}
      </div></details>
      <Button variant="outline" type="submit" disabled={selectAll.isPending}>Find members</Button>
      {Object.keys(filters).length > 0 && <Button variant="outline" type="reset" onClick={() => { setFilters({}); selectAll.reset(); }}>Clear filters</Button>}
    </form>
    {people.isPending && <p role="status">Loading members…</p>}
    {people.isError && <p role="alert">{failure(people.error)}</p>}
    {people.isSuccess && !candidates.length && (Object.keys(filters).length ? <p>No active members match. Clear the filters to see everyone.</p>
      : <p>No eligible members. <Link to="/members">Review active members</Link> or <Link to="/members/new">add a member</Link>.</p>)}
    <p>{members.length} selected{members.length > 0 && ' - ' + members.map((member) => member.reference).join(', ')}</p>
    {selectAll.isError && <p role="alert">{selectAll.error.message}</p>}

    <Button variant="outline" onClick={() => selectAll.mutate()} disabled={!candidates.length || selectAll.isPending}>{selectAll.isPending ? 'Finding matching members…' : 'Select all matches'}</Button>
    <ul className="assign-options">{candidates.map((member) => {
      const checked = members.some(({ id }) => member.id === id);
      return <li key={member.id}><label className="check"><Input type="checkbox" checked={checked} disabled={!checked && members.length >= 50}
        onChange={() => setMembers(checked ? members.filter(({ id }) => id !== member.id) : [...members, member])} />
        {member.firstName} {member.lastName} · {member.reference}</label></li>;
    })}</ul>
    <More available={people.hasNextPage} loading={people.isFetchingNextPage} next={() => void people.fetchNextPage()} />
    {members.length > 0 && <div className="actions pagination"><Button variant="outline" onClick={() => setMembers([])}>Clear selection</Button></div>}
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
      <label>Start date *<Input type="date" name="startDate" defaultValue={today} required /></label>
      <label>End date (first day off the plan) *<Input type="date" name="endDate" required /></label>
      <label>Trainer notes<Textarea name="notes" maxLength={1000} /></label>
      {!nutrition && <label className="check"><Input type="checkbox" name="supplemental" /> Supplemental schedule</label>}
      {nutrition && <label className="check"><Input type="checkbox" name="reviewed" required /> I reviewed this plan for the selected members.</label>}
      <label className="check"><Input type="checkbox" name="replace" /> Replace an overlapping primary assignment</label>
      {save.isError && <p role="alert">{failure(save.error)}</p>}
      <div className="actions"><Button type="submit" disabled={!members.length || save.isPending}>Assign to selected members</Button>
        <Button variant="outline" type="button" disabled={save.isPending} onClick={close}>Cancel</Button></div>
    </form>
  </Card>;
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
  const action = useWriteMutation({
    successMessage: (type) => type === 'duplicate' ? 'Workout duplicated.' : 'Workout status updated.',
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
      if (newId || query.data?.isActive) navigate('/workout-schedules', { replace: true });
    },
  });
  if (query.isPending) return <main className="content"><p role="status">Loading workout…</p></main>;
  if (query.isError) return <RecordUnavailable title="Workout schedule" error={query.error} returnTo="/workout-schedules"
    returnLabel="Back to workout schedules" retry={() => void query.refetch()} />;
  const workout = query.data;
  const ownsWorkout = editable && (admin || workout.createdBy === actorId);
  if (edit && ownsWorkout) return <WorkoutBuilder workout={workout} />;
  return <main className="content workout-print">
    <h1>{workout.name}</h1><p>{workout.fitnessGoal} · {workout.difficulty} · {workout.weeks} weeks · {workout.sessionMinutes} min per session</p>
    {workout.description && <p>{workout.description}</p>}
    <div className="actions no-print">
      {ownsWorkout && <Button asChild variant="outline"><Link to={`/workout-schedules/${id}/edit`}>Edit</Link></Button>}
      {editable && <Button variant="outline" disabled={action.isPending} onClick={() => action.mutate('duplicate')}>Duplicate</Button>}
      {ownsWorkout && (workout.isActive
        ? <ConfirmAction label="Archive" title={`Archive ${workout.name}?`}
            description="The workout will move to Archived. You can restore it later."
            destructive disabled={action.isPending} onConfirm={() => action.mutate('toggle')} />
        : <Button variant="outline" disabled={action.isPending} onClick={() => action.mutate('toggle')}>Restore</Button>)}
      {editable && workout.isActive && <Button variant="outline" onClick={() => setAssign(!assign)}>{assign ? 'Close assignment' : 'Assign workout'}</Button>}
      <Button variant="outline" onClick={() => window.print()}>Print</Button>
      <Button variant="outline" disabled={pdf.isPending} onClick={() => pdf.mutate()}>Download PDF</Button>
    </div>
    {action.isError && <p role="alert">{failure(action.error)}</p>}
    {pdf.isError && <p role="alert">{failure(pdf.error)}</p>}
    {assign && <div className="no-print pagination"><AssignProgram id={workout.id} admin={admin} close={() => setAssign(false)} /></div>}
    <div className="finance-filters no-print pagination">
      <label>Version<NativeSelect value={versionId} onChange={(event) => setParams(event.target.value ? { version: event.target.value } : {})}>
        <option value="">Current</option>
        {versions.data?.pages.flatMap((page) => page.data).map((version) => <option key={version.id} value={version.id}>Version {version.versionNumber}</option>)}
      </NativeSelect></label>
      <More available={versions.hasNextPage} loading={versions.isFetchingNextPage} next={() => void versions.fetchNextPage()} />
    </div>
    <p>Version {workout.versionNumber}</p>
    <div className="program-list">{workout.days.map((day) => <Card as="section" key={day.weekday}>
      <h2>{weekdays[day.weekday - 1]}</h2>
      {day.rest ? <p>Rest day</p> : <ol>{day.exercises.map((entry, index) => <li key={index}>
        <strong>{entry.name}</strong> · {entry.sets} sets · {entry.type === 'reps' ? `${entry.reps} reps` : `${entry.seconds}s`}
        {entry.weightKg != null && ` · ${entry.weightKg} kg`} · {entry.restSeconds}s rest
        {entry.instructions && <p>{entry.instructions}</p>}
      </li>)}</ol>}
    </Card>)}</div>
  </main>;
}

export function WorkoutAssignments({ memberId, editable }: { memberId?: string; editable: boolean }) {
  const route = memberId ? `/members/${memberId}/workout-schedules` : '/workout-assignments';
  const assignments = usePages<Assignment>(route);
  const cache = useQueryClient();
  const [selected, setSelected] = useState<Assignment>();
  const action = useWriteMutation({
    successMessage: ({ end }) => end ? 'Workout assignment ended.' : 'Workout assignment updated.',
    mutationFn: ({ row, end, notes }: { row: Assignment; end?: boolean; notes?: string }) => end
      ? api.delete(`/workout-assignments/${row.id}`) : api.patch(`/workout-assignments/${row.id}`, notes === undefined ? { useLatestVersion: true } : { notes }),
    onSuccess: () => {
      void cache.invalidateQueries({ queryKey: [route] });
      setSelected(undefined);
    },
  });
  const rows = assignments.data?.pages.flatMap((page) => page.data) ?? [];
  const body = <>
    {memberId ? <h2>Assigned Workouts</h2> : <h1>Assigned Workouts</h1>}
    {!memberId && editable && assignments.isSuccess && <AssignmentDesk empty={!rows.length} />}
    {assignments.isPending && <p role="status">Loading assignments…</p>}
    {(assignments.isError || action.isError) && <p role="alert">{failure(assignments.error || action.error)}</p>}
    {assignments.isSuccess && !rows.length && (memberId || !editable) && <Guide title="No workouts assigned" link={editable ? ['/workout-assignments', 'Assign a workout'] : undefined}>Choose a workout schedule and select this member to track their training dates here.</Guide>}
    {selected && <form className="panel staff-form" onSubmit={(event) => {
      event.preventDefault();
      action.mutate({ row: selected, notes: String(new FormData(event.currentTarget).get('notes')) });
    }}>
      <label>Trainer notes<Textarea name="notes" defaultValue={selected.notes} maxLength={1000} /></label>
      <div className="actions"><Button variant="outline" type="submit" disabled={action.isPending}>Save notes</Button>
        <Button variant="outline" type="button" disabled={action.isPending} onClick={() => setSelected(undefined)}>Cancel</Button></div>
    </form>}
    {rows.length > 0 && <TableContainer><Table>
      <TableCaption className="sr-only">Workout assignments</TableCaption>
      <TableHeader><TableRow>{!memberId && <TableHead>Member</TableHead>}<TableHead>Schedule</TableHead><TableHead>Version</TableHead><TableHead>Period</TableHead><TableHead>Status</TableHead>{editable && <TableHead>Actions</TableHead>}</TableRow></TableHeader>
      <TableBody>{rows.map((row) => <TableRow key={row.id}>
        {!memberId && <TableCell>{row.memberName}</TableCell>}
        <TableCell><Link to={`/workout-schedules/${row.scheduleId}?version=${row.versionId}`}>{row.scheduleName}</Link></TableCell>
        <TableCell>{row.versionNumber}</TableCell><TableCell>{row.startDate} to {row.endDate}</TableCell><TableCell>{row.isEnded ? 'Ended' : row.supplemental ? 'Supplemental' : 'Primary'}</TableCell>
        {editable && <TableCell>{!row.isEnded && <div className="actions">
          <RowEdit name={'notes for ' + row.scheduleName} disabled={action.isPending} onClick={() => setSelected(row)} />
          <ConfirmAction label="Use latest" title="Use the latest workout version?"
            description="This assignment will switch to the latest version of the workout."
            disabled={action.isPending} onConfirm={() => action.mutate({ row })} />
          <RowDelete label="End assignment" name={row.scheduleName + ' for ' + row.memberName}
            description="This will mark the assignment as ended."
            disabled={action.isPending} onConfirm={() => action.mutate({ row, end: true })} />
        </div>}</TableCell>}
      </TableRow>)}</TableBody>
    </Table></TableContainer>}
    <More available={assignments.hasNextPage} loading={assignments.isFetchingNextPage} next={() => void assignments.fetchNextPage()} />
  </>;
  return memberId ? <section>{body}</section> : <main className="content">{body}</main>;
}
