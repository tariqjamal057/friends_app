import type { ReactNode } from 'react';
import type { ConnectionState } from '@friend-live/contracts';
import { Badge } from './Badge';
import { Spinner } from './Spinner';
import { cn } from '../cn';

export interface LiveRoomShellProps {
  state: ConnectionState;
  title?: string;
  /** The <video>/<audio> element or other media surface. */
  children?: ReactNode;
  viewerCount?: number;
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

export function LiveRoomShell({ state, title, children, viewerCount, hideState }: LiveRoomShellProps) {
  const showSpinner = state === 'connecting' || state === 'reconnecting';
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
        {state === 'live' ? <Badge variant="live">Live</Badge> : null}
        {/* {typeof viewerCount === 'number' ? (
          <Badge variant="neutral">{viewerCount} watching</Badge>
        ) : null} */}
      </div>
      {title ? <div className="fl-live-shell__title">{title}</div> : null}
    </div>
  );
}
