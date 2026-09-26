import { useState } from 'react';
import { Badge, Button, ConfirmationDialog, DataTable, Dropdown, EmptyState, ErrorState, Field, Input, PageHeader, Skeleton, StatCard, Tabs, useToast } from '@friend-live/ui';
import type { BadgeVariant } from '@friend-live/ui';
import type { AdminPayoutRow } from '@friend-live/contracts';
import { adminApi } from '../api/resources';
import { useApi } from '../lib/useApi';

const PAYOUT_VARIANT: Record<string, BadgeVariant> = {
  requested: 'info',
  pending: 'live',
  processing: 'warning',
  paid: 'success',
  failed: 'danger',
};

const PAYOUT_METHOD_LABEL: Record<string, string> = {
  bank_transfer: 'Bank transfer',
  upi: 'UPI',
  paypal: 'PayPal',
};

export function FinancePage() {
  const { toast } = useToast();
  const [tab, setTab] = useState('transactions');
  const transactions = useApi(() => adminApi.transactions());
  const payouts = useApi(() => adminApi.payouts());

  const [newPayout, setNewPayout] = useState({ creatorId: '', amountInr: '', tokens: '', period: '' });
  const [creating, setCreating] = useState(false);
  const [markPaid, setMarkPaid] = useState<AdminPayoutRow | null>(null);
  const [reference, setReference] = useState('');
  const [settleInr, setSettleInr] = useState('');
  const [busy, setBusy] = useState(false);

  const createPayout = async () => {
    if (!newPayout.creatorId || !Number(newPayout.amountInr) || !newPayout.period) return;
    setCreating(true);
    try {
      await adminApi.createPayout({
        creatorId: newPayout.creatorId,
        amountInr: Number(newPayout.amountInr),
        ...(newPayout.tokens ? { tokens: Number(newPayout.tokens) } : {}),
        period: newPayout.period,
      });
      toast('Payout created.', 'success');
      setNewPayout({ creatorId: '', amountInr: '', tokens: '', period: '' });
      payouts.refetch();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not create payout.', 'error');
    } finally {
      setCreating(false);
    }
  };

  const markAsPaid = async () => {
    if (!markPaid) return;
    // A creator-raised request carries no rupee amount until we price it here.
    const amountInr = Number(settleInr);
    if (markPaid.amountInr === 0 && (!Number.isFinite(amountInr) || amountInr <= 0)) {
      toast('Enter the amount being transferred.', 'error');
      return;
    }
    setBusy(true);
    try {
      await adminApi.updatePayout(markPaid.id, {
        status: 'paid',
        ...(markPaid.amountInr === 0 ? { amountInr } : {}),
        reference: reference || undefined,
      });
      toast('Payout marked as paid.', 'success');
      setMarkPaid(null);
      setReference('');
      setSettleInr('');
      payouts.refetch();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not update payout.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const openSettle = (p: AdminPayoutRow) => {
    setMarkPaid(p);
    setReference('');
    setSettleInr(p.amountInr > 0 ? String(p.amountInr) : '');
  };

  const countBy = (status: string) => (payouts.data ?? []).filter((p) => p.status === status).length;

  return (
    <div className="fl-page fl-page--lg">
      <PageHeader title="Finance" subtitle="Token transactions and manual creator payouts." />
      <Tabs
        tabs={[
          { id: 'transactions', label: 'Transactions' },
          { id: 'payouts', label: 'Payouts' },
        ]}
        activeId={tab}
        onChange={setTab}
      />

      {tab === 'transactions' ? (
        transactions.loading ? (
          <Skeleton height={280} />
        ) : transactions.error ? (
          <ErrorState message={transactions.error} retryLabel="Retry" onRetry={transactions.refetch} />
        ) : !transactions.data || transactions.data.items.length === 0 ? (
          <EmptyState title="No transactions yet" />
        ) : (
          <DataTable
            columns={[
              { key: 'when', header: 'When', render: (t) => new Date(t.createdAt).toLocaleString() },
              { key: 'user', header: 'User', render: (t) => t.userName ?? t.userId.slice(0, 8) },
              {
                key: 'dir',
                header: 'Direction',
                render: (t) => <Badge variant={t.direction === 'credit' ? 'verified' : 'neutral'}>{t.direction}</Badge>,
              },
              { key: 'amount', header: 'Tokens', render: (t) => t.amountTokens.toLocaleString() },
              { key: 'reason', header: 'Reason', render: (t) => <code>{t.reason}</code> },
              { key: 'bal', header: 'Balance after', render: (t) => t.balanceAfter.toLocaleString() },
            ]}
            rows={transactions.data.items}
            rowKey={(t) => t.id}
          />
        )
      ) : (
        <>
          <div className="fl-stat-grid">
            <StatCard label="Awaiting review" value={String(countBy('requested'))} tone="warning" />
            <StatCard label="Pending payouts" value={String(countBy('pending') + countBy('processing'))} tone="warning" />
            <StatCard label="Paid (all time)" value={String(countBy('paid'))} tone="success" />
          </div>

          <div className="fl-card">
            <div className="fl-card__body fl-stack">
              <strong>Create payout</strong>
              <div className="fl-form-grid">
                <Field label="Creator user ID">
                  <Input value={newPayout.creatorId} onChange={(e) => setNewPayout({ ...newPayout, creatorId: e.target.value })} placeholder="uuid" />
                </Field>
                <Field label="Amount (₹)">
                  <Input type="number" min={1} value={newPayout.amountInr} onChange={(e) => setNewPayout({ ...newPayout, amountInr: e.target.value })} />
                </Field>
                <Field label="Tokens settled" hint="For admin-created payouts only — debited from the creator's ledger when marked paid. Creator requests are already escrowed.">
                  <Input type="number" min={0} value={newPayout.tokens} onChange={(e) => setNewPayout({ ...newPayout, tokens: e.target.value })} placeholder="tokens" />
                </Field>
                <Field label="Period" hint="e.g. 2026-08">
                  <Input value={newPayout.period} onChange={(e) => setNewPayout({ ...newPayout, period: e.target.value })} placeholder="2026-08" />
                </Field>
              </div>
              <div className="fl-row fl-row--end">
                <Button loading={creating} onClick={() => void createPayout()}>
                  Create payout
                </Button>
              </div>
            </div>
          </div>

          {payouts.loading ? (
            <Skeleton height={200} />
          ) : payouts.error ? (
            <ErrorState message={payouts.error} retryLabel="Retry" onRetry={payouts.refetch} />
          ) : !payouts.data || payouts.data.length === 0 ? (
            <EmptyState title="No payouts yet" />
          ) : (
            <DataTable
              columns={[
                { key: 'creator', header: 'Creator', render: (p) => p.creatorName ?? p.creatorHandle ?? p.creatorId.slice(0, 8) },
                {
                  key: 'source',
                  header: 'Source',
                  render: (p) => (
                    <span className="fl-muted">
                      {p.requestedAt ? 'Creator request' : 'Created by admin'}
                    </span>
                  ),
                },
                {
                  key: 'tokens',
                  header: 'Tokens',
                  render: (p) => (
                    <span className="fl-num">
                      {p.tokens != null ? `${p.tokens.toLocaleString()} tk` : '—'}
                    </span>
                  ),
                },
                {
                  key: 'amount',
                  header: 'Amount',
                  render: (p) =>
                    p.amountInr > 0 ? (
                      <span className="fl-num">₹{p.amountInr.toLocaleString()}</span>
                    ) : (
                      <span className="fl-muted">not priced</span>
                    ),
                },
                { key: 'method', header: 'Method', render: (p) => PAYOUT_METHOD_LABEL[p.method] ?? p.method },
                { key: 'destination', header: 'Destination', render: (p) => p.destination ?? '—' },
                { key: 'period', header: 'Period', render: (p) => p.period },
                { key: 'status', header: 'Status', render: (p) => <Badge variant={PAYOUT_VARIANT[p.status]}>{p.status}</Badge> },
                { key: 'ref', header: 'Reference', render: (p) => p.reference ?? '—' },
                {
                  key: 'actions',
                  header: '',
                  render: (p) =>
                    p.status !== 'paid' ? (
                      <Dropdown
                        value=""
                        placeholder="Mark…"
                        options={[
                          ...(p.status === 'requested'
                            ? [{ value: 'processing', label: 'Processing' }]
                            : []),
                          { value: 'paid', label: 'Paid' },
                          { value: 'failed', label: p.requestedAt ? 'Failed (refund)' : 'Failed' },
                        ]}
                        onChange={(next) => {
                          if (next === 'paid') openSettle(p);
                          else
                            void adminApi
                              .updatePayout(p.id, { status: next as 'processing' | 'failed' })
                              .then(() => payouts.refetch())
                              .catch((err: unknown) =>
                                toast(
                                  err instanceof Error ? err.message : 'Could not update payout.',
                                  'error',
                                ),
                              );
                        }}
                      />
                    ) : null,
                },
              ]}
              rows={payouts.data}
              rowKey={(p) => p.id}
            />
          )}
        </>
      )}

      <ConfirmationDialog
        open={Boolean(markPaid)}
        title={
          markPaid && markPaid.amountInr > 0
            ? `Confirm ₹${markPaid.amountInr.toLocaleString()} payout to ${markPaid.creatorName}?`
            : `Settle payout for ${markPaid?.creatorName ?? markPaid?.creatorId.slice(0, 8)}`
        }
        price={0}
        balance={0}
        confirmLabel="Yes, mark paid"
        loading={busy}
        onConfirm={() => void markAsPaid()}
        onCancel={() => setMarkPaid(null)}
      >
        <div style={{ textAlign: 'left', marginTop: 'var(--fl-space-3)' }} className="fl-stack">
          {markPaid && markPaid.tokens != null ? (
            <p className="fl-muted" style={{ margin: 0, fontSize: 'var(--fl-font-xs)' }}>
              {markPaid.tokens.toLocaleString()} tokens are already in escrow and will not be
              debited again on settlement.
            </p>
          ) : null}
          {markPaid && markPaid.amountInr === 0 ? (
            <Input
              label="Amount transferred (₹)"
              type="number"
              min={1}
              value={settleInr}
              onChange={(e) => setSettleInr(e.target.value)}
              placeholder="0"
              hint="This request has no rupee amount yet — set what you actually sent."
            />
          ) : null}
          <Input label="Bank/UPI reference" value={reference} onChange={(e) => setReference(e.target.value)} placeholder="UTR / transaction id" />
        </div>
      </ConfirmationDialog>
    </div>
  );
}
