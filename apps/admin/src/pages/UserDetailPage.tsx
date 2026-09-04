import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Badge,
  Button,
  ConfirmationDialog,
  ErrorState,
  PageHeader,
  Skeleton,
  StatCard,
  useToast,
} from '@friend-live/ui';
import { adminApi } from '../api/resources';
import { useApi } from '../lib/useApi';

export function UserDetailPage() {
  const { userId = '' } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { data, loading, error, refetch } = useApi(() => adminApi.user(userId));
  const [confirm, setConfirm] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const apply = async () => {
    if (!confirm || !data) return;
    setBusy(true);
    try {
      await adminApi.updateUser(data.id, { status: confirm as 'active' | 'suspended' | 'banned' });
      toast(`User marked ${confirm}.`, 'success');
      refetch();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Update failed.', 'error');
    } finally {
      setBusy(false);
      setConfirm(null);
    }
  };

  if (loading) return <Skeleton height={300} />;
  if (error) return <ErrorState message={error} retryLabel="Retry" onRetry={refetch} />;
  if (!data) return <ErrorState message="User not found." />;

  const STATUS_VARIANT: Record<string, 'verified' | 'neutral' | 'danger' | 'token'> = {
    active: 'verified',
    restricted: 'token',
    suspended: 'danger',
    banned: 'danger',
  };

  return (
    <div className="fl-page fl-page--md">
      <div className="fl-toolbar">
        <PageHeader
          title={data.displayName ?? data.email ?? data.id.slice(0, 8)}
          subtitle={`${data.role} · joined ${new Date(data.createdAt).toLocaleDateString()}`}
          actions={<Badge variant={STATUS_VARIANT[data.status] ?? 'neutral'}>{data.status}</Badge>}
        />
        <Button variant="ghost" size="sm" onClick={() => navigate('/users')}>
          Back
        </Button>
      </div>

      <div className="fl-stat-grid">
        <StatCard label="Token balance" value={data.tokenBalance?.toLocaleString() ?? '0'} tone="token" />
        <StatCard label="Followers" value={String(data.followerCount ?? 0)} />
        <StatCard label="Times reported" value={String(data.reportCount ?? 0)} tone={(data.reportCount ?? 0) > 2 ? 'warning' : 'default'} />
        <StatCard label="Two-factor" value={data.twoFactorEnabled ? 'On' : 'Off'} />
      </div>

      <div className="fl-card" style={{ marginTop: 'var(--fl-space-5)' }}>
        <div className="fl-card__body fl-stack">
          {(
            [
              ['Email', data.email ?? '—'],
              ['Phone', data.phone ?? '—'],
              ...(data.creatorHandle
                ? [['Creator', `@${data.creatorHandle} (${data.verificationStatus})`] as const]
                : []),
              ...(data.bio ? [['Bio', data.bio] as const] : []),
              ['Last login', data.lastLoginAt ? new Date(data.lastLoginAt).toLocaleString() : 'never'],
            ] as const
          ).map(([label, value]) => (
            <div key={label} className="fl-toolbar" style={{ gap: 'var(--fl-space-4)' }}>
              <span className="fl-eyebrow" style={{ minWidth: 110 }}>
                {label}
              </span>
              <span style={{ textAlign: 'right', overflowWrap: 'anywhere' }}>{value}</span>
            </div>
          ))}
        </div>
      </div>

      <div
        className="fl-security-card"
        style={{ marginTop: 'var(--fl-space-4)', borderColor: 'var(--fl-danger-400)' }}
        aria-label="Account status actions"
      >
        <p className="fl-eyebrow" style={{ margin: '0 0 var(--fl-space-2)', color: 'var(--fl-danger-500)' }}>
          Account status
        </p>
        {data.status === 'banned' || data.status === 'suspended' ? (
          <div className="fl-row" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
            <span className="fl-muted" style={{ fontSize: 'var(--fl-font-sm)' }}>
              This account is currently {data.status}.
            </span>
            <Button onClick={() => setConfirm('active')}>Reinstate account</Button>
          </div>
        ) : (
          <div className="fl-row" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
            <span className="fl-muted" style={{ fontSize: 'var(--fl-font-sm)' }}>
              Restrict this account. Both actions notify the user and are audited.
            </span>
            <div className="fl-row" style={{ gap: 'var(--fl-space-2)' }}>
              <Button variant="secondary" onClick={() => setConfirm('suspended')}>Suspend</Button>
              <Button variant="danger" onClick={() => setConfirm('banned')}>Ban</Button>
            </div>
          </div>
        )}
      </div>

      <ConfirmationDialog
        open={Boolean(confirm)}
        title={`Set account status to "${confirm}"?`}
        price={0}
        balance={0}
        confirmLabel="Confirm"
        loading={busy}
        onConfirm={() => void apply()}
        onCancel={() => setConfirm(null)}
      />
    </div>
  );
}
