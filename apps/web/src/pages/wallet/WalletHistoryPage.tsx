import { useNavigate } from 'react-router-dom';
import { Button, ErrorState, PageHeader, Skeleton, TransactionRow } from '@friend-live/ui';
import { walletApi } from '../../api/resources';
import { useApi } from '../../lib/useApi';

export function WalletHistoryPage() {
  const navigate = useNavigate();
  const { data, loading, error, refetch } = useApi(() => walletApi.transactions());

  return (
    <div className="fl-page fl-page--md">
      <PageHeader title="Transaction history" />
      {loading ? (
        <Skeleton height={200} />
      ) : error ? (
        <ErrorState message={error} retryLabel="Retry" onRetry={refetch} />
      ) : !data || data.items.length === 0 ? (
        <div className="fl-state">
          <h3 className="fl-state__title">No transactions</h3>
          <Button onClick={() => navigate('/wallet/buy')}>Buy tokens</Button>
        </div>
      ) : (
        <div className="fl-card" style={{ padding: 'var(--fl-space-3)' }}>
          {data.items.map((entry) => (
            <TransactionRow key={entry.id} entry={entry} />
          ))}
        </div>
      )}
    </div>
  );
}
