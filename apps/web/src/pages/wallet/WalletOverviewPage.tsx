import { useNavigate } from 'react-router-dom';
import {
  Button,
  EmptyState,
  ErrorState,
  PageHeader,
  Skeleton,
  TransactionRow,
  WalletBalance,
} from '@friend-live/ui';
import { walletApi } from '../../api/resources';
import { useApi } from '../../lib/useApi';
import { useWallet } from '../../lib/useWallet';

export function WalletOverviewPage() {
  const navigate = useNavigate();
  const { balance, loading: balanceLoading, low } = useWallet();
  const { data, loading, error, refetch } = useApi(() => walletApi.overview());

  return (
    <div className="fl-page fl-page--md">
      <PageHeader title="Wallet" />
      <WalletBalance balance={balance} state={balanceLoading ? 'loading' : low ? 'low' : 'normal'} />
      <div className="fl-row" style={{ marginTop: 'var(--fl-space-3)' }}>
        <Button onClick={() => navigate('/wallet/buy')}>Buy tokens</Button>
        <Button variant="secondary" onClick={() => navigate('/wallet/history')}>
          History
        </Button>
      </div>

      <h2 style={{ fontSize: 'var(--fl-font-lg)', marginTop: 'var(--fl-space-5)' }}>Recent activity</h2>
      {loading ? (
        <Skeleton height={120} />
      ) : error ? (
        <ErrorState message={error} retryLabel="Retry" onRetry={refetch} />
      ) : !data || data.recent.length === 0 ? (
        <EmptyState title="No activity yet" description="Your token transactions will appear here." />
      ) : (
        <div className="fl-card" style={{ padding: 'var(--fl-space-3)' }}>
          {data.recent.map((entry) => (
            <TransactionRow key={entry.id} entry={entry} />
          ))}
        </div>
      )}
    </div>
  );
}
