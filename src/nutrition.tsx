import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { api } from './config';
import { AssignProgram } from './workouts';
import { downloadFile, usePages } from './api-ui';
import { useUnsavedChanges } from './use-unsaved-changes';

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
  const save = useMutation({
    mutationFn: ({ id, input }: { id?: string; input: Record<string, unknown> }) =>
      id ? api.patch(`/foods/${id}`, input) : api.post('/foods', input),
    onSuccess: () => {
      void cache.invalidateQueries({ queryKey: ['/foods'] });
      setSelection(undefined);
    },
  });
  const rows = data.data?.pages.flatMap((page) => page.data) ?? [];
  return <main className="content">
    <div className="page-heading"><h1>Food Library</h1>{editable && <button className="primary" onClick={() => { save.reset(); setSelection('new'); }}>Add food</button>}</div>
    {selection && <section className="panel staff-form">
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
        <label>Name *<input name="name" required maxLength={100} defaultValue={selected?.name} /></label>
        <label>Category *<input name="category" required maxLength={80} defaultValue={selected?.category} /></label>
        <label>Serving size *<input name="servingSize" type="number" min={.01} step=".01" max={10000} required defaultValue={selected?.servingSize} /></label>
        <label>Serving unit *<input name="servingUnit" required maxLength={25} defaultValue={selected?.servingUnit} /></label>
        {nutrients.map(([key, label]) => <label key={key}>{label} per serving *<input name={key} type="number"
          min={0} max={key === 'calories' ? 20000 : 10000} step=".01" required defaultValue={selected?.[key] ?? 0} /></label>)}
        <label>Fiber (g) per serving<input name="fiber" type="number" min={0} max={10000} step=".01" defaultValue={selected?.fiber} /></label>
        <label>Allergens (comma-separated)<input name="allergens" maxLength={500} defaultValue={selected?.allergens} /></label>
        <label>Notes<textarea name="notes" maxLength={800} defaultValue={selected?.notes} /></label>
        <div className="actions"><button className="primary" disabled={save.isPending}>Save food</button>
          <button type="button" disabled={save.isPending} onClick={() => setSelection(undefined)}>Cancel</button></div>
      </form>
    </section>}
    {(data.isError || save.isError) && <p role="alert">{problem(data.error || save.error)}</p>}
    {data.isPending && <p role="status">Loading foods…</p>}
    {data.isSuccess && !rows.length && <p>No foods are available.</p>}
    <div className="program-list">{rows.map((food) => <section className="panel" key={food.id}>
      <h2>{food.name}</h2><p>{food.category} · {food.servingSize} {food.servingUnit} per serving</p>
      <NutritionTotals values={food} />
      {food.allergens && <p>Allergens {food.allergens}</p>}
      {editable && <div className="actions"><button onClick={() => { save.reset(); setSelection(food); }}>Edit</button>
        <button disabled={save.isPending} onClick={() => {
          if (!food.isActive || window.confirm(`Archive ${food.name}?`)) save.mutate({ id: food.id, input: { isActive: !food.isActive } });
        }}>{food.isActive ? 'Archive' : 'Restore'}</button></div>}
    </section>)}</div>
    {data.hasNextPage && <button className="pagination" disabled={data.isFetchingNextPage} onClick={() => void data.fetchNextPage()}>Load more</button>}
  </main>;
}

