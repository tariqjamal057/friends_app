import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  CreditCard,
  Download,
  Gem,
  PlusCircle,
  Receipt,
  Search,
  Send,
  ShieldCheck,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardBody,
  DataTable,
  EmptyState,
  ErrorState,
  Field,
  Input,
  Select,
  Skeleton,
  StatGrid,
  StatCard,
  StepCard,
  StepRail,
  Tabs,
  TokenPackageCard,
  useToast,
  WalletHero,
  PaymentMethodCard,
} from '@friend-live/ui';
import type { BadgeVariant, DataTableColumn } from '@friend-live/ui';
import type {
  LedgerReason,
  PayoutMethod,
  PayoutRequest,
  TokenPackage,
  TransactionFilter,
  TransactionStatus,
  WalletSummary,
  WalletTransactionRow,
} from '@friend-live/contracts';
import { paymentsApi, walletApi } from '../../api/resources';
import { useApi } from '../../lib/useApi';
import { useWallet } from '../../lib/useWallet';
import { openRazorpayCheckout } from '../../lib/razorpay';

const TABS = [
  { id: 'add-funds', label: 'Add funds' },
  { id: 'history', label: 'Transaction history' },
  { id: 'payouts', label: 'Creator payouts' },
] as const;

type TabId = (typeof TABS)[number]['id'];

const REASON_LABELS: Record<LedgerReason, string> = {
  purchase: 'Token purchase',
  gift: 'Gift sent',
  group_room: 'Paid room',
  private_session: 'Private session',
  membership: 'Membership',
  refund: 'Refund',
  bonus: 'Bonus',
  promo: 'Promo credit',
  payout: 'Payout',
};

const METHOD_LABELS: Record<WalletTransactionRow['method'], string> = {
  razorpay: 'Razorpay',
  mock: 'Test payment',
  wallet: 'Wallet balance',
};

const STATUS_VARIANTS: Record<TransactionStatus, BadgeVariant> = {
  paid: 'success',
  settled: 'success',
  created: 'info',
  refunded: 'neutral',
  failed: 'danger',
};

const FILTERS: { id: TransactionFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'credits', label: 'Credits' },
  { id: 'debits', label: 'Debits' },
  { id: 'purchases', label: 'Top-ups' },
];

const PAYOUT_METHODS: { value: PayoutMethod; label: string; hint: string }[] = [
  { value: 'bank_transfer', label: 'Bank transfer (NEFT/IMPS)', hint: 'Account number and IFSC' },
  { value: 'upi', label: 'UPI', hint: 'yourname@bank' },
  { value: 'paypal', label: 'PayPal', hint: 'PayPal email address' },
];

const PAYOUT_STATUS_VARIANTS: Record<PayoutRequest['status'], BadgeVariant> = {
  requested: 'info',
  pending: 'warning',
  processing: 'warning',
  paid: 'success',
  failed: 'danger',
};

