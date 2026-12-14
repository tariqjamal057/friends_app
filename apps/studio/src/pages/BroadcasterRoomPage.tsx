import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Check, PhoneIncoming, RotateCcw, UserPlus, X } from 'lucide-react';
import type { ChatRequest, Message } from '@friend-live/contracts';
import { Button, Modal, Toggle, CurrencyInput, useToast } from '@friend-live/ui';
import { useBroadcast } from '../broadcast/BroadcastContext';
import { useApi } from '../lib/useApi';
import { useAuth } from '../auth/AuthContext';
import { getLiveSocket, emitAck } from '../lib/liveSocket';
import { chatRequestsApi, giftsApi, studioApi } from '../api/resources';
import { DmChatModal } from '../components/DmChatModal';
import { LiveStage } from '../components/live/LiveStage';
import { LiveChatColumn, type ChatTab } from '../components/live/LiveChatColumn';
import { StudioDock, type GroupChip } from '../components/live/StudioDock';
import { CreatorViewPanel } from '../components/live/CreatorViewPanel';
import { TipActivityPanel } from '../components/live/TipActivityPanel';
import { ShowSettings, normalizeShowTab, type ShowTab } from '../components/ShowSettings';

const CHAT_TABS: ChatTab[] = ['tips', 'group', 'public', 'requests', 'creator'];

