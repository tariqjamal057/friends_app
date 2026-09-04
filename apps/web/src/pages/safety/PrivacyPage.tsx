import { useEffect, useState } from 'react';
import { Button, ErrorState, PageHeader, Skeleton, Toggle, useToast } from '@friend-live/ui';
import type { UserPrivacy } from '@friend-live/contracts';
import { preferencesApi } from '../../api/resources';
import { useApi } from '../../lib/useApi';

const DM_OPTIONS: Array<{ value: UserPrivacy['dmPolicy']; label: string; hint: string }> = [
  { value: 'everyone', label: 'Everyone', hint: 'Any signed-in user can start a chat.' },
  { value: 'followers', label: 'People I follow', hint: 'Only creators and people you follow.' },
  { value: 'none', label: 'Nobody', hint: 'Direct messages are off.' },
];

export function PrivacyPage() {
  const { toast } = useToast();
  const { data, loading, error, refetch } = useApi(() => preferencesApi.privacy());
  const [privacy, setPrivacy] = useState<UserPrivacy | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (data) setPrivacy(data);
  }, [data]);

  const save = async (next: UserPrivacy) => {
    setPrivacy(next);
    setSaving(true);
    try {
      await preferencesApi.updatePrivacy(next);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not save privacy settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <Skeleton height={240} />;
  if (error) return <ErrorState message={error} retryLabel="Retry" onRetry={refetch} />;
  if (!privacy) return null;

  return (
    <div className="fl-page fl-page--md">
      <PageHeader title="Privacy & safety" subtitle="Control who can reach you and what others see." />
      <div className="fl-stack">
        <section className="fl-security-card">
          <h3 className="fl-security-card__title">Direct messages</h3>
          <p className="fl-security-card__desc">Who can start a conversation with you.</p>
          <div className="fl-stack" style={{ marginTop: 'var(--fl-space-3)' }}>
            {DM_OPTIONS.map((opt) => (
              <label key={opt.value} className="fl-report-dialog__reason">
                <input
                  type="radio"
                  name="dm-policy"
                  checked={privacy.dmPolicy === opt.value}
                  onChange={() => void save({ ...privacy, dmPolicy: opt.value })}
                />
                <span>
                  <strong>{opt.label}</strong>
                  <br />
                  <span style={{ color: 'var(--fl-text-muted)', fontSize: 'var(--fl-font-xs)' }}>{opt.hint}</span>
                </span>
              </label>
            ))}
          </div>
        </section>

        <section className="fl-security-card">
          <h3 className="fl-security-card__title">Visibility</h3>
          <div className="fl-stack" style={{ marginTop: 'var(--fl-space-3)' }}>
            <div className="fl-flag-toggle">
              <div className="fl-flag-toggle__meta">
                <code className="fl-flag-toggle__key">Show activity status</code>
                <p className="fl-flag-toggle__desc">Let others see when you are online.</p>
              </div>
              <Toggle
                checked={privacy.showActivityStatus}
                label="Show activity status"
                onChange={(v) => void save({ ...privacy, showActivityStatus: v })}
              />
            </div>
            <div className="fl-flag-toggle">
              <div className="fl-flag-toggle__meta">
                <code className="fl-flag-toggle__key">Appear on live directory</code>
                <p className="fl-flag-toggle__desc">Show in viewer lists in live rooms.</p>
              </div>
              <Toggle
                checked={privacy.showOnLiveDirectory}
                label="Appear on live directory"
                onChange={(v) => void save({ ...privacy, showOnLiveDirectory: v })}
              />
            </div>
          </div>
        </section>

        <Button variant="ghost" onClick={() => refetch()} loading={saving}>
          Reset unsaved indicator
        </Button>
      </div>
    </div>
  );
}
