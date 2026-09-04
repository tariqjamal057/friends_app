import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Badge, Button, EmptyState, ErrorState, Field, Input, PageHeader, Skeleton, useToast } from '@friend-live/ui';
import type { TicketStatus } from '@friend-live/contracts';
import { supportApi } from '../../api/resources';
import { useApi } from '../../lib/useApi';

const CATEGORIES = ['payments', 'account', 'safety', 'technical', 'other'];

const STATUS_VARIANT: Record<TicketStatus, 'live' | 'neutral' | 'verified'> = {
  open: 'live',
  in_progress: 'neutral',
  resolved: 'verified',
  closed: 'neutral',
};

export function SupportTicketsPage() {
  const { toast } = useToast();
  const navigate = useNavigate();
  const { data, loading, error, refetch } = useApi(() => supportApi.tickets());
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [category, setCategory] = useState('payments');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const ticket = await supportApi.create({ category, subject, message });
      toast('Ticket submitted — we will reply soon.', 'success');
      navigate(`/help/ticket/${ticket.id}`);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not create ticket.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fl-page fl-page--md">
      <PageHeader title="Support tickets" subtitle="Track requests and talk to our team." />
      {loading ? (
        <Skeleton height={160} />
      ) : error ? (
        <ErrorState message={error} retryLabel="Retry" onRetry={refetch} />
      ) : (
        <>
          {creating ? (
            <form className="fl-stack" onSubmit={(e) => void submit(e)}>
              <Field label="Category">
                <select className="fl-input" value={category} onChange={(e) => setCategory(e.target.value)}>
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Subject">
                <Input value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={140} required placeholder="Short summary" />
              </Field>
              <Field label="Describe the issue" hint="Include order IDs or references if relevant.">
                <textarea
                  className="fl-input"
                  rows={4}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  minLength={10}
                  required
                />
              </Field>
              <div className="fl-row fl-row--end">
                <Button variant="ghost" type="button" onClick={() => setCreating(false)}>
                  Cancel
                </Button>
                <Button type="submit" loading={busy}>
                  Submit ticket
                </Button>
              </div>
            </form>
          ) : (
            <Button onClick={() => setCreating(true)}>New ticket</Button>
          )}

          {!data || data.length === 0 ? (
            <EmptyState
              title="No tickets yet"
              description="When you contact support, your conversations show up here."
            />
          ) : (
            <div className="fl-stack">
              {data.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className="fl-card fl-card--interactive"
                  style={{ textAlign: 'left', cursor: 'pointer', border: '1px solid var(--fl-border)', background: 'var(--fl-surface)', borderRadius: 'var(--fl-radius-lg)', padding: 'var(--fl-space-4)' }}
                  onClick={() => navigate(`/help/ticket/${t.id}`)}
                >
                  <div className="fl-row fl-row--between">
                    <strong>{t.subject}</strong>
                    <Badge variant={STATUS_VARIANT[t.status]}>{t.status.replace('_', ' ')}</Badge>
                  </div>
                  <span className="fl-muted" style={{ fontSize: 'var(--fl-font-xs)' }}>
                    {t.category} · updated {new Date(t.updatedAt).toLocaleString()}
                  </span>
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