export function WalletPage() {
  const [params, setParams] = useSearchParams();
  const tabParam = params.get('tab');
  const activeTab: TabId = TABS.some((t) => t.id === tabParam) ? (tabParam as TabId) : 'add-funds';

  const { balance, loading: balanceLoading, low, refresh } = useWallet();
  const summary = useApi(() => walletApi.summary());

  const setTab = useCallback(
    (id: string) => {
      const next = new URLSearchParams(params);
      if (id === 'add-funds') next.delete('tab');
      else next.set('tab', id);
      setParams(next, { replace: true });
    },
    [params, setParams],
  );

  return (
    <div className="fl-page fl-page--wide">
      <WalletHero
        balance={balance}
        loading={balanceLoading}
        low={low}
        tokenRateInr={summary.data?.tokenRateInr ?? 0}
        note={lastTopUpNote(summary.data?.lastTopUpAt)}
        actions={
          <>
            <Button onClick={() => setTab('add-funds')}>
              <PlusCircle style={{ width: 16, height: 16, marginRight: 6 }} />
              Add tokens
            </Button>
            <Button variant="secondary" onClick={() => setTab('payouts')}>
              Withdraw earnings
            </Button>
          </>
        }
        stats={[
          { label: 'Spent this month', value: `${(summary.data?.spentThisMonth ?? 0).toLocaleString()} tk` },
          { label: 'Creator earnings', value: `${(summary.data?.earningsTotal ?? 0).toLocaleString()} tk` },
          {
            label: 'Pending payout',
            value: summary.data?.pendingPayoutTokens
              ? `${summary.data.pendingPayoutTokens.toLocaleString()} tk`
              : '—',
          },
        ]}
      />

      <div style={{ marginTop: 'var(--fl-space-5)' }}>
        <Tabs tabs={[...TABS]} activeId={activeTab} onChange={setTab} />
      </div>

      {activeTab === 'add-funds' ? (
        <AddFundsTab onPurchased={refresh} />
      ) : activeTab === 'history' ? (
        <HistoryTab />
      ) : (
        <PayoutsTab summary={summary.data} onRequested={refresh} />
      )}
    </div>
  );
}

function lastTopUpNote(iso?: string | null): string | undefined {
  if (!iso) return undefined;
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  if (days <= 0) return 'last top-up today';
  if (days === 1) return 'last top-up yesterday';
  if (days < 30) return `last top-up ${days} days ago`;
  return `last top-up ${new Date(iso).toLocaleDateString()}`;
}

/* ------------------------------------------------------------------ */
/* Add funds                                                           */
/* ------------------------------------------------------------------ */

