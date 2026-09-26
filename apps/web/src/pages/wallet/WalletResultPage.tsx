import { useLocation, useNavigate } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Copy, Receipt } from 'lucide-react';
import { useState } from 'react';
import { Button, Card, CardBody, EmptyState, useToast } from '@friend-live/ui';
import type { PaymentResult } from '@friend-live/contracts';

/**
 * WAL-05 — payment result. Carries the order reference on the URL
 * (`?order=<id>`) as well as in router state, so the screen survives a reload
 * and support can ask for the reference.
 */
export function WalletResultPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);

  const state = location.state as { result?: PaymentResult } | null;
  const result = state?.result;
  const reference = new URLSearchParams(location.search).get('order') ?? result?.orderId ?? null;

  if (!result) {
    return (
      <div className="fl-page fl-page--sm">
        <EmptyState
          title="No result to show"
          description="This page is reached at the end of a purchase. Open your wallet to see your balance and history."
          actionLabel="Back to wallet"
          onAction={() => navigate('/wallet')}
        />
      </div>
    );
  }

  const success = result.status === 'paid';

  async function copyReference() {
    if (!reference) return;
    try {
      await navigator.clipboard.writeText(reference);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast('Could not copy the reference.', 'error');
    }
  }

  return (
    <div className="fl-page fl-page--sm">
      <Card>
        <CardBody style={{ textAlign: 'center', padding: 'var(--fl-space-7) var(--fl-space-5)' }}>
          <span
            className="fl-method-card__icon"
            style={{
              width: 56,
              height: 56,
              margin: '0 auto',
              background: success ? 'var(--fl-success-wash)' : 'var(--fl-warning-wash)',
              color: success ? 'var(--fl-success-600)' : 'var(--fl-warning-600)',
            }}
            aria-hidden="true"
          >
            {success ? <CheckCircle2 style={{ width: 28, height: 28 }} /> : <AlertTriangle style={{ width: 28, height: 28 }} />}
          </span>

          <h1 className="fl-page-title" style={{ margin: 'var(--fl-space-4) 0 var(--fl-space-2)' }}>
            {success ? 'Purchase successful' : 'Purchase incomplete'}
          </h1>
          <p className="fl-muted" style={{ margin: 0, fontSize: 'var(--fl-font-sm)' }}>
            {success
              ? `${result.creditedTokens.toLocaleString()} tokens have been credited to your wallet.`
              : 'Your balance was not changed. You can safely try again.'}
          </p>

          <div
            className="fl-order-summary"
            style={{ marginTop: 'var(--fl-space-5)', textAlign: 'left' }}
          >
            <div className="fl-order-summary__row">
              <span className="fl-order-summary__label">Wallet balance</span>
              <span className="fl-order-summary__value">{result.balance.toLocaleString()} tk</span>
            </div>
            {reference ? (
              <div className="fl-order-summary__row">
                <span className="fl-order-summary__label">Reference</span>
                <span
                  className="fl-order-summary__value"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                >
                  {reference}
                  <button
                    type="button"
                    className="fl-icon-btn"
                    onClick={copyReference}
                    title={copied ? 'Copied' : 'Copy reference'}
                    aria-label="Copy transaction reference"
                  >
                    <Copy style={{ width: 14, height: 14 }} />
                  </button>
                </span>
              </div>
            ) : null}
          </div>

          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: 'var(--fl-space-2)',
              justifyContent: 'center',
              marginTop: 'var(--fl-space-5)',
            }}
          >
            <Button onClick={() => navigate('/wallet')}>Go to wallet</Button>
            <Button variant="secondary" onClick={() => navigate('/wallet?tab=add-funds')}>
              Buy more
            </Button>
            <Button variant="ghost" onClick={() => navigate('/wallet?tab=history')}>
              <Receipt style={{ width: 15, height: 15, marginRight: 6 }} />
              View history
            </Button>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
