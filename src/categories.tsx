import { Link } from 'react-router';
import { Guide, NoMatches } from './components/guide';
import { RowEdit, RowDelete } from './components/ui/row-actions';
import { useWriteMutation } from './use-write-mutation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { useState, type FormEvent } from 'react';
import { api } from './config';
import { TableContainer, Table, TableCaption, TableHeader, TableRow, TableHead, TableBody, TableCell } from './components/ui/table';
import { NativeSelect } from './components/ui/native-select';
import { Input } from './components/ui/input';
import { Card } from './components/ui/card';
import { Button } from './components/ui/button';
import { Badge } from './components/ui/badge';

type Category = {
  id: string; name: string; description?: string; isActive: boolean;
  minAge?: number; maxAge?: number | null; color?: string; durationValue?: number; durationUnit?: string;
};

export function Categories({ kind, editable }: { kind: 'age' | 'payment'; editable: boolean }) {
  const key = `${kind}-categories`;
  const cache = useQueryClient();
  const [editing, setEditing] = useState<Category | 'new'>();
  const [search, setSearch] = useState('');
  const category = typeof editing === 'object' ? editing : undefined;
  const list = useQuery({
    queryKey: [key],
    queryFn: async () => (await api.get<{ data: Category[] }>(`/${key}`)).data.data,
  });
  const save = useWriteMutation({
    successMessage: ({ id }) => id ? 'Category updated.' : 'Category created.',
    mutationFn: ({ id, values }: { id?: string; values: Record<string, unknown> }) =>
      id ? api.patch(`/${key}/${id}`, values) : api.post(`/${key}`, values),
    onSuccess: () => {
      setEditing(undefined);
      void cache.invalidateQueries({ queryKey: [key] });
      if (kind === 'age') {
        void cache.invalidateQueries({ queryKey: ['members'] });
        void cache.invalidateQueries({ queryKey: ['member'] });
      }
    },
  });
  function show(value: Category | 'new') {
    save.reset();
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
      {editable && <Button disabled={save.isPending} onClick={() => show('new')}>Add category</Button>}
    </div>
    {error && <p role="alert">{typeof detail === 'string' ? detail : 'The category request could not be completed.'}</p>}
    {editing && <Card as="section" className="staff-form">
      <h2>{category ? 'Edit category' : 'New category'}</h2>
      <form key={category?.id ?? 'new'} onSubmit={submit}>
        <label>Name *<Input name="name" required maxLength={100} pattern=".*\S.*" defaultValue={category?.name} /></label>
        <label>Description<Input name="description" maxLength={500} defaultValue={category?.description} /></label>
        {kind === 'age' ? <>
          <label>Minimum age *<Input name="minAge" type="number" required min={0} max={150} defaultValue={category?.minAge} /></label>
          <label>Maximum age (blank for no limit)<Input name="maxAge" type="number" min={0} max={150} defaultValue={category?.maxAge ?? ''} /></label>
          <label>Color *<Input name="color" type="color" required defaultValue={category?.color ?? '#a3e635'} /></label>
        </> : <>
          <label>Duration *<Input name="durationValue" type="number" required min={1} max={3650} defaultValue={category?.durationValue} /></label>
          <label>Unit<NativeSelect name="durationUnit" defaultValue={category?.durationUnit ?? 'months'}>
            {['days', 'weeks', 'months', 'years'].map((unit) => <option key={unit}>{unit}</option>)}
          </NativeSelect></label>
        </>}
        <div className="actions">
          <Button type="submit" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save'}</Button>
          <Button variant="outline" type="button" disabled={save.isPending} onClick={() => setEditing(undefined)}>Cancel</Button>
        </div>
      </form>
    </Card>}
    <label className="staff-form">Search categories<Input type="search" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
    {list.isPending && <p role="status">Loading categories…</p>}
    {list.isError && <Button variant="outline" onClick={() => void list.refetch()}>Retry</Button>}
    {list.isSuccess && !visible.length && !editing && (search.trim() ? <NoMatches subject="categories" reset={() => setSearch('')} /> :
      kind === 'age' ? <Guide title="Group members by age">Choose Add category and enter an age range, such as 18 to 25. Members are grouped by date of birth for reports and training filters.</Guide> :
      <Guide title="Set the length of a membership">Choose Add category to define a billing period, such as one month. Then use that category in a membership plan to set the price.</Guide>)}
    {kind === 'payment' && !!visible.length && !editing && <p>Choose a category when creating a <Link to="/membership-plans">membership plan</Link> to set its duration.</p>}
    {visible.length > 0 && <TableContainer><Table>
      <TableCaption className="sr-only">Configured categories</TableCaption>
      <TableHeader><TableRow><TableHead>Name</TableHead><TableHead>{kind === 'age' ? 'Age range' : 'Duration'}</TableHead><TableHead>Status</TableHead>{editable && <TableHead>Actions</TableHead>}</TableRow></TableHeader>
      <TableBody>{visible.map((row) => <TableRow key={row.id}>
        <TableCell>{row.name}</TableCell>
        <TableCell>{kind === 'age' ? row.maxAge === null ? `${row.minAge} and above` : `${row.minAge}–${row.maxAge}`
          : `${row.durationValue} ${row.durationUnit}`}</TableCell>
        <TableCell><Badge data-status={row.isActive ? 'active' : 'archived'}>{row.isActive ? 'Active' : 'Archived'}</Badge></TableCell>
        {editable && <TableCell><div className="actions">
          <RowEdit name={row.name} disabled={save.isPending} onClick={() => show(row)} />
          {row.isActive
            ? <RowDelete name={row.name}
                description="The category will move to Archived. You can restore it later."
                disabled={save.isPending} onConfirm={() => save.mutate({ id: row.id, values: { isActive: false } })} />
            : <Button variant="outline" disabled={save.isPending} onClick={() => save.mutate({ id: row.id, values: { isActive: true } })}>Restore</Button>}
        </div></TableCell>}
      </TableRow>)}</TableBody>
    </Table></TableContainer>}
  </main>;
}