function AddFundsTab({ onPurchased }: { onPurchased: () => void }) {
  const navigate = useNavigate();
  const packages = useApi(() => paymentsApi.packages());
  const config = useApi(() => paymentsApi.config());
  const [selected, setSelected] = useState<TokenPackage | null>(null);
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);

  const totalTokens = selected ? selected.tokens + selected.bonusTokens : 0;

  async function pay() {
    if (!selected) return;
    setPaying(true);
    setPayError(null);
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
        onPurchased();
        navigate(`/wallet/result?order=${result.orderId}`, { state: { result } });
      } else {
        // Mock mode keeps the dedicated WAL-03 trust screen, so a refresh
        // mid-flow does not lose the pending order.
        navigate('/wallet/confirm', { state: { order } });
      }
    } catch (e) {
      if ((e as Error)?.message?.toLowerCase().includes('dismiss')) {
        setPayError(null);
      } else {
        setPayError(e instanceof Error ? e.message : 'Payment failed.');
      }
      onPurchased();
    } finally {
      setPaying(false);
    }
  }

  return (
    <div className="fl-wallet-layout" style={{ marginTop: 'var(--fl-space-5)' }}>
      <div className="fl-wallet-column">
        <StepCard
          step={1}
          title="Choose a token package"
          hint="Bigger packs unlock a better token rate."
        >
          {packages.loading ? (
            <div className="fl-grid">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} height={150} />
              ))}
            </div>
          ) : packages.error ? (
            <ErrorState
              message={packages.error}
              retryLabel="Retry"
              onRetry={packages.refetch}
            />
          ) : !packages.data || packages.data.length === 0 ? (
            <EmptyState title="No packages available" description="Check back soon." />
          ) : (
            <div className="fl-grid">
              {packages.data.map((pkg) => (
                <TokenPackageCard
                  key={pkg.id}
                  pkg={pkg}
                  selected={selected?.id === pkg.id}
                  onSelect={setSelected}
                />
              ))}
            </div>
          )}
        </StepCard>

        <StepCard
          step={2}
          title="Payment method"
          hint="Card and UPI are collected by our PCI-DSS certified payment partner."
        >
          {config.loading ? (
            <Skeleton height={72} />
          ) : config.error ? (
            <ErrorState message={config.error} retryLabel="Retry" onRetry={config.refetch} />
          ) : (
            <div className="fl-method-grid">
              {config.data?.methods.map((m) => (
                <PaymentMethodCard
                  key={m.id}
                  selected
                  label={m.label}
                  description={m.description}
                  icon={<CreditCard />}
                  check={<CheckCircle2 />}
                />
              ))}
            </div>
          )}
        </StepCard>

        <StepCard step={3} title="Confirm &amp; pay securely">
          <div className="fl-order-summary">
            <div className="fl-order-summary__row">
              <span className="fl-order-summary__label">Tokens</span>
              <span className="fl-order-summary__value">
                {(selected?.tokens ?? 0).toLocaleString()} tk
              </span>
            </div>
            <div className="fl-order-summary__row">
              <span className="fl-order-summary__label">Bonus tokens</span>
              <span
                className="fl-order-summary__value"
                style={{ color: selected?.bonusTokens ? 'var(--fl-success-600)' : undefined }}
              >
                +{(selected?.bonusTokens ?? 0).toLocaleString()}
              </span>
            </div>
            <div className="fl-order-summary__row">
              <span className="fl-order-summary__label">Processing fee</span>
              <span className="fl-order-summary__value" style={{ color: 'var(--fl-success-600)' }}>
                Free
              </span>
            </div>
            <div className="fl-order-summary__row">
              <span className="fl-order-summary__label">Total tokens</span>
              <span className="fl-order-summary__value">{totalTokens.toLocaleString()} tk</span>
            </div>
            <div className="fl-order-summary__row fl-order-summary__row--total">
              <span>Total due</span>
              <span className="fl-order-summary__value fl-order-summary__value--total">
                ₹{(selected?.priceInr ?? 0).toLocaleString()}
              </span>
            </div>
          </div>

          {payError ? (
            <span className="fl-error" role="alert" style={{ marginTop: 'var(--fl-space-3)' }}>
              {payError}
            </span>
          ) : null}

          <Button
            block
            size="lg"
            style={{ marginTop: 'var(--fl-space-4)' }}
            disabled={!selected}
            loading={paying}
            onClick={pay}
          >
            <ShieldCheck style={{ width: 16, height: 16, marginRight: 6 }} />
            {selected ? `Pay ₹${selected.priceInr.toLocaleString()} securely` : 'Select a package'}
          </Button>

          <p className="fl-secure-note">
            <ShieldCheck />
            256-bit SSL encrypted · no card details stored on our servers
          </p>
        </StepCard>
      </div>

      <aside className="fl-wallet-column">
        <Card>
          <CardBody>
            <h2 className="fl-card__title">How payment collection works</h2>
            <StepRail
              items={[
                {
                  title: 'You choose a package & method',
                  description: 'Pick a token amount and a payment method.',
                },
                {
                  title: 'The gateway processes it',
                  description:
                    'Our PCI-DSS certified partner authorises and captures the funds.',
                },
                {
                  title: 'Funds settle to the platform',
                  description: 'Payment is confirmed and held before tokens are released.',
                },
                {
                  title: 'Tokens are credited instantly',
                  description: 'Your balance updates in real time and a receipt is emailed.',
                },
              ]}
            />
          </CardBody>
        </Card>

        <div className="fl-info-card">
          <span className="fl-info-card__icon">
            <ShieldCheck />
          </span>
          <div>
            <h2 className="fl-info-card__title">Payment protection</h2>
            <p className="fl-info-card__body">
              All transactions are monitored for fraud. Disputed charges are refunded to your
              wallet within 3–5 business days.
            </p>
          </div>
        </div>
      </aside>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* History                                                             */
/* ------------------------------------------------------------------ */

