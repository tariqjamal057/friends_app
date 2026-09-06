import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, CurrencyInput, Input, Select, useToast } from '@friend-live/ui';
import { ApiClientError } from '@friend-live/contracts/client';
import { studioApi } from '../api/resources';

export function GoLivePage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [language, setLanguage] = useState('');
  const [type, setType] = useState<'public' | 'paid_group'>('public');
  const [priceTokens, setPriceTokens] = useState(100);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const room = await studioApi.createStream({
        title,
        description,
        language,
        type,
        priceTokens: type === 'paid_group' ? priceTokens : undefined,
      });
      toast('You are now live!', 'success');
      navigate(`/live/${room.id}`);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to start stream');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="studio-page studio-launch-page">
      <div className="studio-page-heading">
        <div>
          <p className="studio-kicker">Broadcast desk / preflight</p>
          <h1>Make an entrance.</h1>
          <p className="studio-page-heading__sub">Set the room tone, check your details, then welcome everyone in.</p>
        </div>
        <span className="studio-launch-signal"><i /> System ready</span>
      </div>
      <div className="studio-launch-grid">
        <form onSubmit={onSubmit} className="studio-launch-form">
          {error ? <p className="fl-error" role="alert">{error}</p> : null}
          <section className="studio-form-card">
            <div className="studio-card-heading"><div><p className="studio-kicker">01 / Room identity</p><h2>Give people a reason to join</h2></div><span className="studio-card-heading__icon">↗</span></div>
            <div className="studio-form-card__body studio-launch-form__fields">
              <Input label="Stream title" required maxLength={120} value={title} placeholder="What are we talking about today?" onChange={(e) => setTitle(e.target.value)} />
              <Input label="Description" value={description} placeholder="A short note for the room preview" onChange={(e) => setDescription(e.target.value)} />
              <Input label="Language" placeholder="e.g. English" value={language} onChange={(e) => setLanguage(e.target.value)} />
            </div>
          </section>
          <section className="studio-form-card">
            <div className="studio-card-heading"><div><p className="studio-kicker">02 / Access</p><h2>Choose who gets in</h2></div><span className="studio-card-heading__icon">◎</span></div>
            <div className="studio-form-card__body studio-launch-form__fields">
              <Select label="Room type" options={[{ value: 'public', label: 'Public (free)' }, { value: 'paid_group', label: 'Paid group' }]} value={type} onChange={(e) => setType(e.target.value as 'public' | 'paid_group')} />
              {type === 'paid_group' ? <CurrencyInput label="Entry price (tokens, one-time)" currency="tokens" value={priceTokens} min={0} onChange={setPriceTokens} /> : <div className="studio-access-note"><span className="studio-access-note__icon">◉</span><div><strong>Open room</strong><span>Anyone can discover and join your broadcast.</span></div></div>}
            </div>
          </section>
          <div className="studio-form-actions studio-launch-actions">
            <Button type="submit" loading={loading} size="lg">Start streaming <span aria-hidden="true">↗</span></Button>
            <span>Camera and microphone permissions are requested next.</span>
          </div>
        </form>
        <aside className="studio-launch-aside">
          <section className="studio-launch-preview">
            <div className="studio-panel-heading"><div><span className="studio-live-dot" /> Room preview</div><span className="studio-panel-heading__meta">NOT LIVE</span></div>
            <div className="studio-launch-preview__stage"><span className="studio-preview-placeholder__orb">f</span><strong>{title || 'Your room title'}</strong><span>{description || 'Your broadcast preview will appear here.'}</span><small>16:9 / creator preview</small></div>
            <div className="studio-launch-preview__footer"><span><i className="studio-stat-dot studio-stat-dot--green" /> Public discovery</span><span>{type === 'paid_group' ? `${priceTokens} tokens` : 'Free to join'}</span></div>
          </section>
          <section className="studio-side-card studio-preflight-card">
            <div className="studio-card-heading"><div><p className="studio-kicker">Before you go</p><h2>Quick preflight</h2></div></div>
            <div className="studio-check-list"><div><span className="studio-check-list__done">✓</span><span>Studio connection</span><small>Online</small></div><div><span className="studio-check-list__done">✓</span><span>Broadcast controls</span><small>Ready</small></div><div><span className={title ? 'studio-check-list__done' : 'studio-check-list__pending'}>{title ? '✓' : '!'}</span><span>Add a room title</span><small>{title ? 'Ready' : 'Required'}</small></div></div>
          </section>
        </aside>
      </div>
    </div>
  );
}
