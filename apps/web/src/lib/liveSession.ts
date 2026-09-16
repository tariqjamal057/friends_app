import type { ConnectionState, CreatorStatus, Message } from '@friend-live/contracts';
import type { RoomSnapshot } from './liveSocket';

/** One tip celebration in the overlay feed; `key` is unique per event. */
export interface TipEvent {
  key: string;
  giftId: string;
  giftName: string;
  iconUrl: string | null;
  senderId: string;
  senderName: string;
  amountTokens: number;
}

export interface Tipper {
  senderId: string;
  senderName: string;
  totalTokens: number;
}

/**
 * Single source of truth for everything a viewer's live experience needs:
 * connection phase, the creator's current mode (public / group / 1:1),
 * viewer count and chat. One reducer consumes every socket event, so the
 * UI never has to reconcile scattered useState values.
 */
export interface LiveSessionState {
  phase: ConnectionState;
  creatorMode: CreatorStatus;
  viewerCount: number;
  messages: Message[];
  /** Session-scoped leaderboard, sorted by total tokens desc (max 5). */
  topTippers: Tipper[];
  /** Live celebration feed; entries expire via `tipExpired`. */
  tips: TipEvent[];
}

export const initialLiveSessionState: LiveSessionState = {
  phase: 'connecting',
  creatorMode: 'live',
  viewerCount: 0,
  messages: [],
  topTippers: [],
  tips: [],
};

export type LiveSessionAction =
  | { type: 'snapshot'; snapshot: RoomSnapshot }
  | { type: 'phase'; phase: ConnectionState }
  | { type: 'creatorMode'; status: CreatorStatus }
  | { type: 'viewerCount'; count: number }
  | { type: 'message'; message: Message }
  | { type: 'backlog'; items: Message[] }
  | { type: 'tip'; tip: TipEvent }
  | { type: 'tipExpired'; key: string };

const MESSAGE_CAP = 200;
const TOP_TIPPERS_CAP = 5;
const TIP_FEED_CAP = 12;

/**
 * Presence-driven mode for viewers. Only statuses that genuinely hide the
 * stream divert from it; anything else (`live`, `online`, unknown) is a
 * public live room — an "online" creator has their public stream rolling.
 */
function normalizeCreatorMode(status: CreatorStatus | string | null | undefined): CreatorStatus {
  switch (status) {
    case 'offline':
    case 'paused':
    case 'private_group':
    case 'one_to_one':
      return status as CreatorStatus;
    default:
      return 'live';
  }
}

/** Sticky "ended": once a stream ends, transient reconnect noise stays ignored. */
function nextPhase(current: ConnectionState, incoming: ConnectionState): ConnectionState {
  if (current === 'ended') return current;
  return incoming;
}

export function liveSessionReducer(state: LiveSessionState, action: LiveSessionAction): LiveSessionState {
  switch (action.type) {
    case 'snapshot': {
      const roomPhase: ConnectionState =
        action.snapshot.roomStatus === 'paused'
          ? 'paused'
          : action.snapshot.roomStatus === 'ended' || action.snapshot.roomStatus === 'cancelled'
            ? 'ended'
            : 'live';
      return {
        ...state,
        phase: nextPhase(state.phase, roomPhase),
        creatorMode: normalizeCreatorMode(action.snapshot.creatorStatus),
        viewerCount: action.snapshot.viewerCount,
      };
    }
    case 'phase':
      return { ...state, phase: nextPhase(state.phase, action.phase) };
    case 'creatorMode':
      return { ...state, creatorMode: normalizeCreatorMode(action.status) };
    case 'viewerCount':
      return { ...state, viewerCount: Math.max(0, action.count) };
    case 'message': {
      if (state.messages.some((m) => m.id === action.message.id)) return state;
      const messages = [...state.messages, action.message];
      return { ...state, messages: messages.length > MESSAGE_CAP ? messages.slice(-MESSAGE_CAP) : messages };
    }
    case 'backlog': {
      // Reconnect-safe: merge without duplicating anything already shown.
      const seen = new Set(state.messages.map((m) => m.id));
      const older = action.items.filter((m) => !seen.has(m.id)).reverse();
      return { ...state, messages: [...older, ...state.messages].slice(-MESSAGE_CAP) };
    }
    case 'tip': {
      const tips =
        state.tips.length >= TIP_FEED_CAP ? [...state.tips.slice(1), action.tip] : [...state.tips, action.tip];
      const tippers = [...state.topTippers];
      const idx = tippers.findIndex((t) => t.senderId === action.tip.senderId);
      if (idx >= 0) {
        const existing = tippers[idx];
        tippers[idx] = {
          senderId: action.tip.senderId,
          senderName: action.tip.senderName,
          totalTokens: (existing?.totalTokens ?? 0) + action.tip.amountTokens,
        };
      } else {
        tippers.push({ senderId: action.tip.senderId, senderName: action.tip.senderName, totalTokens: action.tip.amountTokens });
      }
      tippers.sort((a, b) => b.totalTokens - a.totalTokens);
      return { ...state, tips, topTippers: tippers.slice(0, TOP_TIPPERS_CAP) };
    }
    case 'tipExpired':
      return { ...state, tips: state.tips.filter((t) => t.key !== action.key) };
    default:
      return state;
  }
}

/**
 * Chat continuity across route switches: navigating room → session → room
 * remounts hooks, but cached history means no flash of an empty chat.
 */
const chatCache = new Map<string, Message[]>();
const CHAT_CACHE_LIMIT = 8;

export function readChatCache(roomId: string): Message[] {
  return chatCache.get(roomId) ?? [];
}

export function writeChatCache(roomId: string, messages: Message[]) {
  if (chatCache.has(roomId)) chatCache.delete(roomId);
  chatCache.set(roomId, messages.slice(-MESSAGE_CAP));
  while (chatCache.size > CHAT_CACHE_LIMIT) {
    const oldest = chatCache.keys().next().value;
    if (oldest === undefined) break;
    chatCache.delete(oldest);
  }
}
