import { Guide, NoMatches } from './components/guide';
import { RowEdit, RowDelete } from './components/ui/row-actions';
import { useWriteMutation } from './use-write-mutation';
import { RecordUnavailable } from './components/record-unavailable';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { api } from './config';
import { AssignmentDesk, AssignProgram } from './workouts';
import { downloadFile, usePages } from './api-ui';
import { useUnsavedChanges } from './use-unsaved-changes';
import { TableContainer, Table, TableCaption, TableHeader, TableRow, TableHead, TableBody, TableCell } from './components/ui/table';
import { NativeSelect } from './components/ui/native-select';
import { Textarea } from './components/ui/textarea';
import { Input } from './components/ui/input';
import { Card } from './components/ui/card';
import { Button } from './components/ui/button';
import { ConfirmAction } from './components/ui/alert-dialog';

const nutrients = [['calories', 'Calories'], ['protein', 'Protein (g)'], ['carbohydrates', 'Carbohydrates (g)'], ['fat', 'Fat (g)']] as const;
const weekdayNames = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const mealTypes = ['Early morning', 'Breakfast', 'Morning snack', 'Lunch', 'Evening snack', 'Pre-workout meal', 'Post-workout meal', 'Dinner', 'Before-bed meal'];
type Totals = Record<typeof nutrients[number][0], number>;
type Food = Totals & { id: string; name: string; category: string; servingSize: number; servingUnit: string; fiber?: number; allergens?: string; notes?: string; isActive: boolean };
type FoodEntry = { foodId: string; servings: number; preparation?: string; alternatives?: string; name?: string } & Partial<Totals>;
type Meal = { type: string; items: FoodEntry[]; totals?: Totals };
type Day = { weekday: number; meals: Meal[]; totals?: Totals };
type Plan = {
  id: string; name: string; description?: string; fitnessGoal: string; duration: number; durationUnit: string;
  dietaryPreference: string; restrictive: boolean; targetCalories: number; targetProtein: number;
  targetCarbohydrates: number; targetFat: number; isActive: boolean; createdBy: string; versionNumber: number;
  days: Day[]; average: Totals;
};

function problem(error: unknown) {
  if (isAxiosError(error)) {
    const result = error.response?.data;
    if (Array.isArray(result?.errors) && result.errors.length) return result.errors.join('. ');
    if (typeof result?.message === 'string') return result.message;
  }
  return 'FitCore could not complete the nutrition request.';
}

function NutritionTotals({ values }: { values: Partial<Totals> }) {
  return <dl className="nutrition-totals">{nutrients.map(([key, label]) =>
    <div key={key}><dt>{label}</dt><dd>{values[key]?.toLocaleString(undefined, { maximumFractionDigits: 2 }) ?? '0'}</dd></div>)}</dl>;
}

