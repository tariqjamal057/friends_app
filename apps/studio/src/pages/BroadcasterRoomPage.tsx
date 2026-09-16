import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Activity,
  CalendarPlus,
  Check,
  ChevronDown,
  CircleStop,
  DoorOpen,
  Eye,
  Maximize,
  Mic,
  MicOff,
  MonitorPlay,
  Pause,
  PhoneIncoming,
  Pin,
  Play,
  RotateCcw,
  SendHorizontal,
  Shield,
  UserPlus,
  UsersRound,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import type { Message } from '@friend-live/contracts';
import {
  Avatar,
  Button,
  ChatMessage,
  CurrencyInput,
  IconButton,
  LiveRoomShell,
  Modal,
  VideoSurface,
  useToast,
} from '@friend-live/ui';
import { useBroadcast } from '../broadcast/BroadcastContext';
import { useApi } from '../lib/useApi';
import { useAuth } from '../auth/AuthContext';
import { getLiveSocket } from '../lib/liveSocket';
import { studioApi } from '../api/resources';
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
  const { data: rates } = useApi(() => studioApi.rates());
  const { data: room } = useApi(() => studioApi.room(roomId!), [roomId]);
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
  const [responding, setResponding] = useState(false);
  const [ending, setEnding] = useState(false);
  const [endingGroup, setEndingGroup] = useState(false);
  // Chat panel shown while broadcasting a private group: the group chat is
  // primary, the public chat stays available side by side.
  const [chatTab, setChatTab] = useState<'group' | 'public'>('group');
  const stageRef = useRef<HTMLDivElement>(null);
  const tippers = useMemo(() => summarizeTippers(messages), [messages]);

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

  const groupPrice = price ?? rates?.groupRoomPriceTokens ?? 100;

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

  async function respondToSession(accept: boolean) {
    if (!sessionRequest) return;
    setResponding(true);
    try {
      const sid = sessionRequest.sessionId;
      await (accept ? studioApi.acceptSession(sid) : studioApi.declineSession(sid));
      toast(accept ? 'Session accepted.' : 'Session declined.', accept ? 'success' : 'info');
      clearSessionRequest();
      if (accept) navigate(`/live/${roomId}/session/${sid}`);
    } finally {
      setResponding(false);
    }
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

      <header className="studio-live-telemetry">
        <div className="studio-live-telemetry__id">
          <Avatar
            src={user?.avatarUrl}
            alt={user?.email ?? 'Creator'}
            size={38}
            status={isPaused ? 'none' : 'live'}
          />
          <div className="studio-live-telemetry__copy">
            <strong>{user?.email?.split('@')[0] ?? 'Creator broadcast'}</strong>
            <div className="studio-live-telemetry__meta">
              <span className={isPaused ? '' : 'is-live'}>
                <i className="studio-live-dot" aria-hidden="true" />
                {inGroup ? 'PRIVATE GROUP' : isPaused ? 'PAUSED' : 'LIVE'} · {elapsed}
              </span>
              <span>
                <Eye size={13} strokeWidth={1.8} aria-hidden="true" />{' '}
                {viewerCount.toLocaleString()}
              </span>
              <span>
                <Activity size={13} strokeWidth={1.8} aria-hidden="true" />{' '}
                {state === 'reconnecting' ? 'Recovering' : 'Good'}
              </span>
              {switching ? <span>Switching…</span> : null}
            </div>
          </div>
        </div>
        <div className="studio-live-telemetry__actions">
          <Button size="sm" variant="secondary" onClick={() => navigate('/')}>
            <MonitorPlay size={14} strokeWidth={1.8} aria-hidden="true" /> Console
          </Button>
        </div>
      </header>

      <div className="fl-live-room__main studio-live-main">
        <section className="fl-live-room__media-column studio-live-media-column">
          <div className="studio-stage" ref={stageRef}>
            <LiveRoomShell
              state={state}
              title={room?.title ?? 'Broadcast'}
              viewerCount={viewerCount}
            >
              <VideoSurface stream={previewStream} muted />
            </LiveRoomShell>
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
                label="Fullscreen"
                onClick={() => stageRef.current?.requestFullscreen?.()}
              >
                <Maximize size={15} strokeWidth={2} aria-hidden="true" />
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
            <div className="fl-live-room__chat-tabs">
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
              <button className="fl-live-room__chip" type="button">
                <Shield size={12} strokeWidth={1.8} aria-hidden="true" /> Moderate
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
              <Button size="sm" variant="ghost">
                <Pin size={13} strokeWidth={1.8} aria-hidden="true" /> Pin
              </Button>
            </div>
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

      <Modal
        open={Boolean(sessionRequest)}
        onClose={() => undefined}
        title="Private session request"
      >
        <div className="fl-stack">
          <span className="studio-modal-lead">
            <PhoneIncoming size={16} strokeWidth={1.8} aria-hidden="true" /> A viewer wants a
            private {sessionRequest?.type} session.
          </span>
          <div className="fl-row" style={{ justifyContent: 'flex-end', gap: 'var(--fl-space-2)' }}>
            <Button
              variant="secondary"
              loading={responding}
              onClick={() => respondToSession(false)}
            >
              <X size={14} strokeWidth={2} aria-hidden="true" /> Decline
            </Button>
            <Button loading={responding} onClick={() => respondToSession(true)}>
              <Check size={14} strokeWidth={2} aria-hidden="true" /> Accept
            </Button>
          </div>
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
