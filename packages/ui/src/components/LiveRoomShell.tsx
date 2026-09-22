import type { ReactNode, CSSProperties, SVGProps } from 'react';
import type { ConnectionState } from '@friend-live/contracts';
import { Badge } from './Badge';
import { Spinner } from './Spinner';
import { cn } from '../cn';

function EyeIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <path d="M2.06 12.35a1 1 0 0 1 0-.63 10.19 10.19 0 0 1 19.88 0 1 1 0 0 1 0 .63 10.19 10.19 0 0 1-19.88 0Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function ActivityIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
    </svg>
  );
}

export interface LiveRoomShellProps {
  state: ConnectionState;
  title?: string;
  /** The <video>/<audio> element or other media surface. */
  children?: ReactNode;
  viewerCount?: number;
  /** Elapsed stream time, e.g. "02:10" — shown next to the Live badge. */
  elapsed?: string;
  /** Connection quality, shown as a badge on the video. */
  connectionHealth?: 'good' | 'recovering';
  /** Hide the built-in stream status (rooms that surface their own status overlay). */
  hideState?: boolean;
}

const STATE_LABEL: Record<ConnectionState, string> = {
  connecting: 'Connecting…',
  live: 'Live',
  paused: 'Paused',
  reconnecting: 'Reconnecting…',
  ended: 'Stream ended',
};

const badgeStyle: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 5,
  padding: '3px 9px',
  borderRadius: 999,
  border: '1px solid rgba(255, 255, 255, 0.22)',
  background: 'rgba(0, 0, 0, 0.55)',
  color: '#fff',
  fontSize: 11,
  fontWeight: 700,
  fontFamily: 'var(--fl-font-mono, monospace)',
  letterSpacing: '0.05em',
  whiteSpace: 'nowrap',
};

export function LiveRoomShell({
  state,
  title,
  children,
  viewerCount,
  elapsed,
  connectionHealth,
  hideState,
}: LiveRoomShellProps) {
  const showSpinner = state === 'connecting' || state === 'reconnecting';
  const showLiveBadge = state === 'live' || state === 'paused';
  return (
    <div className="fl-live-shell">
      {children}
      {!hideState && state !== 'live' ? (
        <div className="fl-live-shell__state">
          {showSpinner ? <Spinner /> : null}
          <span>{STATE_LABEL[state]}</span>
        </div>
      ) : null}
      <div className={cn('fl-live-shell__overlay', 'fl-row')}>
        {showLiveBadge ? (
          <Badge variant="live">
            <span
              style={{
                width: 7,
                height: 7,
                borderRadius: '50%',
                background: state === 'live' ? 'var(--fl-danger-500, #ef4444)' : 'var(--studio-amber, #fbbf24)',
                display: 'inline-block',
              }}
            />
            {state === 'paused' ? 'PAUSED' : 'LIVE'}
            {elapsed ? <span style={{ opacity: 0.85 }}>· {elapsed}</span> : null}
          </Badge>
        ) : null}
        {typeof viewerCount === 'number' ? (
          <span style={badgeStyle}>
            <EyeIcon style={{ width: 12, height: 12 }} />
            {viewerCount.toLocaleString()}
          </span>
        ) : null}
        {connectionHealth ? (
          <span style={badgeStyle}>
            <ActivityIcon style={{ width: 12, height: 12 }} />
            {connectionHealth === 'recovering' ? 'Recovering' : 'Good'}
          </span>
        ) : null}
      </div>
      {title ? <div className="fl-live-shell__title">{title}</div> : null}
    </div>
  );
}
