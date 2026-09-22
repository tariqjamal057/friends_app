import { useState } from 'react';
import { Avatar, Badge, Button, ConfirmationDialog, EmptyState, ErrorState, Modal, PageHeader, Skeleton, useToast } from '@friend-live/ui';
import type { VerificationRequestRow } from '@friend-live/contracts';
import { adminApi } from '../api/resources';
import { apiFileUrl } from '../api/client';
import { useApi } from '../lib/useApi';

type VerificationDetail = Awaited<ReturnType<typeof adminApi.verificationDetail>>;

function DetailRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="fl-row" style={{ gap: 'var(--fl-space-3)', padding: '6px 0', fontSize: 'var(--fl-font-sm)' }}>
      <span className="fl-muted" style={{ minWidth: 160 }}>
        {label}
      </span>
      <span>{value ?? '—'}</span>
    </div>
  );
}

function MediaPreview({ url, alt }: { url?: string | null; alt: string }) {
  const resolved = url ? (url.startsWith('http') ? url : apiFileUrl(url)) : null;
  if (!resolved) return <p className="fl-muted" style={{ fontSize: 'var(--fl-font-xs)', margin: 0 }}>Not uploaded.</p>;
  if (/\.(jpe?g|png|webp)$/i.test(url!)) {
    return (
      <a href={resolved} target="_blank" rel="noreferrer">
        <img src={resolved} alt={alt} style={{ display: 'block', maxWidth: 240, maxHeight: 180, borderRadius: 8, border: '1px solid var(--fl-border)', marginTop: 6 }} />
      </a>
    );
  }
  return (
    <p style={{ margin: '6px 0 0', fontSize: 'var(--fl-font-xs)' }}>
      <a href={resolved} target="_blank" rel="noreferrer">
        Open document ↗
      </a>
    </p>
  );
}

export function VerificationPage() {
  const { toast } = useToast();
  const { data, loading, error, refetch } = useApi(() => adminApi.verification('pending'));
  const [decision, setDecision] = useState<{ row: VerificationRequestRow; kind: 'approve' | 'reject' } | null>(null);
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState<VerificationRequestRow | null>(null);
  const [detail, setDetail] = useState<VerificationDetail | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const openDetail = async (row: VerificationRequestRow) => {
    setView(row);
    setDetail(null);
    setDetailError(null);
    setDetailLoading(true);
    try {
      setDetail(await adminApi.verificationDetail(row.userId));
    } catch (e) {
      setDetailError(e instanceof Error ? e.message : 'Failed to load details.');
    } finally {
      setDetailLoading(false);
    }
  };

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
                <Button size="sm" variant="ghost" onClick={() => void openDetail(row)}>
                  View
                </Button>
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

      <Modal
        open={Boolean(view)}
        onClose={() => setView(null)}
        title={view ? `@${view.handle} — application details` : ''}
      >
        {detailLoading ? (
          <Skeleton height={120} />
        ) : detailError ? (
          <p className="fl-error" role="alert">{detailError}</p>
        ) : detail ? (
          <div className="fl-stack" style={{ overflowY: 'auto', maxHeight: '70vh', paddingRight: 4 }}>
            <DetailRow label="Display name" value={detail.profile.displayName} />
            <DetailRow label="Email" value={detail.email} />
            <DetailRow label="Email verified" value={detail.emailVerified ? '✓ Yes' : '✗ No'} />
            <DetailRow label="Account status" value={<Badge variant={detail.status === 'pending_approval' ? 'live' : 'neutral'}>{detail.status}</Badge>} />
            <DetailRow label="Verification status" value={<Badge variant={detail.profile.verificationStatus === 'pending' ? 'live' : 'neutral'}>{detail.profile.verificationStatus}</Badge>} />
            <DetailRow label="Registered" value={new Date(detail.createdAt).toLocaleString()} />
            <DetailRow label="Last login" value={detail.lastLoginAt ? new Date(detail.lastLoginAt).toLocaleString() : '—'} />
            <DetailRow label="Followers" value={detail.followerCount} />

            <hr style={{ border: 'none', borderTop: '1px solid var(--fl-border)', width: '100%' }} />
            <h3 style={{ margin: 0 }}>Profile</h3>
            <DetailRow label="Birth date" value={detail.profile.birthDate ? `${new Date(detail.profile.birthDate).toLocaleDateString()} (age ${detail.profile.age})` : '—'} />
            <DetailRow label="Languages" value={detail.profile.languages.join(', ')} />
            <DetailRow label="Interested in" value={detail.profile.interestedIn.map(capitalize).join(', ') || '—'} />
            <DetailRow label="Body type" value={detail.profile.bodyType} />
            <DetailRow label="Ethnicity" value={detail.profile.ethnicity} />
            <DetailRow label="Specifics" value={detail.profile.specifics.join(', ')} />
            <DetailRow label="Hair color" value={detail.profile.hairColor} />
            <DetailRow label="Eye color" value={detail.profile.eyeColor} />
            <DetailRow label="Subculture" value={detail.profile.subculture} />
            <DetailRow label="About me" value={detail.profile.bio} />
            {detail.profile.socialLinks.length > 0 ? (
              <DetailRow
                label="Social links"
                value={
                  detail.profile.socialLinks.map((s) => (
                    <div key={`${s.platform}-${s.url}`}>{s.platform}: <a href={s.url} target="_blank" rel="noreferrer">{s.url}</a></div>
                  ))
                }
              />
            ) : (
              <DetailRow label="Social links" value="None provided." />
            )}
            <DetailRow label="Profile photo" value={<MediaPreview url={detail.profile.avatarUrl} alt="Profile photo" />} />
            <DetailRow label="Cover image" value={<MediaPreview url={detail.profile.bannerUrl} alt="Cover image" />} />

            {detail.rates ? (
              <>
                <hr style={{ border: 'none', borderTop: '1px solid var(--fl-border)', width: '100%' }} />
                <h3 style={{ margin: 0 }}>Pricing</h3>
                <DetailRow label="Private" value={`${detail.rates.privateRatePerMinTokens} tokens/min`} />
                <DetailRow label="Exclusive private" value={`${detail.rates.exclusivePrivateRatePerMinTokens} tokens/min`} />
                <DetailRow label="Spying" value={`${detail.rates.spyingRatePerMinTokens} tokens/min`} />
                <DetailRow label="Group show" value={`${detail.rates.groupShowRatePerMinTokens} tokens/min`} />
                <DetailRow label="Ticket show" value={`${detail.rates.ticketShowPriceTokens} tokens per ticket`} />
              </>
            ) : null}

            <hr style={{ border: 'none', borderTop: '1px solid var(--fl-border)', width: '100%' }} />
            <h3 style={{ margin: 0 }}>Identification</h3>
            <DetailRow label="ID document" value={<MediaPreview url={detail.profile.idDocumentUrl} alt="Government ID" />} />
            <DetailRow
              label="ID uploaded at"
              value={detail.profile.idDocumentUploadedAt ? new Date(detail.profile.idDocumentUploadedAt).toLocaleString() : '—'}
            />
            <DetailRow label="Verification snapshot" value={<MediaPreview url={detail.profile.selfieUrl} alt="Verification snapshot" />} />
          </div>
        ) : null}
      </Modal>
    </div>
  );
}

function capitalize(v: string): string {
  return v.charAt(0).toUpperCase() + v.slice(1);
}
