import { useState } from 'react';
import {
  Button,
  CurrencyInput,
  ErrorState,
  PageHeader,
  Skeleton,
  Stepper,
  Toggle,
} from '@friend-live/ui';
import { studioApi, type CreatorRates } from '../api/resources';
import { useApi } from '../lib/useApi';

export function RatesPage() {
  const { data, loading, error, refetch } = useApi(() => studioApi.rates());
  const [form, setForm] = useState<Partial<CreatorRates>>({});
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  function set(field: keyof CreatorRates, value: number | boolean) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  async function save() {
    setSaving(true);
    setMessage(null);
    try {
      await studioApi.updateRates(form);
      setMessage('Rates saved.');
      refetch();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Could not save rates.');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <Skeleton height={240} />;
  if (error) return <ErrorState message={error} retryLabel="Retry" onRetry={refetch} />;
  if (!data) return <ErrorState message="No rates found." />;

  const voice = form.voiceRatePerMinTokens ?? data.voiceRatePerMinTokens;
  const video = form.videoRatePerMinTokens ?? data.videoRatePerMinTokens;
  const group = form.groupRoomPriceTokens ?? data.groupRoomPriceTokens;
  const tipsEnabled = form.giftsEnabled ?? data.giftsEnabled;
  const leadMinutes = form.scheduleLeadMinutes ?? data.scheduleLeadMinutes;

  return (
    <div className="fl-page fl-page--sm">
      <PageHeader title="Rates & monetization" />
      <div className="fl-card fl-stack" style={{ padding: 'var(--fl-space-4)' }}>
        <CurrencyInput label="Private voice (tokens / minute)" currency="tokens" value={voice} min={0} onChange={(v) => set('voiceRatePerMinTokens', v)} />
        <CurrencyInput label="Private video (tokens / minute)" currency="tokens" value={video} min={0} onChange={(v) => set('videoRatePerMinTokens', v)} />
        <CurrencyInput label="Group room price (tokens, one-time)" currency="tokens" value={group} min={0} onChange={(v) => set('groupRoomPriceTokens', v)} />
        <Stepper label="Group schedule lead (minutes)" value={leadMinutes} min={1} max={15} onChange={(v) => set('scheduleLeadMinutes', v)} />
        <div className="fl-stack" style={{ gap: 'var(--fl-space-2)' }}>
          <strong>Tips</strong>
          <p style={{ margin: 0, color: 'var(--fl-neutral-600)', fontSize: 'var(--fl-font-sm)' }}>
            Let viewers tip you in live rooms. Tips appear in chat and celebrate on the stream; turning this
            off blocks new tips immediately, even mid-session.
          </p>
          <div className="fl-toolbar">
            <span className="fl-label">Enable tips from viewers</span>
            <Toggle checked={tipsEnabled} onChange={(v) => set('giftsEnabled', v)} label="Enable tips from viewers" />
          </div>
        </div>
        {message ? <p className="fl-hint">{message}</p> : null}
        <Button onClick={save} loading={saving}>
          Save rates
        </Button>
      </div>
    </div>
  );
}
