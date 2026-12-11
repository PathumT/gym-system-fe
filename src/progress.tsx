import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from './config';
import { requestError as inventoryError, usePages } from './api-ui';
import { ImageUploader, PrivateImage } from './media';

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
  const save = useMutation({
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
    <div className="page-heading"><h2>Fitness Progress</h2>{canRecord && <button className="primary" onClick={() => setOpen(!open)}>{open ? 'Close form' : 'Record progress'}</button>}</div>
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
      <label>Measurement date *<input name="date" type="date" required /></label>
      {measurements.map(([key, name, max]) => <label key={key}>{name}<input name={key} type="number" min={1} max={max} step=".01" /></label>)}
      <label>Notes<textarea name="notes" maxLength={1000} /></label>
      <label>Strength performance<textarea name="strengthNotes" maxLength={1000} /></label>
      <label className="check"><input type="checkbox" name="photoConsent" /> The member consented to a progress photo for this record.</label>
      {save.isError && <p role="alert">{inventoryError(save.error)}</p>}
      <div className="actions"><button className="primary" disabled={save.isPending}>Save progress</button>
        <button type="button" disabled={save.isPending} onClick={() => setOpen(false)}>Cancel</button></div>
    </form>}
    {progress.isPending && <p role="status">Loading progress…</p>}
    {progress.isError && <p role="alert">{inventoryError(progress.error)}</p>}
    {progress.isSuccess && !latest.length && <p>No progress measurements have been recorded.</p>}
    {latest.length > 0 && <>
      <section className="panel pagination">
        <label className="staff-form">Measurement<select value={metric} onChange={(event) => setMetric(event.target.value as Measurement)}>
          {measurements.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
        </select></label>
        {series.length ? <figure className="chart-figure" aria-label={`${label} over time`}><ResponsiveContainer width="100%" height={250}>
          <LineChart data={series}>
            <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" /><XAxis dataKey="date" stroke="var(--muted)" />
            <YAxis stroke="var(--muted)" domain={['auto', 'auto']} /><Tooltip contentStyle={{ background: 'var(--surface)', borderColor: 'var(--border)' }} />
            <Line type="monotone" name={label} dataKey={metric} stroke="#65a30d" strokeWidth={3} />
          </LineChart>
        </ResponsiveContainer></figure> : <p>No measurements recorded for this metric.</p>}
      </section>
      <div className="table-wrap pagination"><table>
        <caption className="sr-only">Historical fitness progress</caption>
        <thead><tr><th>Date</th><th>{label}</th><th>BMI</th><th>Notes</th><th>Progress photo</th></tr></thead>
        <tbody>{latest.map((item) => <tr key={item.id}><td>{item.date}</td><td>{item[metric] ?? '—'}</td><td>{item.bmi ?? '—'}</td>
          <td>{[item.strengthNotes, item.notes].filter(Boolean).join(' · ') || '—'}</td>
          <td>{item.photoConsent && <>
            <PrivateImage route={`${path}/${item.id}/photo`} alt={`Progress photo on ${item.date}`} enabled={Boolean(item.hasImage)} />
            {canRecord && <ImageUploader route={`${path}/${item.id}/photo`} label="Progress photo"
              onUploaded={() => void cache.invalidateQueries({ queryKey: [path] })} />}
          </>}</td></tr>)}</tbody>
      </table></div>
    </>}
    {progress.hasNextPage && <button className="pagination" disabled={progress.isFetchingNextPage} onClick={() => void progress.fetchNextPage()}>Load more history</button>}
  </section>;
}
