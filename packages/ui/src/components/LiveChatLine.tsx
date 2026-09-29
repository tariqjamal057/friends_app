import type { Message } from '@friend-live/contracts';
import { cn } from '../cn';

/**
 * Who sent a room chat line. Only three tiers are real in the data model —
 * the room's own creator, platform/room moderators, and everyone else. There
 * is deliberately no cosmetic "VIP" tier: nothing in the contract would
 * support it.
 */
export type LiveChatTier = 'free' | 'moderator' | 'creator';

export interface LiveChatIdentity {
  /** Shown as the name, falling back to an initial when absent. */
  name?: string | null;
  avatarUrl?: string | null;
}

export interface LiveChatLineProps {
  message: Message;
  tier?: LiveChatTier;
  /** The viewer's own id — own lines get the filled brand bubble. */
  own?: boolean;
  /** Resolves a sender id to a name/avatar (room participants, presence). */
  identity?: LiveChatIdentity;
  /** Rendered on hover for anyone else's messages. */
  onReport?: (message: Message) => void;
}

interface GiftContent {
  giftId?: string;
  giftName?: string;
  iconUrl?: string | null;
  amountTokens?: number;
  senderName?: string;
}

function parseGiftContent(content: string): GiftContent | null {
  try {
    const parsed = JSON.parse(content) as GiftContent;
    if (parsed && typeof parsed === 'object' && parsed.giftName) return parsed;
  } catch {
    // Legacy/plain-text gift lines render as-is.
  }
  return null;
}

/** "0:32" / "1:04:11" for a creator's video duration badge. */
export function clockLabel(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
}

const TIER_BADGE: Record<LiveChatTier, string | null> = {
  free: null,
  moderator: 'Mod',
  creator: 'Creator',
};

function Avatar({ identity, alt }: { identity?: LiveChatIdentity; alt: string }) {
  if (identity?.avatarUrl) {
    return <img src={identity.avatarUrl} alt={alt} width={24} height={24} loading="lazy" />;
  }
  return (
    <span
      className="fl-watch__tipper-avatar"
      style={{ width: 24, height: 24, fontSize: 11, color: 'rgba(255,255,255,.7)' }}
      aria-hidden="true"
    >
      {alt.charAt(0).toUpperCase() || '?'}
    </span>
  );
}

/**
 * One line of live-room chat on the dark watch surface. Covers the three
 * shapes a room message takes: a tinted bubble (text/emoji), a full-width
 * gift celebration, and a centred system notice.
 */
export function LiveChatLine({ message, tier = 'free', own = false, identity, onReport }: LiveChatLineProps) {
  const name = identity?.name?.trim() || 'Viewer';

  if (message.kind === 'system') {
    return (
      <div className="fl-watch__line fl-watch__line--system" role="status">
        {message.content}
      </div>
    );
  }

  if (message.kind === 'gift') {
    const gift = parseGiftContent(message.content);
    // A named gift is a catalog send; a bare amount is a custom tip preset.
    const label = gift?.giftName ?? (gift?.amountTokens ? `${gift.amountTokens.toLocaleString()} tokens` : 'a tip');
    const who = gift?.senderName ?? name;
    return (
      <div className={cn('fl-watch__gift-line', gift?.giftName ? 'fl-watch__gift-line--brand' : 'fl-watch__gift-line--token')}>
        <span className="fl-watch__gift-line-icon" aria-hidden="true">
          {gift?.iconUrl ?? '🎁'}
        </span>
        <span>
          {who} sent <b>{label}</b>
          {gift?.amountTokens !== undefined ? ` · ${gift.amountTokens.toLocaleString()}` : ''}
        </span>
      </div>
    );
  }

  const bubbleTier = own ? 'own' : tier;
  const badge = own ? null : (TIER_BADGE[tier] ?? null);

  return (
    <div className={cn('fl-watch__line', own && 'fl-watch__line--own')}>
      <span className="fl-watch__line-avatar">
        <Avatar identity={identity} alt={name} />
      </span>
      <div className={cn('fl-watch__bubble', `fl-watch__bubble--${bubbleTier}`)}>
        {own ? null : <span className="fl-watch__line-name">{name}</span>}
        {message.content}
        {badge ? (
          <span className={cn('fl-watch__line-badge', `fl-watch__line-badge--${tier}`)}>· {badge}</span>
        ) : null}
      </div>
      {own || !onReport ? null : (
        <button
          type="button"
          className="fl-watch__line-report"
          aria-label={`Report message from ${name}`}
          title="Report message"
          onClick={() => onReport(message)}
        >
          ⚑
        </button>
      )}
    </div>
  );
}
