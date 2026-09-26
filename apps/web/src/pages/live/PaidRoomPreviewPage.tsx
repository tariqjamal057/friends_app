import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Button, ErrorState, PageHeader, Skeleton, WalletBalance } from '@friend-live/ui';
import { streamsApi } from '../../api/resources';
import { useApi } from '../../lib/useApi';
import { useWallet } from '../../lib/useWallet';

export function PaidRoomPreviewPage() {
  const { roomId } = useParams<{ roomId: string }>();
  const navigate = useNavigate();
  const { data: room, loading, error, refetch } = useApi(() => streamsApi.get(roomId!), [roomId]);
  const { balance, loading: balanceLoading, low } = useWallet();
  const [buying, setBuying] = useState(false);
  const [buyError, setBuyError] = useState<string | null>(null);

  async function enter() {
    if (!room) return;
    setBuying(true);
    setBuyError(null);
    try {
      const result = await streamsApi.purchase(room.id);
      if (result.ok) navigate(`/live/${room.id}`);
    } catch (e) {
      setBuyError(e instanceof Error ? e.message : 'Purchase failed.');
    } finally {
      setBuying(false);
    }
  }

  if (loading) return <Skeleton height={400} />;
  if (error) return <ErrorState message={error} retryLabel="Retry" onRetry={refetch} />;
  if (!room) return <ErrorState message="Room not found." />;

  const insufficient = balance < room.priceTokens;

  return (
    <div className="fl-page fl-page--sm">
      <PageHeader title={room.title} />
      <p className="fl-muted">Paid group room</p>
      <WalletBalance balance={balance} state={balanceLoading ? 'loading' : low ? 'low' : 'normal'} />
      <div className="fl-card" style={{ padding: 'var(--fl-space-4)', marginTop: 'var(--fl-space-4)' }}>
        <div className="fl-toolbar">
          <span className="fl-muted">Entry price</span>
          <strong>{room.priceTokens.toLocaleString()} tokens</strong>
        </div>
        <div className="fl-toolbar" style={{ marginTop: 'var(--fl-space-2)' }}>
          <span className="fl-muted">Balance after</span>
          <strong style={{ color: insufficient ? 'var(--fl-danger-500)' : undefined }}>
            {(balance - room.priceTokens).toLocaleString()} tokens
          </strong>
        </div>
        {insufficient ? (
          <p className="fl-error" role="alert">
            Insufficient balance —{' '}
            <a href="/wallet?tab=add-funds" style={{ color: 'var(--fl-brand-600)' }}>
              buy tokens
            </a>
            .
          </p>
        ) : null}
        {buyError ? (
          <span className="fl-error" role="alert">
            {buyError}
          </span>
        ) : null}
        <div className="fl-row" style={{ justifyContent: 'flex-end', marginTop: 'var(--fl-space-3)' }}>
          <Button variant="secondary" onClick={() => navigate(-1)}>
            Back
          </Button>
          <Button onClick={enter} disabled={insufficient} loading={buying}>
            Enter room
          </Button>
        </div>
      </div>
    </div>
  );
}
