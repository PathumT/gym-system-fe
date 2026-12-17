import { Link } from 'react-router';
import { useWriteMutation } from './use-write-mutation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CalendarDays, ChevronRight, LogIn, LogOut, QrCode, RefreshCw, Search, X } from 'lucide-react';
import './attendance.css';
import { useEffect, useRef, useState } from 'react';
import { api } from './config';
import { requestError as inventoryError, useBusinessDefaults, usePages } from './api-ui';
import { TableContainer, Table, TableCaption, TableHeader, TableRow, TableHead, TableBody, TableCell } from './components/ui/table';
import { Textarea } from './components/ui/textarea';
import { Input } from './components/ui/input';
import { Card } from './components/ui/card';
import { Button } from './components/ui/button';
import { ImageFilePicker } from './components/ui/image-file-picker';

type AttendanceRecord = {
  id: string; memberId: string; memberName: string; memberReference: string;
  checkInAt: string; checkOutAt: string | null; durationMinutes: number | null; isOpen: boolean; method: string;
};
type MemberOption = { id: string; firstName: string; lastName: string; reference: string };
type Selection = { checkedIn: boolean; id: string; name: string; reference: string; method: 'staff' | 'qr' };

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
    <Button variant="outline" disabled={code.isPending} onClick={() => code.mutate()}>{url ? 'Refresh member QR' : 'Generate member QR'}</Button>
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
  const [view, setView] = useState<'today' | 'open' | 'history'>('today');
  const [search, setSearch] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const [term, setTerm] = useState('');
  const [qr, setQr] = useState(false);
  const query = term.trim();
  const isCode = /^(fitcore:)?gym-m\d+$/i.test(query);
  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(query), 300);
    return () => window.clearTimeout(timer);
  }, [query]);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [memberFilter, setMemberFilter] = useState('');
  const [manual, setManual] = useState(false);
  const endpoint = memberId ? `/members/${memberId}/attendance` :
    view === 'today' ? '/attendance/today' : view === 'open' ? '/attendance/currently-checked-in' : '/attendance';
  const records = usePages<AttendanceRecord>(endpoint, !memberId && view === 'history' ? {
    ...(from ? { from } : {}), ...(to ? { to } : {}), ...(memberFilter ? { memberId: memberFilter } : {}),
  } : undefined);
  const candidates = usePages<MemberOption>('/members', { search, status: 'current' }, Boolean(!memberId && search && search === query && !query.toLowerCase().startsWith('fitcore:')));
  const lookup = useMutation({
    mutationFn: async ({ code, method }: { code: string; method: Selection['method'] }) =>
      ({ ...(await api.get<{ data: Omit<Selection, 'method'> }>('/attendance/lookup', { params: { code } })).data.data, method }),
    onSuccess: () => { setTerm(''); setQr(false); setManual(false); },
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
  const save = useWriteMutation({
    successMessage: ({ path }) => path === 'check-in' ? 'Member checked in.' : path === 'check-out' ? 'Member checked out.' : 'Attendance recorded.',
    mutationFn: ({ path, body }: { path: string; body: Record<string, unknown> }) => api.post(`/attendance/${path}`, body),
    onSuccess: (_result, request) => {
      for (const key of ['/attendance', '/attendance/today', '/attendance/currently-checked-in',
        `/members/${request.body.memberId}/attendance`]) void cache.invalidateQueries({ queryKey: [key] });
      void cache.invalidateQueries({ queryKey: ['dashboard'] });
      if (request.body.memberId === lookup.data?.id) clearMember();
      if (request.path === 'check-in') setView('today');
    },
  });
  const rows = records.data?.pages.flatMap((page) => page.data) ?? [];
  const selection = lookup.data;
  const busy = lookup.isPending || decode.isPending || save.isPending;
  const matches = candidates.data?.pages.flatMap((page) => page.data) ?? [];
  function clearMember() {
    lookup.reset();
    decode.reset();
    save.reset();
    setManual(false);
    setMemberFilter('');
    input.current?.focus();
  }
  function find(code: string) {
    if (busy) return;
    decode.reset();
    save.reset();
    lookup.mutate({ code, method: code.toLowerCase().startsWith('fitcore:') ? 'qr' : 'staff' });
  }
  const content = <>
    {memberId ? <h1>Attendance History</h1> : <>
      <div className="desk-heading">
        <h1>Attendance</h1>
        <span><CalendarDays size={17} />{new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric', timeZone }).format(new Date())}</span>
      </div>
      <Card as="section" className="desk">
        <h2>Check in or out</h2>
        <form className="desk-search" onSubmit={(event) => {
          event.preventDefault();
          if (isCode) find(query);
          else if (search === query && matches.length === 1) find(matches[0].reference);
          else setSearch(query);
        }}>
          <label><Search size={19} aria-hidden="true" />
            <Input ref={input} aria-label="Find a member" placeholder="Name, member ID or QR text" type="search" autoComplete="off"
              required maxLength={120} value={term} readOnly={busy} onChange={(event) => {
                setTerm(event.target.value);
                if (selection || lookup.isError || save.isError) clearMember();
              }} />
          </label>
          <Button type="submit" disabled={busy || !query}>{lookup.isPending ? 'Finding?' : 'Find member'}</Button>
          <Button variant="outline" disabled={busy} aria-expanded={qr} onClick={() => {
            clearMember(); setTerm(''); setQr(!qr);
          }}><QrCode size={18} />QR image</Button>
        </form>
        {qr && <div className="desk-qr">
          <ImageFilePicker label="QR image" maxMB={4} busy={busy}
            onFileChange={(image) => { decode.reset(); lookup.reset(); if (image) decode.mutate(image); }} />
          {decode.isPending && <p role="status">Reading QR image?</p>}
          {decode.isError && <p role="alert">{decode.error.message}</p>}
        </div>}
        {lookup.isError && <p role="alert">{inventoryError(lookup.error)}</p>}
        {query && !query.toLowerCase().startsWith('fitcore:') && !lookup.isPending && <div className="desk-matches">
          {query !== search || candidates.isPending ? <p role="status">Searching?</p>
            : candidates.isError ? <p role="alert">{inventoryError(candidates.error)}</p>
            : !matches.length ? <p>No matching members. Check the spelling or member ID.</p>
            : matches.map((person) => <Button key={person.id} variant="ghost" disabled={busy} onClick={() => find(person.reference)}>
              <strong>{person.firstName} {person.lastName}</strong><span>{person.reference}</span><ChevronRight size={16} />
            </Button>)}
          {query === search && candidates.hasNextPage && <Button variant="outline" disabled={candidates.isFetchingNextPage}
            onClick={() => void candidates.fetchNextPage()}>More members</Button>}
        </div>}
      {selection && <form key={selection.id} className="desk-session" onSubmit={(event) => {
        event.preventDefault();
        if (save.isPending) return;
        const field = new FormData(event.currentTarget);
        const overrideReason = String(field.get('overrideReason') ?? '').trim();
        const notes = String(field.get('notes') ?? '').trim();
        const base = { memberId: selection.id, notes, ...(overrideReason ? { overrideReason } : {}) };
        save.mutate({ path: manual ? 'manual' : selection.checkedIn ? 'check-out' : 'check-in', body: manual ? {
          ...base, checkIn: new Date(String(field.get('checkIn'))).toISOString(), checkOut: new Date(String(field.get('checkOut'))).toISOString(),
        } : selection.checkedIn ? { memberId: selection.id } : { ...base, method: selection.method } });
      }}>
        <div className="desk-person">
          <div><strong>{selection.name}</strong><small className="desk-ref">{selection.reference}</small></div>
          <span className="desk-status">{selection.checkedIn ? 'Checked in' : 'Not checked in'}</span>
          <Button type="submit" disabled={busy}>
            {manual ? 'Record session' : selection.checkedIn ? <><LogOut size={17} />Check out</> : <><LogIn size={17} />Check in</>}
          </Button>
          <Button variant="ghost" aria-label="Clear member" disabled={busy} onClick={clearMember}><X size={18} /></Button>
        </div>
        <label className="check"><Input type="checkbox" checked={manual} disabled={busy} onChange={(event) => setManual(event.target.checked)} /> Record a completed session</label>
        {manual && <div className="desk-dates">
          <label>Check-in (device time)<Input name="checkIn" type="datetime-local" required /></label>
          <label>Check-out (device time)<Input name="checkOut" type="datetime-local" required /></label>
        </div>}
        {(manual || !selection.checkedIn) && <details>
          <summary>{admin ? 'Notes and entry override' : 'Notes'}</summary>
          <label>Notes<Textarea name="notes" maxLength={500} /></label>
          {admin && <label>Entry override reason<Textarea name="overrideReason" minLength={3} maxLength={300} /></label>}
        </details>}
      </form>}
      </Card>
      <div className="desk-views">
        {(['today', 'open', 'history'] as const).map((key) => <Button key={key} variant="ghost"
          aria-pressed={view === key} onClick={() => setView(key)}>{{ today: 'Today', open: 'Checked in', history: 'History' }[key]}</Button>)}
        <Button variant="ghost" title="Refresh attendance" aria-label="Refresh attendance" disabled={records.isFetching} onClick={() => void records.refetch()}><RefreshCw size={16} /></Button>
      </div>
      {view === 'history' && <form key={from + '/' + to} className="finance-filters" onSubmit={(event) => {
        event.preventDefault();
        const values = new FormData(event.currentTarget);
        setFrom(String(values.get('from'))); setTo(String(values.get('to')));
      }} onReset={() => { setFrom(''); setTo(''); setMemberFilter(''); }}>
        <label>From<Input name="from" type="date" defaultValue={from} /></label>
        <label>To<Input name="to" type="date" defaultValue={to} /></label>
        {selection && <label className="check"><Input type="checkbox" checked={memberFilter === selection.id}
          onChange={(event) => setMemberFilter(event.target.checked ? selection.id : '')} /> Only {selection.name}</label>}
        <Button type="submit">Apply dates</Button>
        <Button type="reset" variant="outline">Reset</Button>
      </form>}
    </>}
    {save.isError && <p role="alert">{inventoryError(save.error)}</p>}
    {records.isError && <p role="alert">{inventoryError(records.error)}</p>}
    {records.isPending && <p role="status">Loading attendance…</p>}
    {records.isSuccess && !rows.length && <div className="desk-empty">
      <CalendarDays size={28} aria-hidden="true" />
      <strong>{memberId || view === 'history' ? 'No sessions found' : view === 'open' ? 'Nobody is checked in' : 'No check-ins yet today'}</strong>
      {memberId && <span>Open <Link to="/attendance">Attendance</Link> to check this member in.</span>}
      {!memberId && <span>{view === 'history' ? 'Try a different date range or member.' : 'Search for a member above to start a visit.'}</span>}
    </div>}
    {rows.length > 0 && <TableContainer className="desk-records"><Table>
      <TableCaption className="sr-only">Attendance sessions</TableCaption>
      <TableHeader><TableRow><TableHead>Member</TableHead><TableHead>Check-in</TableHead><TableHead>Check-out</TableHead><TableHead>Minutes</TableHead><TableHead>Method</TableHead>{!memberId && <TableHead>Actions</TableHead>}</TableRow></TableHeader>
      <TableBody>{rows.map((row) => <TableRow key={row.id}><TableCell>{row.memberName} · {row.memberReference}</TableCell><TableCell data-label="Check-in">{dateTime(row.checkInAt)}</TableCell>
        <TableCell data-label="Check-out">{row.checkOutAt ? dateTime(row.checkOutAt) : <span className="desk-status">Checked in</span>}</TableCell><TableCell data-label="Minutes">{row.durationMinutes ?? '—'}</TableCell><TableCell data-label="Method">{row.method}</TableCell>
        {!memberId && <TableCell className="desk-checkout">{row.isOpen && <Button variant="outline" disabled={busy}
          onClick={() => save.mutate({ path: 'check-out', body: { memberId: row.memberId } })}>Check out</Button>}</TableCell>}
      </TableRow>)}</TableBody>
    </Table></TableContainer>}
    {records.hasNextPage && <Button variant="outline" className="pagination" disabled={records.isFetchingNextPage} onClick={() => void records.fetchNextPage()}>Load more</Button>}
  </>;
  return memberId ? <section>{content}</section> : <main className="content attendance-page">{content}</main>;
}
