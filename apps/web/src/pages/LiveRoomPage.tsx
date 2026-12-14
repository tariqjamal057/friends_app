import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  BadgeCheck,
  Gift as GiftIcon,
  MessageSquare as MessageSquareIcon,
  MessagesSquare,
  Pin,
  SendHorizontal,
  SlidersHorizontal,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  Avatar,
  Badge,
  Countdown,
  CreatorGoalBar,
  ErrorState,
  InsufficientBalanceDialog,
  LiveChatLine,
  Modal,
  ReportDialog,
  Skeleton,
  Spinner,
  VideoPlayer,
  useToast,
  type LiveChatIdentity,
  type LiveChatTier,
} from '@friend-live/ui';
import { ApiClientError } from '@friend-live/contracts/client';
import type { CreatorGoal, CreatorProfile, CreatorVideo, Message, Room } from '@friend-live/contracts';
import type { ChatRequestStatus } from '../api/resources';
import {
  categoryFeedApi,
  chatRequestsApi,
  conversationsApi,
  discoveryApi,
  giftsApi,
  reportsApi,
  sessionsApi,
  streamsApi,
  usersApi,
} from '../api/resources';
import { displayName } from '../components/messages/format';
import { useApi } from '../lib/useApi';
import { useLiveRoom } from '../lib/useLiveRoom';
import { getLiveSocket } from '../lib/liveSocket';
import { useWallet } from '../lib/useWallet';
import { useAuth } from '../auth/AuthContext';
import { WatchModulePanel } from '../components/watch/WatchModulePanel';
import { WatchTopTippers } from '../components/watch/WatchTopTippers';
import { WatchGiftTray, type WatchGiftOption } from '../components/watch/WatchGiftTray';
import { WatchModeTray } from '../components/watch/WatchModeTray';
import { WatchRail } from '../components/watch/WatchRail';
import { WatchCategoryTiles } from '../components/watch/WatchCategoryTiles';
import { WatchRoomTile, WatchCreatorTile } from '../components/watch/WatchTiles';
import { WatchElapsed } from '../components/watch/WatchElapsed';
import { GoalSupportDialog } from '../components/creator/GoalSupportDialog';

type ChatTab = 'public' | 'private';
type Tray = 'gift' | 'mode' | null;
type SessionKind = 'voice' | 'video';

const MODERATOR_ROLES = new Set(['moderator', 'admin', 'support']);

/** The status pill over the stage, keyed off the real connection phase. */
const STREAM_PILL: Record<string, string> = {
  connecting: 'CONNECTING',
  live: 'LIVE',
  paused: 'PAUSED',
  reconnecting: 'RECONNECTING',
  ended: 'ENDED',
};

/** The stage's centre status line, in the viewer's words. */
function modeHeadline(mode: string, state: string): string {
  if (state === 'ended') return 'This stream has ended';
  if (mode === 'offline') return 'Creator is offline';
  if (mode === 'private_group') return 'Creator is hosting a private group';
  if (mode === 'one_to_one') return 'Creator is in a private call';
  return 'The creator will be right back';
}

