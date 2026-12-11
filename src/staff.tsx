import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { EmailAuthProvider, reauthenticateWithCredential, updatePassword } from 'firebase/auth';
import { useState, type FormEvent } from 'react';
import { api, auth } from './config';
import { NoticePreferences } from './settings';

const roleLabels: Record<string, string> = {
  administrator: 'Administrator',
  receptionist: 'Receptionist',
  trainer: 'Trainer',
  cashier: 'Inventory Manager / Cashier',
};

type StaffRow = { id: string; email: string; displayName: string; role: string; isActive: boolean };

function errorMessage(error: unknown) {
  return isAxiosError<{ message?: string }>(error)
    ? error.response?.data?.message || 'The request could not be completed.'
    : 'The request could not be completed.';
}

export function StaffDirectory() {
  const [cursors, setCursors] = useState<string[]>([]);
  const [selected, setSelected] = useState<StaffRow | undefined>();
  const [showForm, setShowForm] = useState(false);
  const [message, setMessage] = useState('');
  const cache = useQueryClient();
  const cursor = cursors.at(-1);
  const directory = useQuery({
    queryKey: ['staff-directory', cursor],
    queryFn: async () => (await api.get<{ data: StaffRow[]; pagination: { nextCursor: string | null } }>(
      '/users', { params: { cursor } },
    )).data,
  });
  const save = useMutation({
    mutationFn: async (values: { displayName: string; role: string; email?: string }) => {
      if (selected) await api.patch(`/users/${selected.id}`, values);
      else await api.post('/users', values);
    },
    onSuccess: () => {
      setMessage(selected ? 'Staff account updated.' : 'Staff account created. The user can set their password with the reset link on the sign-in page.');
      setShowForm(false);
      void cache.invalidateQueries({ queryKey: ['staff-directory'] });
    },
  });
  const status = useMutation({
    mutationFn: (row: StaffRow) => api.patch(`/users/${row.id}/status`, { isActive: !row.isActive }),
    onSuccess: () => {
      setMessage('Staff access updated.');
      void cache.invalidateQueries({ queryKey: ['staff-directory'] });
    },
  });
  function open(row?: StaffRow) {
    setSelected(row);
    setMessage('');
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
    <div className="page-heading"><h1>User Management</h1><button className="primary" disabled={save.isPending} onClick={() => open()}>Add staff</button></div>
    {message && <p role="status">{message}</p>}
    {status.isError && <p role="alert">{errorMessage(status.error)}</p>}
    {showForm && <section className="panel staff-form" aria-labelledby="staff-form-title">
      <h2 id="staff-form-title">{selected ? 'Edit staff account' : 'Create staff account'}</h2>
      <form key={selected?.id ?? 'new'} onSubmit={submit}>
        {!selected && <label>Email<input name="email" type="email" required /></label>}
        <label>Name<input name="displayName" defaultValue={selected?.displayName} maxLength={100} pattern=".*\S.*" required /></label>
        <label>Role<select name="role" defaultValue={selected?.role || 'receptionist'}>
          {Object.entries(roleLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        {save.isError && <p role="alert">{errorMessage(save.error)}</p>}
        <div className="actions">
          <button className="primary" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save'}</button>
          <button type="button" disabled={save.isPending} onClick={() => setShowForm(false)}>Cancel</button>
        </div>
      </form>
    </section>}
    {directory.isPending && <p role="status">Loading staff…</p>}
    {directory.isError && <p role="alert">{errorMessage(directory.error)} <button onClick={() => void directory.refetch()}>Retry</button></p>}
    {directory.data?.data.length === 0 && <p>No staff accounts on this page.</p>}
    {Boolean(directory.data?.data.length) && <div className="table-wrap"><table>
      <caption className="sr-only">Staff accounts</caption>
      <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th>Actions</th></tr></thead>
      <tbody>{directory.data?.data.map((row) => <tr key={row.id}>
        <td>{row.displayName}</td><td>{row.email}</td><td>{roleLabels[row.role]}</td><td>{row.isActive ? 'Active' : 'Inactive'}</td>
        <td><div className="actions">
          <button disabled={save.isPending} onClick={() => open(row)}>Edit</button>
          <button disabled={status.isPending} onClick={() => {
            if (window.confirm(`${row.isActive ? 'Deactivate' : 'Activate'} ${row.displayName}?`)) status.mutate(row);
          }}>{row.isActive ? 'Deactivate' : 'Activate'}</button>
        </div></td>
      </tr>)}</tbody>
    </table></div>}
    {directory.data && <div className="actions pagination">
      <button disabled={!cursors.length} onClick={() => setCursors(cursors.slice(0, -1))}>Previous</button>
      <button disabled={!directory.data.pagination.nextCursor} onClick={() => {
        const next = directory.data.pagination.nextCursor;
        if (next) setCursors([...cursors, next]);
      }}>Next</button>
    </div>}
  </main>;
}

export function Account({ name, email }: { name: string; email: string }) {
  const [message, setMessage] = useState('');
  const cache = useQueryClient();
  const profile = useMutation({
    mutationFn: (displayName: string) => api.patch('/auth/me', { displayName }),
    onSuccess: () => { void cache.invalidateQueries({ queryKey: ['staff'] }); },
  });
  const password = useMutation({
    mutationFn: async ({ current, next }: { current: string; next: string }) => {
      const user = auth?.currentUser;
      if (!user?.email) throw new Error('Session unavailable');
      await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, current));
      await updatePassword(user, next);
    },
  });
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (password.isPending) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const next = String(data.get('next'));
    setMessage('');
    if (next !== data.get('confirmation')) {
      setMessage('New passwords must match.');
      return;
    }
    try {
      await password.mutateAsync({ current: String(data.get('current')), next });
      form.reset();
      setMessage('Password updated.');
    } catch {
      setMessage('The password could not be changed. Check your current password and try again.');
    }
  }
  return <main className="content">
    <h1>Account</h1>
    <section className="panel staff-form">
      <h2>Staff profile</h2>
      <p>{email}</p>
      <form onSubmit={(event) => {
        event.preventDefault();
        if (profile.isPending) return;
        const form = new FormData(event.currentTarget);
        profile.mutate(String(form.get('displayName')).trim());
      }}>
        <label>Display name *<input name="displayName" defaultValue={name} maxLength={100} required /></label>
        {profile.isError && <p role="alert">{errorMessage(profile.error)}</p>}
        {profile.isSuccess && <p role="status">Profile saved.</p>}
        <button className="primary" disabled={profile.isPending}>Save profile</button>
      </form>
    </section>
    <section className="panel staff-form">
      <h2>Change password</h2>
      <form onSubmit={(event) => void submit(event)}>
        <label>Current password<input type="password" name="current" autoComplete="current-password" required /></label>
        <label>New password<input type="password" name="next" autoComplete="new-password" minLength={8} required /></label>
        <label>Confirm password<input type="password" name="confirmation" autoComplete="new-password" minLength={8} required /></label>
        {message && <p role="status">{message}</p>}
        <button className="primary" disabled={password.isPending}>{password.isPending ? 'Saving…' : 'Change password'}</button>
      </form>
    </section>
    <NoticePreferences />
  </main>;
}
