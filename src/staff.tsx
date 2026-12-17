import { Guide, NoMatches } from './components/guide';
import { RowEdit } from './components/ui/row-actions';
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
import { ConfirmAction } from './components/ui/alert-dialog';

const roleLabels: Record<string, string> = {
  administrator: 'Administrator',
  receptionist: 'Receptionist',
  trainer: 'Trainer',
  cashier: 'Inventory Manager / Cashier',
};

type StaffRow = { id: string; email: string; displayName: string; role?: string; isActive: boolean };

function errorMessage(error: unknown) {
  return isAxiosError<{ message?: string }>(error)
    ? error.response?.data?.message || 'The request could not be completed.'
    : 'The request could not be completed.';
}

export function StaffDirectory() {
  const [cursors, setCursors] = useState<string[]>([]);
  const [selected, setSelected] = useState<StaffRow | undefined>();
  const [showForm, setShowForm] = useState(false);
  const cache = useQueryClient();
  const cursor = cursors.at(-1);
  const directory = useQuery({
    queryKey: ['staff-directory', cursor],
    queryFn: async () => (await api.get<{ data: StaffRow[]; pagination: { nextCursor: string | null } }>(
      '/users', { params: { cursor } },
    )).data,
  });
  const save = useWriteMutation({
    successMessage: selected ? 'Staff member updated.' : 'Staff member created.',
    mutationFn: async (values: { displayName: string; role: string; email?: string }) => {
      if (selected) await api.patch(`/users/${selected.id}`, values);
      else await api.post('/users', values);
    },
    onSuccess: () => {
      setShowForm(false);
      void cache.invalidateQueries({ queryKey: ['staff-directory'] });
    },
  });
  const status = useWriteMutation({
    successMessage: 'Staff member status updated.',
    mutationFn: (row: StaffRow) => api.patch(`/users/${row.id}/status`, { isActive: !row.isActive }),
    onSuccess: () => {
      void cache.invalidateQueries({ queryKey: ['staff-directory'] });
    },
  });
  function open(row?: StaffRow) {
    setSelected(row);
    save.reset();
    setShowForm(true);
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (save.isPending) return;
    const values = new FormData(event.currentTarget);
    save.mutate({
      displayName: String(values.get('displayName')).trim(),
      role: String(values.get('role')),
      ...(!selected ? { email: String(values.get('email')).trim() } : {}),
    });
  }
  return <main className="content">
    <div className="page-heading"><h1>Staff Directory</h1><Button disabled={save.isPending} onClick={() => open()}>Add staff</Button></div>
    {status.isError && <p role="alert">{errorMessage(status.error)}</p>}
    {showForm && <Card as="section" className="staff-form" aria-labelledby="staff-form-title">
      <h2 id="staff-form-title">{selected ? 'Edit Staff record' : 'Create Staff record'}</h2>
      <form key={selected?.id ?? 'new'} onSubmit={submit}>
        {!selected && <label>Email<Input name="email" type="email" required /></label>}
        <label>Name<Input name="displayName" defaultValue={selected?.displayName} maxLength={100} pattern=".*\S.*" required /></label>
        <label>Role<NativeSelect name="role" required defaultValue={selected?.role || 'receptionist'}>
          <option value="" disabled>Select a staff role</option>
          {Object.entries(roleLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </NativeSelect></label>
        {save.isError && <p role="alert">{errorMessage(save.error)}</p>}
        <div className="actions">
          <Button type="submit" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save'}</Button>
          <Button variant="outline" type="button" disabled={save.isPending} onClick={() => setShowForm(false)}>Cancel</Button>
        </div>
      </form>
    </Card>}
    {directory.isPending && <p role="status">Loading staff…</p>}
    {directory.isError && <p role="alert">{errorMessage(directory.error)} <Button variant="outline" onClick={() => void directory.refetch()}>Retry</Button></p>}
    {directory.data?.data.length === 0 && !showForm && (cursor ?
      <NoMatches subject="staff records" reset={() => setCursors([])} /> :
      <Guide title="Set up your team">Choose Add staff to save a name, email and role. Active trainers can be selected when you register or edit a member.</Guide>)}
    {Boolean(directory.data?.data.length) && <TableContainer><Table>
      <TableCaption className="sr-only">Staff records</TableCaption>
      <TableHeader><TableRow><TableHead>Name</TableHead><TableHead>Email</TableHead><TableHead>Role</TableHead><TableHead>Status</TableHead><TableHead>Actions</TableHead></TableRow></TableHeader>
      <TableBody>{directory.data?.data.map((row) => <TableRow key={row.id}>
        <TableCell>{row.displayName}</TableCell><TableCell>{row.email}</TableCell><TableCell>{row.role ? roleLabels[row.role] : 'Unassigned'}</TableCell>
        <TableCell><Badge data-status={row.isActive ? 'active' : 'inactive'}>{row.isActive ? 'Active' : 'Inactive'}</Badge></TableCell>
        <TableCell><div className="actions">
          <RowEdit name={row.displayName} disabled={save.isPending} onClick={() => open(row)} />
          <ConfirmAction label={row.isActive ? 'Deactivate' : 'Activate'} title={`${row.isActive ? 'Deactivate' : 'Activate'} ${row.displayName}?`}
            description={row.isActive ? 'This marks the staff account as inactive.' : 'This marks the staff account as active.'}
            destructive={row.isActive} disabled={status.isPending} onConfirm={() => status.mutate(row)} />
        </div></TableCell>
      </TableRow>)}</TableBody>
    </Table></TableContainer>}
    {directory.data && <div className="actions pagination">
      <Button variant="outline" disabled={!cursors.length} onClick={() => setCursors(cursors.slice(0, -1))}>Previous</Button>
      <Button variant="outline" disabled={!directory.data.pagination.nextCursor} onClick={() => {
        const next = directory.data.pagination.nextCursor;
        if (next) setCursors([...cursors, next]);
      }}>Next</Button>
    </div>}
  </main>;
}
