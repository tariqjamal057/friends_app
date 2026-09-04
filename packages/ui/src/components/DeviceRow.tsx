import type { SessionInfo } from '@friend-live/contracts';
import { Button } from './Button';

export interface DeviceRowProps {
  session: SessionInfo;
  onRevoke?: (session: SessionInfo) => void;
  revoking?: boolean;
}

function deviceIcon(session: SessionInfo): string {
  const t = (session.deviceType ?? '').toLowerCase();
  if (t.includes('mobile') || t.includes('phone')) return '📱';
  if (t.includes('tablet')) return '📟';
  return '💻';
}

export function DeviceRow({ session, onRevoke, revoking }: DeviceRowProps) {
  const label = [session.os, session.browser].filter(Boolean).join(' · ') || 'Unknown device';
  return (
    <div className="fl-device-row">
      <span className="fl-device-row__icon" aria-hidden="true">
        {deviceIcon(session)}
      </span>
      <div className="fl-device-row__meta">
        <span className="fl-device-row__name">{label}</span>
        <span className="fl-device-row__sub">
          Last active {new Date(session.lastActiveAt).toLocaleString()}
        </span>
      </div>
      {session.isCurrent ? (
        <span className="fl-badge fl-badge--verified">This device</span>
      ) : onRevoke ? (
        <Button variant="ghost" size="sm" loading={revoking} onClick={() => onRevoke(session)}>
          Log out
        </Button>
      ) : null}
    </div>
  );
}
