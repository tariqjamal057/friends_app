import { useEffect, useState } from 'react';
import { EmptyState, ErrorState, PageHeader, Skeleton, TagInput, useToast } from '@friend-live/ui';
import { studioApi } from '../api/resources';
import { useApi } from '../lib/useApi';

export function ModerationPage() {
  const { toast } = useToast();
  const { data, loading, error, refetch } = useApi(() => studioApi.moderationFilters());
  const [words, setWords] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (data) setWords(data.wordFilters);
  }, [data]);

  const save = async (next: string[]) => {
    setWords(next);
    setSaving(true);
    try {
      await studioApi.updateModerationFilters(next);
      toast('Word filter updated — applies to new chat messages instantly.', 'success');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not save filters.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fl-page fl-page--md">
      <PageHeader
        title="Moderation & word filters"
        subtitle="Messages containing these words are masked as *** in your rooms."
      />
      {loading ? (
        <Skeleton height={120} />
      ) : error ? (
        <ErrorState message={error} retryLabel="Retry" onRetry={refetch} />
      ) : words.length === 0 ? (
        <EmptyState title="No filtered words yet" description="Add words you never want to see in your chat." />
      ) : null}
      <TagInput
        label="Filtered words"
        values={words}
        onChange={(next) => void save(next)}
        placeholder="Type a word and press Enter"
        hint="Lowercase, up to 100 words. Changes apply immediately."
      />
      <div className="fl-security-card">
        <h3 className="fl-security-card__title">How moderation works</h3>
        <ul className="fl-stack" style={{ fontSize: 'var(--fl-font-sm)', color: 'var(--fl-text-muted)', paddingLeft: 'var(--fl-space-5)' }}>
          <li>Filtered words are masked automatically in every room you host.</li>
          <li>You can mute a viewer for 10 minutes from the broadcaster room.</li>
          <li>Reports from viewers go to the platform moderation queue.</li>
          <li>Platform bans override everything — banned users cannot join.</li>
        </ul>
      </div>
      {saving ? <span className="fl-hint">Saving…</span> : null}
    </div>
  );
}
