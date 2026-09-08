import { useState } from 'react';
import { Avatar, Badge, Button, ConfirmationDialog, EmptyState, ErrorState, PageHeader, Skeleton, useToast } from '@friend-live/ui';
import type { VerificationRequestRow } from '@friend-live/contracts';
import { adminApi } from '../api/resources';
import { apiFileUrl } from '../api/client';
import { useApi } from '../lib/useApi';

export function VerificationPage() {
  const { toast } = useToast();
  const { data, loading, error, refetch } = useApi(() => adminApi.verification('pending'));
  const [decision, setDecision] = useState<{ row: VerificationRequestRow; kind: 'approve' | 'reject' } | null>(null);
  const [busy, setBusy] = useState(false);

  const decide = async () => {
    if (!decision) return;
    setBusy(true);
    try {
      await adminApi.decideVerification(decision.row.userId, decision.kind);
      toast(decision.kind === 'approve' ? 'Creator verified.' : 'Request rejected.', 'success');
      refetch();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Action failed.', 'error');
    } finally {
      setBusy(false);
      setDecision(null);
    }
  };

  return (
    <div className="fl-page fl-page--md">
      <PageHeader title="Creator verification" subtitle="Approve or reject creator applications." />
      {loading ? (
        <div className="fl-stack">
          {[0, 1].map((i) => (
            <Skeleton key={i} height={80} />
          ))}
        </div>
      ) : error ? (
        <ErrorState message={error} retryLabel="Retry" onRetry={refetch} />
      ) : !data || data.length === 0 ? (
        <EmptyState title="Queue is clear" description="No pending verification requests." />
      ) : (
        <div className="fl-stack">
          {data.map((row) => (
            <div key={row.userId} className="fl-schedule-card">
              <div className="fl-row" style={{ gap: 'var(--fl-space-3)', flex: 1 }}>
                <Avatar src={row.avatarUrl} alt={row.displayName} size={48} />
                <div>
                  <strong>{row.displayName}</strong>{' '}
                  <Badge variant={row.verificationStatus === 'pending' ? 'live' : 'neutral'}>@{row.handle}</Badge>
                  <p className="fl-muted" style={{ margin: '4px 0 0', fontSize: 'var(--fl-font-xs)' }}>
                    {row.categories.join(', ') || 'no categories'} · {row.followerCount} followers · applied{' '}
                    {new Date(row.appliedAt ?? Date.now()).toLocaleDateString()}
                  </p>
                  {row.idDocumentUrl ? (
                    <p style={{ margin: '6px 0 0', fontSize: 'var(--fl-font-xs)' }}>
                      Govt ID:{' '}
                      {row.idDocumentUrl.match(/\.(jpe?g|png|webp)$/i) ? (
                        <a href={apiFileUrl(row.idDocumentUrl)} target="_blank" rel="noreferrer">
                          <img
                            src={apiFileUrl(row.idDocumentUrl)}
                            alt="Government ID document"
                            style={{ display: 'block', maxWidth: 180, maxHeight: 120, borderRadius: 8, marginTop: 4, border: '1px solid var(--fl-border)' }}
                          />
                        </a>
                      ) : (
                        <a href={apiFileUrl(row.idDocumentUrl)} target="_blank" rel="noreferrer">
                          Open document ↗
                        </a>
                      )}
                    </p>
                  ) : (
                    <p className="fl-muted" style={{ margin: '6px 0 0', fontSize: 'var(--fl-font-xs)' }}>
                      No ID document uploaded.
                    </p>
                  )}
                </div>
              </div>
              <div className="fl-row fl-row--end">
                <Button size="sm" variant="ghost" onClick={() => setDecision({ row, kind: 'reject' })}>
                  Reject
                </Button>
                <Button size="sm" onClick={() => setDecision({ row, kind: 'approve' })}>
                  Approve
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmationDialog
        open={Boolean(decision)}
        title={`${decision?.kind === 'approve' ? 'Verify' : 'Reject'} @${decision?.row.handle}?`}
        price={0}
        balance={0}
        confirmLabel={`Yes, ${decision?.kind}`}
        loading={busy}
        onConfirm={() => void decide()}
        onCancel={() => setDecision(null)}
      />
    </div>
  );
}
