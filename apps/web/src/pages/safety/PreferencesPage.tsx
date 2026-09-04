import { useEffect, useState } from 'react';
import { Button, ErrorState, PageHeader, Skeleton, Toggle, useToast } from '@friend-live/ui';
import type { UserPreferences } from '@friend-live/contracts';
import { preferencesApi } from '../../api/resources';
import { useApi } from '../../lib/useApi';

const QUALITY_OPTIONS: Array<{ value: UserPreferences['defaultQuality']; label: string }> = [
  { value: 'auto', label: 'Auto (recommended)' },
  { value: '720p', label: '720p' },
  { value: '480p', label: '480p (data saver)' },
];

export function PreferencesPage() {
  const { toast } = useToast();
  const { data, loading, error, refetch } = useApi(() => preferencesApi.get());
  const [prefs, setPrefs] = useState<UserPreferences | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (data) setPrefs(data);
  }, [data]);

  const save = async (next: UserPreferences) => {
    setPrefs(next);
    setSaving(true);
    try {
      await preferencesApi.update(next);
      toast('Preferences saved.', 'success');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not save preferences.', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <Skeleton height={240} />;
  if (error) return <ErrorState message={error} retryLabel="Retry" onRetry={refetch} />;
  if (!prefs) return null;

  return (
    <div className="fl-page fl-page--md">
      <PageHeader title="Preferences" subtitle="Playback and notification defaults." />
      <div className="fl-stack">
        <section className="fl-security-card">
          <h3 className="fl-security-card__title">Playback</h3>
          <div className="fl-stack" style={{ marginTop: 'var(--fl-space-3)' }}>
            <div className="fl-flag-toggle">
              <div className="fl-flag-toggle__meta">
                <code className="fl-flag-toggle__key">Autoplay previews</code>
                <p className="fl-flag-toggle__desc">Preview live rooms as you scroll.</p>
              </div>
              <Toggle
                checked={prefs.autoplay}
                label="Autoplay previews"
                onChange={(v) => void save({ ...prefs, autoplay: v })}
              />
            </div>
            <div className="fl-field">
              <span className="fl-label">Default quality</span>
              <div className="fl-row fl-row--wrap">
                {QUALITY_OPTIONS.map((q) => (
                  <label key={q.value} className="fl-report-dialog__reason" style={{ marginRight: 'var(--fl-space-4)' }}>
                    <input
                      type="radio"
                      name="quality"
                      checked={prefs.defaultQuality === q.value}
                      onChange={() => void save({ ...prefs, defaultQuality: q.value })}
                    />
                    <span>{q.label}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="fl-security-card">
          <h3 className="fl-security-card__title">Notifications</h3>
          <div className="fl-stack" style={{ marginTop: 'var(--fl-space-3)' }}>
            {(
              [
                ['live', 'Live alerts', 'When creators you follow go live.'],
                ['gifts', 'Gifts', 'When someone sends you a gift.'],
                ['messages', 'Messages', 'New direct messages.'],
                ['memberships', 'Memberships', 'Membership renewals and updates.'],
              ] as Array<[keyof UserPreferences['notifications'], string, string]>
            ).map(([key, label, desc]) => (
              <div key={key} className="fl-flag-toggle">
                <div className="fl-flag-toggle__meta">
                  <code className="fl-flag-toggle__key">{label}</code>
                  <p className="fl-flag-toggle__desc">{desc}</p>
                </div>
                <Toggle
                  checked={prefs.notifications[key]}
                  label={label}
                  onChange={(v) =>
                    void save({ ...prefs, notifications: { ...prefs.notifications, [key]: v } })
                  }
                />
              </div>
            ))}
          </div>
        </section>

        <Button variant="ghost" onClick={() => refetch()} loading={saving}>
          Reload saved values
        </Button>
      </div>
    </div>
  );
}
