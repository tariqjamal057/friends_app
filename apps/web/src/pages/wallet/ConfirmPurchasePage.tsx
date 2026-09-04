import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Button, ErrorState, PageHeader } from '@friend-live/ui';
import type { PaymentOrder } from '@friend-live/contracts';
import { paymentsApi } from '../../api/resources';
import { useWallet } from '../../lib/useWallet';

export function ConfirmPurchasePage() {
  const location = useLocation();
  const navigate = useNavigate();
  const order = (location.state as { order?: PaymentOrder } | null)?.order;
  const { balance } = useWallet();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!order) {
    return <ErrorState message="No pending purchase found. Go back and try again." />;
  }

  async function confirm() {
    setConfirming(true);
    setError(null);
    try {
      const result = await paymentsApi.confirmOrder(order!.id, {
        razorpayOrderId: order!.razorpayOrderId,
        razorpayPaymentId: `mock_pay_${crypto.randomUUID()}`,
      });
      navigate('/wallet/result', { state: { result } });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Confirmation failed.');
    } finally {
      setConfirming(false);
    }
  }

  return (
    <div className="fl-page fl-page--xs">
      <PageHeader title="Confirm purchase" />
      <div className="fl-card" style={{ padding: 'var(--fl-space-4)' }}>
        <div className="fl-stack">
          <div className="fl-toolbar">
            <span className="fl-muted">Tokens</span>
            <strong>{order.tokens.toLocaleString()}</strong>
          </div>
          <div className="fl-toolbar">
            <span className="fl-muted">Bonus</span>
            <strong>{order.bonusTokens.toLocaleString()}</strong>
          </div>
          <div className="fl-toolbar">
            <span className="fl-muted">Total</span>
            <strong>{(order.tokens + order.bonusTokens).toLocaleString()} tokens</strong>
          </div>
          <div className="fl-toolbar">
            <span className="fl-muted">Price</span>
            <strong>₹{order.amountInr.toLocaleString()}</strong>
          </div>
          <div className="fl-toolbar">
            <span className="fl-muted">Current balance</span>
            <strong>{balance.toLocaleString()}</strong>
          </div>
          {error ? (
            <span className="fl-error" role="alert">
              {error}
            </span>
          ) : null}
          <Button block size="lg" loading={confirming} onClick={confirm}>
            Pay now
          </Button>
          <Button variant="ghost" onClick={() => navigate('/wallet/buy')}>
            Cancel
          </Button>
        </div>
      </div>
    </div>
  );
}
