import { FlagToggle, ErrorState, PageHeader, Skeleton, useToast } from '@friend-live/ui';
import { adminApi } from '../api/resources';
import { useApi } from '../lib/useApi';

export function SettingsPage() {
  const { toast } = useToast();
  const { data, loading, error, refetch } = useApi(() => adminApi.flags());

  const toggle = async (key: string, enabled: boolean) => {
    try {
      await adminApi.updateFlag(key, { enabled });
      toast(`${key} ${enabled ? 'enabled' : 'disabled'}.`, 'success');
      refetch();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not update flag.', 'error');
    }
  };

  return (
    <div className="fl-page fl-page--md">
      <PageHeader title="System settings" subtitle="Feature flags — changes take effect within seconds." />
      {loading ? (
        <Skeleton height={240} />
      ) : error ? (
        <ErrorState message={error} retryLabel="Retry" onRetry={refetch} />
      ) : !data || data.length === 0 ? (
        <p className="fl-muted">No feature flags defined.</p>
      ) : (
        <div className="fl-card">
          <div className="fl-card__body">
            {data.map((flag) => (
              <FlagToggle key={flag.id} flag={flag} onToggle={(f, next) => void toggle(f.key, next)} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