/** Guards the `?chat=` param — an unknown value falls back to public chat. */
function normalizeChatTab(value: string | null): ChatTab {
  return CHAT_TABS.includes(value as ChatTab) ? (value as ChatTab) : 'public';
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
  if (!roomId) {
    // No room in URL — nothing to boot. Render an empty shell so the rest of
    // the page doesn't crash trying to fetch /streams/undefined.
    return null;
  }
  // Two independent axes: which chat the deck is showing, and which settings
  // tab is open below it. Both live in the URL so a reload — or a shared
  // link — lands on the same view.
  const chatTab: ChatTab = normalizeChatTab(searchParams.get('chat'));
  const showTab = normalizeShowTab(searchParams.get('settings'));
  const { user } = useAuth();
  const {
    state,
    switching,
    isPaused,
    viewerCount,
    messages,
    chatMessagesByRoom,
    participants,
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
    sessionRequest,
    clearSessionRequest,
    groupJoined,
    clearGroupJoined,
  } = useBroadcast();
  const { toast } = useToast();
  const { data: overview } = useApi(() => studioApi.overview());
  const { data: ratesData, refetch: refetchRates } = useApi(() => studioApi.rates());
  const { data: settings } = useApi(() => studioApi.showSettings());
  const platformGifts = useApi(() => giftsApi.catalog(), []);
  const { data: room } = useApi(() => studioApi.room(roomId!), [roomId]);
  const { data: chatRequests, refetch: refetchChatRequests } = useApi(
    () => chatRequestsApi.pending(),
    [],
  );
  const { data: groups, refetch: refetchGroups, loading: groupsLoading } = useApi(
    () => studioApi.listGroups(roomId!),
    [roomId],
  );

  const [draft, setDraft] = useState('');
  const [consoleOpen, setConsoleOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [price, setPrice] = useState<number | null>(null);
  const [priceOpen, setPriceOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [groupError, setGroupError] = useState<string | null>(null);
  const [endingGroup, setEndingGroup] = useState(false);
  const [requestsOpen, setRequestsOpen] = useState(false);
  const [pinOpen, setPinOpen] = useState(false);
  const [openDm, setOpenDm] = useState<{ conversationId: string; label: string } | null>(null);
  const [tipsOpen, setTipsOpen] = useState(false);
  const [pinnedByRoom, setPinnedByRoom] = useState<Record<string, Message | null>>({});
  const [responding, setResponding] = useState(false);
  const [tipsDraft, setTipsDraft] = useState<{
    enabled: boolean;
    amounts: Array<{ amountTokens: number; label: string; icon?: string }>;
    platformIds: string[] | null;
  } | null>(null);
  const [savingTips, setSavingTips] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);

  /** Switch one axis of the URL without dropping the other. */
  const setParam = useCallback(
    (key: 'chat' | 'settings', value: string) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set(key, value);
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const tippers = useMemo(() => summarizeTippers(messages), [messages]);
  const sessionTokens = useMemo(
    () => tippers.reduce((sum, t) => sum + t.totalTokens, 0),
    [tippers],
  );

  // Track native fullscreen so the icon stays in sync (Esc leaves fullscreen
  // without going through our toggler).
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

  // A creator broadcasting a group lands on the group chat first — it is
  // the room they are actually in.
  useEffect(() => {
    if (inGroup && chatTab === 'public') setParam('chat', 'group');
  }, [inGroup, chatTab, setParam]);

  const activeChatMessages =
    inGroup && chatTab === 'public' && parentRoomId
      ? (chatMessagesByRoom[parentRoomId] ?? [])
      : messages;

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
    // Cannot resume an ended stream — wait for the creator to start a new one
    // from StudioShell instead of attaching to a dead room.
    if (room?.status === 'ended') return;
    bootstrappedRef.current = true;
    startBroadcast();
  }, [groupsLoading, startBroadcast, room]);

  const groupPrice = price ?? ratesData?.groupRoomPriceTokens ?? 100;

  // Auto-enter a scheduled group the moment it activates (refetch turns up a
  // live/paused child group on the public page) — same navigation flow the
  // "Private group" button uses. The provider is mounted above the routes,
  // so this can't double-fire: on the group page no child group exists.
  useEffect(() => {
    if (switching || endingGroup || creating || groupsLoading) return;
    const liveGroup = (groups ?? []).find(
      (g) => g.status === 'live' || g.status === 'paused',
    );
    if (!liveGroup) return;
    navigate(`/live/${liveGroup.id}`);
  }, [groups, switching, endingGroup, creating, groupsLoading, navigate]);

  // Refresh the groups strip and the deck's counters when the backend
  // announces groups or the day's earnings roll over.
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

  const chatTargetRoom = inGroup && chatTab === 'public' ? (parentRoomId ?? roomId) : roomId;
  const pinnedMessage = chatTargetRoom ? (pinnedByRoom[chatTargetRoom] ?? null) : null;

  async function startGroup(schedule: boolean) {
    setCreating(true);
    setGroupError(null);
    try {
      const group = await studioApi.createGroup(roomId!, { priceTokens: groupPrice, schedule });
      setPriceOpen(false);
      if (schedule) {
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
      // producer re-fan-out). Navigating back to the parent re-attaches the
      // pipeline to the public router without a refresh.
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

  // The design's "simulate reconnect" is wired to a real transport drop, so
  // the recovery path a viewer would see is actually exercised.
  const simulateReconnect = useCallback(() => {
    const socket = getLiveSocket();
    socket.io.engine?.close();
    toast('Connection dropped — recovering.', 'info');
  }, [toast]);

  const groupChips: GroupChip[] = (groups ?? []).map((g) => ({
    id: g.id,
    status: g.status,
    priceTokens: g.priceTokens,
    currentParticipants: g.currentParticipants,
    participantLimit: g.participantLimit,
  }));

  const chatTitles: Record<ChatTab, string> = {
    tips: 'Tip activity',
    group: 'Group messages',
    public: inGroup ? 'Public room messages' : 'Public messages',
    requests: 'Private chat requests',
    creator: 'Creator view',
  };

  return (
    <div className="studio-live-page">
      <div className="studio-deck">
        <div className="studio-deck__main">
          <LiveStage
            state={state}
            switching={switching}
            isPaused={isPaused}
            isFullscreen={isFullscreen}
            micEnabled={micEnabled}
            cameraEnabled={cameraEnabled}
            viewerCount={viewerCount}
            tokensToday={overview?.tokensToday ?? 0}
            stream={previewStream}
            stageRef={stageRef}
            consoleOpen={consoleOpen}
            onToggleConsole={() => setConsoleOpen((v) => !v)}
            onToggleMic={toggleMic}
            onToggleCamera={toggleCamera}
            onTogglePause={togglePause}
            onToggleFullscreen={toggleFullscreen}
            onSimulateReconnect={simulateReconnect}
            avatarUrl={user?.avatarUrl ?? null}
            creatorName={user?.displayName ?? undefined}
          >
            {error ? (
              <div className="studio-deck__reconnect" role="alert">
                <p>{error}</p>
                <Button size="sm" variant="secondary" onClick={startBroadcast}>
                  <RotateCcw size={13} strokeWidth={2} aria-hidden="true" /> Retry
                </Button>
              </div>
            ) : null}
          </LiveStage>

          <StudioDock
            inGroup={inGroup}
            groupPrice={groupPrice}
            priceOpen={priceOpen}
            creating={creating}
            onStartGroup={(schedule) => void startGroup(schedule)}
            onTogglePrice={() => setPriceOpen((v) => !v)}
            onPriceChange={setPrice}
            onClosePrice={() => setPriceOpen(false)}
            groups={groupChips}
            onEnterGroup={(id) => navigate(`/live/${id}`)}
            onCancelGroup={(id) => void cancelGroup(id)}
            error={groupError}
            endingGroup={endingGroup}
            onEndGroup={() => void endGroup()}
          />
        </div>

        <LiveChatColumn
          tab={chatTab}
          onTabChange={(next) => setParam('chat', next)}
          title={chatTitles[chatTab]}
          messages={activeChatMessages}
          participants={participants}
          viewerId={user?.id ?? null}
          draft={draft}
          onDraftChange={setDraft}
          onSend={submitMessage}
          requestCount={chatRequests?.length ?? 0}
          pinned={pinnedMessage}
          onUnpin={() => void unpinMessage()}
          onOpenPin={() => setPinOpen(true)}
          canPin={activeChatMessages.length > 0 && (chatTab === 'group' || chatTab === 'public')}
          inGroup={inGroup}
          composerPlaceholder={
            inGroup && chatTab === 'public' ? 'Reply in public chat…' : 'Message viewers…'
          }
          tipsPanel={
            <TipActivityPanel
              tippers={tippers}
              totalTokens={sessionTokens}
              giftsEnabled={ratesData?.giftsEnabled ?? true}
              onOpenTipSettings={openTips}
            />
          }
          creatorPanel={
            <CreatorViewPanel
              viewerCount={viewerCount}
              tokensToday={overview?.tokensToday ?? 0}
              newFollowersToday={overview?.newFollowersToday ?? 0}
              pendingRequests={overview?.pendingRequests ?? 0}
              tippers={tippers}
              followersTotal={overview?.followerCount ?? 0}
              goal={
                settings?.showGoalTokens
                  ? {
                      label: settings.showGoalLabel || 'Show goal',
                      target: settings.showGoalTokens,
                      // The running goal total, not this session's tips: the
                      // host should see the same number the viewers do.
                      raised: settings.showGoalRaised ?? 0,
                    }
                  : null
              }
            />
          }
        />
      </div>

      <ShowSettings
        tab={showTab}
        onTabChange={(next: ShowTab) => setParam('settings', next)}
        onOpenTipMenu={openTips}
      />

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
            <Button variant="secondary" loading={responding} onClick={() => clearSessionRequest()}>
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
                    <Check size={13} strokeWidth={2} aria-hidden="true" /> Accept &amp; chat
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