export function FoodLibrary({ editable }: { editable: boolean }) {
  const data = usePages<Food>('/foods');
  const cache = useQueryClient();
  const [selection, setSelection] = useState<Food | 'new'>();
  const selected = typeof selection === 'object' ? selection : undefined;
  const save = useWriteMutation({
    successMessage: ({ id }) => id ? 'Food updated.' : 'Food created.',
    mutationFn: ({ id, input }: { id?: string; input: Record<string, unknown> }) =>
      id ? api.patch(`/foods/${id}`, input) : api.post('/foods', input),
    onSuccess: () => {
      void cache.invalidateQueries({ queryKey: ['/foods'] });
      setSelection(undefined);
    },
  });
  const rows = data.data?.pages.flatMap((page) => page.data) ?? [];
  return <main className="content">
    <div className="page-heading"><h1>Food Library</h1>{editable && <Button onClick={() => { save.reset(); setSelection('new'); }}>Add food</Button>}</div>
    {selection && <Card as="section" className="staff-form">
      <h2>{selected ? 'Edit food' : 'New food'}</h2>
      <form key={selected?.id ?? 'new'} onSubmit={(event) => {
        event.preventDefault();
        if (save.isPending) return;
        const form = new FormData(event.currentTarget);
        const input: Record<string, unknown> = Object.fromEntries(form);
        for (const key of ['servingSize', 'fiber', ...nutrients.map(([key]) => key)]) {
          input[key] = form.get(key) === '' && key === 'fiber' ? null : Number(form.get(key));
        }
        save.mutate({ id: selected?.id, input });
      }}>
        <label>Name *<Input name="name" required maxLength={100} defaultValue={selected?.name} /></label>
        <label>Category *<Input name="category" required maxLength={80} defaultValue={selected?.category} /></label>
        <label>Serving size *<Input name="servingSize" type="number" min={.01} step=".01" max={10000} required defaultValue={selected?.servingSize} /></label>
        <label>Serving unit *<Input name="servingUnit" required maxLength={25} defaultValue={selected?.servingUnit} /></label>
        {nutrients.map(([key, label]) => <label key={key}>{label} per serving *<Input name={key} type="number"
          min={0} max={key === 'calories' ? 20000 : 10000} step=".01" required defaultValue={selected?.[key] ?? 0} /></label>)}
        <label>Fiber (g) per serving<Input name="fiber" type="number" min={0} max={10000} step=".01" defaultValue={selected?.fiber} /></label>
        <label>Allergens (comma-separated)<Input name="allergens" maxLength={500} defaultValue={selected?.allergens} /></label>
        <label>Notes<Textarea name="notes" maxLength={800} defaultValue={selected?.notes} /></label>
        <div className="actions"><Button type="submit" disabled={save.isPending}>Save food</Button>
          <Button variant="outline" type="button" disabled={save.isPending} onClick={() => setSelection(undefined)}>Cancel</Button></div>
      </form>
    </Card>}
    {(data.isError || save.isError) && <p role="alert">{problem(data.error || save.error)}</p>}
    {data.isPending && <p role="status">Loading foods…</p>}
    {data.isSuccess && !rows.length && !selection && <Guide title="Build your food library"
      steps={['Add a food and its serving size.', 'Combine foods into daily meals.', 'Assign the weekly plan to members.']}>
      Choose Add food to record calories and nutrients per serving. Meal plans use these values to calculate daily totals.
    </Guide>}
    {rows.length > 0 && editable && !selection && <p>Use these foods to <Link to="/meal-plans/new">build a meal plan</Link>.</p>}
    <div className="program-list">{rows.map((food) => <Card as="section" key={food.id}>
      <h2>{food.name}</h2><p>{food.category} · {food.servingSize} {food.servingUnit} per serving</p>
      <NutritionTotals values={food} />
      {food.allergens && <p>Allergens {food.allergens}</p>}
      {editable && <div className="actions"><Button variant="outline" onClick={() => { save.reset(); setSelection(food); }}>Edit</Button>
        {food.isActive
          ? <ConfirmAction label="Archive" title={`Archive ${food.name}?`}
              description="The food will move to Archived. You can restore it later."
              destructive disabled={save.isPending} onConfirm={() => save.mutate({ id: food.id, input: { isActive: false } })} />
          : <Button variant="outline" disabled={save.isPending} onClick={() => save.mutate({ id: food.id, input: { isActive: true } })}>Restore</Button>}
      </div>}
    </Card>)}</div>
    {data.hasNextPage && <Button variant="outline" className="pagination" disabled={data.isFetchingNextPage} onClick={() => void data.fetchNextPage()}>Load more</Button>}
  </main>;
}

