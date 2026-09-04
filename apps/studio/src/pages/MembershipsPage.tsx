import { useState } from 'react';
import {
  BenefitList,
  Button,
  CurrencyInput,
  EmptyState,
  ErrorState,
  Input,
  PageHeader,
  Select,
  Skeleton,
  Toggle,
} from '@friend-live/ui';
import type { MembershipPlan } from '@friend-live/contracts';
import { studioApi } from '../api/resources';
import { useApi } from '../lib/useApi';

export function MembershipsPage() {
  const { data, loading, error, refetch } = useApi(() => studioApi.plans());
  const [name, setName] = useState('');
  const [priceTokens, setPriceTokens] = useState(100);
  const [period, setPeriod] = useState<'monthly' | 'one_time'>('monthly');
  const [benefits, setBenefits] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function create() {
    setSaving(true);
    setMessage(null);
    try {
      await studioApi.createPlan({
        name,
        priceTokens,
        period,
        benefits: benefits.split(',').map((b) => b.trim()).filter(Boolean),
      });
      setName('');
      setBenefits('');
      setMessage('Plan created.');
      refetch();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Could not create plan.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fl-page fl-page--lg">
      <PageHeader title="Membership plans" />

      <div className="fl-card fl-stack" style={{ padding: 'var(--fl-space-4)', marginBottom: 'var(--fl-space-4)' }}>
        <h2 style={{ fontSize: 'var(--fl-font-lg)', margin: 0 }}>New plan</h2>
        <Input label="Plan name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Super Fan" />
        <CurrencyInput label="Price (tokens)" currency="tokens" value={priceTokens} min={1} onChange={setPriceTokens} />
        <Select
          label="Period"
          options={[
            { value: 'monthly', label: 'Monthly' },
            { value: 'one_time', label: 'One-time' },
          ]}
          value={period}
          onChange={(e) => setPeriod(e.target.value as 'monthly' | 'one_time')}
        />
        <Input label="Benefits (comma-separated)" value={benefits} onChange={(e) => setBenefits(e.target.value)} placeholder="Exclusive chat, Badge" />
        {message ? <p className="fl-hint">{message}</p> : null}
        <Button onClick={create} loading={saving} disabled={!name.trim()}>
          Create plan
        </Button>
      </div>

      {loading ? (
        <Skeleton height={160} />
      ) : error ? (
        <ErrorState message={error} retryLabel="Retry" onRetry={refetch} />
      ) : !data || data.length === 0 ? (
        <EmptyState title="No plans yet" description="Create a membership plan above." />
      ) : (
        <div className="fl-grid">
          {data.map((plan) => (
            <PlanCard key={plan.id} plan={plan} onToggle={async (active) => {
              await studioApi.updatePlan(plan.id, { active });
              refetch();
            }} />
          ))}
        </div>
      )}
    </div>
  );
}

function PlanCard({ plan, onToggle }: { plan: MembershipPlan; onToggle: (active: boolean) => void }) {
  return (
    <div className="fl-card fl-stack" style={{ padding: 'var(--fl-space-4)' }}>
      <div className="fl-toolbar">
        <strong style={{ fontSize: 'var(--fl-font-lg)' }}>{plan.name}</strong>
        <Toggle checked={plan.active} onChange={(v) => onToggle(v)} label="Active" />
      </div>
      <div>
        {plan.priceTokens.toLocaleString()} tokens{plan.period === 'monthly' ? '/mo' : ''}
      </div>
      <BenefitList benefits={plan.benefits} />
    </div>
  );
}
