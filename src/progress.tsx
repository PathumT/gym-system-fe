import { Guide } from './components/guide';
import { useWriteMutation } from './use-write-mutation';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from './config';
import { requestError as inventoryError, usePages } from './api-ui';
import { ImageUploader } from './media';
import { TableContainer, Table, TableCaption, TableHeader, TableRow, TableHead, TableBody, TableCell } from './components/ui/table';
import { NativeSelect } from './components/ui/native-select';
import { Card } from './components/ui/card';
import { Textarea } from './components/ui/textarea';
import { Input } from './components/ui/input';
import { Button } from './components/ui/button';

const measurements = [
  ['weightKg', 'Weight (kg)', 750], ['heightCm', 'Height (cm)', 300], ['waistCm', 'Waist (cm)', 300],
  ['chestCm', 'Chest (cm)', 300], ['hipCm', 'Hips (cm)', 300], ['armCm', 'Arm (cm)', 150],
  ['thighCm', 'Thigh (cm)', 150], ['bodyFatPercent', 'Body fat (%)', 100],
] as const;

type Measurement = typeof measurements[number][0];
type ProgressRecord = Partial<Record<Measurement, number>> & {
  id: string; date: string; notes?: string; strengthNotes?: string; bmi?: number; photoConsent?: boolean; hasImage?: boolean;
};

export function FitnessProgress({ memberId, canRecord }: { memberId: string; canRecord: boolean }) {
  const path = `/members/${memberId}/progress`;
  const progress = usePages<ProgressRecord>(path);
  const cache = useQueryClient();
  const [metric, setMetric] = useState<Measurement>('weightKg');
  const [open, setOpen] = useState(false);
  const save = useWriteMutation({
    successMessage: 'Progress recorded.',
    mutationFn: (values: Record<string, unknown>) => api.post(path, values),
    onSuccess: () => {
      void cache.invalidateQueries({ queryKey: [path] });
      setOpen(false);
    },
  });
  const latest = progress.data?.pages.flatMap((page) => page.data) ?? [];
  const series = latest.filter((row) => row[metric] != null).reverse();
  const label = measurements.find(([key]) => key === metric)?.[1];
  return <section>
    <div className="page-heading"><h2>Fitness Progress</h2>{canRecord && <Button onClick={() => setOpen(!open)}>{open ? 'Close form' : 'Record progress'}</Button>}</div>
    {open && <form className="panel member-form" onSubmit={(event) => {
      event.preventDefault();
      if (save.isPending) return;
      const data = new FormData(event.currentTarget);
      const values: Record<string, unknown> = {
        date: String(data.get('date')), notes: String(data.get('notes') ?? ''),
        strengthNotes: String(data.get('strengthNotes') ?? ''), photoConsent: data.has('photoConsent'),
      };
      for (const [key] of measurements) if (data.get(key) !== '') values[key] = Number(data.get(key));
      save.mutate(values);
    }}>
      <label>Measurement date *<Input name="date" type="date" required /></label>
      {measurements.map(([key, name, max]) => <label key={key}>{name}<Input name={key} type="number" min={1} max={max} step=".01" /></label>)}
      <label>Notes<Textarea name="notes" maxLength={1000} /></label>
      <label>Strength performance<Textarea name="strengthNotes" maxLength={1000} /></label>
      <label className="check"><Input type="checkbox" name="photoConsent" /> The member consented to a progress photo for this record.</label>
      {save.isError && <p role="alert">{inventoryError(save.error)}</p>}
      <div className="actions"><Button type="submit" disabled={save.isPending}>Save progress</Button>
        <Button variant="outline" type="button" disabled={save.isPending} onClick={() => setOpen(false)}>Cancel</Button></div>
    </form>}
    {progress.isPending && <p role="status">Loading progress…</p>}
    {progress.isError && <p role="alert">{inventoryError(progress.error)}</p>}
    {progress.isSuccess && !latest.length && !open && <Guide title="Track changes over time">{canRecord ? 'Choose Record progress to save a dated measurement. Add another entry later to compare results.' : 'Saved measurements and progress charts for this member appear here.'}</Guide>}
    {latest.length > 0 && <>
      <Card as="section" className="pagination">
        <label className="staff-form">Measurement<NativeSelect value={metric} onChange={(event) => setMetric(event.target.value as Measurement)}>
          {measurements.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
        </NativeSelect></label>
        {series.length ? <figure className="chart-figure" aria-label={`${label} over time`}><ResponsiveContainer width="100%" height={250}>
          <LineChart data={series}>
            <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" /><XAxis dataKey="date" stroke="var(--muted)" />
            <YAxis stroke="var(--muted)" domain={['auto', 'auto']} /><Tooltip contentStyle={{ background: 'var(--surface)', borderColor: 'var(--border)' }} />
            <Line type="monotone" name={label} dataKey={metric} stroke="#65a30d" strokeWidth={3} />
          </LineChart>
        </ResponsiveContainer></figure> : <p>Choose another metric or record this measurement to see its trend.</p>}
      </Card>
      <TableContainer className="pagination"><Table>
        <TableCaption className="sr-only">Historical fitness progress</TableCaption>
        <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>{label}</TableHead><TableHead>BMI</TableHead><TableHead>Notes</TableHead><TableHead>Progress photo</TableHead></TableRow></TableHeader>
        <TableBody>{latest.map((item) => <TableRow key={item.id}><TableCell>{item.date}</TableCell><TableCell>{item[metric] ?? '—'}</TableCell><TableCell>{item.bmi ?? '—'}</TableCell>
          <TableCell>{[item.strengthNotes, item.notes].filter(Boolean).join(' · ') || '—'}</TableCell>
          <TableCell>{item.photoConsent && (canRecord || item.hasImage) &&
            <ImageUploader route={`${path}/${item.id}/photo`} label="Progress photo" alt={`Progress photo on ${item.date}`}
              hasImage={Boolean(item.hasImage)} readOnly={!canRecord} saveLabel="Upload photo"
              onUploaded={() => void cache.invalidateQueries({ queryKey: [path] })} />}
          </TableCell></TableRow>)}</TableBody>
      </Table></TableContainer>
    </>}
    {progress.hasNextPage && <Button variant="outline" className="pagination" disabled={progress.isFetchingNextPage} onClick={() => void progress.fetchNextPage()}>Load more history</Button>}
  </section>;
}
