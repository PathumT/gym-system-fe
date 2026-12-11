import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { useState, type FormEvent } from 'react';
import { api } from './config';

type Category = {
  id: string; name: string; description?: string; isActive: boolean;
  minAge?: number; maxAge?: number | null; color?: string; durationValue?: number; durationUnit?: string;
};

export function Categories({ kind, editable }: { kind: 'age' | 'payment'; editable: boolean }) {
  const key = `${kind}-categories`;
  const cache = useQueryClient();
  const [editing, setEditing] = useState<Category | 'new'>();
  const [message, setMessage] = useState('');
  const [search, setSearch] = useState('');
  const category = typeof editing === 'object' ? editing : undefined;
  const list = useQuery({
    queryKey: [key],
    queryFn: async () => (await api.get<{ data: Category[] }>(`/${key}`)).data.data,
  });
  const save = useMutation({
    mutationFn: ({ id, values }: { id?: string; values: Record<string, unknown> }) =>
      id ? api.patch(`/${key}/${id}`, values) : api.post(`/${key}`, values),
    onSuccess: () => {
      setEditing(undefined);
      setMessage('Category saved.');
      void cache.invalidateQueries({ queryKey: [key] });
      if (kind === 'age') {
        void cache.invalidateQueries({ queryKey: ['members'] });
        void cache.invalidateQueries({ queryKey: ['member'] });
      }
    },
  });
  function show(value: Category | 'new') {
    save.reset();
    setMessage('');
    setEditing(value);
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (save.isPending) return;
    const form = new FormData(event.currentTarget);
    save.mutate({
      id: category?.id,
      values: {
        name: String(form.get('name')).trim(),
        description: String(form.get('description')).trim(),
        ...(kind === 'age' ? {
          minAge: Number(form.get('minAge')),
          maxAge: form.get('maxAge') === '' ? null : Number(form.get('maxAge')),
          color: form.get('color'),
        } : {
          durationValue: Number(form.get('durationValue')),
          durationUnit: form.get('durationUnit'),
        }),
      },
    });
  }
  const visible = list.data?.filter(({ name }) => name.toLowerCase().includes(search.trim().toLowerCase())) ?? [];
  const error = save.error || list.error;
  const detail = isAxiosError(error) ? error.response?.data?.message : undefined;
  return <main className="content">
    <div className="page-heading">
      <h1>{kind === 'age' ? 'Age Categories' : 'Payment Categories'}</h1>
      {editable && <button className="primary" disabled={save.isPending} onClick={() => show('new')}>Add category</button>}
    </div>
    {message && <p role="status">{message}</p>}
    {error && <p role="alert">{typeof detail === 'string' ? detail : 'The category request could not be completed.'}</p>}
    {editing && <section className="panel staff-form">
      <h2>{category ? 'Edit category' : 'New category'}</h2>
      <form key={category?.id ?? 'new'} onSubmit={submit}>
        <label>Name *<input name="name" required maxLength={100} pattern=".*\S.*" defaultValue={category?.name} /></label>
        <label>Description<input name="description" maxLength={500} defaultValue={category?.description} /></label>
        {kind === 'age' ? <>
          <label>Minimum age *<input name="minAge" type="number" required min={0} max={150} defaultValue={category?.minAge} /></label>
          <label>Maximum age (blank for no limit)<input name="maxAge" type="number" min={0} max={150} defaultValue={category?.maxAge ?? ''} /></label>
          <label>Color *<input name="color" type="color" required defaultValue={category?.color ?? '#a3e635'} /></label>
        </> : <>
          <label>Duration *<input name="durationValue" type="number" required min={1} max={3650} defaultValue={category?.durationValue} /></label>
          <label>Unit<select name="durationUnit" defaultValue={category?.durationUnit ?? 'months'}>
            {['days', 'weeks', 'months', 'years'].map((unit) => <option key={unit}>{unit}</option>)}
          </select></label>
        </>}
        <div className="actions">
          <button className="primary" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save'}</button>
          <button type="button" disabled={save.isPending} onClick={() => setEditing(undefined)}>Cancel</button>
        </div>
      </form>
    </section>}
    <label className="staff-form">Search categories<input type="search" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
    {list.isPending && <p role="status">Loading categories…</p>}
    {list.isError && <button onClick={() => void list.refetch()}>Retry</button>}
    {list.isSuccess && !visible.length && <p>No categories match your search.</p>}
    {visible.length > 0 && <div className="table-wrap"><table>
      <caption className="sr-only">Configured categories</caption>
      <thead><tr><th>Name</th><th>{kind === 'age' ? 'Age range' : 'Duration'}</th><th>Status</th>{editable && <th>Actions</th>}</tr></thead>
      <tbody>{visible.map((row) => <tr key={row.id}>
        <td>{row.name}</td>
        <td>{kind === 'age' ? row.maxAge === null ? `${row.minAge} and above` : `${row.minAge}–${row.maxAge}`
          : `${row.durationValue} ${row.durationUnit}`}</td>
        <td>{row.isActive ? 'Active' : 'Archived'}</td>
        {editable && <td><div className="actions">
          <button disabled={save.isPending} onClick={() => show(row)}>Edit</button>
          <button disabled={save.isPending} onClick={() => {
            if (row.isActive && !window.confirm(`Archive ${row.name}?`)) return;
            save.mutate({ id: row.id, values: { isActive: !row.isActive } });
          }}>{row.isActive ? 'Archive' : 'Restore'}</button>
        </div></td>}
      </tr>)}</tbody>
    </table></div>}
  </main>;
}
