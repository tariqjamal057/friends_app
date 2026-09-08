import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Badge, Button, ErrorState, Skeleton, useToast } from '@friend-live/ui';
import type { ScheduledCall } from '@friend-live/contracts';
import { callsApi } from '../api/resources';
import { useApi } from '../lib/useApi';
import { useWallet } from '../lib/useWallet';

/**
 * Viewer-facing scheduled calls for a creator: book (group seats prepay the
 * entry; 1:1 is billed per-minute once the call starts), release a seat, or
 * join a call that is live.
 */
export function CreatorCalls({ creatorId }: { creatorId: string }) {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { balance, refresh } = useWallet();
  const { data, loading, error, refetch } = useApi(() => callsApi.forCreator(creatorId), [creatorId]);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    refetch();
  }, [refetch]);

  const book = async (call: ScheduledCall) => {
    if (call.entryTokens > balance) {
      toast(`You need ${call.entryTokens.toLocaleString()} tokens to book this call.`, 'info');
      return;
    }
    setBusy(call.id);
    try {
      await callsApi.book(call.id);
      refresh();
      toast('Seat booked — see you there!', 'success');
      refetch();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not book this call.', 'error');
    } finally {
      setBusy(null);
    }
  };

  const unbook = async (call: ScheduledCall) => {
    setBusy(call.id);
    try {
      await callsApi.unbook(call.id);
      refresh();
      toast('Booking released — any entry tokens were refunded.', 'success');
      refetch();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not release the booking.', 'error');
    } finally {
      setBusy(null);
    }
  };

  const join = async (call: ScheduledCall) => {
    setBusy(call.id);
    try {
      const target = await callsApi.join(call.id);
      if (target.mode === 'one_to_one' && target.sessionId) {
        navigate(`/session/${target.kind}/${target.sessionId}`);
      } else if (target.roomId) {
        navigate(`/live/${target.roomId}`);
      }
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not join the call.', 'error');
    } finally {
      setBusy(null);
    }
  };

  if (loading) return <Skeleton height={120} />;
  if (error) return <ErrorState message={error} retryLabel="Retry" onRetry={refetch} />;
  if (!data || data.length === 0) return null;

  return (
    <div className="fl-stack">
      <h2 style={{ fontSize: 'var(--fl-font-lg)' }}>Private calls</h2>
      {data.map((call) => {
        const mine = call.myBooking?.status === 'booked' || call.myBooking?.status === 'joined';
        const full = (call.bookedSeats ?? 0) >= call.maxSeats;
        return (
          <div key={call.id} className="fl-card">
            <div className="fl-card__body fl-toolbar">
              <div className="fl-row" style={{ gap: 'var(--fl-space-3)', minWidth: 0 }}>
                {call.status === 'live' ? (
                  <Badge variant="live">Live now</Badge>
                ) : (
                  <Badge variant="neutral">{new Date(call.scheduledAt).toLocaleString()}</Badge>
                )}
                <div style={{ minWidth: 0 }}>
                  <strong>{call.title}</strong>
                  <div className="fl-muted fl-num" style={{ fontSize: 'var(--fl-font-xs)' }}>
                    {call.mode === 'one_to_one'
                      ? `${call.kind} call · ${call.pricePerMinTokens.toLocaleString()} tokens/min`
                      : `group call · ${call.entryTokens.toLocaleString()} tokens entry · ${(call.bookedSeats ?? 0)}/${call.maxSeats} seats`}
                  </div>
                </div>
              </div>
              <div className="fl-row" style={{ gap: 'var(--fl-space-2)' }}>
                {call.status === 'live' ? (
                  mine ? (
                    <Button size="sm" loading={busy === call.id} onClick={() => void join(call)}>
                      Join now
                    </Button>
                  ) : null
                ) : mine ? (
                  <Button size="sm" variant="secondary" loading={busy === call.id} onClick={() => void unbook(call)}>
                    Release seat
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    loading={busy === call.id}
                    disabled={full}
                    onClick={() => void book(call)}
                  >
                    {full ? 'Fully booked' : call.mode === 'group' && call.entryTokens > 0 ? `Book · ${call.entryTokens.toLocaleString()}` : 'Book'}
                  </Button>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