export function LiveRoomPage() {
  const { roomId } = useParams<{ roomId: string }>();
  const navigate = useNavigate();
  const listRef = useRef<HTMLDivElement>(null);
  const { user } = useAuth();
  const { balance } = useWallet();
  const { toast } = useToast();

  const { data: room, loading, error, refetch } = useApi(() => streamsApi.get(roomId!), [roomId]);
  const {
    state,
    viewerCount,
    messages,
    pinnedMessage,
    sendMessage,
    sendGift,
    topTippers,
    tips,
    expireTip,
    stream,
    creatorMode,
    groupNonce,
    groupInvite,
    clearGroupInvite,
    sessionEvent,
    clearSessionEvent,
  } = useLiveRoom(roomId!);

  const { data: groups, refetch: refetchGroups } = useApi(() => streamsApi.groups(roomId!), [roomId]);
  const { data: rates } = useApi(
    () => (room?.creatorId ? usersApi.sessionRates(room.creatorId) : Promise.resolve(null)),
    [room?.creatorId],
  );
  const { data: giftCatalog } = useApi(() => giftsApi.catalog(), []);
  // Follow state, the verification tick, bio and follower count all ride the
  // creator profile — the room payload carries none of them.
  const { data: creatorProfile } = useApi(
    () => (room?.creator.handle ? usersApi.creatorByHandle(room.creator.handle) : Promise.resolve(null)),
    [room?.creator?.handle],
  );
  // Room participants are the only source of chat sender identity: the socket
  // delivers room messages as a bare senderId.
  const { data: participants, refetch: refetchParticipants } = useApi(
    () => streamsApi.participants(roomId!),
    [roomId],
  );

  const { data: chatRequestRow, setData: setChatRequestRow } = useApi(
    async () => (room?.creatorId ? chatRequestsApi.status(room.creatorId) : null),
    [room?.creatorId],
  );
  const [chatRequestStatus, setChatRequestStatus] = useState<ChatRequestStatus['status'] | null>(null);
  useEffect(() => {
    setChatRequestStatus(chatRequestRow?.status ?? null);
  }, [chatRequestRow]);

  const related = useApi(() => discoveryApi.recommendations(room?.creatorId), [room?.creatorId]);
  const featured = useApi(() => discoveryApi.recommendedCreators(), []);
  const categories = useApi(() => categoryFeedApi.all(6), []);

  // The rail is a way out of this room, so the room itself never appears in it.
  const relatedRooms = useMemo(
    () => (related.data?.items ?? []).filter((r) => r.id !== room?.id),
    [related.data?.items, room?.id],
  );

  const [draft, setDraft] = useState('');
  const [chatTab, setChatTab] = useState<ChatTab>('public');
  const [tray, setTray] = useState<Tray>(null);
  const [muted, setMuted] = useState(true);
  const [following, setFollowing] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportTarget, setReportTarget] = useState<string | null>(null);
  const [showInsufficient, setShowInsufficient] = useState(false);
  const [insufficientPrice, setInsufficientPrice] = useState(0);
  const [joining, setJoining] = useState<string | null>(null);
  const [groupsOpen, setGroupsOpen] = useState(false);
  const [sendingGift, setSendingGift] = useState<string | null>(null);
  const [requesting, setRequesting] = useState<SessionKind | null>(null);
  const [pendingSession, setPendingSession] = useState<{ id: string; type: SessionKind } | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [videoPlaying, setVideoPlaying] = useState<CreatorVideo | null>(null);
  const [goalOverride, setGoalOverride] = useState<CreatorGoal | null>(null);
  const [supportOpen, setSupportOpen] = useState(false);
  const [hasVideo, setHasVideo] = useState(false);
  const goal = goalOverride ?? creatorProfile?.goal ?? null;

  useEffect(() => {
    const check = () => setHasVideo(Boolean(stream?.getVideoTracks().find((t) => t.readyState === 'live')));
    check();
    const tracks = stream?.getVideoTracks() ?? [];
    const cleanups = tracks.map((t) => {
      t.addEventListener('mute', check);
      t.addEventListener('unmute', check);
      return () => { t.removeEventListener('mute', check); t.removeEventListener('unmute', check); };
    });
    return () => cleanups.forEach((c) => c());
  }, [stream]);

  useEffect(() => {
    // Only initialize follow state from the server; never overwrite the
    // optimistic local state managed by toggleFollow().
    if (creatorProfile?.isFollowing !== undefined) setFollowing(Boolean(creatorProfile.isFollowing));
  }, [creatorProfile]);

  useEffect(() => {
    refetchGroups();
  }, [groupNonce, refetchGroups]);

  // Media is only ever mounted while the public stream is actually live:
  // private engagements and pauses show a status card instead of video. The
  // creator's presence status is GLOBAL ("private_group" while they host a
  // group), so it must NOT hide media inside the group room itself.
  const isGroupRoom = room?.type === 'private_group' || room?.type === 'paid_group';
  const mediaVisible = !!room && state === 'live' && (isGroupRoom || creatorMode === 'live');
  const connected = state !== 'reconnecting';
  const settling = state === 'connecting' || state === 'reconnecting';

  // A live WebRTC stream is consumed muted, so the large centre control is
  // the un-mute affordance rather than a play/pause a live stream can't use.
  useEffect(() => {
    const audio = stream?.getAudioTracks()[0];
    if (audio) audio.enabled = !muted;
  }, [stream, muted]);

  /**
   * Roster fallback for chat senders. A room message carries its own sender,
   * so this only matters for anything that arrives without one — and the
   * roster is just whoever is present right now, so it is a fallback, not
   * the source of truth.
   */
  const roster = useMemo(() => {
    const map = new Map<string, LiveChatIdentity>();
    if (room) {
      map.set(room.creatorId, {
        name: displayName(room.creator),
        avatarUrl: creatorProfile?.avatarUrl ?? room.creator.avatarUrl ?? null,
      });
    }
    for (const part of participants ?? []) {
      if (!map.has(part.user.id)) {
        map.set(part.user.id, { name: displayName(part.user), avatarUrl: part.user.avatarUrl });
      }
    }
    return map;
  }, [room, participants, creatorProfile?.avatarUrl]);

  /** Who a line is from, and which tier tints it. */
  const resolveSender = useCallback(
    (message: Message): { identity?: LiveChatIdentity; tier: LiveChatTier } => {
      const isCreator = !!room && message.senderId === room.creatorId;
      // A creator's picture lives on their CreatorProfile, not on the User row
      // the message carries, so the roster entry is the better avatar here.
      if (isCreator) {
        return { identity: roster.get(message.senderId), tier: 'creator' };
      }
      const sender = message.sender;
      if (sender) {
        return {
          // Only a real public name. Accounts that never set one are named by
          // the roster (which can still see their address) and otherwise left
          // for the component's neutral fallback — "Unknown" in a live room
          // reads as a fault rather than as anonymity.
          identity: sender.displayName?.trim()
            ? { name: sender.displayName.trim(), avatarUrl: sender.avatarUrl }
            : roster.get(message.senderId),
          tier: MODERATOR_ROLES.has(sender.role) ? 'moderator' : 'free',
        };
      }
      const fallback = roster.get(message.senderId);
      return fallback ? { identity: fallback, tier: 'free' } : { tier: 'free' };
    },
    [room, roster],
  );

  // The roster changes exactly when the viewer count does.
  useEffect(() => {
    const socket = getLiveSocket();
    const onRoster = () => refetchParticipants();
    socket.on('stream:viewer-count', onRoster);
    return () => {
      socket.off('stream:viewer-count', onRoster);
    };
  }, [refetchParticipants]);

  useEffect(() => {
    if (sessionEvent) setPendingSession(null);
  }, [sessionEvent]);

  // Joined private group that just ended: the backend resumed the creator's
  // public stream — return to it so the view continues seamlessly.
  useEffect(() => {
    if (state !== 'ended' || !room?.parentRoomId) return;
    toast('The private group ended — returning to the public stream.', 'info');
    navigate(`/live/${room.parentRoomId}`, { replace: true });
  }, [state, room?.parentRoomId, room, navigate, toast]);

  // Keep the newest line in view as the room talks.
  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [messages.length]);

  // Private-chat request lifecycle (accepted opens the DM thread).
  useEffect(() => {
    const socket = getLiveSocket();
    const onAccepted = (p: { conversationId?: string }) => {
      setChatRequestStatus('accepted');
      setChatRequestRow((prev) => (prev ? { ...prev, status: 'accepted' } : prev));
      if (p.conversationId) {
        toast('The creator accepted your chat request.', 'success');
        navigate(`/messages/${p.conversationId}`);
      }
    };
    const onDeclined = () => {
      setChatRequestStatus('declined');
      setChatRequestRow((prev) => (prev ? { ...prev, status: 'declined' } : prev));
      toast('The creator declined the chat request.', 'info');
    };
    socket.on('chat-request:accepted', onAccepted);
    socket.on('chat-request:declined', onDeclined);
    return () => {
      socket.off('chat-request:accepted', onAccepted);
      socket.off('chat-request:declined', onDeclined);
    };
  }, [navigate, setChatRequestRow, toast]);

  if (loading) return <Skeleton height={480} />;
  if (error) return <ErrorState message={error} retryLabel="Retry" onRetry={refetch} />;
  if (!room) return <ErrorState message="Room not found." />;

  const creatorId = room.creatorId;
  const creatorName = room.creator.displayName ?? room.creator.handle ?? room.creator.email ?? 'Creator';
  // The room payload's avatar is null for some accounts; the creator profile
  // is the authoritative one, so it is the fallback rather than a broken img.
  const creatorAvatar = creatorProfile?.avatarUrl ?? room.creator.avatarUrl ?? '';
  const liveGroups = (groups ?? []).filter((g) => g.status === 'live' || g.status === 'paused');
  const scheduledGroups = (groups ?? []).filter((g) => g.status === 'scheduled');
  const cheapestGroup = liveGroups.reduce<Room | null>(
    (best, g) => (best === null || g.priceTokens < best.priceTokens ? g : best),
    null,
  );
  const giftsEnabled = rates?.giftsEnabled !== false;

  function requireBalance(amountTokens: number): boolean {
    if (balance >= amountTokens) return true;
    setInsufficientPrice(amountTokens);
    setShowInsufficient(true);
    return false;
  }

  async function toggleFollow() {
    if (!creatorProfile) return;
    const next = !following;
    setFollowing(next);
    try {
      if (next) await usersApi.follow(creatorProfile.userId);
      else await usersApi.unfollow(creatorProfile.userId);
    } catch {
      setFollowing(!next);
      toast(next ? 'Could not follow this creator.' : 'Could not unfollow.', 'error');
    }
  }

  async function joinGroup(group: Room) {
    if (!requireBalance(group.priceTokens)) return;
    setJoining(group.id);
    try {
      await streamsApi.purchase(group.id);
      clearGroupInvite();
      navigate(`/live/${group.id}`);
    } catch {
      // The purchase can also fail server-side on a race with a concurrent
      // spend; re-run the balance check so the viewer sees the real cause.
      requireBalance(group.priceTokens);
    } finally {
      setJoining(null);
    }
  }

  function joinGroupById(groupId: string) {
    const group = (groups ?? []).find((g) => g.id === groupId);
    if (group) void joinGroup(group);
    else refetchGroups();
  }

  async function requestPrivate(kind: SessionKind) {
    if (creatorMode !== 'live') {
      toast('The creator is in a private session right now — try again soon.', 'info');
      return;
    }
    const rate = kind === 'video' ? (rates?.videoRatePerMinTokens ?? 0) : (rates?.voiceRatePerMinTokens ?? 0);
    if (rate <= 0) return;
    if (!requireBalance(rate)) return;
    setRequesting(kind);
    try {
      const session = await sessionsApi.request(creatorId, kind);
      setPendingSession({ id: session.id, type: kind });
      toast('Request sent — waiting for the creator to accept.', 'info');
    } catch (e) {
      if (e instanceof ApiClientError && e.code === 'INSUFFICIENT_BALANCE') {
        requireBalance(rate);
      } else if (e instanceof ApiClientError && e.code === 'ROOM_NOT_LIVE') {
        toast('Creator is not live right now.', 'error');
      } else {
        toast('Could not send request. Please try again.', 'error');
      }
    } finally {
      setRequesting(null);
    }
  }

  async function cancelPending() {
    if (!pendingSession) return;
    setCancelling(true);
    try {
      await sessionsApi.cancel(pendingSession.id);
      setPendingSession(null);
      toast('Request cancelled.', 'info');
    } catch {
      toast('Could not cancel request.', 'error');
    } finally {
      setCancelling(false);
    }
  }

  async function requestPrivateChat() {
    if (!creatorId || chatRequestStatus === 'requested') return;
    try {
      const row = await chatRequestsApi.request(creatorId);
      setChatRequestRow(row);
      setChatRequestStatus(row.status);
      toast('Chat request sent — the creator will respond.', 'info');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not send chat request.', 'error');
    }
  }

  async function openPrivateChat() {
    try {
      const conversation = await conversationsApi.open(creatorId);
      navigate(`/messages/${conversation.id}`);
    } catch {
      toast('Could not open the chat. Try again.', 'error');
    }
  }

  function submitMessage() {
    const message = draft.trim();
    if (!message) return;
    sendMessage(message);
    setDraft('');
  }

  async function sendTip(option: WatchGiftOption) {
    const isPreset = option.id.startsWith('custom:');
    if (!requireBalance(option.priceTokens)) return;
    setSendingGift(option.id);
    try {
      const res = await sendGift(isPreset ? null : option.id, isPreset ? option.priceTokens : undefined);
      if (res.ok) {
        setTray(null);
        return;
      }
      if ((res.error ?? '').toUpperCase().includes('BALANCE')) requireBalance(option.priceTokens);
      else toast(res.error ?? 'Could not send tip.', 'error');
    } finally {
      setSendingGift(null);
    }
  }

  const giftOptions: WatchGiftOption[] = giftsEnabled
    ? [
        ...(rates?.customTipAmounts ?? []).map((tip) => ({
          id: `custom:${tip.amountTokens}`,
          label: tip.label ?? `${tip.amountTokens} tokens`,
          icon: tip.iconUrl ?? '💠',
          priceTokens: tip.amountTokens,
        })),
        ...(giftCatalog ?? [])
          .filter(
            (g) => !rates?.enabledGiftIds || rates.enabledGiftIds.length === 0 || rates.enabledGiftIds.includes(g.id),
          )
          .slice(0, 12)
          .map((g) => ({ id: g.id, label: g.name, icon: g.iconUrl ?? '🎁', priceTokens: g.tokenPrice })),
      ]
    : [];

  const openProfile = () => navigate(`/creator/${room.creator.handle ?? creatorId}`);

  const openReport = (message: Message) => {
    setReportTarget(message.id);
    setReportOpen(true);
  };

  return (
    <div className="fl-watch">
      <div className="fl-watch__grid">
        {/* ---------------- Stage ---------------- */}
        <div className="fl-watch__stage">
          <div className="fl-watch__video">
            {mediaVisible ? (
              <>
                <VideoPlayer
                  stream={stream}
                  streamType="live"
                  controls="live"
                  muted={muted}
                  autoPlay
                  objectFit="cover"
                  onMutedChange={setMuted}
                />
                {!hasVideo && (
                  <div
                    className="fl-watch__no-video"
                    style={{
                      position: 'absolute',
                      inset: 0,
                      display: 'grid',
                      placeItems: 'center',
                      gap: 12,
                      background: 'rgba(0,0,0,0.35)',
                      color: '#fff',
                    }}
                  >
                    <Avatar src={creatorAvatar} alt={creatorName} size={84} status="live" />
                    <span className="fl-watch__no-video-label">Camera off</span>
                  </div>
                )}
              </>
            ) : null}
          </div>
          <div className="fl-watch__veil" aria-hidden="true" />

          {/* Transport is the player's job. Everything the stage draws over
              the frame is state, not a control: the status card below has
              nothing to click. */}
          {!mediaVisible ? (
            <div className="fl-watch__stage-center">
              <div style={{ textAlign: 'center', color: '#fff' }}>
                <p style={{ margin: 0, fontSize: 'var(--fl-font-lg)', fontWeight: 700 }}>
                  {modeHeadline(creatorMode, state)}
                </p>
                <p style={{ margin: '4px 0 0', color: 'var(--fl-watch-dim)', fontSize: 'var(--fl-font-xs)' }}>
                  Only the status is shown — the stream resumes shortly.
                </p>
              </div>
            </div>
          ) : settling ? (
            <div className="fl-watch__stage-center">
              <div style={{ display: 'grid', placeItems: 'center', gap: 'var(--fl-space-3)', color: '#fff' }}>
                <Spinner />
                <span style={{ fontSize: 'var(--fl-font-xs)' }}>Connecting to the stream…</span>
              </div>
            </div>
          ) : null}

          {/* Tip celebrations ride above the stage, below the controls. */}
          <div className="fl-tip-overlay" aria-live="polite">
            {tips.map((tip) => (
              <span
                key={tip.key}
                className="fl-tip-float"
                style={{
                  left: `${12 + ((tip.key.length * 37) % 64)}%`,
                  ['--fl-tip-scale' as string]: tip.amountTokens >= 500 ? 1.7 : tip.amountTokens >= 100 ? 1.3 : 1,
                }}
                onAnimationEnd={() => expireTip(tip.key)}
              >
                <span className="fl-tip-float__icon" aria-hidden>
                  {tip.iconUrl ?? '🎁'}
                </span>
                <span>
                  <strong>{tip.senderName}</strong> sent <strong>{tip.giftName}</strong> ·{' '}
                  <span className="fl-watch__num">{tip.amountTokens.toLocaleString()}</span>
                </span>
              </span>
            ))}
          </div>

          <div className="fl-watch__stage-top">
            <div className="fl-watch__creator-line">
              <button type="button" className="fl-watch__creator" onClick={openProfile}>
                <span className="fl-watch__creator-avatar">
                  <Avatar src={creatorAvatar} alt={creatorName} size={44} />
                  {state === 'live' ? <span className="fl-watch__live-dot" /> : null}
                </span>
                <span className="fl-watch__creator-copy">
                  <span className="fl-watch__creator-name">
                    {creatorName}
                    {creatorProfile?.verificationStatus === 'verified' ? (
                      <BadgeCheck
                        size={15}
                        strokeWidth={2.5}
                        className="fl-watch__verified"
                        aria-label="Verified creator"
                      />
                    ) : null}
                    {/* The pill carries the real stream state — the reference
                        shows a static "LIVE" here, but the viewer is better
                        served knowing when the room is paused or reconnecting. */}
                    <span
                      className={`fl-watch__pill fl-watch__pill--live${
                        state === 'live' ? '' : ' fl-watch__pill--idle'
                      }`}
                    >
                      {STREAM_PILL[state]}
                    </span>
                  </span>
                  <span className="fl-watch__creator-meta">
                    <span className="fl-watch__num">{viewerCount.toLocaleString()}</span> watching ·{' '}
                    <WatchElapsed startedAt={room.startedAt} live={state === 'live'} />
                  </span>
                </span>
              </button>

              <div className="fl-watch__stage-actions">
                {room.category ? (
                  <span className="fl-watch__pill">
                    {room.category.icon ? <span aria-hidden>{room.category.icon}</span> : null}
                    {room.category.name}
                  </span>
                ) : null}
                {creatorProfile ? (
                  <button
                    type="button"
                    className={`fl-watch__follow${following ? ' fl-watch__follow--on' : ''}`}
                    onClick={() => void toggleFollow()}
                  >
                    {following ? 'Following' : 'Follow'}
                  </button>
                ) : null}
              </div>
            </div>

            {creatorProfile ? (
              <WatchModulePanel
                creator={creatorProfile}
                title={room.title}
                onViewProfile={openProfile}
                onPlayVideo={setVideoPlaying}
              />
            ) : null}
          </div>
        </div>

        {/* ---------------- Chat ---------------- */}
        <aside className="fl-watch__chat" aria-label="Room chat">
          <div className="fl-watch__chat-head">
            <div className="fl-watch__chat-headline">
              <span>
                <MessagesSquare
                  size={16}
                  strokeWidth={2}
                  style={{ color: 'var(--fl-brand-300)', verticalAlign: '-3px' }}
                  aria-hidden="true"
                />{' '}
                Room
              </span>
              <span className={`fl-watch__chat-status${connected ? '' : ' fl-watch__chat-status--warn'}`}>
                {connected ? (
                  <Wifi size={12} strokeWidth={2} aria-hidden="true" />
                ) : (
                  <WifiOff size={12} strokeWidth={2} aria-hidden="true" />
                )}
                {connected ? 'Connection good' : 'Reconnecting'}
              </span>
            </div>
            <div className="fl-watch__chat-tabs" role="tablist" aria-label="Chat channels">
              <button
                type="button"
                role="tab"
                aria-selected={chatTab === 'public'}
                className={`fl-watch__chat-tab${chatTab === 'public' ? ' fl-watch__chat-tab--active' : ''}`}
                onClick={() => setChatTab('public')}
              >
                Public chat
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={chatTab === 'private'}
                disabled={chatRequestStatus === 'requested'}
                className={`fl-watch__chat-tab${chatTab === 'private' ? ' fl-watch__chat-tab--active' : ''}`}
                onClick={() => {
                  setChatTab('private');
                  if (chatRequestStatus === 'accepted') void openPrivateChat();
                  else if (chatRequestStatus !== 'requested') void requestPrivateChat();
                }}
              >
                {chatTab === 'private' ? (
                  <MessageSquareIcon size={13} strokeWidth={2} aria-hidden="true" />
                ) : null}
                {chatRequestStatus === 'accepted'
                  ? 'Open private chat'
                  : chatRequestStatus === 'requested'
                    ? 'Chat requested'
                    : chatRequestStatus === 'declined'
                      ? 'Request again'
                      : 'Private chat'}
                {chatRequestStatus === 'requested' ? (
                  <span className="fl-watch__chat-tab-tag">pending</span>
                ) : null}
              </button>
            </div>
          </div>

          <WatchTopTippers tippers={topTippers} />

          {pinnedMessage ? (
            <div className="fl-watch__pinned" role="status">
              <Pin size={13} strokeWidth={2} aria-hidden="true" />
              <span className="fl-watch__pinned-text">
                {pinnedMessage.kind === 'gift' ? 'A tip was pinned' : pinnedMessage.content}
              </span>
            </div>
          ) : null}

          <div className="fl-watch__messages" ref={listRef} role="log" aria-live="polite" aria-label="Messages">
            {messages.length === 0 ? (
              <p className="fl-watch__empty">Say hello to the room.</p>
            ) : (
              messages.map((m) => {
                const sender = resolveSender(m);
                return (
                  <LiveChatLine
                    key={m.id}
                    message={m}
                    tier={sender.tier}
                    own={m.senderId === user?.id}
                    identity={sender.identity}
                    onReport={openReport}
                  />
                );
              })
            )}
          </div>

          {tray === 'gift' ? (
            <WatchGiftTray options={giftOptions} disabled={sendingGift !== null} onSelect={(o) => void sendTip(o)} />
          ) : null}
          {tray === 'mode' ? (
            <WatchModeTray
              groupPriceTokens={cheapestGroup ? cheapestGroup.priceTokens : null}
              videoRatePerMin={rates?.videoRatePerMinTokens ?? 0}
              voiceRatePerMin={rates?.voiceRatePerMinTokens ?? 0}
              busy={requesting ?? (joining ? 'group' : null)}
              onGroup={() => {
                if (cheapestGroup) void joinGroup(cheapestGroup);
                else setGroupsOpen(true);
              }}
              onPrivateVideo={() => void requestPrivate('video')}
              onPrivateVoice={() => void requestPrivate('voice')}
            />
          ) : null}

          <div className="fl-watch__composer">
            <button
              type="button"
              className={`fl-watch__composer-btn fl-watch__composer-btn--gift${tray === 'gift' ? ' fl-watch__composer-btn--on' : ''}`}
              aria-label="Open gifts"
              aria-expanded={tray === 'gift'}
              title="Gifts"
              disabled={giftOptions.length === 0}
              onClick={() => setTray((t) => (t === 'gift' ? null : 'gift'))}
            >
              <GiftIcon size={18} strokeWidth={2} aria-hidden="true" />
            </button>
            <button
              type="button"
              className={`fl-watch__composer-btn fl-watch__composer-btn--mode${tray === 'mode' ? ' fl-watch__composer-btn--on' : ''}`}
              aria-label="Open private modes"
              aria-expanded={tray === 'mode'}
              title="Private modes"
              onClick={() => setTray((t) => (t === 'mode' ? null : 'mode'))}
            >
              <SlidersHorizontal size={18} strokeWidth={2} aria-hidden="true" />
            </button>
            <input
              className="fl-watch__composer-input"
              aria-label="Public message"
              placeholder="Say something nice..."
              value={draft}
              maxLength={500}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') submitMessage();
              }}
            />
            <button
              type="button"
              className="fl-watch__composer-btn fl-watch__composer-send"
              aria-label="Send message"
              title="Send message"
              disabled={!draft.trim()}
              onClick={submitMessage}
            >
              <SendHorizontal size={18} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>

          <div className="fl-watch__chat-foot">
            {pendingSession ? (
              <span role="status" style={{ color: 'var(--fl-brand-300)' }}>
                {pendingSession.type} request pending ·{' '}
                <button
                  type="button"
                  onClick={() => void cancelPending()}
                  style={{
                    border: 0,
                    background: 'transparent',
                    color: 'inherit',
                    font: 'inherit',
                    textDecoration: 'underline',
                    cursor: 'pointer',
                  }}
                >
                  {cancelling ? 'Cancelling…' : 'Cancel'}
                </button>
              </span>
            ) : scheduledGroups.length > 0 ? (
              <button
                type="button"
                onClick={() => setGroupsOpen(true)}
                style={{
                  border: 0,
                  background: 'transparent',
                  color: 'inherit',
                  font: 'inherit',
                  textDecoration: 'underline',
                  cursor: 'pointer',
                  padding: 0,
                }}
              >
                {scheduledGroups.length} group room{scheduledGroups.length > 1 ? 's' : ''} scheduled
              </button>
            ) : (
              <span>
                <span className="fl-watch__num">{balance.toLocaleString()}</span> tokens · use ⚑ on any message
                to report it.
              </span>
            )}
          </div>
        </aside>
      </div>

      {/* ---------------- Below the fold ---------------- */}
      <div className="fl-watch__below">
        <WatchRail
          title="Related live rooms"
          subtitle="More rooms live right now"
          listKey={`related:${room.id}`}
          items={relatedRooms}
          loading={related.loading}
          error={related.error}
          onRetry={related.refetch}
          emptyLabel="No other rooms are live yet."
          renderItem={(r) => <WatchRoomTile key={r.id} room={r} onClick={() => navigate(`/live/${r.id}`)} />}
        />

        <WatchRail
          title="Featured creators"
          subtitle="Creators you might enjoy"
          listKey="featured"
          items={featured.data?.items ?? []}
          loading={featured.loading}
          error={featured.error}
          onRetry={featured.refetch}
          emptyLabel="No creators to suggest yet."
          renderItem={(c: CreatorProfile) => (
            <WatchCreatorTile key={c.userId} creator={c} onClick={() => navigate(`/creator/${c.handle}`)} />
          )}
        />

        <WatchCategoryTiles
          groups={categories.data?.groups ?? []}
          loading={categories.loading}
          onSelect={(slug) => navigate(`/?category=${encodeURIComponent(slug)}`)}
        />
      </div>

      {/* ---------------- Dialogs ---------------- */}
      <InsufficientBalanceDialog
        open={showInsufficient}
        price={insufficientPrice}
        balance={balance}
        onClose={() => setShowInsufficient(false)}
        onAddBalance={() => {
          setShowInsufficient(false);
          navigate('/wallet?tab=add-funds');
        }}
      />

      <ReportDialog
        open={reportOpen}
        onClose={() => {
          setReportOpen(false);
          setReportTarget(null);
        }}
        targetType="message"
        targetLabel="this message"
        onSubmit={async (payload) => {
          if (!reportTarget) return;
          await reportsApi.create({ targetType: 'message', targetId: reportTarget, ...payload });
          toast('Report sent to our moderation team.', 'success');
        }}
      />

      <Modal open={Boolean(groupInvite)} onClose={clearGroupInvite} title="Private group">
        <div className="fl-stack">
          <span>
            {groupInvite?.scheduled
              ? 'A private group is scheduled to start soon.'
              : 'The creator started a private group.'}
          </span>
          {groupInvite && !groupInvite.scheduled ? (
            <Button loading={joining === groupInvite.groupId} onClick={() => joinGroupById(groupInvite.groupId)}>
              Join
              {groupInvite.priceTokens > 0 ? ` · ${groupInvite.priceTokens.toLocaleString()} tokens` : ''}
            </Button>
          ) : null}
          <Button variant="secondary" onClick={clearGroupInvite}>
            {groupInvite?.scheduled ? 'Got it' : 'Not now'}
          </Button>
        </div>
      </Modal>

      <Modal
        open={Boolean(sessionEvent)}
        onClose={clearSessionEvent}
        title={sessionEvent?.status === 'accepted' ? 'Request accepted' : 'Request declined'}
      >
        <div className="fl-stack">
          <span>
            {sessionEvent?.status === 'accepted'
              ? 'The creator accepted your request. Join the private session now.'
              : 'The creator declined your private session request.'}
          </span>
          {sessionEvent?.status === 'accepted' ? (
            <Button
              onClick={() => {
                const kind = sessionEvent.kind;
                const id = sessionEvent.sessionId;
                clearSessionEvent();
                navigate(`/session/${kind}/${id}`);
              }}
            >
              Join now
            </Button>
          ) : (
            <Button variant="secondary" onClick={clearSessionEvent}>
              Close
            </Button>
          )}
        </div>
      </Modal>

      <Modal open={groupsOpen} onClose={() => setGroupsOpen(false)} title="Group rooms">
        <div className="fl-stack">
          {liveGroups.length === 0 && scheduledGroups.length === 0 ? (
            <span className="fl-muted">No group rooms are available right now.</span>
          ) : null}
          {liveGroups.map((group) => (
            <div key={group.id} className="fl-toolbar">
              <span>Live · {group.priceTokens.toLocaleString()} tokens</span>
              <Button
                size="sm"
                loading={joining === group.id}
                onClick={() => {
                  setGroupsOpen(false);
                  void joinGroup(group);
                }}
              >
                Join
              </Button>
            </div>
          ))}
          {scheduledGroups.map((group) => (
            <div key={group.id} className="fl-toolbar">
              <span>
                Starts in{' '}
                {group.scheduledForAt ? <Countdown targetAt={group.scheduledForAt} onComplete={refetchGroups} /> : '—'}
              </span>
              <span className="fl-hint">{group.priceTokens.toLocaleString()} tokens</span>
            </div>
          ))}
        </div>
      </Modal>

      <Modal open={Boolean(videoPlaying)} onClose={() => setVideoPlaying(null)} title={videoPlaying?.title ?? 'Video'}>
        {videoPlaying ? (
          <div className="fl-stack">
            <VideoPlayer src={videoPlaying.url} streamType="on-demand" objectFit="contain" autoPlay />
            <p className="fl-muted" style={{ margin: 0 }}>
              {videoPlaying.views.toLocaleString()} views
            </p>
            {goal ? (
              <CreatorGoalBar
                heading="Current goal"
                label={goal.label}
                target={goal.target}
                raised={goal.raised}
                action={
                  <Button size="sm" onClick={() => setSupportOpen(true)}>
                    Support this goal
                  </Button>
                }
              />
            ) : null}
          </div>
        ) : null}
      </Modal>

      {goal && room ? (
        <GoalSupportDialog
          open={supportOpen}
          onClose={() => setSupportOpen(false)}
          creatorId={room.creatorId}
          creatorName={creatorName}
          goal={goal}
          onSupported={setGoalOverride}
        />
      ) : null}
    </div>
  );
}
