import type { Tipper } from '../../lib/liveSession';

const RANK_MARK = ['👑', '💎', '🌹'] as const;

export interface WatchTopTippersProps {
  tippers: Tipper[];
}

/**
 * Horizontal leaderboard strip above the message list. The server keeps the
 * session total per sender, so a single donation lifts a viewer the whole way
 * up the strip — which is the point of showing it.
 */
export function WatchTopTippers({ tippers }: WatchTopTippersProps) {
  if (tippers.length === 0) return null;
  return (
    <div className="fl-watch__tippers" aria-label="Top tippers this session">
      <span className="fl-watch__tippers-label">Top tips</span>
      {tippers.map((tipper, index) => {
        const rank = index < RANK_MARK.length ? index + 1 : 0;
        return (
          <span key={tipper.senderId} className={`fl-watch__tipper${rank ? ` fl-watch__tipper--${rank}` : ''}`}>
            <span className="fl-watch__tipper-avatar" aria-hidden="true">
              {tipper.senderName.charAt(0).toUpperCase() || '?'}
            </span>
            {rank ? <span aria-hidden="true">{RANK_MARK[index]}</span> : null}
            {tipper.senderName} · <span className="fl-watch__num">{tipper.totalTokens.toLocaleString()}</span>
          </span>
        );
      })}
    </div>
  );
}
