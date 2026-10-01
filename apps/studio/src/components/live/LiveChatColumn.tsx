import { useEffect, useRef } from 'react';
import {
  LayoutDashboard,
  MessagesSquare,
  Phone,
  Pin,
  SendHorizontal,
  SlidersHorizontal,
  Users,
  X,
} from 'lucide-react';
import type { Message, ParticipantRoleMap } from '@friend-live/contracts';
import { StudioChatMessage } from './StudioChatMessage';

export type ChatTab = 'tips' | 'group' | 'public' | 'requests' | 'creator';

export interface LiveChatColumnProps {
  tab: ChatTab;
  onTabChange: (tab: ChatTab) => void;
  title: string;
  messages: Message[];
  participants: ParticipantRoleMap;
  viewerId: string | null;
  draft: string;
  onDraftChange: (value: string) => void;
  onSend: () => void;
  /** Pending private chat requests, badged on the requests tab. */
  requestCount: number;
  pinned: Message | null;
  onUnpin: () => void;
  onOpenPin: () => void;
  canPin: boolean;
  /** The creator's own panel content for the non-chat tabs. */
  tipsPanel: React.ReactNode;
  creatorPanel: React.ReactNode;
  /** Group chat only exists while a private group is on air. */
  inGroup: boolean;
  composerPlaceholder: string;
}

const TABS: { id: ChatTab; label: string; Icon: typeof Users; groupOnly?: boolean }[] = [
  { id: 'tips', label: 'Tips', Icon: SlidersHorizontal },
  { id: 'group', label: 'Group chat', Icon: Users, groupOnly: true },
  { id: 'public', label: 'Public chat', Icon: MessagesSquare },
  { id: 'requests', label: 'Chat', Icon: Phone },
  { id: 'creator', label: 'Creator view', Icon: LayoutDashboard },
];

/** Tabs that render a message list rather than a panel. */
const isChatTab = (tab: ChatTab) => tab === 'group' || tab === 'public';

/**
 * The creator's side of the room. Five tabs because a live show has five
 * things competing for attention — tips coming in, the group you are
 * currently in, the public room you are keeping alive, private requests
 * waiting, and the numbers you are steering by. Only one is ever on screen.
 */
export function LiveChatColumn({
  tab,
  onTabChange,
  title,
  messages,
  participants,
  viewerId,
  draft,
  onDraftChange,
  onSend,
  requestCount,
  pinned,
  onUnpin,
  onOpenPin,
  canPin,
  tipsPanel,
  creatorPanel,
  inGroup,
  composerPlaceholder,
}: LiveChatColumnProps) {
  const bodyRef = useRef<HTMLDivElement>(null);
  const showComposer = isChatTab(tab);

  // Follow the conversation: a creator mid-show should never have to scroll
  // to see a message that just arrived, and opening a room should land on
  // the newest line rather than the start of its history. The second pass
  // catches late layout — images and video posters change scrollHeight after
  // the first effect has already run.
  useEffect(() => {
    if (!showComposer) return undefined;
    const el = bodyRef.current;
    if (!el) return undefined;
    const toBottom = () => {
      el.scrollTop = el.scrollHeight;
    };
    toBottom();
    const raf = requestAnimationFrame(toBottom);
    const timer = setTimeout(toBottom, 250);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
    };
  }, [messages, showComposer, tab]);

  const visibleTabs = TABS.filter((t) => !t.groupOnly || inGroup);

  return (
    <aside className="studio-deck__chat" aria-label="Room chat">
      <div className="studio-deck__chat-tabs" role="tablist" aria-label="Chat views">
        {visibleTabs.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            className={`studio-deck__tab${tab === id ? ' is-active' : ''}`}
            onClick={() => onTabChange(id)}
          >
            <Icon aria-hidden="true" />
            {label}
            {id === 'requests' && requestCount > 0 ? (
              <span className="studio-deck__tab-badge">{requestCount}</span>
            ) : null}
          </button>
        ))}
      </div>

      <div className="studio-deck__chat-head">
        <h2>{title}</h2>
        {showComposer ? (
          <button
            type="button"
            className="studio-deck__chat-action"
            onClick={onOpenPin}
            disabled={!canPin}
            title="Pin a message for everyone"
          >
            <Pin aria-hidden="true" />
            Pin
          </button>
        ) : null}
      </div>

      {pinned && showComposer ? (
        <div className="studio-deck__pinned" role="status">
          <Pin aria-hidden="true" />
          <span className="studio-deck__pinned-text">
            {pinned.kind === 'gift' ? 'A tip was pinned' : pinned.content}
          </span>
          <button type="button" onClick={onUnpin} aria-label="Unpin message">
            <X aria-hidden="true" />
          </button>
        </div>
      ) : null}

      <div className="studio-deck__chat-body" ref={bodyRef}>
        {tab === 'tips' ? tipsPanel : null}
        {tab === 'creator' ? creatorPanel : null}
        {showComposer ? (
          messages.length === 0 ? (
            <p className="studio-deck__chat-empty">
              {inGroup && tab === 'group'
                ? 'No messages yet. Everyone who enters will show up here.'
                : 'No messages yet. Say hello to get the room going.'}
            </p>
          ) : (
            messages.map((m) => (
              <StudioChatMessage
                key={m.id}
                message={m}
                own={m.senderId === viewerId}
                role={participants[m.senderId] ?? (m.senderId === viewerId ? 'creator' : 'viewer')}
              />
            ))
          )
        ) : null}
      </div>

      {showComposer ? (
        <div className="studio-deck__composer">
          <input
            aria-label="Broadcast message"
            placeholder={composerPlaceholder}
            value={draft}
            onChange={(e) => onDraftChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') onSend();
            }}
          />
          <button
            type="button"
            className="studio-deck__send"
            onClick={onSend}
            disabled={!draft.trim()}
            aria-label="Send message"
          >
            <SendHorizontal aria-hidden="true" />
          </button>
        </div>
      ) : null}
    </aside>
  );
}
