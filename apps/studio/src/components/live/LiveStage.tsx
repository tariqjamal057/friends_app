import type { ReactNode, RefObject } from 'react';
import { Eye, Gem, Maximize, Mic, MicOff, Minimize, MonitorCog, Pause, Play, Video, VideoOff } from 'lucide-react';
import type { ConnectionState } from '@friend-live/contracts';
import { Avatar, VideoSurface } from '@friend-live/ui';
import { StreamConsole } from './StreamConsole';

export interface LiveStageProps {
  state: ConnectionState;
  switching: boolean;
  isPaused: boolean;
  isFullscreen: boolean;
  micEnabled: boolean;
  cameraEnabled: boolean;
  viewerCount: number;
  tokensToday: number;
  stream: MediaStream | null;
  stageRef: RefObject<HTMLDivElement>;
  consoleOpen: boolean;
  onToggleConsole: () => void;
  onToggleMic: () => void;
  onToggleCamera: () => void;
  onTogglePause: () => void;
  onToggleFullscreen: () => void;
  onSimulateReconnect: () => void;
  /** Creator avatar URL shown when the camera is off. */
  avatarUrl?: string | null;
  /** Creator display name used for initials fallback. */
  creatorName?: string;
  /** Teleported overlays the page owns (error banner, session notice). */
  children?: ReactNode;
}

/** How the connection reads on the health chip. */
function healthLabel(state: ConnectionState, switching: boolean) {
  if (switching) return 'Switching…';
  if (state === 'reconnecting' || state === 'connecting') return 'Recovering';
  if (state === 'ended') return 'Offline';
  if (state === 'paused') return 'Paused';
  return 'Live · Excellent';
}

/**
 * The creator's own view of the room. Deliberately dark in both themes:
 * video is judged against the surface around it, and a creator mid-show
 * should never watch the studio flip colors under them.
 */
export function LiveStage({
  state,
  switching,
  isPaused,
  isFullscreen,
  micEnabled,
  cameraEnabled,
  viewerCount,
  tokensToday,
  stream,
  stageRef,
  consoleOpen,
  onToggleConsole,
  onToggleMic,
  onToggleCamera,
  onTogglePause,
  onToggleFullscreen,
  onSimulateReconnect,
  avatarUrl,
  creatorName,
  children,
}: LiveStageProps) {
  const recovering = state === 'reconnecting' || state === 'connecting';
  const health = healthLabel(state, switching);

  return (
    <div className="studio-deck__stage" ref={stageRef}>
      {cameraEnabled && stream ? (
        <VideoSurface stream={stream} muted />
      ) : (
        <div
          className="studio-deck__camera-off"
          style={{
            width: '100%',
            height: '100%',
            display: 'grid',
            placeItems: 'center',
            background: 'var(--fl-surface, #0b0b0c)',
          }}
        >
          <Avatar src={avatarUrl ?? undefined} alt={creatorName ?? 'Creator'} size={140} />
        </div>
      )}

      {/* Status chips — the only motion on the page, so the pulse means
          something: green while the stream is healthy, amber while it is
          not. */}
      <div className="studio-deck__chips">
        <span className="studio-deck__chip">
          <Eye aria-hidden="true" />
          {viewerCount.toLocaleString()}
        </span>
        <span
          className={`studio-deck__chip studio-deck__chip--health${recovering || switching ? ' is-recovering' : ''}`}
        >
          <span className="studio-deck__pulse" aria-hidden="true" />
          {health}
        </span>
        <span className="studio-deck__chip studio-deck__chip--tokens">
          <Gem aria-hidden="true" />
          Tokens today: <b>{tokensToday.toLocaleString()}</b>
        </span>
      </div>

      {recovering ? (
        <div className="studio-deck__reconnect" role="status">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} aria-hidden="true">
            <circle cx="12" cy="12" r="9" opacity=".25" />
            <path d="M21 12a9 9 0 0 0-9-9" />
          </svg>
          <p>Reconnecting…</p>
        </div>
      ) : null}

      {consoleOpen ? <StreamConsole onSimulateReconnect={onSimulateReconnect} /> : null}

      <div className="studio-deck__bar">
        <div className="studio-deck__bar-group">
          <button
            type="button"
            className={`studio-deck__control${micEnabled ? '' : ' is-off'}`}
            onClick={onToggleMic}
            aria-pressed={micEnabled}
            aria-label={micEnabled ? 'Mute microphone' : 'Unmute microphone'}
            title={micEnabled ? 'Mute microphone' : 'Unmute microphone'}
          >
            {micEnabled ? <Mic aria-hidden="true" /> : <MicOff aria-hidden="true" />}
          </button>
          <button
            type="button"
            className={`studio-deck__control${cameraEnabled ? '' : ' is-off'}`}
            onClick={onToggleCamera}
            aria-pressed={cameraEnabled}
            aria-label={cameraEnabled ? 'Turn camera off' : 'Turn camera on'}
            title={cameraEnabled ? 'Turn camera off' : 'Turn camera on'}
          >
            {cameraEnabled ? <Video aria-hidden="true" /> : <VideoOff aria-hidden="true" />}
          </button>
          <button
            type="button"
            className="studio-deck__control"
            onClick={onTogglePause}
            aria-label={isPaused ? 'Resume broadcast' : 'Pause broadcast'}
            title={isPaused ? 'Resume broadcast' : 'Pause broadcast'}
          >
            {isPaused ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
          </button>
          <button
            type="button"
            className="studio-deck__control"
            onClick={onToggleFullscreen}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            title={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
          >
            {isFullscreen ? <Minimize aria-hidden="true" /> : <Maximize aria-hidden="true" />}
          </button>
        </div>
        <button
          type="button"
          className="studio-deck__console-toggle"
          onClick={onToggleConsole}
          aria-expanded={consoleOpen}
        >
          <MonitorCog aria-hidden="true" />
          Console
        </button>
      </div>

      {children}
    </div>
  );
}
