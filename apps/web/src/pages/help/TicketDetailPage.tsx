import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Badge, Button, ErrorState, PageHeader, Skeleton, TicketThread, useToast } from '@friend-live/ui';
import { useAuth } from '../../auth/AuthContext';
import { supportApi } from '../../api/resources';
import { useApi } from '../../lib/useApi';

export function TicketDetailPage() {
  const { ticketId = '' } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { user } = useAuth();
  const { data, loading, error, refetch } = useApi(() => supportApi.ticket(ticketId));
  const [sending, setSending] = useState(false);

  const send = async (message: string) => {
    setSending(true);
    try {
      await supportApi.reply(ticketId, message);
      refetch();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not send reply.', 'error');
    } finally {
      setSending(false);
    }
  };

  if (loading) return <Skeleton height={300} />;
  if (error) return <ErrorState message={error} retryLabel="Retry" onRetry={refetch} />;
  if (!data) return <ErrorState message="Ticket not found." />;

  return (
    <div className="fl-page fl-page--md">
      <div className="fl-toolbar">
        <PageHeader title={data.subject} subtitle={`Category: ${data.category}`} />
        <Badge variant={data.status === 'resolved' ? 'verified' : data.status === 'open' ? 'live' : 'neutral'}>
          {data.status.replace('_', ' ')}
        </Badge>
      </div>
      <TicketThread
        messages={data.messages}
        currentUserId={user?.id}
        onSend={(m) => void send(m)}
        sending={sending}
        readOnly={data.status === 'closed'}
        composerLabel={data.status === 'closed' ? 'This ticket is closed.' : 'Write a reply…'}
      />
      <Button variant="ghost" onClick={() => navigate('/help/ticket')}>
        Back to tickets
      </Button>
    </div>
  );
}