export function MealPlans({ editable }: { editable: boolean }) {
  const [active, setActive] = useState('true');
  const data = usePages<Plan>('/meal-plans', active ? { active } : undefined);
  const rows = data.data?.pages.flatMap((page) => page.data) ?? [];
  return <main className="content">
    <div className="page-heading"><h1>Meal Plans</h1>{editable && <Button asChild><Link to="/meal-plans/new">Create meal plan</Link></Button>}</div>
    <label className="staff-form">Status<NativeSelect value={active} onChange={(event) => setActive(event.target.value)}>
      <option value="true">Active</option><option value="false">Archived</option><option value="">All</option>
    </NativeSelect></label>
    {data.isError && <p role="alert">{problem(data.error)}</p>}
    {data.isPending && <p role="status">Loading meal plans…</p>}
    {data.isSuccess && !rows.length && (active === 'false' ? <NoMatches subject="meal plans" reset={() => setActive('')} /> :
      <Guide title="Plan a week of meals" link={['/foods', 'Food library']}>Add foods to your library, then choose Create meal plan to set portions and nutrition targets. Assign the finished plan to members.</Guide>)}
    {rows.length > 0 && editable && <p>Open a plan to edit it or <Link to="/meal-plan-assignments">assign meal plans to members</Link>.</p>}
    <div className="program-list">{rows.map((plan) => <Card as="article" key={plan.id}>
      <h2><Link to={`/meal-plans/${plan.id}`}>{plan.name}</Link></h2>
      <p>{plan.fitnessGoal} · {plan.dietaryPreference}</p><p>{plan.duration} {plan.durationUnit}</p>
    </Card>)}</div>
    {data.hasNextPage && <Button variant="outline" className="pagination" disabled={data.isFetchingNextPage} onClick={() => void data.fetchNextPage()}>Load more</Button>}
  </main>;
}

function entryTotal(item: FoodEntry, foods: Food[]) {
  const food = foods.find(({ id }) => id === item.foodId);
  return Object.fromEntries(nutrients.map(([key]) => [key, food ? food[key] * item.servings : (item[key] ?? 0)])) as Totals;
}

function sum(values: Totals[], divisor = 1) {
  return Object.fromEntries(nutrients.map(([key]) => [key, values.reduce((subtotal, row) => subtotal + row[key], 0) / divisor])) as Totals;
}