function HistoryTab() {
  const [filter, setFilter] = useState<TransactionFilter>('all');
  const [query, setQuery] = useState('');
  const [rows, setRows] = useState<WalletTransactionRow[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  const load = useCallback(
    async (nextCursor: string | null, replace: boolean) => {
      if (replace) setLoading(true);
      else setLoadingMore(true);
      setError(null);
      try {
        const page = await walletApi.transactions({ cursor: nextCursor ?? undefined, status: filter, limit: 25 });
        setRows((prev) => (replace ? page.items : [...prev, ...page.items]));
        setCursor(page.nextCursor);
        setDone(!page.nextCursor);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Could not load transactions.');
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [filter],
  );

  useEffect(() => {
    void load(null, true);
  }, [load]);

  // Free-text search runs over what is loaded — the ledger stores no text to
  // match against server-side, so the box filters the visible history.
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) => {
      const haystack = [
        REASON_LABELS[r.reason] ?? r.reason,
        METHOD_LABELS[r.method],
        r.status,
        r.id,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [rows, query]);

  const columns: DataTableColumn<WalletTransactionRow>[] = [
    {
      key: 'txn',
      header: 'Transaction',
      render: (r) => {
        const credit = r.direction === 'credit';
        return (
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--fl-space-3)' }}>
            <span
              className="fl-method-card__icon"
              style={{
                background: credit ? 'var(--fl-success-wash)' : 'var(--fl-danger-wash)',
                color: credit ? 'var(--fl-success-600)' : 'var(--fl-danger-600)',
              }}
            >
              {credit ? <ArrowDownLeft /> : <ArrowUpRight />}
            </span>
            <span>
              <span className="fl-method-card__label">{REASON_LABELS[r.reason] ?? r.reason}</span>
              <span className="fl-method-card__desc">
                {credit ? 'Tokens added' : 'Tokens spent'} · bal {r.balanceAfter.toLocaleString()}
              </span>
            </span>
          </div>
        );
      },
    },
    { key: 'method', header: 'Method', render: (r) => <span className="fl-muted">{METHOD_LABELS[r.method]}</span> },
    {
      key: 'amount',
      header: 'Amount',
      render: (r) => (
        <span
          className="fl-num"
          style={{
            fontWeight: 600,
            color: r.direction === 'credit' ? 'var(--fl-success-600)' : 'var(--fl-text)',
          }}
        >
          {r.direction === 'credit' ? '+' : '−'}
          {r.amountTokens.toLocaleString()}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => <Badge variant={STATUS_VARIANTS[r.status]}>{r.status}</Badge>,
    },
    {
      key: 'date',
      header: 'Date',
      render: (r) => (
        <span className="fl-muted" style={{ whiteSpace: 'nowrap' }}>
          {new Date(r.createdAt).toLocaleDateString(undefined, {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
          })}
        </span>
      ),
    },
    {
      key: 'receipt',
      header: '',
      width: 48,
      render: (r) =>
        r.orderId ? (
          <button
            type="button"
            className="fl-icon-btn"
            title="View receipt"
            aria-label={`Receipt for ${REASON_LABELS[r.reason] ?? r.reason}`}
            onClick={() => window.open(`/wallet/result?order=${r.orderId}`, '_blank')}
          >
            <Receipt />
          </button>
        ) : null,
    },
  ];

  function exportCsv() {
    const header = ['Date', 'Transaction', 'Method', 'Amount', 'Status', 'Balance after', 'Reference'];
    const lines = visible.map((r) =>
      [
        new Date(r.createdAt).toISOString(),
        REASON_LABELS[r.reason] ?? r.reason,
        METHOD_LABELS[r.method],
        `${r.direction === 'credit' ? '+' : '-'}${r.amountTokens}`,
        r.status,
        String(r.balanceAfter),
        r.id,
      ]
        .map((cell) => `"${cell.replace(/"/g, '""')}"`)
        .join(','),
    );
    const blob = new Blob([[header.join(','), ...lines].join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'friend-live-transactions.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <Card style={{ marginTop: 'var(--fl-space-5)' }}>
      <CardBody>
        <div className="fl-toolbar" style={{ marginBottom: 'var(--fl-space-4)' }}>
          <h2 className="fl-card__title" style={{ margin: 0 }}>
            Transaction history
          </h2>
          <div className="fl-toolbar-actions">
            <div style={{ position: 'relative' }}>
              <Search
                style={{
                  position: 'absolute',
                  left: 10,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  width: 15,
                  height: 15,
                  color: 'var(--fl-text-muted)',
                  pointerEvents: 'none',
                }}
              />
              <Input
                aria-label="Search loaded transactions"
                placeholder="Search loaded"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                style={{ paddingLeft: 32, width: 200 }}
              />
            </div>
            <Button variant="secondary" size="sm" onClick={exportCsv} disabled={visible.length === 0}>
              <Download style={{ width: 14, height: 14, marginRight: 6 }} />
              Export
            </Button>
          </div>
        </div>

        <div className="fl-toolbar-actions" style={{ marginBottom: 'var(--fl-space-4)' }}>
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              className={`fl-chip-btn${filter === f.id ? ' is-active' : ''}`}
              onClick={() => setFilter(f.id)}
            >
              {f.label}
            </button>
          ))}
        </div>

        {loading ? (
          <Skeleton height={220} />
        ) : error ? (
          <ErrorState message={error} retryLabel="Retry" onRetry={() => void load(null, true)} />
        ) : rows.length === 0 ? (
          <EmptyState
            title="No transactions yet"
            description="Token purchases and spending will appear here."
          />
        ) : visible.length === 0 ? (
          <EmptyState title="No matches" description={`Nothing loaded matches "${query}".`} />
        ) : (
          <>
            <DataTable columns={columns} rows={visible} rowKey={(r) => r.id} />
            <div
              className="fl-toolbar"
              style={{ marginTop: 'var(--fl-space-4)', fontSize: 'var(--fl-font-xs)' }}
            >
              <span className="fl-muted">
                Showing {visible.length} of {rows.length} loaded
              </span>
              {done ? (
                <span className="fl-muted">End of history</span>
              ) : (
                <Button
                  variant="secondary"
                  size="sm"
                  loading={loadingMore}
                  onClick={() => void load(cursor, false)}
                >
                  Load more
                </Button>
              )}
            </div>
          </>
        )}
      </CardBody>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Creator payouts                                                     */
/* ------------------------------------------------------------------ */

function PayoutsTab({
  summary,
  onRequested,
}: {
  summary: WalletSummary | null;
  onRequested: () => void;
}) {
  const { toast } = useToast();
  const earnings = useApi(() => walletApi.earnings());
  const payouts = useApi(() => walletApi.payouts());
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<PayoutMethod>('bank_transfer');
  const [destination, setDestination] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const min = summary?.payoutMinTokens ?? 1000;
  const withdrawable = summary?.withdrawableTokens ?? 0;
  const rate = summary?.tokenRateInr ?? 0;
  const tokens = Number(amount);
  // Mirrors the API's guard: an admin-created payout only reserves balance when
  // it still carries a token figure, so a bookkeeping row must not lock the
  // creator out of requesting their own.
  const hasOpen = (payouts.data?.items ?? []).some(
    (p) =>
      (p.status === 'requested' || p.status === 'pending' || p.status === 'processing') &&
      (p.requestedAt != null || (p.tokens ?? 0) > 0),
  );

  const amountError =
    amount.trim() === ''
      ? undefined
      : !Number.isInteger(tokens) || tokens <= 0
        ? 'Enter a whole number of tokens.'
        : tokens < min
          ? `Minimum withdrawal is ${min.toLocaleString()} tokens.`
          : tokens > withdrawable
            ? `You can withdraw up to ${withdrawable.toLocaleString()} tokens.`
            : undefined;

  async function submit() {
    if (amountError || !Number.isInteger(tokens) || tokens < min || tokens > withdrawable) return;
    setSubmitting(true);
    setFormError(null);
    try {
      await walletApi.requestPayout({
        amountTokens: tokens,
        method,
        ...(destination.trim() ? { destination: destination.trim() } : {}),
      });
      setAmount('');
      setDestination('');
      onRequested();
      payouts.refetch();
      toast('Payout requested. Tokens are now in escrow.', 'success');
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Could not request the payout.');
    } finally {
      setSubmitting(false);
    }
  }

  const e = earnings.data;
  const isCreator = (e?.total ?? 0) > 0;

  return (
    <div className="fl-wallet-layout" style={{ marginTop: 'var(--fl-space-5)' }}>
      <div className="fl-wallet-column">
        <Card>
          <CardBody>
            <h2 className="fl-card__title">Earnings breakdown</h2>
            {earnings.loading ? (
              <Skeleton height={140} />
            ) : earnings.error ? (
              <ErrorState
                message={earnings.error}
                retryLabel="Retry"
                onRetry={earnings.refetch}
              />
            ) : (
              <div style={{ marginTop: 'var(--fl-space-3)' }}>
                {[
                  { label: 'Gifts & tips', value: e?.gifts ?? 0 },
                  { label: 'Private sessions', value: e?.sessions ?? 0 },
                  { label: 'Memberships', value: e?.memberships ?? 0 },
                  { label: 'Paid group rooms', value: e?.groupRooms ?? 0 },
                ].map((row) => (
                  <div key={row.label} className="fl-order-summary__row">
                    <span className="fl-order-summary__label">{row.label}</span>
                    <span className="fl-order-summary__value">{row.value.toLocaleString()} tk</span>
                  </div>
                ))}
                <div className="fl-order-summary__row fl-order-summary__row--total">
                  <span>Total earned</span>
                  <span className="fl-order-summary__value fl-order-summary__value--total">
                    {(e?.total ?? 0).toLocaleString()} tk
                  </span>
                </div>
                <p className="fl-muted" style={{ margin: 'var(--fl-space-2) 0 0', fontSize: 11 }}>
                  {(e?.monthTotal ?? 0).toLocaleString()} tk earned this month
                </p>
              </div>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardBody>
            <h2 className="fl-card__title">Request a payout</h2>
            <p className="fl-muted" style={{ margin: '4px 0 var(--fl-space-4)', fontSize: 'var(--fl-font-xs)' }}>
              Minimum {min.toLocaleString()} tokens. Tokens move to escrow as soon as you request
              them, so they can’t be spent again while the request is open.
            </p>

            {!isCreator ? (
              <EmptyState
                title="No earnings to withdraw"
                description="Creator revenue appears here once your gifts, sessions, memberships or paid rooms start earning."
              />
            ) : (
              <>
                <div className="fl-form-grid">
                  <Field
                    label="Withdraw amount (tokens)"
                    error={amountError}
                    hint={
                      rate > 0 && tokens > 0 && !amountError
                        ? `≈ ₹${Math.round(tokens * rate).toLocaleString()} · ${withdrawable.toLocaleString()} tokens available`
                        : `${withdrawable.toLocaleString()} tokens available`
                    }
                  >
                    <Input
                      type="number"
                      inputMode="numeric"
                      min={min}
                      step={1}
                      value={amount}
                      error={amountError}
                      onChange={(e) => setAmount(e.target.value)}
                      placeholder={String(min)}
                    />
                  </Field>
                  <Select
                    label="Payout method"
                    value={method}
                    onChange={(e) => setMethod(e.target.value as PayoutMethod)}
                    options={PAYOUT_METHODS.map((m) => ({ value: m.value, label: m.label }))}
                    hint={PAYOUT_METHODS.find((m) => m.value === method)?.hint}
                  />
                </div>

                <Field label="Account details" hint="Stored with the request and shared with our payouts team only.">
                  <Input
                    value={destination}
                    onChange={(e) => setDestination(e.target.value)}
                    placeholder={
                      method === 'upi' ? 'yourname@bank' : method === 'paypal' ? 'you@example.com' : 'Account number and IFSC'
                    }
                  />
                </Field>

                {hasOpen ? (
                  <p className="fl-hint" style={{ marginTop: 'var(--fl-space-3)' }}>
                    You already have a payout in progress. Wait for it to settle before requesting
                    another.
                  </p>
                ) : null}

                {formError ? (
                  <span className="fl-error" role="alert" style={{ marginTop: 'var(--fl-space-3)' }}>
                    {formError}
                  </span>
                ) : null}

                <Button
                  style={{ marginTop: 'var(--fl-space-4)' }}
                  loading={submitting}
                  disabled={hasOpen || Boolean(amountError) || amount.trim() === ''}
                  onClick={submit}
                >
                  <Send style={{ width: 15, height: 15, marginRight: 6 }} />
                  Request payout
                </Button>
              </>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardBody>
            <h2 className="fl-card__title">Payout history</h2>
            {payouts.loading ? (
              <Skeleton height={120} />
            ) : payouts.error ? (
              <ErrorState message={payouts.error} retryLabel="Retry" onRetry={payouts.refetch} />
            ) : !payouts.data || payouts.data.items.length === 0 ? (
              <EmptyState title="No payouts yet" />
            ) : (
              <div style={{ marginTop: 'var(--fl-space-2)' }}>
                {payouts.data.items.map((p) => (
                  <div key={p.id} className="fl-payout-row">
                    <div>
                      <p className="fl-payout-row__title">
                        {PAYOUT_METHODS.find((m) => m.value === p.method)?.label ?? p.method}
                      </p>
                      <p className="fl-payout-row__meta">
                        {new Date(p.requestedAt ?? p.createdAt).toLocaleDateString(undefined, {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })}
                        {p.destination ? ` · ${p.destination}` : ''}
                        {p.reference ? ` · ref ${p.reference}` : ''}
                      </p>
                    </div>
                    <div className="fl-payout-row__side">
                      <span className="fl-payout-row__amount">
                        {p.tokens ? `${p.tokens.toLocaleString()} tk` : '—'}
                      </span>
                      <span className="fl-muted" style={{ fontSize: 11 }}>
                        {p.amountInr > 0 ? `₹${p.amountInr.toLocaleString()}` : 'awaiting pricing'}
                      </span>
                      <Badge variant={PAYOUT_STATUS_VARIANTS[p.status]}>{p.status}</Badge>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardBody>
        </Card>
      </div>

      <aside className="fl-wallet-column">
        <Card>
          <CardBody>
            <h2 className="fl-card__title">At a glance</h2>
            <StatGrid style={{ marginTop: 'var(--fl-space-3)' }}>
              <StatCard label="Earned all time" value={`${(summary?.earningsTotal ?? 0).toLocaleString()} tk`} tone="token" />
              <StatCard label="Earned this month" value={`${(summary?.earningsThisMonth ?? 0).toLocaleString()} tk`} />
              <StatCard
                label="In escrow"
                value={`${(summary?.pendingPayoutTokens ?? 0).toLocaleString()} tk`}
                tone="warning"
              />
              <StatCard label="Withdrawable" value={`${withdrawable.toLocaleString()} tk`} tone="success" />
            </StatGrid>
          </CardBody>
        </Card>

        <div className="fl-info-card">
          <span className="fl-info-card__icon">
            <Gem />
          </span>
          <div>
            <h2 className="fl-info-card__title">How escrow works</h2>
            <p className="fl-info-card__body">
              Requesting a payout moves the tokens out of your spendable balance straight away. If
              a payout is declined the tokens are returned automatically.
            </p>
          </div>
        </div>
      </aside>
    </div>
  );
}
