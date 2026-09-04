import { cn } from '../cn';
import { Button } from './Button';
import { BenefitList } from './BenefitList';
import type { MembershipPlan, MembershipStatus } from '@friend-live/contracts';

export interface MembershipCardProps {
  plan: MembershipPlan;
  status?: MembershipStatus;
  onJoin?: (plan: MembershipPlan) => void;
  onCancel?: () => void;
  joining?: boolean;
}

const STATUS_LABELS: Record<MembershipStatus, string> = {
  active: 'Active',
  expired: 'Expired',
  cancelled: 'Cancelled',
};

export function MembershipCard({ plan, status, onJoin, onCancel, joining }: MembershipCardProps) {
  return (
    <div className={cn('fl-card')} style={{ padding: 'var(--fl-space-4)' }}>
      <div className="fl-row" style={{ justifyContent: 'space-between' }}>
        <strong style={{ fontSize: 'var(--fl-font-lg)' }}>{plan.name}</strong>
        {status ? (
          <span
            className="fl-badge"
            style={{
              background: status === 'active' ? 'var(--fl-token-bg)' : 'var(--fl-neutral-200)',
              color: status === 'active' ? 'var(--fl-token-ink)' : 'var(--fl-neutral-700)',
            }}
          >
            {STATUS_LABELS[status]}
          </span>
        ) : null}
      </div>
      <div className="fl-num" style={{ fontSize: 'var(--fl-font-xl)', fontWeight: 700, margin: 'var(--fl-space-2) 0', color: 'var(--fl-accent-text)' }}>
        {plan.priceTokens.toLocaleString()}{' '}
        <span style={{ fontSize: 'var(--fl-font-sm)', color: 'var(--fl-neutral-500)', fontFamily: 'var(--fl-font-family)' }}>
          tokens{plan.period === 'monthly' ? '/mo' : ''}
        </span>
      </div>
      <BenefitList benefits={plan.benefits} />
      {onJoin ? (
        <Button block onClick={() => onJoin(plan)} loading={joining} style={{ marginTop: 'var(--fl-space-3)' }}>
          Join
        </Button>
      ) : onCancel ? (
        <Button block variant="danger" onClick={onCancel} style={{ marginTop: 'var(--fl-space-3)' }}>
          Cancel membership
        </Button>
      ) : null}
    </div>
  );
}
