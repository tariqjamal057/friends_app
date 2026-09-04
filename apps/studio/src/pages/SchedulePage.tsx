import { useState, type FormEvent } from 'react';
import {
  Button,
  EmptyState,
  ErrorState,
  Field,
  Input,
  PageHeader,
  ScheduleCard,
  Skeleton,
  useToast,
} from '@friend-live/ui';
import type { ScheduledStreamDto } from '@friend-live/contracts';
import { studioApi } from '../api/resources';
import { useApi } from '../lib/useApi';

function toLocalInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function SchedulePage() {
  const { toast } = useToast();
  const { data, loading, error, refetch } = useApi(() => studioApi.schedule());
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [when, setWhen] = useState(() => toLocalInputValue(new Date(Date.now() + 24 * 60 * 60 * 1000)));
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<ScheduledStreamDto | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const scheduledAt = new Date(when).toISOString();
      if (editing) {
        await studioApi.updateSchedule(editing.id, { title, description: description || undefined, scheduledAt });
        toast('Schedule updated.', 'success');
      } else {
        await studioApi.createSchedule({ title, description: description || undefined, scheduledAt });
        toast('Stream scheduled — followers have been notified.', 'success');
      }
      setTitle('');
      setDescription('');
      setEditing(null);
      refetch();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not save schedule.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const cancel = async (item: ScheduledStreamDto) => {
    try {
      await studioApi.updateSchedule(item.id, { status: 'cancelled' });
      toast('Scheduled stream cancelled.', 'success');
      refetch();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not cancel.', 'error');
    }
  };

  return (
    <div className="fl-page fl-page--md">
      <PageHeader title="Schedule" subtitle="Plan streams ahead — followers get notified automatically." />

      <form className="fl-stack" onSubmit={(e) => void submit(e)}>
        <Field label={editing ? 'Edit stream title' : 'Stream title'}>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={120} placeholder="Friday night acoustic set" />
        </Field>
        <Field label="Description (optional)">
          <Input value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} placeholder="What's the plan?" />
        </Field>
        <Field label="Start time">
          <input
            className="fl-input"
            type="datetime-local"
            value={when}
            required
            onChange={(e) => setWhen(e.target.value)}
          />
        </Field>
        <div className="fl-row fl-row--end">
          {editing ? (
            <Button variant="ghost" type="button" onClick={() => { setEditing(null); setTitle(''); setDescription(''); }}>
              Cancel edit
            </Button>
          ) : null}
          <Button type="submit" loading={busy}>
            {editing ? 'Save changes' : 'Schedule stream'}
          </Button>
        </div>
      </form>

      <h2 style={{ fontSize: 'var(--fl-font-lg)' }}>Upcoming & past</h2>
      {loading ? (
        <div className="fl-stack">
          {[0, 1].map((i) => (
            <Skeleton key={i} height={72} />
          ))}
        </div>
      ) : error ? (
        <ErrorState message={error} retryLabel="Retry" onRetry={refetch} />
      ) : !data || data.length === 0 ? (
        <EmptyState title="Nothing scheduled" description="Your audience loves a plan — schedule your next stream." />
      ) : (
        <div className="fl-stack">
          {data.map((item) => (
            <ScheduleCard
              key={item.id}
              item={item}
              onCancel={(i) => void cancel(i)}
              onEdit={(i) => {
                setEditing(i);
                setTitle(i.title);
                setDescription(i.description ?? '');
                setWhen(toLocalInputValue(new Date(i.scheduledAt)));
                window.scrollTo({ top: 0 });
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
