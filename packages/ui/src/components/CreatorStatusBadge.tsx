import type { CreatorStatus } from '@friend-live/contracts';

export interface CreatorStatusBadgeProps {
  status?: CreatorStatus;
  compact?: boolean;
}

const STATUS_META: Record<CreatorStatus, { label: string; color: string }> = {
  offline: { label: 'Offline', color: 'var(--fl-neutral-400)' },
  online: { label: 'Online', color: 'var(--fl-success-500, #6cce93)' },
  live: { label: 'Live', color: 'var(--fl-brand-500)' },
  private_group: { label: 'In private group', color: 'var(--fl-accent-500)' },
  one_to_one: { label: 'In 1:1 call', color: 'var(--fl-accent-500)' },
};

export function CreatorStatusBadge({ status = 'offline', compact = false }: CreatorStatusBadgeProps) {
  const meta = STATUS_META[status] ?? STATUS_META.offline;
  return (
    <span
      className="fl-badge fl-badge--neutral"
      style={{ gap: 6, display: 'inline-flex', alignItems: 'center' }}
    >
      <span
        className={status === 'live' ? 'fl-pulse' : undefined}
        style={{
          width: 8,
          height: 8,
          borderRadius: '9999px',
          background: meta.color,
          flexShrink: 0,
        }}
        aria-hidden="true"
      />
      {compact ? meta.label.split(' ')[0] : meta.label}
    </span>
  );
}