export function MealBuilder({ plan }: { plan?: Plan }) {
  const unsaved = useUnsavedChanges();
  const [days, setDays] = useState<Day[]>(() => plan?.days ?? weekdayNames.map((_, index) => ({ weekday: index + 1, meals: [] })));
  const data = usePages<Food>('/foods', { active: true });
  const foods = data.data?.pages.flatMap((page) => page.data) ?? [];
  const cache = useQueryClient();
  const navigate = useNavigate();
  const save = useWriteMutation({
    successMessage: plan ? 'Meal plan updated.' : 'Meal plan created.',
    mutationFn: async (values: Record<string, unknown>) => (await (plan
      ? api.patch<{ data: Plan }>(`/meal-plans/${plan.id}`, values) : api.post<{ data: Plan }>('/meal-plans', values))).data.data,
    onSuccess: ({ id }) => {
      unsaved.clear();
      void cache.invalidateQueries({ queryKey: ['/meal-plans'] });
      void cache.invalidateQueries({ queryKey: ['meal-plan', id] });
      navigate('/meal-plans', { replace: true });
    },
  });
  function updateDay(index: number, update: (day: Day) => Day) {
    unsaved.mark();
    setDays((state) => state.map((day, i) => i === index ? update(day) : day));
  }
  function updateMeal(dayIndex: number, mealIndex: number, update: (meal: Meal) => Meal) {
    updateDay(dayIndex, (day) => ({ ...day, meals: day.meals.map((meal, i) => i === mealIndex ? update(meal) : meal) }));
  }
  function updateItem(dayIndex: number, mealIndex: number, itemIndex: number, update: Partial<FoodEntry>) {
    updateMeal(dayIndex, mealIndex, (meal) => ({ ...meal, items: meal.items.map((item, i) => i === itemIndex ? { ...item, ...update } : item) }));
  }
  const daily = days.map((day) => sum(day.meals.flatMap((meal) => meal.items.map((item) => entryTotal(item, foods)))));
  return <main className="content">
    {!plan && data.isSuccess && !foods.length && <Guide title="Add a food first" link={['/foods', 'Open food library']}>Add or restore foods to choose ingredients and portions for each meal.</Guide>}
    <h1>{plan ? 'Edit meal plan' : 'Create meal plan'}</h1>
    <form onChange={unsaved.mark} onSubmit={(event) => {
      event.preventDefault();
      if (save.isPending) return;
      const form = new FormData(event.currentTarget);
      const values: Record<string, unknown> = Object.fromEntries(form);
      for (const key of ['duration', 'targetCalories', 'targetProtein', 'targetCarbohydrates', 'targetFat']) values[key] = Number(form.get(key));
      save.mutate({ ...values, restrictive: form.has('restrictive'), days: days.map(({ weekday, meals }) => ({
        weekday, meals: meals.map(({ type, items }) => ({ type, items: items.map(({ foodId, servings, preparation, alternatives }) =>
          ({ foodId, servings, preparation, alternatives })) })),
      })) });
    }}>
      <Card as="section" className="member-form">
        <label>Name *<Input name="name" required maxLength={100} defaultValue={plan?.name} /></label>
        <label>Fitness goal *<Input name="fitnessGoal" required maxLength={120} defaultValue={plan?.fitnessGoal} /></label>
        <label>Duration *<Input name="duration" type="number" min={1} max={730} required defaultValue={plan?.duration ?? 7} /></label>
        <label>Duration unit<NativeSelect name="durationUnit" defaultValue={plan?.durationUnit ?? 'days'}><option>days</option><option>weeks</option></NativeSelect></label>
        <label>Dietary preference *<Input name="dietaryPreference" required maxLength={100} defaultValue={plan?.dietaryPreference} /></label>
        <label>Description<Textarea name="description" maxLength={2000} defaultValue={plan?.description} /></label>
        <label>Target daily calories<Input name="targetCalories" type="number" min={0} max={20000} required defaultValue={plan?.targetCalories ?? 0} /></label>
        <label>Target protein (g)<Input name="targetProtein" type="number" min={0} max={5000} required defaultValue={plan?.targetProtein ?? 0} /></label>
        <label>Target carbohydrates (g)<Input name="targetCarbohydrates" type="number" min={0} max={5000} required defaultValue={plan?.targetCarbohydrates ?? 0} /></label>
        <label>Target fat (g)<Input name="targetFat" type="number" min={0} max={5000} required defaultValue={plan?.targetFat ?? 0} /></label>
        <label className="check"><Input name="restrictive" type="checkbox" defaultChecked={plan?.restrictive} /> Restrictive plan for adult review</label>
      </Card>
      {data.isError && <p role="alert">{problem(data.error)}</p>}
      {data.hasNextPage && <Button variant="outline" type="button" disabled={data.isFetchingNextPage} onClick={() => void data.fetchNextPage()}>Load more food options</Button>}
      <Card as="section"><h2>Average daily nutrition</h2><NutritionTotals values={sum(daily, 7)} /></Card>
      <datalist id="meal-types">{mealTypes.map((type) => <option key={type} value={type} />)}</datalist>
      {days.map((day, dayIndex) => <Card as="section" key={day.weekday}>
        <div className="page-heading"><h2>{weekdayNames[dayIndex]}</h2><Button variant="outline" type="button" disabled={day.meals.length >= 10}
          onClick={() => updateDay(dayIndex, (current) => ({ ...current, meals: [...current.meals, { type: 'Breakfast', items: [] }] }))}>Add meal</Button></div>
        <NutritionTotals values={daily[dayIndex]} />
        {day.meals.map((meal, mealIndex) => <fieldset key={mealIndex} className="workout-entry">
          <legend>Meal {mealIndex + 1}</legend>
          <label>Meal type *<Input list="meal-types" required maxLength={60} value={meal.type} onChange={(event) => updateMeal(dayIndex, mealIndex, (row) => ({ ...row, type: event.target.value }))} /></label>
          <NutritionTotals values={sum(meal.items.map((item) => entryTotal(item, foods)))} />
          {meal.items.map((item, itemIndex) => <fieldset key={itemIndex} className="member-form">
            <legend>Food {itemIndex + 1}</legend>
            <label>Food *<NativeSelect value={item.foodId} required onChange={(event) => updateItem(dayIndex, mealIndex, itemIndex, { foodId: event.target.value })}>
              <option value="">Select food</option>
              {item.foodId && !foods.some(({ id }) => id === item.foodId) && <option value={item.foodId}>{item.name || 'Previously selected food'}</option>}
              {foods.map(({ id, name, servingSize, servingUnit }) => <option key={id} value={id}>{name} ({servingSize} {servingUnit})</option>)}
            </NativeSelect></label>
            <label>Servings *<Input type="number" min={.01} max={100} step=".01" required value={item.servings || ''}
              onChange={(event) => updateItem(dayIndex, mealIndex, itemIndex, { servings: Number(event.target.value) })} /></label>
            <label>Preparation<Textarea maxLength={700} value={item.preparation ?? ''} onChange={(event) => updateItem(dayIndex, mealIndex, itemIndex, { preparation: event.target.value })} /></label>
            <label>Alternatives<Textarea maxLength={350} value={item.alternatives ?? ''} onChange={(event) => updateItem(dayIndex, mealIndex, itemIndex, { alternatives: event.target.value })} /></label>
            <Button variant="outline" type="button" onClick={() => updateMeal(dayIndex, mealIndex, (row) => ({
              ...row, items: row.items.filter((_, index) => itemIndex !== index),
            }))}>Remove food</Button>
          </fieldset>)}
          <div className="actions"><Button variant="outline" type="button" disabled={meal.items.length >= 12}
            onClick={() => updateMeal(dayIndex, mealIndex, (row) => ({ ...row, items: [...row.items, { foodId: '', servings: 1 }] }))}>Add food</Button>
          <Button variant="outline" type="button" onClick={() => updateDay(dayIndex, (row) => ({ ...row, meals: row.meals.filter((_, index) => index !== mealIndex) }))}>Remove meal</Button></div>
        </fieldset>)}
      </Card>)}
      {save.isError && <p role="alert">{problem(save.error)}</p>}
      <div className="actions"><Button type="submit" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save meal plan'}</Button>
        <Button asChild variant="outline"><Link to={plan ? `/meal-plans/${plan.id}` : '/meal-plans'} onClick={unsaved.confirm}>Cancel</Link></Button></div>
    </form>
  </main>;
}

