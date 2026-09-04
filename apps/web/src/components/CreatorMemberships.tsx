import { useState } from 'react';
import { ConfirmationDialog, MembershipCard } from '@friend-live/ui';
import type { MembershipPlan } from '@friend-live/contracts';
import { membershipsApi } from '../api/resources';
import { useApi } from '../lib/useApi';
import { useWallet } from '../lib/useWallet';

export function CreatorMemberships({ creatorId }: { creatorId: string }) {
  const { data: plans, loading, error } = useApi(() => membershipsApi.creatorPlans(creatorId), [creatorId]);
  const { balance, refresh } = useWallet();
  const [pending, setPending] = useState<MembershipPlan | null>(null);
  const [joining, setJoining] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  if (loading || error || !plans || plans.length === 0) return null;

  async function join() {
    if (!pending) return;
    setJoining(true);
    setMessage(null);
    try {
      await membershipsApi.join(pending.id);
      setPending(null);
      refresh();
      setMessage('Membership activated.');
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Could not join.');
    } finally {
      setJoining(false);
    }
  }

  return (
    <div>
      <h2 style={{ fontSize: 'var(--fl-font-lg)' }}>Memberships</h2>
      <div className="fl-grid">
        {plans.map((plan) => (
          <MembershipCard key={plan.id} plan={plan} onJoin={setPending} />
        ))}
      </div>
      {message ? <p className="fl-hint">{message}</p> : null}
      <ConfirmationDialog
        open={pending !== null}
        title={`Join ${pending?.name ?? ''}`}
        price={pending?.priceTokens ?? 0}
        balance={balance}
        loading={joining}
        confirmLabel="Join"
        onConfirm={join}
        onCancel={() => setPending(null)}
      />
    </div>
  );
}
