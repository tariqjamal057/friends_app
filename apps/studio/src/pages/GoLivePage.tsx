import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, CurrencyInput, Input, PageHeader, Select, useToast } from '@friend-live/ui';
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
    <div className="fl-page fl-page--md">
      <PageHeader title="Go live" />
      <form onSubmit={onSubmit} className="fl-stack">
        {error ? <p className="fl-error" role="alert">{error}</p> : null}
        <Input
          label="Stream title"
          required
          maxLength={120}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <Input
          label="Description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
        <Input
          label="Language"
          placeholder="e.g. English"
          value={language}
          onChange={(e) => setLanguage(e.target.value)}
        />
        <Select
          label="Room type"
          options={[
            { value: 'public', label: 'Public (free)' },
            { value: 'paid_group', label: 'Paid group' },
          ]}
          value={type}
          onChange={(e) => setType(e.target.value as 'public' | 'paid_group')}
        />
        {type === 'paid_group' ? (
          <CurrencyInput label="Entry price (tokens, one-time)" currency="tokens" value={priceTokens} min={0} onChange={setPriceTokens} />
        ) : null}
        <Button type="submit" block loading={loading} size="lg">
          Start streaming
        </Button>
      </form>
    </div>
  );
}
