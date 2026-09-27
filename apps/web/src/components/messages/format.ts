import type { Message, PublicUser } from '@friend-live/contracts';

/**
 * Name to show for a conversation peer. Most seeded and pre-onboarding
 * accounts have no `displayName`, so the email local-part is the fallback —
 * without it those rows would render blank.
 */
export function displayName(peer?: PublicUser | null): string {
  if (peer?.displayName?.trim()) return peer.displayName.trim();
  const local = peer?.email?.split('@')[0]?.trim();
  if (local) return local.charAt(0).toUpperCase() + local.slice(1);
  return 'Unknown';
}

function startOfDay(iso: string): number {
  const d = new Date(iso);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/** "Today" / "Yesterday" / "Mar 4" — the label on a date divider. */
export function dateLabel(iso: string): string {
  const now = new Date();
  const days = Math.round((startOfDay(now.toISOString()) - startOfDay(iso)) / 86_400_000);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return new Date(iso).toLocaleDateString(undefined, { weekday: 'long' });
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

/** Two-minute granularity in a list, clock time inside a thread. */
export function timeLabel(iso: string, opts: { seconds?: boolean } = {}): string {
  return new Date(iso).toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
    ...(opts.seconds ? { second: '2-digit' } : {}),
  });
}

/** "now" / "12m" / "3h" / "Yesterday" / "Mar 4" — a conversation row. */
export function relativeTime(iso?: string | null): string {
  if (!iso) return '';
  const diff = Date.now() - new Date(iso).getTime();
  if (diff < 60_000) return 'now';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h`;
  if (diff < 172_800_000) return 'Yesterday';
  if (diff < 604_800_000) return `${Math.floor(diff / 86_400_000)}d`;
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export interface ImagePayload {
  url: string;
  mime?: string | null;
  width?: number | null;
  height?: number | null;
}

/**
 * `content` payload of an `image` message. Mirrors the server's
 * `JSON.stringify` of the validated attachment; unparseable content means the
 * message is not renderable as an image.
 */
export function parseImageContent(content: string): ImagePayload | null {
  try {
    const parsed = JSON.parse(content) as Partial<ImagePayload>;
    if (parsed && typeof parsed === 'object' && typeof parsed.url === 'string') {
      return {
        url: parsed.url,
        mime: parsed.mime ?? null,
        width: typeof parsed.width === 'number' ? parsed.width : null,
        height: typeof parsed.height === 'number' ? parsed.height : null,
      };
    }
  } catch {
    // Not JSON — not an image.
  }
  return null;
}

export interface GiftPayload {
  giftId?: string | null;
  giftName?: string | null;
  iconUrl?: string | null;
  amountTokens?: number;
  senderName?: string | null;
}

export function parseGiftContent(content: string): GiftPayload | null {
  try {
    const parsed = JSON.parse(content) as GiftPayload;
    if (parsed && typeof parsed === 'object' && (parsed.giftName || parsed.amountTokens)) {
      return parsed;
    }
  } catch {
    // Legacy plain-text gift lines render as-is.
  }
  return null;
}

/** One-line preview for a conversation row, matching the thread rendering. */
export function messagePreview(message: Message | null | undefined, ownId?: string): string {
  if (!message) return 'No messages yet';
  const prefix = message.senderId === ownId ? 'You: ' : '';
  if (message.status === 'moderated') return 'Removed by moderation';
  if (message.kind === 'image') return `${prefix}📷 Photo`;
  if (message.kind === 'gift') {
    const gift = parseGiftContent(message.content);
    return gift?.giftName ? `${prefix}Sent ${gift.giftName} 🎁` : `${prefix}Sent a gift 🎁`;
  }
  if (message.kind === 'system') return message.content;
  return `${prefix}${message.content}`;
}

/**
 * Consecutive messages from the same sender within five minutes collapse into
 * one visual group: no repeated avatar, no repeated name. Applies to both
 * sides — the bubble decides whether the group's avatar has somewhere to sit.
 */
export function shouldGroup(previous: Message | undefined, current: Message): boolean {
  if (!previous) return false;
  if (previous.senderId !== current.senderId) return false;
  if (previous.status === 'moderated' || current.status === 'moderated') return false;
  if (current.kind === 'system' || current.kind === 'gift') return false;
  if (current.kind === 'image') return false;
  const gap = new Date(current.createdAt).getTime() - new Date(previous.createdAt).getTime();
  return gap >= 0 && gap < 5 * 60_000;
}
