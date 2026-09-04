import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Button,
  EmptyState,
  ErrorState,
  PageHeader,
  Skeleton,
  TokenPackageCard,
} from '@friend-live/ui';
import type { TokenPackage } from '@friend-live/contracts';
import { paymentsApi } from '../../api/resources';
import { useApi } from '../../lib/useApi';
import { openRazorpayCheckout } from '../../lib/razorpay';

export function BuyTokensPage() {
  const navigate = useNavigate();
  const { data, loading, error, refetch } = useApi(() => paymentsApi.packages());
  const [selected, setSelected] = useState<TokenPackage | null>(null);
  const [buying, setBuying] = useState(false);
  const [buyError, setBuyError] = useState<string | null>(null);

  async function buy() {
    if (!selected) return;
    setBuying(true);
    setBuyError(null);
    try {
      const order = await paymentsApi.createOrder(selected.id);
      if (order.mode === 'razorpay' && order.keyId) {
        const response = await openRazorpayCheckout({
          razorpayOrderId: order.razorpayOrderId,
          amountInr: order.amountInr,
          keyId: order.keyId,
        });
        const result = await paymentsApi.confirmOrder(order.id, {
          razorpayOrderId: response.razorpay_order_id,
          razorpayPaymentId: response.razorpay_payment_id,
          razorpaySignature: response.razorpay_signature,
        });
        navigate('/wallet/result', { state: { result } });
      } else {
        navigate('/wallet/confirm', { state: { order } });
      }
    } catch (e) {
      setBuyError(e instanceof Error ? e.message : 'Purchase failed.');
    } finally {
      setBuying(false);
    }
  }

  return (
    <div className="fl-page fl-page--lg">
      <PageHeader title="Buy tokens" />
      {loading ? (
        <div className="fl-grid">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} height={180} />
          ))}
        </div>
      ) : error ? (
        <ErrorState message={error} retryLabel="Retry" onRetry={refetch} />
      ) : !data || data.length === 0 ? (
        <EmptyState title="No packages available" />
      ) : (
        <>
          <div className="fl-grid">
            {data.map((pkg) => (
              <TokenPackageCard
                key={pkg.id}
                pkg={pkg}
                selected={selected?.id === pkg.id}
                onSelect={setSelected}
              />
            ))}
          </div>
          {buyError ? (
            <span className="fl-error" style={{ marginTop: 'var(--fl-space-3)' }} role="alert">
              {buyError}
            </span>
          ) : null}
          <Button block size="lg" disabled={!selected} loading={buying} onClick={buy} style={{ marginTop: 'var(--fl-space-4)' }}>
            {selected ? `Buy ${selected.name} — ₹${selected.priceInr}` : 'Select a package'}
          </Button>
        </>
      )}
    </div>
  );
}
