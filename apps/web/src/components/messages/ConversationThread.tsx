import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, Ban, BellOff, MoreVertical, Radio, Trash2 } from 'lucide-react';
import type { ConversationSummary, Message } from '@friend-live/contracts';
import { Modal, ReportDialog, useToast } from '@friend-live/ui';
import { conversationsApi, reportsApi } from '../../api/resources';
import { usePresence } from '../../lib/presence';
import { MessageBubble, PendingRow } from './MessageBubble';
import { MessageComposer } from './MessageComposer';
import { dateLabel, displayName, shouldGroup } from './format';
import type { UseConversationResult } from './hooks';

export interface ConversationThreadProps {
  conversation: ConversationSummary;
  myId: string | undefined;
  thread: UseConversationResult;
  onBack: () => void;
  onArchived: () => void;
  onBlocked: () => void;
}

type MenuAction = 'block' | 'archive' | null;

export function ConversationThread({
  conversation,
  myId,
  thread,
  onBack,
  onArchived,
  onBlocked,
}: ConversationThreadProps) {
  const peer = conversation.peer;
  const name = displayName(peer);
  const { statusOf } = usePresence();
  const { toast } = useToast();
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirm, setConfirm] = useState<MenuAction>(null);
  const [reportTarget, setReportTarget] = useState<Message | null>(null);
  const [blocked, setBlocked] = useState(false);
  const [busy, setBusy] = useState(false);

  const scrollRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const [showJump, setShowJump] = useState(false);

  const status = peer?.id ? statusOf(peer.id) : 'offline';

  // Restored history and realtime arrivals share one scroll rule: only follow
  // the tail while the reader is already parked at (or near) the bottom.
  const pinned = useRef(true);
  const anchorHeight = useRef(0);

  const onScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    pinned.current = distance < 120;
    setShowJump(!pinned.current && thread.unreadAnchorId !== null);

    // Reaching the top pulls the previous cursor page, then the scroll
    // position is restored so prepending does not yank the reader.
    if (el.scrollTop < 80 && thread.hasOlder && !thread.loadingOlder) {
      anchorHeight.current = el.scrollHeight;
      void thread.loadOlder();
    }
  }, [thread]);

  // Restore the anchor after a prepend lands, before the browser paints.
  const prevMessageCount = useRef(0);
  useLayoutEffect(() => {
    const el = scrollRef.current;
    const grew = thread.messages.length > prevMessageCount.current;
    prevMessageCount.current = thread.messages.length;
    if (grew && anchorHeight.current > 0 && el) {
      el.scrollTop = el.scrollHeight - anchorHeight.current;
      anchorHeight.current = 0;
      return;
    }
    if (pinned.current) bottomRef.current?.scrollIntoView({ block: 'end' });
  }, [thread.messages, thread.pending]);

  // A newly opened conversation always starts at the newest message.
  useEffect(() => {
    pinned.current = true;
    anchorHeight.current = 0;
    prevMessageCount.current = 0;
    bottomRef.current?.scrollIntoView({ block: 'end' });
  }, [conversation.id]);

  const jumpToLatest = useCallback(() => {
    pinned.current = true;
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    thread.clearUnreadAnchor();
  }, [thread]);

  const closeMenu = () => setMenuOpen(false);

  async function runAction(action: Exclude<MenuAction, null>) {
    setConfirm(null);
    setBusy(true);
    try {
      if (action === 'archive') {
        await conversationsApi.archive(conversation.id);
        toast('Conversation archived.', 'info');
        onArchived();
      } else {
        await conversationsApi.block(conversation.id);
        setBlocked(true);
        onBlocked();
        toast(`${name} is now blocked.`, 'info');
      }
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Something went wrong', 'error');
    } finally {
      setBusy(false);
    }
  }

  const rows = useMemo(() => thread.messages, [thread.messages]);

  return (
    <section className="fl-dm-thread" aria-label={`Conversation with ${name}`}>
      <header className="fl-dm-thread__head">
        <button
          type="button"
          className="fl-dm-thread__back"
          aria-label="Back to conversations"
          onClick={onBack}
        >
          <ArrowLeft size={18} strokeWidth={2} aria-hidden="true" />
        </button>

        <div className="fl-dm-thread__peer">
          <span className="fl-dm-thread__avatar">
            {peer?.avatarUrl ? (
              <img src={peer.avatarUrl} alt="" />
            ) : (
              <span className="fl-dm-thread__avatar-fallback" aria-hidden="true">
                {name.charAt(0).toUpperCase()}
              </span>
            )}
            {status !== 'offline' ? (
              <span
                className={`fl-dm-presence${status === 'live' ? ' fl-dm-presence--live' : ''}`}
                title={status === 'live' ? 'Live now' : 'Online'}
              />
            ) : null}
          </span>
          <span className="fl-dm-thread__peer-copy">
            <span className="fl-dm-thread__peer-name">
              {name}
              {peer?.verificationStatus === 'verified' ? (
                <span className="fl-dm-verified" title="Verified creator" aria-label="Verified">
                  ✓
                </span>
              ) : null}
            </span>
            <span className="fl-dm-thread__peer-status">
              {status === 'live' ? (
                <>
                  <Radio size={11} strokeWidth={2.4} aria-hidden="true" /> Live now
                </>
              ) : status === 'offline' ? (
                'Offline'
              ) : (
                'Online'
              )}
            </span>
          </span>
        </div>

        <div className="fl-dm-thread__actions">
          {peer?.handle ? (
            <a className="fl-dm-btn" href={`/creator/${peer.handle}`}>
              View profile
            </a>
          ) : null}
          <div className="fl-dm-menu">
            <button
              type="button"
              className="fl-dm-iconbtn"
              aria-label="Conversation options"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((v) => !v)}
            >
              <MoreVertical size={17} strokeWidth={2} aria-hidden="true" />
            </button>
            {menuOpen ? (
              <>
                <button
                  type="button"
                  className="fl-dm-menu__scrim"
                  aria-label="Close menu"
                  onClick={closeMenu}
                />
                <div className="fl-dm-menu__list" role="menu">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      closeMenu();
                      toast('Muted. You will still see replies here.', 'info');
                    }}
                  >
                    <BellOff size={14} strokeWidth={2} aria-hidden="true" /> Mute conversation
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      closeMenu();
                      setConfirm('block');
                    }}
                  >
                    <Ban size={14} strokeWidth={2} aria-hidden="true" /> Block {name}
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="fl-dm-menu__item--danger"
                    onClick={() => {
                      closeMenu();
                      setConfirm('archive');
                    }}
                  >
                    <Trash2 size={14} strokeWidth={2} aria-hidden="true" /> Archive conversation
                  </button>
                </div>
              </>
            ) : null}
          </div>
        </div>
      </header>

      <div className="fl-dm-thread__scroll" ref={scrollRef} onScroll={onScroll}>
        {thread.loadingOlder ? (
          <div className="fl-dm-thread__loading">Loading earlier messages…</div>
        ) : null}

        {rows.length === 0 && thread.pending.length === 0 ? (
          <div className="fl-dm-thread__empty">
            <p className="fl-dm-thread__empty-title">This is the start of your conversation</p>
            <p className="fl-hint">
              Be respectful — you can report or block {name} at any time from the options menu.
            </p>
          </div>
        ) : null}

        {rows.map((message, index) => {
          const previous = index > 0 ? rows[index - 1] : undefined;
          const showDivider = !previous || dateLabel(previous.createdAt) !== dateLabel(message.createdAt);
          return (
            <div key={message.id} className="fl-dm-thread__segment">
              {showDivider ? (
                <div className="fl-dm-divider">
                  <span>{dateLabel(message.createdAt)}</span>
                </div>
              ) : null}
              <MessageBubble
                message={message}
                own={message.senderId === myId}
                lead={!shouldGroup(previous, message)}
                onReport={setReportTarget}
              />
            </div>
          );
        })}

        {thread.pending.map((p) => (
          <PendingRow
            key={p.key}
            content={p.content}
            kind={p.kind}
            createdAt={p.createdAt}
            status={p.status}
            attachmentUrl={p.attachmentUrl}
            onRetry={() => thread.retry(p.key)}
            onDiscard={() => thread.discard(p.key)}
          />
        ))}

        <div ref={bottomRef} />
      </div>

      {showJump ? (
        <button type="button" className="fl-dm-jump" onClick={jumpToLatest}>
          <ArrowDown size={15} strokeWidth={2.4} aria-hidden="true" />
          New message
        </button>
      ) : null}

      <MessageComposer
        disabled={blocked}
        disabledReason={`You blocked ${name}. Unblock them from Settings to message again.`}
        onSend={(content, attachment) => void thread.send(content, attachment)}
        onError={(message) => toast(message, 'error')}
      />

      <Modal
        open={confirm === 'block'}
        onClose={() => setConfirm(null)}
        title={`Block ${name}?`}
      >
        <div className="fl-stack">
          <p className="fl-hint">
            Neither of you will be able to message the other afterwards. You can unblock them
            later from Settings → Blocked.
          </p>
          <div className="fl-row" style={{ justifyContent: 'flex-end', gap: 'var(--fl-space-2)' }}>
            <button type="button" className="fl-dm-btn" onClick={() => setConfirm(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="fl-dm-btn fl-dm-btn--danger"
              disabled={busy}
              onClick={() => void runAction('block')}
            >
              Block
            </button>
          </div>
        </div>
      </Modal>

      <Modal
        open={confirm === 'archive'}
        onClose={() => setConfirm(null)}
        title="Archive this conversation?"
      >
        <div className="fl-stack">
          <p className="fl-hint">
            It will leave your inbox. The messages themselves stay on {name}&apos;s side.
          </p>
          <div className="fl-row" style={{ justifyContent: 'flex-end', gap: 'var(--fl-space-2)' }}>
            <button type="button" className="fl-dm-btn" onClick={() => setConfirm(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="fl-dm-btn fl-dm-btn--primary"
              disabled={busy}
              onClick={() => void runAction('archive')}
            >
              Archive
            </button>
          </div>
        </div>
      </Modal>

      <ReportDialog
        open={reportTarget !== null}
        onClose={() => setReportTarget(null)}
        targetType="message"
        targetLabel={reportTarget ? `${reportTarget.kind} message` : undefined}
        onSubmit={async ({ reason, description }) => {
          if (!reportTarget) return;
          await reportsApi.create({
            targetType: 'message',
            targetId: reportTarget.id,
            reason,
            description,
          });
        }}
      />
    </section>
  );
}
