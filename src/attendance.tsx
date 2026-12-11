import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from './config';
import { requestError as inventoryError, useBusinessDefaults, usePages } from './api-ui';

type AttendanceRecord = {
  id: string; memberId: string; memberName: string; memberReference: string;
  checkInAt: string; checkOutAt: string | null; durationMinutes: number | null; isOpen: boolean; method: string;
};
type MemberOption = { id: string; firstName: string; lastName: string; reference: string };
type Selection = { id: string; name: string; reference: string; method: 'staff' | 'qr' };

export function MemberQR({ memberId, reference }: { memberId: string; reference: string }) {
  const [url, setUrl] = useState('');
  const code = useMutation({
    mutationFn: async () => (await api.get<Blob>(`/members/${memberId}/attendance-qr`, { responseType: 'blob' })).data,
    onSuccess: (data) => {
      const blob = URL.createObjectURL(data);
      setUrl(blob);
      window.setTimeout(() => { URL.revokeObjectURL(blob); setUrl((current) => current === blob ? '' : current); }, 120_000);
    },
  });
  return <section className="pagination">
    <button disabled={code.isPending} onClick={() => code.mutate()}>{url ? 'Refresh member QR' : 'Generate member QR'}</button>
    {url && <div className="member-qr">
      <img src={url} width={160} height={160} alt={`Attendance QR for ${reference}`} />
      <a className="button" href={url} download={`${reference}-qr.png`}>Download QR image</a>
    </div>}
    {code.isError && <p role="alert">{inventoryError(code.error)}</p>}
  </section>;
}

