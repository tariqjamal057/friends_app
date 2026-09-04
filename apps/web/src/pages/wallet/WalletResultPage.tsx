import { useLocation, useNavigate } from 'react-router-dom';
import { Button } from '@friend-live/ui';
import type { PaymentResult } from '@friend-live/contracts';

export function WalletResultPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const result = (location.state as { result?: PaymentResult } | null)?.result;

  if (!result) {
    return (
      <div className="fl-state">
        <h3 className="fl-state__title">No result</h3>
        <Button onClick={() => navigate('/wallet')}>Back to wallet</Button>
      </div>
    );
  }

  const success = result.status === 'paid';
  return (
    <div className="fl-page fl-page--xs">
      <div className="fl-card" style={{ padding: 'var(--fl-space-5)', textAlign: 'center' }}>
        <div style={{ fontSize: 'var(--fl-font-xxl)' }}>{success ? '✅' : '⚠️'}</div>
        <h1 className="fl-page-title" style={{ margin: 'var(--fl-space-3) 0' }}>
          {success ? 'Purchase successful' : 'Purchase incomplete'}
        </h1>
        {success ? (
          <p style={{ color: 'var(--fl-neutral-600)' }}>
            {result.creditedTokens.toLocaleString()} tokens credited to your balance.
          </p>
        ) : null}
        <p style={{ fontWeight: 600 }}>Balance: {result.balance.toLocaleString()} tokens</p>
        <div className="fl-row" style={{ justifyContent: 'center', marginTop: 'var(--fl-space-4)' }}>
          <Button onClick={() => navigate('/wallet')}>Go to wallet</Button>
          <Button variant="secondary" onClick={() => navigate('/wallet/buy')}>
            Buy more
          </Button>
        </div>
      </div>
    </div>
  );
}
