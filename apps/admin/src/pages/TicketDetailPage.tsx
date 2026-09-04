import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Badge, Button, Dropdown, ErrorState, PageHeader, Skeleton, TicketThread, useToast } from '@friend-live/ui';
import type { TicketPriority, TicketStatus } from '@friend-live/contracts';
import { adminApi } from '../api/resources';
import { useApi } from '../lib/useApi';

export function TicketDetailPage() {
  const { ticketId = '' } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { data, loading, error, refetch } = useApi(() => adminApi.ticket(ticketId));
  const [sending, setSending] = useState(false);
  const [savingStatus, setSavingStatus] = useState(false);

  if (loading) return <Skeleton height={320} />;
  if (error) return <ErrorState message={error} retryLabel="Retry" onRetry={refetch} />;
  if (!data) return <ErrorState message="Ticket not found." />;

  const send = async (message: string) => {
    setSending(true);
    try {
      await adminApi.replyTicket(ticketId, message);
      refetch();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not send reply.', 'error');
    } finally {
      setSending(false);
    }
  };

  const update = async (input: { status?: TicketStatus; priority?: TicketPriority }) => {
    setSavingStatus(true);
    try {
      await adminApi.updateTicket(ticketId, input);
      refetch();
      toast('Ticket updated.', 'success');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not update ticket.', 'error');
    } finally {
      setSavingStatus(false);
    }
  };

  return (
    <div className="fl-page fl-page--md">
      <div className="fl-toolbar">
        <PageHeader title={data.subject} subtitle={`${data.userName ?? data.userId.slice(0, 8)} · ${data.category}`} />
        <Button variant="ghost" size="sm" onClick={() => navigate('/tickets')}>
          Back
        </Button>
      </div>

      <div className="fl-toolbar" style={{ marginBottom: 'var(--fl-space-4)' }}>
        <Dropdown
          label="Status"
          value={data.status}
          options={[
            { value: 'open', label: 'Open' },
            { value: 'in_progress', label: 'In progress' },
            { value: 'resolved', label: 'Resolved' },
            { value: 'closed', label: 'Closed' },
          ]}
          onChange={(next) => void update({ status: next as TicketStatus })}
        />
        <Dropdown
          label="Priority"
          value={data.priority}
          options={[
            { value: 'low', label: 'Low' },
            { value: 'normal', label: 'Normal' },
            { value: 'high', label: 'High' },
            { value: 'urgent', label: 'Urgent' },
          ]}
          onChange={(next) => void update({ priority: next as TicketPriority })}
        />
        <Badge variant={data.status === 'resolved' ? 'verified' : data.status === 'open' ? 'live' : 'neutral'}>
          {data.status.replace('_', ' ')}
        </Badge>
      </div>
      {savingStatus ? <span className="fl-hint">Saving…</span> : null}

      <TicketThread messages={data.messages} onSend={(m) => void send(m)} sending={sending} composerLabel="Reply as support…" />
    </div>
  );
}