export function Attendance({ admin = false, memberId }: { admin?: boolean; memberId?: string }) {
  const { timeZone } = useBusinessDefaults();
  const dateTime = (value: string) => new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short', timeZone }).format(new Date(value));
  const cache = useQueryClient();
  const [view, setView] = useState('today');
  const [search, setSearch] = useState('');
  const [selection, setSelection] = useState<Selection>();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [memberFilter, setMemberFilter] = useState('');
  const [manual, setManual] = useState(false);
  const [message, setMessage] = useState('');
  const endpoint = memberId ? `/members/${memberId}/attendance` :
    view === 'today' ? '/attendance/today' : view === 'open' ? '/attendance/currently-checked-in' : '/attendance';
  const records = usePages<AttendanceRecord>(endpoint, !memberId && view === 'history' ? {
    ...(from ? { from } : {}), ...(to ? { to } : {}), ...(memberFilter ? { memberId: memberFilter } : {}),
  } : undefined);
  const candidates = usePages<MemberOption>('/members', { search, status: 'current' }, Boolean(!memberId && search));
  const lookup = useMutation({
    mutationFn: async ({ code, method }: { code: string; method: Selection['method'] }) =>
      ({ ...(await api.get<{ data: Omit<Selection, 'method'> }>('/attendance/lookup', { params: { code } })).data.data, method }),
    onSuccess: (value) => { setSelection(value); setMessage(''); },
  });
  const decode = useMutation({
    mutationFn: async (file: File) => {
      if (file.size > 4 * 1024 * 1024) throw new Error('Select a QR image smaller than 4 MB.');
      const image = await createImageBitmap(file);
      try {
        const scale = Math.min(1, 1024 / Math.max(image.width, image.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        const context = canvas.getContext('2d');
        if (!context) throw new Error('This browser cannot open the QR image.');
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        const { default: jsQR } = await import('jsqr');
        const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
        const decoded = jsQR(pixels.data, pixels.width, pixels.height);
        if (!decoded) throw new Error('No readable QR code was found.');
        return decoded.data;
      } finally {
        image.close();
      }
    },
    onSuccess: (code) => lookup.mutate({ code, method: 'qr' }),
  });
  const save = useMutation({
    mutationFn: ({ path, body }: { path: string; body: Record<string, unknown> }) => api.post(`/attendance/${path}`, body),
    onSuccess: (_result, request) => {
      for (const key of ['/attendance', '/attendance/today', '/attendance/currently-checked-in',
        `/members/${request.body.memberId}/attendance`]) void cache.invalidateQueries({ queryKey: [key] });
      setMessage(request.path === 'check-in' ? 'Member checked in.' : request.path === 'check-out' ? 'Member checked out.' : 'Manual attendance recorded.');
      setSelection(undefined);
    },
  });
  const rows = records.data?.pages.flatMap((page) => page.data) ?? [];
  const content = <>
    <h1>{memberId ? 'Attendance History' : 'Attendance'}</h1>
    {message && <p role="status">{message}</p>}
    {!memberId && <section className="panel staff-form">
      <h2>Find a member</h2>
      <form onSubmit={(event) => {
        event.preventDefault();
        const term = String(new FormData(event.currentTarget).get('search')).trim();
        if (/^(fitcore:)?gym-m\d+$/i.test(term)) {
          lookup.mutate({ code: term, method: term.toLowerCase().startsWith('fitcore:') ? 'qr' : 'staff' });
          setSearch('');
        } else setSearch(term);
      }}>
        <label>Name, member ID, or QR text<input type="search" name="search" maxLength={120} required /></label>
        <button disabled={lookup.isPending}>Find member</button>
      </form>
      <label className="pagination">Read QR image<input type="file" accept="image/png,image/jpeg,image/webp" disabled={decode.isPending}
        onChange={(event) => { const image = event.target.files?.[0]; if (image) decode.mutate(image); }} /></label>
      {decode.isError && <p role="alert">{decode.error.message}</p>}
      {lookup.isError && <p role="alert">{inventoryError(lookup.error)}</p>}
      {search && candidates.isError && <p role="alert">{inventoryError(candidates.error)}</p>}
      {search && candidates.isSuccess && !candidates.data.pages.some((page) => page.data.length) && <p>No members match this name.</p>}
      {!!search && candidates.data?.pages.flatMap((page) => page.data).map((person) => <button className="pagination" key={person.id}
        onClick={() => setSelection({ id: person.id, name: `${person.firstName} ${person.lastName}`, reference: person.reference, method: 'staff' })}>
        {person.firstName} {person.lastName} · {person.reference}
      </button>)}
      {search && candidates.hasNextPage && <button onClick={() => void candidates.fetchNextPage()}>Load more members</button>}
      {selection && <form key={selection.id} className="pagination" onSubmit={(event) => {
        event.preventDefault();
        if (save.isPending) return;
        const field = new FormData(event.currentTarget);
        const overrideReason = String(field.get('overrideReason') ?? '').trim();
        const notes = String(field.get('notes') ?? '').trim();
        const base = { memberId: selection.id, notes, ...(overrideReason ? { overrideReason } : {}) };
        save.mutate({ path: manual ? 'manual' : 'check-in', body: manual ? {
          ...base, checkIn: new Date(String(field.get('checkIn'))).toISOString(), checkOut: new Date(String(field.get('checkOut'))).toISOString(),
        } : { ...base, method: selection.method } });
      }}>
        <h3>{selection.name} · {selection.reference}</h3>
        <label className="check"><input type="checkbox" checked={manual} onChange={(event) => setManual(event.target.checked)} /> Record a completed session</label>
        {manual && <>
          <label>Check-in (device local time) *<input name="checkIn" type="datetime-local" required /></label>
          <label>Check-out (device local time) *<input name="checkOut" type="datetime-local" required /></label>
        </>}
        <label>Notes<textarea name="notes" maxLength={500} /></label>
        {admin && <label>Entry override reason<textarea name="overrideReason" minLength={3} maxLength={300} /></label>}
        <div className="actions"><button className="primary" disabled={save.isPending}>{manual ? 'Record session' : 'Confirm check-in'}</button>
          {!manual && <button type="button" disabled={save.isPending}
            onClick={() => save.mutate({ path: 'check-out', body: { memberId: selection.id } })}>Check out</button>}
        </div>
      </form>}
    </section>}
    {save.isError && <p role="alert">{inventoryError(save.error)}</p>}
    {!memberId && <form className="finance-filters" onSubmit={(event) => {
      event.preventDefault();
      const values = new FormData(event.currentTarget);
      setFrom(String(values.get('from') ?? ''));
      setTo(String(values.get('to') ?? ''));
    }}>
      <label>View<select value={view} onChange={(event) => setView(event.target.value)}>
        <option value="today">Today</option><option value="open">Currently checked in</option><option value="history">Attendance history</option>
      </select></label>
      {view === 'history' && <>
        <label>From<input name="from" type="date" /></label><label>To<input name="to" type="date" /></label>
        {selection && <label className="check"><input type="checkbox" checked={memberFilter === selection.id}
          onChange={(event) => setMemberFilter(event.target.checked ? selection.id : '')} /> Selected member only</label>}
        {memberFilter && !selection && <button type="button" onClick={() => setMemberFilter('')}>Clear member filter</button>}
        <button>Apply date filter</button>
      </>}
    </form>}
    {records.isError && <p role="alert">{inventoryError(records.error)}</p>}
    {records.isPending && <p role="status">Loading attendance…</p>}
    {records.isSuccess && !rows.length && <p>No attendance records match this view.</p>}
    {rows.length > 0 && <div className="table-wrap"><table>
      <caption className="sr-only">Attendance sessions</caption>
      <thead><tr><th>Member</th><th>Check-in</th><th>Check-out</th><th>Minutes</th><th>Method</th>{!memberId && <th>Actions</th>}</tr></thead>
      <tbody>{rows.map((row) => <tr key={row.id}><td>{row.memberName} · {row.memberReference}</td><td>{dateTime(row.checkInAt)}</td>
        <td>{row.checkOutAt ? dateTime(row.checkOutAt) : 'Checked in'}</td><td>{row.durationMinutes ?? '—'}</td><td>{row.method}</td>
        {!memberId && <td>{row.isOpen && <button disabled={save.isPending}
          onClick={() => save.mutate({ path: 'check-out', body: { memberId: row.memberId } })}>Check out</button>}</td>}
      </tr>)}</tbody>
    </table></div>}
    {records.hasNextPage && <button className="pagination" disabled={records.isFetchingNextPage} onClick={() => void records.fetchNextPage()}>Load more</button>}
  </>;
  return memberId ? <section>{content}</section> : <main className="content">{content}</main>;
}
