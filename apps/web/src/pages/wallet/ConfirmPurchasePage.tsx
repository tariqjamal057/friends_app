import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ShieldCheck, Sparkles } from 'lucide-react';
import { Button, Card, CardBody, ErrorState, PageHeader } from '@friend-live/ui';
import type { PaymentOrder } from '@friend-live/contracts';
import { paymentsApi } from '../../api/resources';
import { useWallet } from '../../lib/useWallet';

/**
 * WAL-03 — the trust screen. Mock mode routes here instead of opening a
 * gateway, so the order is shown on a dedicated, refresh-safe page and the
 * final amount is the most prominent thing on it.
 */
export function ConfirmPurchasePage() {
  const location = useLocation();
  const navigate = useNavigate();
  const order = (location.state as { order?: PaymentOrder } | null)?.order;
  const { balance } = useWallet();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!order) {
    return (
      <div className="fl-page fl-page--sm">
        <PageHeader title="Confirm purchase" />
        <ErrorState
          title="No pending purchase"
          message="This confirmation link has expired. Start a new top-up to continue."
          retryLabel="Back to wallet"
          onRetry={() => navigate('/wallet?tab=add-funds')}
        />
      </div>
    );
  }

  const total = order.tokens + order.bonusTokens;

  async function confirm() {
    setConfirming(true);
    setError(null);
    try {
      const result = await paymentsApi.confirmOrder(order!.id, {
        razorpayOrderId: order!.razorpayOrderId,
        razorpayPaymentId: `mock_pay_${crypto.randomUUID()}`,
      });
      navigate(`/wallet/result?order=${result.orderId}`, { state: { result } });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Confirmation failed.');
    } finally {
      setConfirming(false);
    }
  }

  return (
    <div className="fl-page fl-page--sm">
      <PageHeader title="Confirm purchase" subtitle="Check the amount before you pay." />

      <Card>
        <CardBody>
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--fl-space-3)' }}>
            <span className="fl-step-card__index" aria-hidden="true">
              <Sparkles style={{ width: 14, height: 14 }} />
            </span>
            <h2 className="fl-step-card__title">Order summary</h2>
          </div>

          <div className="fl-order-summary" style={{ marginTop: 'var(--fl-space-4)' }}>
            <div className="fl-order-summary__row">
              <span className="fl-order-summary__label">Tokens</span>
              <span className="fl-order-summary__value">{order.tokens.toLocaleString()} tk</span>
            </div>
            <div className="fl-order-summary__row">
              <span className="fl-order-summary__label">Bonus tokens</span>
              <span
                className="fl-order-summary__value"
                style={{ color: order.bonusTokens ? 'var(--fl-success-600)' : undefined }}
              >
                +{order.bonusTokens.toLocaleString()}
              </span>
            </div>
            <div className="fl-order-summary__row">
              <span className="fl-order-summary__label">Processing fee</span>
              <span className="fl-order-summary__value" style={{ color: 'var(--fl-success-600)' }}>
                Free
              </span>
            </div>
            <div className="fl-order-summary__row fl-order-summary__row--total">
              <span>Total due</span>
              <span className="fl-order-summary__value fl-order-summary__value--total">
                ₹{order.amountInr.toLocaleString()}
              </span>
            </div>
          </div>

          <div
            className="fl-order-summary"
            style={{ marginTop: 'var(--fl-space-3)', background: 'var(--fl-surface)' }}
          >
            <div className="fl-order-summary__row">
              <span className="fl-order-summary__label">Current balance</span>
              <span className="fl-order-summary__value">{balance.toLocaleString()} tk</span>
            </div>
            <div className="fl-order-summary__row">
              <span className="fl-order-summary__label">Balance after</span>
              <span
                className="fl-order-summary__value"
                style={{ color: 'var(--fl-success-600)', fontWeight: 700 }}
              >
                {(balance + total).toLocaleString()} tk
              </span>
            </div>
          </div>

          {error ? (
            <span className="fl-error" role="alert" style={{ marginTop: 'var(--fl-space-3)' }}>
              {error}
            </span>
          ) : null}

          <Button block size="lg" style={{ marginTop: 'var(--fl-space-4)' }} loading={confirming} onClick={confirm}>
            Pay ₹{order.amountInr.toLocaleString()} now
          </Button>
          <Button
            block
            variant="ghost"
            style={{ marginTop: 'var(--fl-space-2)' }}
            disabled={confirming}
            onClick={() => navigate('/wallet?tab=add-funds')}
          >
            Cancel
          </Button>

          <p className="fl-secure-note">
            <ShieldCheck />
            Test mode — no real charge will be made
          </p>
        </CardBody>
      </Card>
    </div>
  );
}
