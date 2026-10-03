import { useApi } from '../../lib/useApi';
import { giftsApi } from '../../api/resources';
import { Avatar } from '@friend-live/ui';
import { relativeTime } from '../messages/format';

/**
 * CRE-01 "Recent tips" — the public feed of support a creator has received,
 * newest first. Sponsors are named because the live room already broadcasts
 * their names on every tip; this is the durable version of that strip, so
 * someone arriving at a profile rather than a live show can see it too.
 *
 * Renders nothing at all when there is nothing to show: a panel reading "no
 * tips" on a profile that has not sold one is worse than no panel.
 */
export function CreatorTipsPanel({ creatorId }: { creatorId: string }) {
  const { data, loading, error } = useApi(() => giftsApi.creatorTips(creatorId), [creatorId]);

  if (loading) return null;
  // A failed tips feed is not worth an error state on someone's profile — the
  // rest of the page is still perfectly good without it.
  if (error || !data || data.items.length === 0) return null;

  return (
    <article className="fl-card">
      <div className="fl-card__body">
        <h2 className="fl-card__title">Recent tips</h2>
        <ul className="fl-tips-feed">
          {data.items.map((tip) => (
            <li key={tip.id} className="fl-tips-feed__row">
              {/* alt doubles as the fallback initial, so a supporter with no
                  avatar shows their letter rather than a blank disc. */}
              <Avatar src={tip.senderAvatarUrl ?? undefined} alt={tip.senderName} size={28} />
              <span className="fl-tips-feed__copy">
                <span className="fl-tips-feed__name">{tip.senderName}</span>
                <span className="fl-tips-feed__meta">
                  <span aria-hidden="true">{tip.iconUrl ?? '💠'}</span> {tip.giftName} ·{' '}
                  {relativeTime(tip.createdAt)}
                </span>
              </span>
              <span className="fl-tips-feed__amount fl-num">{tip.amountTokens.toLocaleString()}</span>
            </li>
          ))}
        </ul>
      </div>
    </article>
  );
}