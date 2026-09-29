import { Crown, Lock, Users } from 'lucide-react';

export interface WatchModeTrayProps {
  /** Cheapest live group room's price, or null when none is available. */
  groupPriceTokens: number | null;
  videoRatePerMin: number;
  voiceRatePerMin: number;
  /** Id of the mode whose request is in flight. */
  busy: string | null;
  onGroup: () => void;
  onPrivateVideo: () => void;
  onPrivateVoice: () => void;
}

const MODE_CLASS = {
  group: 'fl-watch__mode--group',
  private: 'fl-watch__mode--private',
  exclusive: 'fl-watch__mode--exclusive',
} as const;

/**
 * The three paid ways into a room, side by side so the per-minute cost is
 * visible before anyone commits. Each card runs a different real request —
 * a paid group join, a private video session, or a private voice session.
 */
export function WatchModeTray({
  groupPriceTokens,
  videoRatePerMin,
  voiceRatePerMin,
  busy,
  onGroup,
  onPrivateVideo,
  onPrivateVoice,
}: WatchModeTrayProps) {
  return (
    <div className="fl-watch__tray">
      <div className="fl-watch__modes" role="group" aria-label="Private engagement modes">
        <button
          type="button"
          className={`fl-watch__mode ${MODE_CLASS.group}`}
          disabled={groupPriceTokens === null || busy !== null}
          onClick={onGroup}
        >
          <Users size={16} strokeWidth={2} className="fl-watch__mode-icon" aria-hidden="true" />
          <p className="fl-watch__mode-title">Group Show</p>
          <p className="fl-watch__mode-rate">
            {groupPriceTokens === null ? 'Not open now' : `${groupPriceTokens.toLocaleString()} tk`}
          </p>
        </button>
        <button
          type="button"
          className={`fl-watch__mode ${MODE_CLASS.private}`}
          disabled={videoRatePerMin <= 0 || busy !== null}
          onClick={onPrivateVideo}
        >
          <Lock size={16} strokeWidth={2} className="fl-watch__mode-icon" aria-hidden="true" />
          <p className="fl-watch__mode-title">Private Show</p>
          <p className="fl-watch__mode-rate">
            {videoRatePerMin <= 0 ? 'Unavailable' : `${videoRatePerMin.toLocaleString()} tk/min`}
          </p>
        </button>
        <button
          type="button"
          className={`fl-watch__mode ${MODE_CLASS.exclusive}`}
          disabled={voiceRatePerMin <= 0 || busy !== null}
          onClick={onPrivateVoice}
        >
          <Crown size={16} strokeWidth={2} className="fl-watch__mode-icon" aria-hidden="true" />
          <p className="fl-watch__mode-title">Private Exclusive</p>
          <p className="fl-watch__mode-rate">
            {voiceRatePerMin <= 0 ? 'Unavailable' : `${voiceRatePerMin.toLocaleString()} tk/min`}
          </p>
        </button>
      </div>
    </div>
  );
}