export function MealDetail({ edit, editable, actorId, admin }: { edit?: boolean; editable: boolean; actorId: string; admin: boolean }) {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const versionId = edit ? '' : params.get('version') ?? '';
  const [assign, setAssign] = useState(false);
  const query = useQuery({
    queryKey: ['meal-plan', id, versionId],
    queryFn: async () => (await api.get<{ data: Plan }>(`/meal-plans/${id}`, { params: { versionId: versionId || undefined } })).data.data,
  });
  const versions = usePages<{ id: string; versionNumber: number }>(`/meal-plans/${id}/versions`);
  const pdf = useMutation({ mutationFn: () => downloadFile(`/meal-plans/${id}/pdf`, 'fitcore-meal-plan.pdf', { versionId: versionId || undefined }) });
  const cache = useQueryClient();
  const navigate = useNavigate();
  const action = useWriteMutation({
    successMessage: (type) => type === 'duplicate' ? 'Meal plan duplicated.' : 'Meal plan status updated.',
    mutationFn: async (type: 'duplicate' | 'status') => {
      if (type === 'duplicate') return (await api.post<{ data: Plan }>(`/meal-plans/${id}/duplicate`)).data.data.id;
      if (query.data?.isActive) await api.delete(`/meal-plans/${id}`);
      else await api.patch(`/meal-plans/${id}`, { isActive: true });
      return undefined;
    },
    onSuccess: (destination) => {
      void cache.invalidateQueries({ queryKey: ['/meal-plans'] });
      void cache.invalidateQueries({ queryKey: ['meal-plan', id] });
      if (destination || query.data?.isActive) navigate('/meal-plans', { replace: true });
    },
  });
  if (query.isPending) return <main className="content"><p role="status">Loading meal plan…</p></main>;
  if (query.isError) return <RecordUnavailable title="Meal plan" error={query.error} returnTo="/meal-plans"
    returnLabel="Back to meal plans" retry={() => void query.refetch()} />;
  const plan = query.data;
  const canEdit = editable && (admin || plan.createdBy === actorId);
  if (edit && canEdit) return <MealBuilder plan={plan} />;
  return <main className="content workout-print">
    <h1>{plan.name}</h1><p>{plan.fitnessGoal} · {plan.dietaryPreference} · {plan.duration} {plan.durationUnit}</p>
    {plan.description && <p>{plan.description}</p>}
    <div className="actions no-print">
      {canEdit && <Button asChild variant="outline"><Link to={`/meal-plans/${id}/edit`}>Edit</Link></Button>}
      {editable && <Button variant="outline" disabled={action.isPending} onClick={() => action.mutate('duplicate')}>Duplicate</Button>}
      {canEdit && (plan.isActive
        ? <ConfirmAction label="Archive" title={`Archive ${plan.name}?`}
            description="The meal plan will move to Archived. You can restore it later."
            destructive disabled={action.isPending} onConfirm={() => action.mutate('status')} />
        : <Button variant="outline" disabled={action.isPending} onClick={() => action.mutate('status')}>Restore</Button>)}
      {editable && plan.isActive && <Button variant="outline" onClick={() => setAssign(!assign)}>{assign ? 'Close assignment' : 'Assign meal plan'}</Button>}
      <Button variant="outline" onClick={() => window.print()}>Print</Button>
      <Button variant="outline" disabled={pdf.isPending} onClick={() => pdf.mutate()}>Download PDF</Button>
    </div>
    {action.isError && <p role="alert">{problem(action.error)}</p>}
    {pdf.isError && <p role="alert">{problem(pdf.error)}</p>}
    {assign && <div className="no-print pagination"><AssignProgram id={plan.id} kind="meal" admin={admin} close={() => setAssign(false)} /></div>}
    <div className="finance-filters no-print pagination">
      <label>Version<NativeSelect value={versionId} onChange={(event) => setParams(event.target.value ? { version: event.target.value } : {})}>
        <option value="">Current</option>
        {versions.data?.pages.flatMap((page) => page.data).map((version) => <option key={version.id} value={version.id}>Version {version.versionNumber}</option>)}
      </NativeSelect></label>
      {versions.hasNextPage && <Button variant="outline" disabled={versions.isFetchingNextPage} onClick={() => void versions.fetchNextPage()}>Load more</Button>}
    </div>
    <p>Version {plan.versionNumber}</p>
    <Card as="section" className="staff-form"><h2>Average daily nutrition</h2><NutritionTotals values={plan.average} /></Card>
    <div className="program-list">{plan.days.map((day) => <Card as="section" key={day.weekday}>
      <h2>{weekdayNames[day.weekday - 1]}</h2>{day.totals && <NutritionTotals values={day.totals} />}
      {day.meals.map((meal, index) => <section key={index}>
        <h3>{meal.type}</h3>{meal.totals && <NutritionTotals values={meal.totals} />}
        <ul>{meal.items.map((item, itemIndex) => <li key={itemIndex}>{item.name} · {item.servings} servings
          {item.preparation && <p>{item.preparation}</p>}{item.alternatives && <p>Alternatives {item.alternatives}</p>}</li>)}</ul>
      </section>)}
    </Card>)}</div>
  </main>;
}

