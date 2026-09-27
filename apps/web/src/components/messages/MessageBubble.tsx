import { memo } from 'react';
import { AlertTriangle, Check, Flag, RotateCw, Trash2 } from 'lucide-react';
import type { Message } from '@friend-live/contracts';
import { resolveMediaUrl } from '../../api/resources';
import { parseGiftContent, parseImageContent, timeLabel } from './format';

export interface MessageBubbleProps {
  message: Message;
  own: boolean;
  /** First bubble of a run from this sender — shows the avatar and name. */
  lead: boolean;
  onReport?: (message: Message) => void;
}

type TickState = 'sending' | 'sent' | 'read' | 'failed';

function Tick({ state }: { state: TickState }) {
  if (state === 'failed') {
    return (
      <span className="fl-dm-tick fl-dm-tick--failed" title="Not delivered" aria-label="Not delivered">
        <AlertTriangle size={11} strokeWidth={2.4} aria-hidden="true" />
      </span>
    );
  }
  if (state === 'sending') return <span className="fl-dm-tick fl-dm-tick--pending" aria-hidden="true" />;
  return (
    <span
      className={`fl-dm-tick${state === 'read' ? ' fl-dm-tick--read' : ''}`}
      title={state === 'read' ? 'Read' : 'Sent'}
      aria-label={state === 'read' ? 'Read' : 'Sent'}
    >
      <Check size={11} strokeWidth={3} aria-hidden="true" />
    </span>
  );
}

function mapTick(message: Message): TickState {
  if (message.status === 'read') return 'read';
  if (message.status === 'failed') return 'failed';
  return 'sent';
}

/**
 * One row in the thread. Deliberately DM-specific rather than a restyle of the
 * shared `ChatMessage`, so the live room, session panel and studio modal keep
 * their own look.
 */
export const MessageBubble = memo(function MessageBubble({
  message,
  own,
  lead,
  onReport,
}: MessageBubbleProps) {
  if (message.kind === 'system') {
    return (
      <div className="fl-dm-system">
        <span>{message.content}</span>
      </div>
    );
  }

  const gift = message.kind === 'gift' ? parseGiftContent(message.content) : null;
  const image = message.kind === 'image' ? parseImageContent(message.content) : null;
  const moderated = message.status === 'moderated';

  return (
    <div
      className={`fl-dm-row${own ? ' fl-dm-row--own' : ''}${lead ? ' fl-dm-row--lead' : ''}`}
    >
      {!own ? (
        <span className="fl-dm-row__gutter" aria-hidden="true">
          {lead ? message.sender?.avatarUrl && (
            <img className="fl-dm-row__avatar" src={resolveMediaUrl(message.sender.avatarUrl)} alt="" />
          ) : null}
        </span>
      ) : null}

      <div className="fl-dm-row__main">
        {lead && !own ? <span className="fl-dm-row__name">{message.sender?.displayName ?? ''}</span> : null}

        {gift ? (
          <div className="fl-dm-gift">
            <span className="fl-dm-gift__icon" aria-hidden="true">
              {gift.iconUrl ?? '🎁'}
            </span>
            <span className="fl-dm-gift__text">
              <strong>{gift.giftName ?? 'a gift'}</strong>
              {typeof gift.amountTokens === 'number' ? (
                <span className="fl-num"> · {gift.amountTokens.toLocaleString()} tokens</span>
              ) : null}
            </span>
          </div>
        ) : image ? (
          <a
            className="fl-dm-image"
            href={resolveMediaUrl(image.url)}
            target="_blank"
            rel="noreferrer noopener"
          >
            <img
              src={resolveMediaUrl(image.url)}
              alt="Shared image"
              loading="lazy"
              style={
                image.width && image.height
                  ? { aspectRatio: `${image.width} / ${image.height}` }
                  : undefined
              }
            />
          </a>
        ) : (
          <div className="fl-dm-bubble">{message.content}</div>
        )}

        <span className="fl-dm-row__meta">
          <span className="fl-dm-row__time">{timeLabel(message.createdAt)}</span>
          {own ? <Tick state={mapTick(message)} /> : null}
          {moderated && message.moderatedReason ? (
            <span className="fl-dm-row__moderated">Removed: {message.moderatedReason}</span>
          ) : null}
        </span>
      </div>

      {!own && onReport && message.kind === 'text' ? (
        <button
          type="button"
          className="fl-dm-row__action"
          aria-label="Report this message"
          title="Report"
          onClick={() => onReport(message)}
        >
          <Flag size={13} strokeWidth={2} aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
});

export interface PendingRowProps {
  content: string;
  kind: 'text' | 'image';
  createdAt: string;
  status: 'sending' | 'failed';
  attachmentUrl?: string;
  onRetry: () => void;
  onDiscard: () => void;
}

/** The optimistic twin of `MessageBubble`, shown until the server answers. */
export const PendingRow = memo(function PendingRow({
  content,
  kind,
  createdAt,
  status,
  attachmentUrl,
  onRetry,
  onDiscard,
}: PendingRowProps) {
  return (
    <div className="fl-dm-row fl-dm-row--own fl-dm-row--lead fl-dm-row--pending">
      <div className="fl-dm-row__main">
        {kind === 'image' && attachmentUrl ? (
          <div className="fl-dm-image fl-dm-image--pending">
            <img src={resolveMediaUrl(attachmentUrl)} alt="Uploading" />
          </div>
        ) : (
          <div className="fl-dm-bubble">{content}</div>
        )}
        <span className="fl-dm-row__meta">
          <span className="fl-dm-row__time">{timeLabel(createdAt)}</span>
          <Tick state={status} />
          {status === 'failed' ? (
            <span className="fl-dm-row__retry">
              <button type="button" onClick={onRetry} aria-label="Retry sending">
                <RotateCw size={11} strokeWidth={2.6} aria-hidden="true" />
                Retry
              </button>
              <button type="button" onClick={onDiscard} aria-label="Discard message">
                <Trash2 size={11} strokeWidth={2.6} aria-hidden="true" />
              </button>
            </span>
          ) : null}
        </span>
      </div>
    </div>
  );
});
