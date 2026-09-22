import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  CalendarPlus,
  Check,
  ChevronDown,
  CircleStop,
  DoorOpen,
  Maximize,
  Mic,
  MicOff,
  Minimize,
  MonitorPlay,
  Pause,
  PhoneIncoming,
  Pin,
  Play,
  RotateCcw,
  SendHorizontal,
  SlidersHorizontal,
  UserPlus,
  UsersRound,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import type { ChatRequest, Message } from '@friend-live/contracts';
import {
  Button,
  ChatMessage,
  CurrencyInput,
  IconButton,
  LiveRoomShell,
  Modal,
  Toggle,
  VideoSurface,
  useToast,
} from '@friend-live/ui';
import { useBroadcast } from '../broadcast/BroadcastContext';
import { useApi } from '../lib/useApi';
import { useAuth } from '../auth/AuthContext';
import { getLiveSocket, emitAck } from '../lib/liveSocket';
import { chatRequestsApi, giftsApi, studioApi } from '../api/resources';
import { DmChatModal } from '../components/DmChatModal';
import {
  ConsolePanels,
  ConsoleTabs,
  normalizeTab,
  type ConsoleTab,
} from '../components/ConsoleTabs';

function formatElapsed(from: string): string {
  const total = Math.max(0, Math.floor((Date.now() - new Date(from).getTime()) / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

export interface Tipper {
  senderId: string;
  senderName: string;
  totalTokens: number;
}

/** Session-scoped spend per user, aggregated from gift chat lines. */
function summarizeTippers(messages: Message[]): Tipper[] {
  const map = new Map<string, Tipper>();
  for (const m of messages) {
    if (m.kind !== 'gift') continue;
    let gift: { senderName?: string; amountTokens?: number } | null = null;
    try {
      gift = JSON.parse(m.content) as { senderName?: string; amountTokens?: number };
    } catch {
      // Legacy gift line without enrichment — still counts toward the user.
    }
    const entry = map.get(m.senderId) ?? {
      senderId: m.senderId,
      senderName: gift?.senderName ?? 'someone',
      totalTokens: 0,
    };
    entry.totalTokens += typeof gift?.amountTokens === 'number' ? gift.amountTokens : 0;
    if (gift?.senderName) entry.senderName = gift.senderName;
    map.set(m.senderId, entry);
  }
  return [...map.values()].sort((a, b) => b.totalTokens - a.totalTokens);
}

export function BroadcasterRoomPage() {
  const { roomId } = useParams<{ roomId: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = normalizeTab(searchParams.get('tab'));
  const { user } = useAuth();
  const {
    state,
    isPaused,
    viewerCount,
    messages,
    chatMessagesByRoom,
    sendMessage,
    joinChatRoom,
    leaveChatRoom,
    togglePause,
    micEnabled,
    cameraEnabled,
    toggleMic,
    toggleCamera,
    error,
    previewStream,
    start,
    stop,
    sessionRequest,
    clearSessionRequest,
    groupJoined,
    clearGroupJoined,
    switching,
  } = useBroadcast();
  const { toast } = useToast();
  const { data: ratesData, refetch: refetchRates } = useApi(() => studioApi.rates());
  const platformGifts = useApi(() => giftsApi.catalog(), []);
  const { data: room } = useApi(() => studioApi.room(roomId!), [roomId]);
  // Private CHAT requests (viewer asks to chat privately; separate from the
  // 1:1 video-call session flow which auto-pops its own modal).
  const {
    data: chatRequests,
    refetch: refetchChatRequests,
  } = useApi(() => chatRequestsApi.pending(), []);
  const { data: groups, refetch: refetchGroups, loading: groupsLoading } = useApi(
    () => studioApi.listGroups(roomId!),
    [roomId],
  );
  const [elapsed, setElapsed] = useState('00:00');
  const [draft, setDraft] = useState('');
  const [price, setPrice] = useState<number | null>(null);
  const [priceOpen, setPriceOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [groupError, setGroupError] = useState<string | null>(null);
  const [ending, setEnding] = useState(false);
  const [endingGroup, setEndingGroup] = useState(false);
  // Chat panel shown while broadcasting a private group: the group chat is
  // primary, the public chat stays available side by side.
  const [chatTab, setChatTab] = useState<'group' | 'public'>('group');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [requestsOpen, setRequestsOpen] = useState(false);
  const [openDm, setOpenDm] = useState<{ conversationId: string; label: string } | null>(null);
  const [tipsOpen, setTipsOpen] = useState(false);
  const [pinOpen, setPinOpen] = useState(false);
  // Pinned chat message per room (chat:pinned / chat:unpinned socket events).
  const [pinnedByRoom, setPinnedByRoom] = useState<Record<string, Message | null>>({});
  // Tip config draft: on/off plus creator-defined presets, saved via rates API.
  const [tipsDraft, setTipsDraft] = useState<{
    enabled: boolean;
    amounts: Array<{ amountTokens: number; label: string; icon?: string }>;
    /** Selected platform sticker ids; null = all enabled. */
    platformIds: string[] | null;
  } | null>(null);
  const [savingTips, setSavingTips] = useState(false);
  const [responding, setResponding] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const tippers = useMemo(() => summarizeTippers(messages), [messages]);

  // Track native fullscreen state so the Maximize/Minimize icon stays in sync
  // (Esc exits fullscreen without going through our toggler).
  useEffect(() => {
    const sync = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', sync);
    document.addEventListener('webkitfullscreenchange', sync);
    return () => {
      document.removeEventListener('fullscreenchange', sync);
      document.removeEventListener('webkitfullscreenchange', sync);
    };
  }, []);

  const toggleFullscreen = useCallback(() => {
    const doc = document as Document & {
      webkitFullscreenElement?: Element;
      webkitExitFullscreen?: () => void;
    };
    const stage = stageRef.current as (typeof stageRef.current & {
      webkitRequestFullscreen?: () => Promise<void>;
    }) | null;
    const active = Boolean(document.fullscreenElement ?? doc.webkitFullscreenElement);
    const request = stage?.requestFullscreen ?? stage?.webkitRequestFullscreen;
    const exit = document.exitFullscreen ?? doc.webkitExitFullscreen;
    try {
      if (active) {
        void exit?.call(document)?.catch?.(() => undefined);
      } else {
        void request?.call(stage)?.catch?.(() =>
          toast('Fullscreen was blocked by the browser.', 'error'),
        );
      }
    } catch {
      toast('Fullscreen is not available here.', 'error');
    }
  }, [toast]);

  // URL-based mode: the route's roomId IS the media room. `parentRoomId`
  // on the room data tells us we are broadcasting a private group.
  const inGroup = Boolean(room?.parentRoomId);
  const parentRoomId = room?.parentRoomId ?? null;

  // The public secondary chat is tracked per room by the broadcast context.
  const activeChatMessages =
    inGroup && chatTab === 'public' && parentRoomId
      ? (chatMessagesByRoom[parentRoomId] ?? [])
      : messages;

  const startedAt = room?.startedAt ?? null;
  useEffect(() => {
    if (!startedAt) return undefined;
    setElapsed(formatElapsed(startedAt));
    const id = setInterval(() => setElapsed(formatElapsed(startedAt)), 1000);
    return () => clearInterval(id);
  }, [startedAt]);

  // Bootstrap the broadcast exactly once on mount: the pipeline attaches to
  // this page's room (public room, or group room after the redirect), which
  // is the same code path as a manual page refresh.
  const bootstrappedRef = useRef(false);
  const startBroadcast = useCallback(() => {
    if (!roomId) return;
    void start(roomId, { video: true });
  }, [roomId, start]);

  useEffect(() => {
    if (bootstrappedRef.current || groupsLoading) return;
    bootstrappedRef.current = true;
    startBroadcast();
  }, [groupsLoading, startBroadcast]);

  const groupPrice = price ?? ratesData?.groupRoomPriceTokens ?? 100;

  // Auto-enter a scheduled group the moment it activates (refetch turns up a
  // live/paused child group on the public page) — same navigation flow the
  // "Private group" button uses. The provider is mounted above the routes,
  // so this can't double-fire: on the group page no child group exists.
  useEffect(() => {
    if (switching || endingGroup || creating || groupsLoading || ending) return;
    const liveGroup = (groups ?? []).find(
      (g) => g.status === 'live' || g.status === 'paused',
    );
    if (!liveGroup) return;
    navigate(`/live/${liveGroup.id}`);
  }, [groups, switching, endingGroup, creating, groupsLoading, ending, navigate]);

  // Refresh the groups strip when the backend announces/activates groups.
  useEffect(() => {
    const socket = getLiveSocket();
    const refetch = () => refetchGroups();
    socket.on('private-group:announced', refetch);
    socket.on('private-group:started', refetch);
    socket.on('private-group:cancelled', refetch);
    return () => {
      socket.off('private-group:announced', refetch);
      socket.off('private-group:started', refetch);
      socket.off('private-group:cancelled', refetch);
    };
  }, [refetchGroups]);

  // Group page: keep the creator's PUBLIC chat alive as a secondary chat so
  // both sides of the conversation are visible while broadcasting the group.
  useEffect(() => {
    if (!roomId || !inGroup || !parentRoomId) return;
    joinChatRoom(parentRoomId);
    return () => leaveChatRoom(parentRoomId);
  }, [roomId, inGroup, parentRoomId, joinChatRoom, leaveChatRoom]);

  // Pinned-message banner + live 1:1 request list. The server replays the
  // current pin on every stream:join, so refs above stay accurate after
  // reconnects without an extra fetch.
  useEffect(() => {
    const socket = getLiveSocket();
    const onPinned = (p: { roomId: string; message: Message }) =>
      setPinnedByRoom((prev) => ({ ...prev, [p.roomId]: p.message }));
    const onUnpinned = (p: { roomId: string }) =>
      setPinnedByRoom((prev) => ({ ...prev, [p.roomId]: null }));
    socket.on('chat:pinned', onPinned);
    socket.on('chat:unpinned', onUnpinned);
    const refetchChat = () => refetchChatRequests();
    socket.on('chat-request:incoming', refetchChat);
    socket.on('chat-request:accepted', refetchChat);
    socket.on('chat-request:declined', refetchChat);
    // Safety net: a light poll keeps the badge accurate even if a socket
    // event is missed while the tab is asleep.
    const poll = setInterval(refetchChat, 15000);
    return () => {
      socket.off('chat:pinned', onPinned);
      socket.off('chat:unpinned', onUnpinned);
      socket.off('chat-request:incoming', refetchChat);
      socket.off('chat-request:accepted', refetchChat);
      socket.off('chat-request:declined', refetchChat);
      clearInterval(poll);
    };
  }, [refetchChatRequests]);

  // The chat this panel is currently bound to (public, or the group's
  // public secondary chat while broadcasting a private group).
  const chatTargetRoom = inGroup && chatTab === 'public' ? (parentRoomId ?? roomId) : roomId;
  const pinnedMessage = chatTargetRoom ? (pinnedByRoom[chatTargetRoom] ?? null) : null;

  async function startGroup(schedule: boolean) {
    setCreating(true);
    setGroupError(null);
    try {
      const group = await studioApi.createGroup(roomId!, { priceTokens: groupPrice, schedule });
      setPriceOpen(false);
      if (schedule) {
        // Scheduled: the room page picks it up when activation day arrives.
        refetchGroups();
      } else {
        // Live group: URL handoff. The group page's boot attaches the
        // pipeline to the group room (the same proven path as a refresh),
        // while the backend already paused the public room via createGroup.
        navigate(`/live/${group.id}`);
      }
    } catch (e) {
      setGroupError(e instanceof Error ? e.message : 'Could not start group.');
    } finally {
      setCreating(false);
    }
  }

  async function endGroup() {
    if (endingGroup || !roomId || !parentRoomId) return;
    setEndingGroup(true);
    try {
      await studioApi.endStream(roomId);
      // The backend ends the group and resumes the public room (resume +
      // producer re-fan-out). The public room page's boot then re-attaches
      // the pipeline to the public router — no refresh needed.
      toast('Private group ended — you are back on your public stream.', 'success');
      navigate(`/live/${parentRoomId}`);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not end the group.', 'error');
    } finally {
      setEndingGroup(false);
    }
  }

  async function cancelGroup(groupId: string) {
    await studioApi.cancelGroup(roomId!, groupId);
    refetchGroups();
  }

  async function endStream() {
    if (!roomId || ending) return;
    setEnding(true);
    try {
      await studioApi.endStream(roomId);
      try {
        await stop();
      } catch {
        // The server is already ended; local media cleanup should not block navigation.
      }
      toast('Broadcast ended.', 'success');
      navigate('/');
    } catch (err) {
      setEnding(false);
      toast(err instanceof Error ? err.message : 'Could not end broadcast.', 'error');
    }
  }

  async function respondToSession(sessionId: string, accept: boolean, targetRoomId?: string) {
    setResponding(true);
    try {
      await (accept ? studioApi.acceptSession(sessionId) : studioApi.declineSession(sessionId));
      toast(accept ? 'Session accepted.' : 'Session declined.', accept ? 'success' : 'info');
      if (accept) navigate(`/live/${targetRoomId ?? roomId}/session/${sessionId}`);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not respond to request.', 'error');
    } finally {
      setResponding(false);
    }
  }

  /** Accept a private CHAT request and jump straight into the DM thread. */
  async function answerChatRequest(request: ChatRequest, accept: boolean) {
    try {
      const res = accept
        ? await chatRequestsApi.accept(request.id)
        : await chatRequestsApi.decline(request.id);
      if (accept && res.conversationId) {
        setOpenDm({
          conversationId: res.conversationId,
          label: request.viewer?.displayName || request.viewer?.email || 'viewer',
        });
      }
      toast(
        accept ? 'Private chat accepted — open the chat window.' : 'Chat request declined.',
        accept ? 'success' : 'info',
      );
      void refetchChatRequests();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not respond to chat request.', 'error');
    }
  }

  function openTips() {
    const options = 'customTipAmounts' in (ratesData ?? {}) ? (ratesData!.customTipAmounts ?? []) : [];
    // Server returns `null` when the creator never curated the platform
    // stickers — that means ALL admin-defined options are enabled.
    const selected = (ratesData as { enabledGiftIds?: string[] | null } | null)?.enabledGiftIds ?? null;
    setTipsDraft({
      enabled: ratesData?.giftsEnabled ?? true,
      amounts: options.map((t) => ({
        amountTokens: t.amountTokens,
        label: t.label ?? '',
        icon: t.iconUrl ?? '',
      })),
      platformIds: selected,
    });
    setTipsOpen(true);
  }

  async function saveTips() {
    if (!tipsDraft || savingTips) return;
    const amounts = tipsDraft.amounts
      .filter((t) => t.amountTokens > 0)
      .map((t) => ({
        amountTokens: Math.round(t.amountTokens),
        label: t.label.trim() || undefined,
        iconUrl: t.icon?.trim() || undefined,
      }))
      .sort((a, b) => a.amountTokens - b.amountTokens);
    const deduped = amounts.filter((t, i) => i === 0 || amounts[i - 1]!.amountTokens !== t.amountTokens);
    setSavingTips(true);
    try {
      await studioApi.updateRates({
        giftsEnabled: tipsDraft.enabled,
        customTipAmounts: deduped,
        enabledGiftIds: tipsDraft.platformIds ?? null,
      });
      refetchRates();
      setTipsOpen(false);
      toast('Tipping settings saved.', 'success');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not save tip settings.', 'error');
    } finally {
      setSavingTips(false);
    }
  }

  /** Pin a chosen message of the active chat (server echoes chat:pinned). */
  async function pinMessage(messageId: string) {
    const target = chatTargetRoom;
    if (!target) return;
    const res = await emitAck<{ message: Message }>(getLiveSocket(), 'chat:pin', {
      roomId: target,
      messageId,
    }).catch(() => null);
    if (!res) {
      toast('Could not pin message.', 'error');
      return;
    }
    setPinnedByRoom((prev) => ({ ...prev, [target]: res.message }));
    setPinOpen(false);
    toast('Message pinned.', 'success');
  }

  async function unpinMessage() {
    const target = chatTargetRoom;
    if (!target) return;
    const res = await emitAck<unknown>(getLiveSocket(), 'chat:unpin', { roomId: target }).catch(
      () => null,
    );
    if (res === null) {
      toast('Could not unpin message.', 'error');
      return;
    }
    setPinnedByRoom((prev) => ({ ...prev, [target]: null }));
    toast('Message unpinned.', 'info');
  }

  function submitMessage() {
    const message = draft.trim();
    if (!message) return;
    const target = inGroup && chatTab === 'public' ? (parentRoomId ?? undefined) : undefined;
    sendMessage(message, target);
    setDraft('');
  }

  return (
    <div className="fl-live-room studio-live-page">
      {error ? (
        <div className="studio-live-error" role="alert">
          <span>{error}</span>
          <Button
            size="sm"
            variant="secondary"
            onClick={startBroadcast}
          >
            <RotateCcw size={13} strokeWidth={2} aria-hidden="true" /> Retry
          </Button>
        </div>
      ) : null}

      <div className="fl-live-room__main studio-live-main">
        <section className="fl-live-room__media-column studio-live-media-column">
          <div className="studio-stage" ref={stageRef}>
            <LiveRoomShell
              state={state}
              title={room?.title ?? 'Broadcast'}
              viewerCount={viewerCount}
              elapsed={elapsed}
              connectionHealth={state === 'reconnecting' ? 'recovering' : 'good'}
            >
              <VideoSurface stream={previewStream} muted />
            </LiveRoomShell>
            <div className="studio-stage-console">
              <Button size="sm" variant="secondary" onClick={() => navigate('/')}>
                <MonitorPlay size={14} strokeWidth={1.8} aria-hidden="true" /> Console
              </Button>
            </div>
            <div className="studio-media-controls" role="toolbar" aria-label="Video controls">
              <IconButton
                label={micEnabled ? 'Mute microphone' : 'Unmute microphone'}
                active={micEnabled}
                onClick={toggleMic}
              >
                {micEnabled ? (
                  <Mic size={15} strokeWidth={2} aria-hidden="true" />
                ) : (
                  <MicOff size={15} strokeWidth={2} aria-hidden="true" />
                )}
              </IconButton>
              <IconButton
                label={cameraEnabled ? 'Turn camera off' : 'Turn camera on'}
                active={cameraEnabled}
                onClick={toggleCamera}
              >
                {cameraEnabled ? (
                  <Video size={15} strokeWidth={2} aria-hidden="true" />
                ) : (
                  <VideoOff size={15} strokeWidth={2} aria-hidden="true" />
                )}
              </IconButton>
              <IconButton
                label={isPaused ? 'Resume broadcast' : 'Pause broadcast'}
                active={isPaused}
                onClick={togglePause}
              >
                {isPaused ? (
                  <Play size={15} strokeWidth={2} aria-hidden="true" />
                ) : (
                  <Pause size={15} strokeWidth={2} aria-hidden="true" />
                )}
              </IconButton>
              <IconButton
                label={isFullscreen ? 'Minimize' : 'Maximize'}
                onClick={toggleFullscreen}
              >
                {isFullscreen ? (
                  <Minimize size={15} strokeWidth={2} aria-hidden="true" />
                ) : (
                  <Maximize size={15} strokeWidth={2} aria-hidden="true" />
                )}
              </IconButton>
              {inGroup ? (
                <IconButton
                  label="End group"
                  danger
                  disabled={endingGroup}
                  onClick={() => void endGroup()}
                >
                  <CircleStop size={15} strokeWidth={2} aria-hidden="true" />
                </IconButton>
              ) : (
                <IconButton
                  label="End stream"
                  danger
                  disabled={ending}
                  onClick={() => void endStream()}
                >
                  <CircleStop size={15} strokeWidth={2} aria-hidden="true" />
                </IconButton>
              )}
            </div>
          </div>

          {!inGroup ? (
            <div className="studio-dock" role="toolbar" aria-label="Broadcast controls">
              <Button
                size="sm"
                variant="ghost"
                onClick={() => startGroup(true)}
                loading={creating}
              >
                <CalendarPlus size={14} strokeWidth={1.8} aria-hidden="true" /> Schedule group
              </Button>
              <div className="studio-dock__split">
                <Button
                  size="sm"
                  className="studio-dock__group-btn"
                  onClick={() => startGroup(false)}
                  loading={creating}
                >
                  <UsersRound size={14} strokeWidth={1.8} aria-hidden="true" /> Private group ·{' '}
                  {groupPrice.toLocaleString()} tokens
                </Button>
                <button
                  type="button"
                  className="studio-dock__caret"
                  aria-expanded={priceOpen}
                  aria-label="Adjust group price"
                  onClick={() => setPriceOpen((v) => !v)}
                >
                  <ChevronDown size={14} strokeWidth={2} aria-hidden="true" />
                </button>
              </div>
            </div>
          ) : null}

          {!inGroup && priceOpen ? (
            <div className="studio-price-pop">
              <CurrencyInput
                label="Entry price for the next group"
                currency="tokens"
                value={groupPrice}
                min={1}
                onChange={setPrice}
              />
              <Button size="sm" variant="secondary" onClick={() => setPriceOpen(false)}>
                Done
              </Button>
            </div>
          ) : null}

          {groupError ? (
            <p className="fl-error" role="alert">
              {groupError}
            </p>
          ) : null}

          {!inGroup && (groups ?? []).length > 0 ? (
            <div className="studio-groups-strip" aria-label="Private group rooms">
              {(groups ?? []).map((group) => (
                <div
                  key={group.id}
                  className={`studio-group-chip${group.status === 'live' ? ' is-live' : ''}`}
                  title={group.status}
                >
                  <DoorOpen size={13} strokeWidth={1.8} aria-hidden="true" />
                  <span>{group.priceTokens.toLocaleString()} tokens</span>
                  <span className="studio-group-chip__count">
                    {group.participantLimit > 0
                      ? `${group.currentParticipants}/${group.participantLimit}`
                      : `${group.currentParticipants} joined`}
                  </span>
                  {group.status === 'live' ? (
                    <button type="button" onClick={() => navigate(`/live/${group.id}`)}>
                      Enter
                      <PhoneIncoming size={12} strokeWidth={2} aria-hidden="true" />
                    </button>
                  ) : null}
                  {group.status === 'scheduled' ? (
                    <button
                      type="button"
                      className="studio-group-chip__cancel"
                      aria-label="Cancel scheduled group"
                      onClick={() => void cancelGroup(group.id)}
                    >
                      <X size={13} strokeWidth={2} aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
              ))}
            </div>
          ) : null}
        </section>

        <aside className="fl-live-room__chat-column studio-live-chat-column">
          <div className="fl-live-room__chat-header studio-live-chat-header">
            <div className="fl-live-room__chat-tabs studio-chat-tabs">
              <button
                className="fl-live-room__chip studio-chat-tip"
                type="button"
                onClick={openTips}
                title="Configure tips"
              >
                <SlidersHorizontal size={12} strokeWidth={1.8} aria-hidden="true" /> Tips
              </button>
              {inGroup ? (
                <>
                  <button
                    className={`fl-live-room__chip${chatTab === 'group' ? ' fl-live-room__chip--active' : ''}`}
                    type="button"
                    onClick={() => setChatTab('group')}
                  >
                    Group chat
                  </button>
                  <button
                    className={`fl-live-room__chip${chatTab === 'public' ? ' fl-live-room__chip--active' : ''}`}
                    type="button"
                    onClick={() => setChatTab('public')}
                  >
                    Public chat
                  </button>
                </>
              ) : (
                <button className="fl-live-room__chip fl-live-room__chip--active" type="button">
                  Public chat
                </button>
              )}
              <button
                className={`fl-live-room__chip studio-chat-requests${(chatRequests?.length ?? 0) > 0 ? ' fl-live-room__chip--active' : ''}`}
                type="button"
                onClick={() => {
                  setRequestsOpen(true);
                  refetchChatRequests();
                }}
                title="Private chat requests"
              >
                <PhoneIncoming size={12} strokeWidth={1.8} aria-hidden="true" /> Chat
                {chatRequests && chatRequests.length > 0 ? (
                  <span className="studio-chat-requests__badge">{chatRequests.length}</span>
                ) : null}
              </button>
            </div>
            <span className="fl-hint">Creator view</span>
          </div>
          <div className="fl-live-room__chat-panel studio-live-chat-panel">
            {tippers.length > 0 ? (
              <div className="studio-tippers" aria-label="Tips this session">
                <strong>💎 Tippers this session</strong>
                <div className="studio-tippers__list">
                  {tippers.map((t, i) => (
                    <span key={t.senderId} className="studio-tippers__row">
                      <span className="studio-tippers__who">
                        {['🥇', '🥈', '🥉'][i] ?? '💠'} {t.senderName}
                      </span>
                      <span className="studio-tippers__amount">
                        {t.totalTokens.toLocaleString()} tokens
                      </span>
                    </span>
                  ))}
                </div>
              </div>
            ) : null}
            <div
              className="fl-card__body fl-toolbar"
              style={{ borderBottom: '1px solid var(--fl-neutral-200)' }}
            >
              <strong>{inGroup ? (chatTab === 'group' ? 'Group messages' : 'Public room messages') : 'Room messages'}</strong>
              <Button size="sm" variant="ghost" onClick={() => setPinOpen(true)} disabled={activeChatMessages.length === 0}>
                <Pin size={13} strokeWidth={1.8} aria-hidden="true" /> Pin
              </Button>
            </div>
            {pinnedMessage ? (
              <div className="studio-pinned-banner" role="status">
                <Pin size={13} strokeWidth={1.8} aria-hidden="true" />
                <span className="studio-pinned-banner__text">
                  {pinnedMessage.kind === 'gift'
                    ? 'A tip was pinned'
                    : pinnedMessage.content}
                </span>
                <button
                  type="button"
                  className="studio-pinned-banner__unpin"
                  aria-label="Unpin message"
                  onClick={() => void unpinMessage()}
                >
                  <X size={13} strokeWidth={2} aria-hidden="true" />
                </button>
              </div>
            ) : null}
            <div className="fl-live-room__chat-list fl-chat">
              {activeChatMessages.length === 0 ? (
                <span className="fl-hint">No messages yet.</span>
              ) : (
                activeChatMessages.map((m) => (
                  <ChatMessage key={m.id} message={m} own={m.senderId === user?.id} />
                ))
              )}
            </div>
            <div className="fl-live-room__chat-composer">
              <input
                className="fl-input"
                aria-label="Broadcast message"
                placeholder={
                  inGroup && chatTab === 'public' ? 'Reply in public chat...' : 'Message viewers...'
                }
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') submitMessage();
                }}
              />
              <Button
                size="sm"
                onClick={submitMessage}
                disabled={!draft.trim()}
                aria-label="Send message"
              >
                <SendHorizontal size={14} strokeWidth={2} aria-hidden="true" />
              </Button>
            </div>
          </div>
        </aside>
      </div>

      <div className="studio-live-controls">
        <ConsoleTabs
          value={tab}
          onChange={(next: ConsoleTab) =>
            setSearchParams(next === 'details' ? {} : { tab: next }, { replace: true })
          }
        />
        <ConsolePanels tab={tab} />
      </div>

      {/* 1:1 VIDEO-CALL requests auto-pop when a viewer asks to go private. */}
      <Modal
        open={Boolean(sessionRequest)}
        onClose={() => clearSessionRequest()}
        title="Private call request"
      >
        <div className="fl-stack">
          <span className="studio-modal-lead">
            <PhoneIncoming size={16} strokeWidth={1.8} aria-hidden="true" /> A viewer wants a
            private {sessionRequest?.type} call.
          </span>
          <div className="fl-row" style={{ justifyContent: 'flex-end', gap: 'var(--fl-space-2)' }}>
            <Button
              variant="secondary"
              loading={responding}
              onClick={() => clearSessionRequest()}
            >
              <X size={14} strokeWidth={2} aria-hidden="true" /> Later
            </Button>
            <Button loading={responding} onClick={() => respondToSession(sessionRequest!.sessionId, true)}>
              <Check size={14} strokeWidth={2} aria-hidden="true" /> Accept
            </Button>
          </div>
        </div>
      </Modal>

      {/* Private CHAT requests (chat invite, not a video call). */}
      <Modal open={requestsOpen} onClose={() => setRequestsOpen(false)} title="Private chat requests">
        <div className="fl-stack">
          {(chatRequests ?? []).length === 0 ? (
            <span className="fl-hint">
              No pending chat requests. When a viewer asks to chat privately, it appears here.
            </span>
          ) : (
            (chatRequests ?? []).map((req) => (
              <div key={req.id} className="studio-request-row">
                <div className="studio-request-row__info">
                  <strong>{req.viewer?.displayName || req.viewer?.email}</strong>
                  <span>Wants to chat privately · {new Date(req.createdAt).toLocaleTimeString()}</span>
                </div>
                <div className="fl-row" style={{ gap: 'var(--fl-space-2)' }}>
                  <Button size="sm" variant="secondary" onClick={() => void answerChatRequest(req, false)}>
                    <X size={13} strokeWidth={2} aria-hidden="true" /> Decline
                  </Button>
                  <Button size="sm" onClick={() => void answerChatRequest(req, true)}>
                    <Check size={13} strokeWidth={2} aria-hidden="true" /> Accept & chat
                  </Button>
                </div>
              </div>
            ))
          )}
          {openDm ? null : (
            <span className="fl-hint">Tip: accepting opens a direct chat window with the viewer.</span>
          )}
        </div>
      </Modal>

      <DmChatModal
        conversationId={openDm?.conversationId ?? null}
        peerLabel={openDm?.label ?? 'viewer'}
        onClose={() => setOpenDm(null)}
      />

      <Modal open={tipsOpen} onClose={() => setTipsOpen(false)} title="Tip settings">
        {tipsDraft ? (
          <div className="fl-stack">
            <span className="studio-modal-lead">Control tipping while you are live.</span>
            <label className="fl-row" style={{ gap: 'var(--fl-space-2)', alignItems: 'center' }}>
              <Toggle
                checked={tipsDraft.enabled}
                onChange={(enabled) => setTipsDraft((d) => (d ? { ...d, enabled } : d))}
              />
              <span style={{ fontSize: 'var(--fl-font-sm)' }}>Allow tips (gifts) from viewers</span>
            </label>
            <strong style={{ fontSize: 'var(--fl-font-sm)' }}>Platform stickers (set by admin)</strong>
            <span className="fl-hint">Standard tip options added by our team — toggle the ones you want to offer. Viewers send these as chat stickers.</span>
            {(platformGifts.data ?? []).map((gift) => {
              const all = tipsDraft.platformIds === null;
              const checked = all || (tipsDraft.platformIds?.includes(gift.id) ?? false);
              return (
                <label key={gift.id} className="studio-platform-gift-row">
                  <span aria-hidden style={{ fontSize: 20 }}>{gift.iconUrl ?? '🎁'}</span>
                  <span className="studio-platform-gift-row__name">
                    <strong>{gift.name}</strong>
                    <span>{gift.tokenPrice} tokens</span>
                  </span>
                  <Toggle
                    checked={checked}
                    onChange={(on) =>
                      setTipsDraft((d) => {
                        if (!d) return d;
                        const current = d.platformIds
                          ? [...d.platformIds]
                          : (platformGifts.data ?? []).map((g) => g.id);
                        const next = on
                          ? [...new Set([...current, gift.id])]
                          : current.filter((id) => id !== gift.id);
                        return { ...d, platformIds: next };
                      })
                    }
                  />
                </label>
              );
            })}
            <strong style={{ fontSize: 'var(--fl-font-sm)' }}>Custom tip amounts (your own)</strong>
            <span className="fl-hint">One-tap presets viewers see in your room. Empty list keeps only the standard gift catalogue.</span>
            {tipsDraft.amounts.map((t, i) => (
              <div key={i} className="studio-tip-row">
                <input
                  className="fl-input studio-tip-row__sticker"
                  placeholder="Sticker (ex. 🌹)"
                  maxLength={8}
                  value={t.icon ?? ''}
                  onChange={(e) =>
                    setTipsDraft((d) =>
                      d
                        ? {
                            ...d,
                            amounts: d.amounts.map((x, xi) => (xi === i ? { ...x, icon: e.target.value } : x)),
                          }
                        : d,
                    )
                  }
                />
                <CurrencyInput
                  currency="tokens"
                  value={t.amountTokens}
                  min={1}
                  aria-label={`Tip ${i + 1} amount`}
                  onChange={(amountTokens) =>
                    setTipsDraft((d) =>
                      d
                        ? {
                            ...d,
                            amounts: d.amounts.map((x, xi) => (xi === i ? { ...x, amountTokens } : x)),
                          }
                        : d,
                    )
                  }
                />
                <input
                  className="fl-input"
                  placeholder="Label (e.g. Nice)"
                  maxLength={24}
                  value={t.label}
                  onChange={(e) =>
                    setTipsDraft((d) =>
                      d
                        ? {
                            ...d,
                            amounts: d.amounts.map((x, xi) => (xi === i ? { ...x, label: e.target.value } : x)),
                          }
                        : d,
                    )
                  }
                />
                <button
                  type="button"
                  className="studio-tip-row__remove"
                  aria-label="Remove tip amount"
                  onClick={() => setTipsDraft((d) => (d ? { ...d, amounts: d.amounts.filter((_, xi) => xi !== i) } : d))}
                >
                  <X size={13} strokeWidth={2} aria-hidden="true" />
                </button>
              </div>
            ))}
            <div className="fl-row" style={{ gap: 'var(--fl-space-2)' }}>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setTipsDraft((d) => (d ? { ...d, amounts: [...d.amounts, { amountTokens: 50, label: '', icon: '' }] } : d))}
                disabled={tipsDraft.amounts.length >= 8}
              >
                Add amount
              </Button>
            </div>
            <div className="fl-row" style={{ justifyContent: 'flex-end' }}>
              <Button variant="secondary" onClick={() => setTipsOpen(false)}>
                Cancel
              </Button>
              <Button loading={savingTips} onClick={() => void saveTips()}>
                Save changes
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal open={pinOpen} onClose={() => setPinOpen(false)} title="Pin a message">
        <div className="fl-stack studio-pin-list">
          <span className="fl-hint">Choose a message from the active chat to pin at the top for everyone.</span>
          {activeChatMessages
            .slice(-15)
            .reverse()
            .map((m) => (
              <button
                key={m.id}
                type="button"
                className="studio-pin-row"
                onClick={() => void pinMessage(m.id)}
              >
                <strong>{m.kind === 'gift' ? '💎 tip' : m.senderId === user?.id ? 'You' : m.senderId.slice(0, 8)}</strong>
                <span>
                  {m.kind === 'gift'
                    ? 'sent a tip'
                    : m.content.length > 60
                      ? `${m.content.slice(0, 60)}…`
                      : m.content}
                </span>
              </button>
            ))}
        </div>
      </Modal>

      <Modal open={Boolean(groupJoined)} onClose={clearGroupJoined} title="Group join">
        <div className="fl-stack">
          <span className="studio-modal-lead">
            <UserPlus size={16} strokeWidth={1.8} aria-hidden="true" /> A viewer joined your private
            group.
          </span>
          <Button variant="secondary" onClick={clearGroupJoined}>
            Got it
          </Button>
        </div>
      </Modal>
    </div>
  );
}
