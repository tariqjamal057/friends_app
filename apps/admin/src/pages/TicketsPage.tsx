import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Badge, Dropdown, EmptyState, ErrorState, PageHeader, Skeleton } from '@friend-live/ui';
import { adminApi } from '../api/resources';
import { useApi } from '../lib/useApi';

const STATUS_VARIANT: Record<string, 'live' | 'neutral' | 'verified' | 'token'> = {
  open: 'token',
  in_progress: 'verified',
  resolved: 'neutral',
  closed: 'neutral',
};

export function TicketsPage() {
  const navigate = useNavigate();
  const [status, setStatus] = useState('');
  const { data, loading, error, refetch } = useApi(() => adminApi.tickets(status || undefined), [status]);

  return (
    <div className="fl-page fl-page--md">
      <div className="fl-toolbar">
        <PageHeader title="Support tickets" subtitle="Helpdesk queue." />
        <Dropdown
          label="Status"
          value={status}
          placeholder="All"
          options={[
            { value: '', label: 'All' },
            { value: 'open', label: 'Open' },
            { value: 'in_progress', label: 'In progress' },
            { value: 'resolved', label: 'Resolved' },
            { value: 'closed', label: 'Closed' },
          ]}
          onChange={setStatus}
        />
      </div>

      {loading ? (
        <div className="fl-stack">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} height={64} />
          ))}
        </div>
      ) : error ? (
        <ErrorState message={error} retryLabel="Retry" onRetry={refetch} />
      ) : !data || data.items.length === 0 ? (
        <EmptyState title="No tickets" description="The helpdesk queue is empty." />
      ) : (
        <div className="fl-stack">
          {data.items.map((t) => (
            <button
              key={t.id}
              type="button"
              className="fl-schedule-card fl-card--interactive"
              style={{ cursor: 'pointer', textAlign: 'left', font: 'inherit' }}
              onClick={() => navigate(`/tickets/${t.id}`)}
            >
              <div className="fl-schedule-card__main">
                <div className="fl-row" style={{ justifyContent: 'space-between' }}>
                  <strong>{t.subject}</strong>
                  <Badge variant={STATUS_VARIANT[t.status]}>{t.status.replace('_', ' ')}</Badge>
                </div>
                <span className="fl-muted" style={{ fontSize: 'var(--fl-font-xs)' }}>
                  {t.userName} · {t.category} · priority {t.priority} · updated {new Date(t.updatedAt).toLocaleString()}
                </span>
              </div>
              <span aria-hidden="true">›</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
