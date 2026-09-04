import { useState } from 'react';
import { AuditLogRow, Dropdown, EmptyState, ErrorState, PageHeader, Skeleton } from '@friend-live/ui';
import { adminApi } from '../api/resources';
import { useApi } from '../lib/useApi';

export function AuditPage() {
  const [entityType, setEntityType] = useState('');
  const { data, loading, error, refetch } = useApi(
    () => adminApi.auditLogs({ entityType: entityType || undefined }),
    [entityType],
  );

  return (
    <div className="fl-page fl-page--lg">
      <div className="fl-toolbar">
        <PageHeader title="Audit logs" subtitle="Every staff action, recorded." />
        <Dropdown
          label="Entity type"
          value={entityType}
          placeholder="All"
          options={[
            { value: '', label: 'All' },
            { value: 'user', label: 'User' },
            { value: 'report', label: 'Report' },
            { value: 'room', label: 'Room' },
            { value: 'payout', label: 'Payout' },
            { value: 'token_package', label: 'Package' },
            { value: 'category', label: 'Category' },
            { value: 'feature_flag', label: 'Feature flag' },
            { value: 'support_ticket', label: 'Ticket' },
          ]}
          onChange={setEntityType}
        />
      </div>

      {loading ? (
        <Skeleton height={280} />
      ) : error ? (
        <ErrorState message={error} retryLabel="Retry" onRetry={refetch} />
      ) : !data || data.items.length === 0 ? (
        <EmptyState title="No audit entries" description="Staff actions will appear here." />
      ) : (
        <div className="fl-table-wrap">
          <table className="fl-table">
            <thead>
              <tr>
                <th>When</th>
                <th>Actor</th>
                <th>Action</th>
                <th>Entity</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((log) => (
                <AuditLogRow key={log.id} log={log} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