type Assignment = { id: string; planId: string; planName: string; versionId: string; memberName: string; startDate: string; endDate: string; isEnded: boolean; notes: string };

export function MealAssignments({ memberId, editable }: { memberId?: string; editable: boolean }) {
  const route = memberId ? `/members/${memberId}/meal-plans` : '/meal-plan-assignments';
  const query = usePages<Assignment>(route);
  const [edit, setEdit] = useState<Assignment>();
  const cache = useQueryClient();
  const save = useWriteMutation({
    successMessage: ({ notes }) => notes === undefined ? 'Meal plan assignment ended.' : 'Meal plan assignment updated.',
    mutationFn: ({ row, notes }: { row: Assignment; notes?: string }) =>
      notes === undefined ? api.delete(`/meal-plan-assignments/${row.id}`) : api.patch(`/meal-plan-assignments/${row.id}`, { notes }),
    onSuccess: () => { void cache.invalidateQueries({ queryKey: [route] }); setEdit(undefined); },
  });
  const rows = query.data?.pages.flatMap((page) => page.data) ?? [];
  const contents = <>
    {memberId ? <h2>Assigned Meal Plans</h2> : <h1>Assigned Meal Plans</h1>}
    {!memberId && editable && query.isSuccess && <AssignmentDesk meal empty={!rows.length} />}
    {query.isPending && <p role="status">Loading assignments…</p>}
    {(query.isError || save.isError) && <p role="alert">{problem(query.error || save.error)}</p>}
    {query.isSuccess && !rows.length && (memberId || !editable) && <Guide title="No meal plan assigned" link={editable ? ['/meal-plan-assignments', 'Assign a meal plan'] : undefined}>Select this member and a meal plan to track their dates and instructions here.</Guide>}
    {edit && <form className="panel staff-form" onSubmit={(event) => {
      event.preventDefault();
      save.mutate({ row: edit, notes: String(new FormData(event.currentTarget).get('notes')) });
    }}>
      <label>Personalized instructions<Textarea name="notes" maxLength={1000} defaultValue={edit.notes} /></label>
      <div className="actions"><Button variant="outline" type="submit" disabled={save.isPending}>Save instructions</Button><Button variant="outline" type="button" onClick={() => setEdit(undefined)}>Cancel</Button></div>
    </form>}
    {rows.length > 0 && <TableContainer><Table>
      <TableCaption className="sr-only">Meal plan assignments</TableCaption>
      <TableHeader><TableRow>{!memberId && <TableHead>Member</TableHead>}<TableHead>Plan</TableHead><TableHead>Period</TableHead><TableHead>Status</TableHead>{editable && <TableHead>Actions</TableHead>}</TableRow></TableHeader>
      <TableBody>{rows.map((row) => <TableRow key={row.id}>
        {!memberId && <TableCell>{row.memberName}</TableCell>}<TableCell><Link to={`/meal-plans/${row.planId}?version=${row.versionId}`}>{row.planName}</Link></TableCell>
        <TableCell>{row.startDate} to {row.endDate}</TableCell><TableCell>{row.isEnded ? 'Ended' : 'Assigned'}</TableCell>
        {editable && <TableCell>{!row.isEnded && <div className="actions">
          <RowEdit name={'instructions for ' + row.planName} disabled={save.isPending} onClick={() => setEdit(row)} />
          <RowDelete label="End assignment" name={row.planName + ' for ' + row.memberName}
            description="This will mark the assignment as ended."
            disabled={save.isPending} onConfirm={() => save.mutate({ row })} />
        </div>}</TableCell>}
      </TableRow>)}</TableBody>
    </Table></TableContainer>}
    {query.hasNextPage && <Button variant="outline" className="pagination" disabled={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>Load more</Button>}
  </>;
  return memberId ? <section>{contents}</section> : <main className="content">{contents}</main>;
}