export function MealPlans({ editable }: { editable: boolean }) {
  const [active, setActive] = useState('true');
  const data = usePages<Plan>('/meal-plans', active ? { active } : undefined);
  const rows = data.data?.pages.flatMap((page) => page.data) ?? [];
  return <main className="content">
    <div className="page-heading"><h1>Meal Plans</h1>{editable && <Link to="/meal-plans/new" className="button primary">Create meal plan</Link>}</div>
    <label className="staff-form">Status<select value={active} onChange={(event) => setActive(event.target.value)}>
      <option value="true">Active</option><option value="false">Archived</option><option value="">All</option>
    </select></label>
    {data.isError && <p role="alert">{problem(data.error)}</p>}
    {data.isPending && <p role="status">Loading meal plans…</p>}
    {data.isSuccess && !rows.length && <p>No meal plans match this view.</p>}
    <div className="program-list">{rows.map((plan) => <article key={plan.id} className="panel">
      <h2><Link to={`/meal-plans/${plan.id}`}>{plan.name}</Link></h2>
      <p>{plan.fitnessGoal} · {plan.dietaryPreference}</p><p>{plan.duration} {plan.durationUnit}</p>
    </article>)}</div>
    {data.hasNextPage && <button className="pagination" disabled={data.isFetchingNextPage} onClick={() => void data.fetchNextPage()}>Load more</button>}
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
  const save = useMutation({
    mutationFn: async (values: Record<string, unknown>) => (await (plan
      ? api.patch<{ data: Plan }>(`/meal-plans/${plan.id}`, values) : api.post<{ data: Plan }>('/meal-plans', values))).data.data,
    onSuccess: ({ id }) => {
      unsaved.clear();
      void cache.invalidateQueries({ queryKey: ['/meal-plans'] });
      void cache.invalidateQueries({ queryKey: ['meal-plan', id] });
      navigate(`/meal-plans/${id}`, { replace: true });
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
      <section className="panel member-form">
        <label>Name *<input name="name" required maxLength={100} defaultValue={plan?.name} /></label>
        <label>Fitness goal *<input name="fitnessGoal" required maxLength={120} defaultValue={plan?.fitnessGoal} /></label>
        <label>Duration *<input name="duration" type="number" min={1} max={730} required defaultValue={plan?.duration ?? 7} /></label>
        <label>Duration unit<select name="durationUnit" defaultValue={plan?.durationUnit ?? 'days'}><option>days</option><option>weeks</option></select></label>
        <label>Dietary preference *<input name="dietaryPreference" required maxLength={100} defaultValue={plan?.dietaryPreference} /></label>
        <label>Description<textarea name="description" maxLength={2000} defaultValue={plan?.description} /></label>
        <label>Target daily calories<input name="targetCalories" type="number" min={0} max={20000} required defaultValue={plan?.targetCalories ?? 0} /></label>
        <label>Target protein (g)<input name="targetProtein" type="number" min={0} max={5000} required defaultValue={plan?.targetProtein ?? 0} /></label>
        <label>Target carbohydrates (g)<input name="targetCarbohydrates" type="number" min={0} max={5000} required defaultValue={plan?.targetCarbohydrates ?? 0} /></label>
        <label>Target fat (g)<input name="targetFat" type="number" min={0} max={5000} required defaultValue={plan?.targetFat ?? 0} /></label>
        <label className="check"><input name="restrictive" type="checkbox" defaultChecked={plan?.restrictive} /> Restrictive plan for adult review</label>
      </section>
      {data.isError && <p role="alert">{problem(data.error)}</p>}
      {data.hasNextPage && <button type="button" disabled={data.isFetchingNextPage} onClick={() => void data.fetchNextPage()}>Load more food options</button>}
      <section className="panel"><h2>Average daily nutrition</h2><NutritionTotals values={sum(daily, 7)} /></section>
      <datalist id="meal-types">{mealTypes.map((type) => <option key={type} value={type} />)}</datalist>
      {days.map((day, dayIndex) => <section className="panel" key={day.weekday}>
        <div className="page-heading"><h2>{weekdayNames[dayIndex]}</h2><button type="button" disabled={day.meals.length >= 10}
          onClick={() => updateDay(dayIndex, (current) => ({ ...current, meals: [...current.meals, { type: 'Breakfast', items: [] }] }))}>Add meal</button></div>
        <NutritionTotals values={daily[dayIndex]} />
        {day.meals.map((meal, mealIndex) => <fieldset key={mealIndex} className="workout-entry">
          <legend>Meal {mealIndex + 1}</legend>
          <label>Meal type *<input list="meal-types" required maxLength={60} value={meal.type} onChange={(event) => updateMeal(dayIndex, mealIndex, (row) => ({ ...row, type: event.target.value }))} /></label>
          <NutritionTotals values={sum(meal.items.map((item) => entryTotal(item, foods)))} />
          {meal.items.map((item, itemIndex) => <fieldset key={itemIndex} className="member-form">
            <legend>Food {itemIndex + 1}</legend>
            <label>Food *<select value={item.foodId} required onChange={(event) => updateItem(dayIndex, mealIndex, itemIndex, { foodId: event.target.value })}>
              <option value="">Select food</option>
              {item.foodId && !foods.some(({ id }) => id === item.foodId) && <option value={item.foodId}>{item.name || 'Previously selected food'}</option>}
              {foods.map(({ id, name, servingSize, servingUnit }) => <option key={id} value={id}>{name} ({servingSize} {servingUnit})</option>)}
            </select></label>
            <label>Servings *<input type="number" min={.01} max={100} step=".01" required value={item.servings || ''}
              onChange={(event) => updateItem(dayIndex, mealIndex, itemIndex, { servings: Number(event.target.value) })} /></label>
            <label>Preparation<textarea maxLength={700} value={item.preparation ?? ''} onChange={(event) => updateItem(dayIndex, mealIndex, itemIndex, { preparation: event.target.value })} /></label>
            <label>Alternatives<textarea maxLength={350} value={item.alternatives ?? ''} onChange={(event) => updateItem(dayIndex, mealIndex, itemIndex, { alternatives: event.target.value })} /></label>
            <button type="button" onClick={() => updateMeal(dayIndex, mealIndex, (row) => ({
              ...row, items: row.items.filter((_, index) => itemIndex !== index),
            }))}>Remove food</button>
          </fieldset>)}
          <div className="actions"><button type="button" disabled={meal.items.length >= 12}
            onClick={() => updateMeal(dayIndex, mealIndex, (row) => ({ ...row, items: [...row.items, { foodId: '', servings: 1 }] }))}>Add food</button>
          <button type="button" onClick={() => updateDay(dayIndex, (row) => ({ ...row, meals: row.meals.filter((_, index) => index !== mealIndex) }))}>Remove meal</button></div>
        </fieldset>)}
      </section>)}
      {save.isError && <p role="alert">{problem(save.error)}</p>}
      <div className="actions"><button className="primary" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save meal plan'}</button>
        <Link className="button" to={plan ? `/meal-plans/${plan.id}` : '/meal-plans'} onClick={unsaved.confirm}>Cancel</Link></div>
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
  const action = useMutation({
    mutationFn: async (type: 'duplicate' | 'status') => {
      if (type === 'duplicate') return (await api.post<{ data: Plan }>(`/meal-plans/${id}/duplicate`)).data.data.id;
      if (query.data?.isActive) await api.delete(`/meal-plans/${id}`);
      else await api.patch(`/meal-plans/${id}`, { isActive: true });
      return undefined;
    },
    onSuccess: (destination) => {
      void cache.invalidateQueries({ queryKey: ['/meal-plans'] });
      void cache.invalidateQueries({ queryKey: ['meal-plan', id] });
      if (destination) navigate(`/meal-plans/${destination}`);
    },
  });
  if (query.isPending) return <main className="content"><p role="status">Loading meal plan…</p></main>;
  if (query.isError) return <main className="content"><p role="alert">{problem(query.error)}</p></main>;
  const plan = query.data;
  const canEdit = editable && (admin || plan.createdBy === actorId);
  if (edit && canEdit) return <MealBuilder plan={plan} />;
  return <main className="content workout-print">
    <h1>{plan.name}</h1><p>{plan.fitnessGoal} · {plan.dietaryPreference} · {plan.duration} {plan.durationUnit}</p>
    {plan.description && <p>{plan.description}</p>}
    <div className="actions no-print">
      {canEdit && <Link className="button" to={`/meal-plans/${id}/edit`}>Edit</Link>}
      {editable && <button disabled={action.isPending} onClick={() => action.mutate('duplicate')}>Duplicate</button>}
      {canEdit && <button disabled={action.isPending} onClick={() => {
        if (!plan.isActive || window.confirm(`Archive ${plan.name}?`)) action.mutate('status');
      }}>{plan.isActive ? 'Archive' : 'Restore'}</button>}
      {editable && plan.isActive && <button onClick={() => setAssign(!assign)}>{assign ? 'Close assignment' : 'Assign meal plan'}</button>}
      <button onClick={() => window.print()}>Print</button>
      <button disabled={pdf.isPending} onClick={() => pdf.mutate()}>Download PDF</button>
    </div>
    {action.isError && <p role="alert">{problem(action.error)}</p>}
    {pdf.isError && <p role="alert">{problem(pdf.error)}</p>}
    {assign && <div className="no-print pagination"><AssignProgram id={plan.id} kind="meal" admin={admin} close={() => setAssign(false)} /></div>}
    <div className="finance-filters no-print pagination">
      <label>Version<select value={versionId} onChange={(event) => setParams(event.target.value ? { version: event.target.value } : {})}>
        <option value="">Current</option>
        {versions.data?.pages.flatMap((page) => page.data).map((version) => <option key={version.id} value={version.id}>Version {version.versionNumber}</option>)}
      </select></label>
      {versions.hasNextPage && <button disabled={versions.isFetchingNextPage} onClick={() => void versions.fetchNextPage()}>Load more</button>}
    </div>
    <p>Version {plan.versionNumber}</p>
    <section className="panel staff-form"><h2>Average daily nutrition</h2><NutritionTotals values={plan.average} /></section>
    <div className="program-list">{plan.days.map((day) => <section className="panel" key={day.weekday}>
      <h2>{weekdayNames[day.weekday - 1]}</h2>{day.totals && <NutritionTotals values={day.totals} />}
      {day.meals.map((meal, index) => <section key={index}>
        <h3>{meal.type}</h3>{meal.totals && <NutritionTotals values={meal.totals} />}
        <ul>{meal.items.map((item, itemIndex) => <li key={itemIndex}>{item.name} · {item.servings} servings
          {item.preparation && <p>{item.preparation}</p>}{item.alternatives && <p>Alternatives {item.alternatives}</p>}</li>)}</ul>
      </section>)}
    </section>)}</div>
  </main>;
}

type Assignment = { id: string; planId: string; planName: string; versionId: string; memberName: string; startDate: string; endDate: string; isEnded: boolean; notes: string };

export function MealAssignments({ memberId, editable }: { memberId?: string; editable: boolean }) {
  const route = memberId ? `/members/${memberId}/meal-plans` : '/meal-plan-assignments';
  const query = usePages<Assignment>(route);
  const [edit, setEdit] = useState<Assignment>();
  const cache = useQueryClient();
  const save = useMutation({
    mutationFn: ({ row, notes }: { row: Assignment; notes?: string }) =>
      notes === undefined ? api.delete(`/meal-plan-assignments/${row.id}`) : api.patch(`/meal-plan-assignments/${row.id}`, { notes }),
    onSuccess: () => { void cache.invalidateQueries({ queryKey: [route] }); setEdit(undefined); },
  });
  const rows = query.data?.pages.flatMap((page) => page.data) ?? [];
  const contents = <>
    <h2>Assigned Meal Plans</h2>
    {query.isPending && <p role="status">Loading assignments…</p>}
    {(query.isError || save.isError) && <p role="alert">{problem(query.error || save.error)}</p>}
    {query.isSuccess && !rows.length && <p>No meal plans have been assigned.</p>}
    {edit && <form className="panel staff-form" onSubmit={(event) => {
      event.preventDefault();
      save.mutate({ row: edit, notes: String(new FormData(event.currentTarget).get('notes')) });
    }}>
      <label>Personalized instructions<textarea name="notes" maxLength={1000} defaultValue={edit.notes} /></label>
      <div className="actions"><button disabled={save.isPending}>Save instructions</button><button type="button" onClick={() => setEdit(undefined)}>Cancel</button></div>
    </form>}
    {rows.length > 0 && <div className="table-wrap"><table>
      <caption className="sr-only">Meal plan assignments</caption>
      <thead><tr>{!memberId && <th>Member</th>}<th>Plan</th><th>Period</th><th>Status</th>{editable && <th>Actions</th>}</tr></thead>
      <tbody>{rows.map((row) => <tr key={row.id}>
        {!memberId && <td>{row.memberName}</td>}<td><Link to={`/meal-plans/${row.planId}?version=${row.versionId}`}>{row.planName}</Link></td>
        <td>{row.startDate} to {row.endDate}</td><td>{row.isEnded ? 'Ended' : 'Assigned'}</td>
        {editable && <td>{!row.isEnded && <div className="actions">
          <button disabled={save.isPending} onClick={() => setEdit(row)}>Edit instructions</button>
          <button disabled={save.isPending} onClick={() => { if (window.confirm('End this meal plan assignment?')) save.mutate({ row }); }}>End assignment</button>
        </div>}</td>}
      </tr>)}</tbody>
    </table></div>}
    {query.hasNextPage && <button className="pagination" disabled={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>Load more</button>}
  </>;
  return memberId ? <section>{contents}</section> : <main className="content">{contents}</main>;
}
