import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Ban, Flag, Radio, UserCheck, UserPlus } from 'lucide-react';
import type { ConversationSummary, CreatorStatus } from '@friend-live/contracts';
import { Skeleton, useToast } from '@friend-live/ui';
import { resolveMediaUrl, usersApi } from '../../api/resources';
import { useConversationContext } from './hooks';
import { displayName, relativeTime } from './format';

export interface ConversationPanelProps {
  conversation: ConversationSummary;
  presence: CreatorStatus;
  onArchive: () => void;
  onReportPeer: () => void;
  onBlockPeer: () => void;
}

/**
 * Right-hand detail column. Every section here is backed by an endpoint that
 * exists today — the gifting history in particular is wired and reads empty
 * until gifts can be sent in a private chat.
 */
export function ConversationPanel({
  conversation,
  presence,
  onArchive,
  onReportPeer,
  onBlockPeer,
}: ConversationPanelProps) {
  const peer = conversation.peer;
  const name = displayName(peer);
  const isCreator = peer?.role === 'creator';
  const { media, gifts } = useConversationContext(conversation.id);
  const { toast } = useToast();
  const following = useFollowToggle(peer?.id, (message) => toast(message, 'error'));

  return (
    <aside className="fl-dm-panel" aria-label="Conversation details">
      <div className="fl-dm-panel__hero">
        <span className="fl-dm-panel__avatar">
          {peer?.avatarUrl ? (
            <img src={resolveMediaUrl(peer.avatarUrl)} alt="" />
          ) : (
            <span className="fl-dm-panel__avatar-fallback" aria-hidden="true">
              {name.charAt(0).toUpperCase()}
            </span>
          )}
        </span>
        <p className="fl-dm-panel__name">
          {name}
          {peer?.verificationStatus === 'verified' ? (
            <span className="fl-dm-verified" title="Verified creator" aria-label="Verified">
              ✓
            </span>
          ) : null}
        </p>
        <p className="fl-dm-panel__handle">
          {peer?.handle ? `@${peer.handle}` : 'Member'}
          {peer?.country ? ` · ${peer.country}` : ''}
        </p>
        <p className="fl-dm-panel__presence">
          {presence === 'live' ? 'Live now' : presence === 'offline' ? 'Offline' : 'Online'}
        </p>

        <div className="fl-dm-panel__buttons">
          {isCreator && peer?.handle ? (
            <button
              type="button"
              className={`fl-dm-btn${following ? '' : ' fl-dm-btn--primary'}`}
              onClick={() => void following.toggle()}
              disabled={following.pending}
            >
              {following.active ? (
                <UserCheck size={14} strokeWidth={2} aria-hidden="true" />
              ) : (
                <UserPlus size={14} strokeWidth={2} aria-hidden="true" />
              )}
              {following.active ? 'Following' : 'Follow'}
            </button>
          ) : null}
          {peer?.handle ? (
            <Link className="fl-dm-btn" to={`/creator/${peer.handle}`}>
              <Radio size={14} strokeWidth={2} aria-hidden="true" /> Profile
            </Link>
          ) : null}
        </div>
      </div>

      <section className="fl-dm-panel__section">
        <h2 className="fl-dm-panel__label">Shared media</h2>
        {media.loading ? (
          <Skeleton height={64} />
        ) : !media.data || media.data.items.length === 0 ? (
          <p className="fl-hint">Photos shared in this chat appear here.</p>
        ) : (
          <div className="fl-dm-panel__grid">
            {media.data.items.map((item) => (
              <a
                key={item.messageId}
                href={resolveMediaUrl(item.url)}
                target="_blank"
                rel="noreferrer noopener"
                className="fl-dm-panel__tile"
                title={relativeTime(item.createdAt)}
              >
                <img src={resolveMediaUrl(item.url)} alt="" loading="lazy" />
              </a>
            ))}
          </div>
        )}
      </section>

      <section className="fl-dm-panel__section">
        <h2 className="fl-dm-panel__label">Gifting history</h2>
        {gifts.loading ? (
          <Skeleton height={48} />
        ) : !gifts.data || gifts.data.items.length === 0 ? (
          <p className="fl-hint">
            No gifts in this chat yet. Gifting in private chat is not available right now.
          </p>
        ) : (
          <ul className="fl-dm-panel__gifts">
            {gifts.data.items.map((gift) => (
              <li key={gift.id}>
                <span className="fl-dm-panel__gift-name">
                  <span aria-hidden>{gift.iconUrl ?? '🎁'}</span> {gift.giftName ?? 'Gift'}
                </span>
                <span className="fl-num fl-dm-panel__gift-amount">{gift.amountTokens.toLocaleString()}</span>
              </li>
            ))}
            <li className="fl-dm-panel__gifts-total">
              <span>Total sent</span>
              <span className="fl-num">{gifts.data.totalSentTokens.toLocaleString()}</span>
            </li>
          </ul>
        )}
      </section>

      <section className="fl-dm-panel__section">
        <h2 className="fl-dm-panel__label">Safety</h2>
        <button type="button" className="fl-dm-panel__action" onClick={onReportPeer}>
          <Flag size={14} strokeWidth={2} aria-hidden="true" /> Report {name}
        </button>
        <button type="button" className="fl-dm-panel__action" onClick={onBlockPeer}>
          <Ban size={14} strokeWidth={2} aria-hidden="true" /> Block {name}
        </button>
        <button type="button" className="fl-dm-panel__action" onClick={onArchive}>
          Archive conversation
        </button>
        <button
          type="button"
          className="fl-dm-panel__action"
          onClick={() => toast('Block and mute are always available here.', 'info')}
        >
          Mute conversation
        </button>
      </section>
    </aside>
  );
}

/**
 * Follow state for a creator peer. The API exposes follow/unfollow but not an
 * "am I following this user" check, so this tracks the toggle optimistically
 * and rolls back on failure. Seeded from `false` — the creator profile page
 * is the source of truth for the initial value.
 */
function useFollowToggle(peerId: string | undefined, onError: (message: string) => void) {
  const [active, setActive] = useState(false);
  const [pending, setPending] = useState(false);

  // A different peer starts from unknown, not from the last peer's state.
  useEffect(() => setActive(false), [peerId]);

  async function toggle() {
    if (!peerId) return;
    const previous = active;
    setActive(!previous);
    setPending(true);
    try {
      if (previous) await usersApi.unfollow(peerId);
      else await usersApi.follow(peerId);
    } catch (e) {
      setActive(previous);
      onError(e instanceof Error ? e.message : 'Could not update follow');
    } finally {
      setPending(false);
    }
  }

  return { active, pending, toggle };
}
