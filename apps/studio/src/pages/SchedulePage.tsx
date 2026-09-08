import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { PhoneCall, Video } from 'lucide-react';
import {
  Badge,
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
import type { ScheduledCall, ScheduledStreamDto } from '@friend-live/contracts';
import { studioApi } from '../api/resources';
import { useApi } from '../lib/useApi';

function toLocalInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Creator-side manager for private call slots (1:1 and group). */
function CallSlots() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { data, loading, error, refetch } = useApi(() => studioApi.calls());
  const [mode, setMode] = useState<'one_to_one' | 'group'>('one_to_one');
  const [kind, setKind] = useState<'voice' | 'video'>('video');
  const [title, setTitle] = useState('');
  const [price, setPrice] = useState('60');
  const [seats, setSeats] = useState('10');
  const [when, setWhen] = useState(() => toLocalInputValue(new Date(Date.now() + 24 * 60 * 60 * 1000)));
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await studioApi.createCall({
        mode,
        kind,
        title,
        scheduledAt: new Date(when).toISOString(),
        ...(mode === 'one_to_one' ? { pricePerMinTokens: Math.max(1, Number(price) || 1) } : { entryTokens: Math.max(0, Number(price) || 0), maxSeats: Math.max(2, Number(seats) || 2) }),
        durationMin: 15,
      });
      toast('Call slot scheduled.', 'success');
      setTitle('');
      refetch();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not schedule the call.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const start = async (call: ScheduledCall) => {
    try {
      const live = await studioApi.startCall(call.id);
      toast('Call started.', 'success');
      refetch();
      if (live.mode === 'one_to_one' && live.sessionId) {
        navigate(`/live/session/${live.sessionId}`);
      } else if (live.roomId) {
        navigate(`/live/${live.roomId}`);
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not start the call.', 'error');
    }
  };

  const end = async (call: ScheduledCall) => {
    try {
      await studioApi.endCall(call.id);
      toast('Call ended.', 'success');
      refetch();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not end the call.', 'error');
    }
  };

  const cancel = async (call: ScheduledCall) => {
    try {
      await studioApi.updateCall(call.id, { cancel: true });
      toast('Call slot cancelled — bookings were refunded.', 'success');
      refetch();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not cancel.', 'error');
    }
  };

  return (
    <div className="fl-stack">
      <h2 style={{ fontSize: 'var(--fl-font-lg)' }}>Private call slots</h2>
      <form className="fl-stack" onSubmit={(e) => void submit(e)}>
        <div className="fl-row" style={{ gap: 'var(--fl-space-2)' }}>
          <Button type="button" size="sm" variant={mode === 'one_to_one' ? 'primary' : 'secondary'} onClick={() => setMode('one_to_one')}>
            <PhoneCall size={14} strokeWidth={1.8} aria-hidden="true" /> 1:1 call
          </Button>
          <Button type="button" size="sm" variant={mode === 'group' ? 'primary' : 'secondary'} onClick={() => setMode('group')}>
            <Video size={14} strokeWidth={1.8} aria-hidden="true" /> Group call
          </Button>
          {mode === 'one_to_one' ? (
            <Button type="button" size="sm" variant={kind === 'voice' ? 'primary' : 'secondary'} onClick={() => setKind('voice')}>
              Voice
            </Button>
          ) : null}
          {mode === 'one_to_one' ? (
            <Button type="button" size="sm" variant={kind === 'video' ? 'primary' : 'secondary'} onClick={() => setKind('video')}>
              Video
            </Button>
          ) : null}
        </div>
        <Field label="Call title">
          <Input value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={120} placeholder="Quick hello call" />
        </Field>
        <div className="fl-row" style={{ gap: 'var(--fl-space-3)' }}>
          <Field label={mode === 'one_to_one' ? 'Price per minute (tokens)' : 'Entry price (tokens)'}>
            <Input value={price} onChange={(e) => setPrice(e.target.value)} type="number" min={mode === 'one_to_one' ? 1 : 0} required />
          </Field>
          {mode === 'group' ? (
            <Field label="Seats">
              <Input value={seats} onChange={(e) => setSeats(e.target.value)} type="number" min={2} max={100} required />
            </Field>
          ) : null}
          <Field label="Start time">
            <input className="fl-input" type="datetime-local" value={when} required onChange={(e) => setWhen(e.target.value)} />
          </Field>
        </div>
        <div className="fl-row fl-row--end">
          <Button type="submit" loading={busy}>Schedule call</Button>
        </div>
      </form>

      {loading ? (
        <Skeleton height={64} />
      ) : error ? (
        <ErrorState message={error} retryLabel="Retry" onRetry={refetch} />
      ) : !data || data.length === 0 ? (
        <EmptyState title="No call slots" description="Schedule private 1:1 or group calls — viewers book them from your profile." />
      ) : (
        <div className="fl-stack">
          {data.map((call) => (
            <div key={call.id} className="fl-card">
              <div className="fl-card__body fl-toolbar">
                <div className="fl-row" style={{ gap: 'var(--fl-space-3)', minWidth: 0 }}>
                  {call.status === 'live' ? (
                    <Badge variant="live">Live</Badge>
                  ) : call.status === 'cancelled' ? (
                    <Badge variant="neutral">Cancelled</Badge>
                  ) : call.status === 'completed' ? (
                    <Badge variant="neutral">Completed</Badge>
                  ) : (
                    <Badge variant="neutral">Scheduled</Badge>
                  )}
                  <div style={{ minWidth: 0 }}>
                    <strong>{call.title}</strong>
                    <div className="fl-muted fl-num" style={{ fontSize: 'var(--fl-font-xs)' }}>
                      {call.mode === 'one_to_one'
                        ? `${call.kind} · ${call.pricePerMinTokens}/min`
                        : `group · ${call.entryTokens} entry · ${call.bookedSeats ?? 0}/${call.maxSeats} seats`}{' '}
                      · {new Date(call.scheduledAt).toLocaleString()}
                    </div>
                  </div>
                </div>
                <div className="fl-row" style={{ gap: 'var(--fl-space-2)' }}>
                  {call.status === 'scheduled' ? (
                    <>
                      <Button size="sm" onClick={() => void start(call)} disabled={(call.bookedSeats ?? 0) === 0}>
                        Start
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => void cancel(call)}>Cancel</Button>
                    </>
                  ) : null}
                  {call.status === 'live' ? (
                    <Button size="sm" variant="secondary" onClick={() => void end(call)}>End</Button>
                  ) : null}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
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
      <PageHeader title="Schedule" subtitle="Plan streams and private calls ahead — followers and bookers get notified automatically." />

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

      <CallSlots />
    </div>
  );
}
