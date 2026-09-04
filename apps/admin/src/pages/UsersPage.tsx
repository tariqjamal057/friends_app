import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Badge,
  Button,
  ConfirmationDialog,
  DataTable,
  Dropdown,
  ErrorState,
  Input,
  PageHeader,
  Skeleton,
  useToast,
} from '@friend-live/ui';
import type { AdminUserRow } from '@friend-live/contracts';
import { adminApi } from '../api/resources';
import { useApi } from '../lib/useApi';

const STATUS_VARIANT: Record<string, 'live' | 'neutral' | 'verified'> = {
  active: 'verified',
  restricted: 'neutral',
  suspended: 'neutral',
  banned: 'live',
};

export function UsersPage() {
  const { toast } = useToast();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [role, setRole] = useState('');
  const [status, setStatus] = useState('');
  const [confirmTarget, setConfirmTarget] = useState<{ user: AdminUserRow; next: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const { data, loading, error, refetch } = useApi(
    () => adminApi.users({ query: query || undefined, role: role || undefined, status: status || undefined }),
    [query, role, status],
  );

  const applyStatus = async () => {
    if (!confirmTarget) return;
    setBusy(true);
    try {
      await adminApi.updateUser(confirmTarget.user.id, { status: confirmTarget.next as AdminUserRow['status'] });
      toast(`User marked ${confirmTarget.next}.`, 'success');
      refetch();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Update failed.', 'error');
    } finally {
      setBusy(false);
      setConfirmTarget(null);
    }
  };

  return (
    <div className="fl-page fl-page--lg">
      <PageHeader title="User management" subtitle="Search, review and moderate accounts." />
      <div className="fl-toolbar">
        <Input
          label="Search"
          placeholder="Email or display name…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <Dropdown
          label="Role"
          value={role}
          placeholder="All roles"
          options={[
            { value: '', label: 'All roles' },
            { value: 'viewer', label: 'Viewer' },
            { value: 'creator', label: 'Creator' },
            { value: 'moderator', label: 'Moderator' },
            { value: 'support', label: 'Support' },
            { value: 'admin', label: 'Admin' },
          ]}
          onChange={setRole}
        />
        <Dropdown
          label="Status"
          value={status}
          placeholder="Any status"
          options={[
            { value: '', label: 'Any status' },
            { value: 'active', label: 'Active' },
            { value: 'restricted', label: 'Restricted' },
            { value: 'suspended', label: 'Suspended' },
            { value: 'banned', label: 'Banned' },
          ]}
          onChange={setStatus}
        />
      </div>

      {loading ? (
        <Skeleton height={280} />
      ) : error ? (
        <ErrorState message={error} retryLabel="Retry" onRetry={refetch} />
      ) : !data || data.items.length === 0 ? (
        <p className="fl-muted">No users match.</p>
      ) : (
        <DataTable<AdminUserRow>
          columns={[
            {
              key: 'user',
              header: 'User',
              render: (u) => (
                <button
                  type="button"
                  onClick={() => navigate(`/users/${u.id}`)}
                  style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: 'var(--fl-brand-600)', fontWeight: 600 }}
                >
                  {u.displayName ?? u.email ?? u.id.slice(0, 8)}
                </button>
              ),
            },
            { key: 'email', header: 'Email', render: (u) => u.email ?? u.phone ?? '—' },
            { key: 'role', header: 'Role', render: (u) => <Badge variant="neutral">{u.role}</Badge> },
            { key: 'status', header: 'Status', render: (u) => <Badge variant={STATUS_VARIANT[u.status]}>{u.status}</Badge> },
            { key: 'twoFa', header: '2FA', render: (u) => (u.twoFactorEnabled ? '✓' : '—') },
            { key: 'created', header: 'Joined', render: (u) => new Date(u.createdAt).toLocaleDateString() },
            {
              key: 'actions',
              header: 'Actions',
              render: (u) =>
                u.status === 'banned' || u.status === 'suspended' ? (
                  <Button size="sm" variant="ghost" onClick={() => setConfirmTarget({ user: u, next: 'active' })}>
                    Reinstate
                  </Button>
                ) : (
                  <span className="fl-row" style={{ gap: 8 }}>
                    <Button size="sm" variant="ghost" onClick={() => setConfirmTarget({ user: u, next: 'suspended' })}>
                      Suspend
                    </Button>
                    <Button size="sm" variant="danger" onClick={() => setConfirmTarget({ user: u, next: 'banned' })}>
                      Ban
                    </Button>
                  </span>
                ),
            },
          ]}
          rows={data.items}
          rowKey={(u) => u.id}
        />
      )}

      <ConfirmationDialog
        open={Boolean(confirmTarget)}
        title={`${confirmTarget?.next === 'banned' ? 'Ban' : confirmTarget?.next === 'suspended' ? 'Suspend' : 'Reinstate'} ${confirmTarget?.user.displayName ?? confirmTarget?.user.email ?? 'user'}?`}
        price={0}
        balance={0}
        confirmLabel={`Yes, ${confirmTarget?.next}`}
        loading={busy}
        onConfirm={() => void applyStatus()}
        onCancel={() => setConfirmTarget(null)}
      />
    </div>
  );
}
