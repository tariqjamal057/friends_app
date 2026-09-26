import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Gift as GiftIcon, Pin, SendHorizontal, Smile } from 'lucide-react';
import {
  Button,
  ChatMessage,
  Countdown,
  ErrorState,
  GiftPicker,
  InsufficientBalanceDialog,
  IconButton,
  LiveRoomShell,
  Modal,
  ReportDialog,
  Skeleton,
  Avatar,
  useToast,
} from '@friend-live/ui';
import { ApiClientError } from '@friend-live/contracts/client';
import type { Room } from '@friend-live/contracts';
import type { ChatRequestStatus } from '../api/resources';
import { discoveryApi, giftsApi, reportsApi, streamsApi, usersApi, sessionsApi, chatRequestsApi, conversationsApi } from '../api/resources';
import { useApi } from '../lib/useApi';
import { useLiveRoom } from '../lib/useLiveRoom';
import { getLiveSocket } from '../lib/liveSocket';
import { useWallet } from '../lib/useWallet';
import { useAuth } from '../auth/AuthContext';
import { VideoPlayer } from '@friend-live/ui';
import { LiveRoomCard } from '../components/LiveRoomCard';

export function LiveRoomPage() {
  const { roomId } = useParams<{ roomId: string }>();
  const navigate = useNavigate();
  const stageRef = useRef<HTMLDivElement>(null);
  const { user } = useAuth();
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
  const { balance } = useWallet();
  const { toast } = useToast();
  const [reportOpen, setReportOpen] = useState(false);
  const [reportTarget, setReportTarget] = useState<string | null>(null);
  const { data: groups, refetch: refetchGroups } = useApi(() => streamsApi.groups(roomId!), [roomId]);
  const { data: rates } = useApi(async () => {
    if (!room?.creatorId) return null;
    return usersApi.sessionRates(room.creatorId);
  }, [room?.creatorId]);
  const [draft, setDraft] = useState('');
  const [showInsufficient, setShowInsufficient] = useState(false);
  const [insufficientPrice, setInsufficientPrice] = useState(0);
  const [joining, setJoining] = useState<string | null>(null);
  const [requesting, setRequesting] = useState(false);
  const [pendingSession, setPendingSession] = useState<{ id: string; type: 'video' } | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [groupsOpen, setGroupsOpen] = useState(false);
  const [giftsOpen, setGiftsOpen] = useState(false);
  const [sendingGift, setSendingGift] = useState<string | null>(null);
  const { data: giftCatalog } = useApi(() => giftsApi.catalog(), []);
  // Private-chat request state for this creator pair (chat invite, not a
  // video-call request — those ride on `sessionEvent` / pendingSession).
  const { data: chatRequestRow, setData: setChatRequestRow } = useApi(
    async () => (room?.creatorId ? chatRequestsApi.status(room.creatorId) : null),
    [room?.creatorId],
  );
  const [chatRequestStatus, setChatRequestStatus] = useState<ChatRequestStatus['status'] | null>(null);
  useEffect(() => {
    setChatRequestStatus(chatRequestRow?.status ?? null);
  }, [chatRequestRow]);
  const related = useApi(() => discoveryApi.recommendations(room?.creatorId ?? undefined), [room?.creatorId]);

  // Media is only ever mounted while the public stream is actually live:
  // private engagements and pauses show a status card instead of video.
  // The creator's presence status is GLOBAL ("private_group" while they host
  // a group), so it must NOT hide media inside the group room itself — there
  // the creator IS broadcasting to us. Only public rooms gate media on mode.
  const isGroupRoom = room?.type === 'private_group' || room?.type === 'paid_group';
  const mediaVisible = !!room && state === 'live' && (isGroupRoom || creatorMode === 'live');

  useEffect(() => {
    refetchGroups();
  }, [groupNonce, refetchGroups]);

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

  async function requestPrivateChat() {
    if (!room?.creatorId || chatRequestStatus === 'requested') return;
    try {
      const row = await chatRequestsApi.request(room.creatorId);
      setChatRequestRow(row);
      setChatRequestStatus(row.status);
      toast('Chat request sent — the creator will respond.', 'info');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not send chat request.', 'error');
    }
  }

  async function openPrivateChat() {
    if (!room?.creatorId) return;
    try {
      const conversation = await conversationsApi.open(room.creatorId);
      navigate(`/messages/${conversation.id}`);
    } catch {
      toast('Could not open the chat. Try again.', 'error');
    }
  }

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

  if (loading) return <Skeleton height={400} />;
  if (error) return <ErrorState message={error} retryLabel="Retry" onRetry={refetch} />;
  if (!room) return <ErrorState message="Room not found." />;
  const creatorId = room.creatorId;

  async function joinGroup(group: Room) {
    if (balance < group.priceTokens) {
      setInsufficientPrice(group.priceTokens);
      setShowInsufficient(true);
      return;
    }
    setJoining(group.id);
    try {
      await streamsApi.purchase(group.id);
      clearGroupInvite();
      navigate(`/live/${group.id}`);
    } catch {
      setInsufficientPrice(group.priceTokens);
      setShowInsufficient(true);
    } finally {
      setJoining(null);
    }
  }

  function joinGroupById(groupId: string) {
    const group = (groups ?? []).find((g) => g.id === groupId);
    if (group) joinGroup(group);
    else refetchGroups();
  }

  async function requestPrivate() {
    if (creatorMode !== 'live') {
      toast('The creator is in a private session right now — try again soon.', 'info');
      return;
    }
    const rate = rates?.videoRatePerMinTokens ?? 0;
    if (rate <= 0) return;
    if (balance < rate) {
      setInsufficientPrice(rate);
      setShowInsufficient(true);
      return;
    }
    setRequesting(true);
    try {
      const session = await sessionsApi.request(creatorId, 'video');
      setPendingSession({ id: session.id, type: 'video' });
      toast('Request sent — waiting for the creator to accept.', 'info');
    } catch (e) {
      if (e instanceof ApiClientError && e.code === 'INSUFFICIENT_BALANCE') {
        setInsufficientPrice(rate);
        setShowInsufficient(true);
      } else if (e instanceof ApiClientError && e.code === 'ROOM_NOT_LIVE') {
        toast('Creator is not live right now.', 'error');
      } else {
        toast('Could not send request. Please try again.', 'error');
      }
    } finally {
      setRequesting(false);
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

  const liveGroups = (groups ?? []).filter((g) => g.status === 'live' || g.status === 'paused');
  const scheduledGroups = (groups ?? []).filter((g) => g.status === 'scheduled');

  function submitMessage() {
    const message = draft.trim();
    if (!message) return;
    sendMessage(message);
    setDraft('');
  }

  async function handleSendCustomTip(amountTokens: number) {
    if (balance < amountTokens) {
      setGiftsOpen(false);
      setInsufficientPrice(amountTokens);
      setShowInsufficient(true);
      return;
    }
    setSendingGift(`custom:${amountTokens}`);
    try {
      const res = await sendGift(null, amountTokens);
      if (res.ok) {
        setGiftsOpen(false);
        return;
      }
      if ((res.error ?? '').toUpperCase().includes('BALANCE')) {
        setGiftsOpen(false);
        setInsufficientPrice(amountTokens);
        setShowInsufficient(true);
      } else {
        toast(res.error ?? 'Could not send tip.', 'error');
      }
    } finally {
      setSendingGift(null);
    }
  }

  async function handleSendGift(giftId: string, priceTokens: number) {
    setSendingGift(giftId);
    try {
      const res = await sendGift(giftId);
      if (res.ok) {
        setGiftsOpen(false);
        return;
      }
      if ((res.error ?? '').toUpperCase().includes('BALANCE')) {
        setGiftsOpen(false);
        setInsufficientPrice(priceTokens);
        setShowInsufficient(true);
      } else {
        toast(res.error ?? 'Could not send tip.', 'error');
      }
    } finally {
      setSendingGift(null);
    }
  }

  return (
    <div className="fl-live-room">
      <header className="fl-live-room__header">
        <div className="fl-live-room__creator">
          <Avatar
            src={room.creator.avatarUrl}
            alt={room.creator.displayName ?? room.creator.handle ?? room.creator.email ?? 'Creator'}
            size={40}
            status="live"
          />
          <div className="fl-live-room__creator-copy">
            <div className="fl-row" style={{ gap: 'var(--fl-space-2)' }}>
              <strong>{room.creator.displayName ?? room.creator.handle ?? room.creator.email}</strong>
              {room.creator.handle ? <span className="fl-hint">@{room.creator.handle}</span> : null}
              <span className="fl-badge fl-badge--live">Live</span>
              <span className="fl-hint">{viewerCount} watching</span>
            </div>
            <div className="fl-hint">{room.title}</div>
          </div>
        </div>
        <div className="fl-live-room__header-actions">
          <Button size="sm" variant="secondary" onClick={() => navigate(`/creator/${room.creator.handle ?? room.creatorId}`)}>
            Profile
          </Button>
          <Button size="sm" onClick={() => navigate('/live-directory')}>Browse live</Button>
          <span className="fl-badge fl-badge--neutral">Connection: {state === 'reconnecting' ? 'Reconnecting' : 'Good'}</span>
        </div>
      </header>
      {pinnedMessage ? (
        <div className="fl-live-room__pinned-banner" role="status">
          <Pin size={13} strokeWidth={1.8} aria-hidden="true" />
          <span className="fl-live-room__pinned-text">
            {pinnedMessage.kind === 'gift' ? 'A tip was pinned' : pinnedMessage.content}
          </span>
        </div>
      ) : null}

      <div className="fl-live-room__main">
        <section className="fl-live-room__media-column">
          <div className="fl-live-room__chips" aria-label="Room modes">
            <button
              className={`fl-live-room__chip${creatorMode === 'live' ? ' fl-live-room__chip--active' : ''}`}
              type="button"
              onClick={() => setGroupsOpen(false)}
            >
              Public live
            </button>
            <button
              className="fl-live-room__chip"
              type="button"
              disabled={liveGroups.length === 0 && scheduledGroups.length === 0}
              onClick={() => setGroupsOpen(true)}
            >
              Group room{liveGroups.length > 0 ? ` · ${liveGroups[0]!.priceTokens.toLocaleString()}` : ''}
            </button>
            <button
              className="fl-live-room__chip"
              type="button"
              disabled={!rates || rates.videoRatePerMinTokens <= 0}
              onClick={() => void requestPrivate()}
            >
              Private 1:1{rates && rates.videoRatePerMinTokens > 0 ? ` · ${rates.videoRatePerMinTokens}/min` : ''}
            </button>
            <span className="fl-live-room__chips-spacer" />
            <span className="fl-live-room__chip">Wallet: {balance.toLocaleString()} tokens</span>
          </div>

          <div className="fl-live-room__media">
            <div ref={stageRef} className="fl-live-room__stage">
          <LiveRoomShell
            state={state}
            title={room.title}
            viewerCount={viewerCount}
            hideState={!isGroupRoom && creatorMode !== 'live'}
          >
            {mediaVisible ? (
              <VideoPlayer stream={stream} streamType="live" muted autoPlay objectFit="cover" />
            ) : null}
          </LiveRoomShell>
              <div className="fl-tip-overlay" aria-live="polite">
                {tips.map((tip) => (
                  <span
                    key={tip.key}
                    className="fl-tip-float"
                    style={{
                      left: `${12 + ((tip.key.length * 37) % 64)}%`,
                      // Larger tips celebrate bigger.
                      ['--fl-tip-scale' as string]: tip.amountTokens >= 500 ? 1.7 : tip.amountTokens >= 100 ? 1.3 : 1,
                    }}
                    onAnimationEnd={() => expireTip(tip.key)}
                  >
                    <span className="fl-tip-float__icon" aria-hidden>{tip.iconUrl ?? '🎁'}</span>
                    <span>
                      <strong>{tip.senderName}</strong> tipped {tip.giftName} · {tip.amountTokens.toLocaleString()}
                    </span>
                  </span>
                ))}
              </div>
          {!isGroupRoom && creatorMode !== 'live' ? (
            <div
              style={{
                position: 'absolute',
                inset: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: 'var(--fl-scrim)',
                color: 'var(--fl-media-text)',
              }}
            >
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: 'var(--fl-font-lg)', fontWeight: 700 }}>
                  {creatorMode === 'offline'
                    ? 'Creator is offline'
                    : creatorMode === 'private_group'
                      ? 'Creator is hosting a private group'
                      : creatorMode === 'one_to_one'
                        ? 'Creator is in a private call'
                        : 'The creator will be right back'}
                </div>
                <div style={{ color: 'var(--fl-neutral-300)' }}>Only the status is shown — the stream resumes shortly.</div>
              </div>
            </div>
          ) : null}
            </div>
          </div>

          <div className="fl-live-room__action-bar">
            <div className="fl-live-room__action-group">
              <span className="fl-badge fl-badge--neutral">{room.currentParticipants.toLocaleString()} total participants</span>
              <span className="fl-badge fl-badge--neutral">Room type: {room.type}</span>
            </div>
            <div className="fl-live-room__action-group">
              {liveGroups[0] ? (
                <Button size="sm" variant="secondary" loading={joining === liveGroups[0].id} onClick={() => joinGroup(liveGroups[0]!)}>
                  Group room · {liveGroups[0].priceTokens.toLocaleString()} tokens
                </Button>
              ) : null}
              <Button size="sm" variant="secondary" onClick={() => setGiftsOpen(true)}>Send tip</Button>
              <Button size="sm" onClick={() => requestPrivate()} disabled={!rates || rates.videoRatePerMinTokens <= 0} loading={requesting}>
                Request private
              </Button>
            </div>
          </div>

          <div className="fl-live-room__details fl-card">
            <div className="fl-card__body fl-stack">
              <div>
                <h1 className="fl-card__title">{room.title}</h1>
                <p style={{ margin: 0, color: 'var(--fl-neutral-600)' }}>{room.description || 'Join the conversation and say hello.'}</p>
              </div>
              {(liveGroups.length > 0 || scheduledGroups.length > 0) ? (
                <div className="fl-stack">
                  <strong>Private rooms</strong>
                  {liveGroups.map((group) => (
                    <div key={group.id} className="fl-toolbar">
                      <span>Live group · {group.priceTokens.toLocaleString()} tokens</span>
                      <Button size="sm" loading={joining === group.id} onClick={() => joinGroup(group)}>Join group</Button>
                    </div>
                  ))}
                  {scheduledGroups.map((group) => (
                    <div key={group.id} className="fl-toolbar">
                      <span>Starts in {group.scheduledForAt ? <Countdown targetAt={group.scheduledForAt} onComplete={refetchGroups} /> : '—'}</span>
                      <span className="fl-hint">{group.priceTokens.toLocaleString()} tokens</span>
                    </div>
                  ))}
                </div>
              ) : null}
              {pendingSession ? (
                <div className="fl-toolbar">
                  <span>Waiting for creator to accept your {pendingSession.type} request.</span>
                  <Button size="sm" variant="secondary" loading={cancelling} onClick={cancelPending}>Cancel request</Button>
                </div>
              ) : null}
            </div>
          </div>

          <section className="fl-live-room__related" aria-label="Related live streams">
            <h2 className="fl-eyebrow">Related cams</h2>
            <div className="fl-live-room__related-grid">
              {(related.data?.items ?? []).map((r) => (
                <LiveRoomCard key={r.id} room={r} compact onClick={() => navigate(`/live/${r.id}`)} />
              ))}
            </div>
          </section>
        </section>

        <aside className="fl-live-room__chat-column">
          <div className="fl-live-room__chat-header">
            <div className="fl-live-room__chat-tabs">
              <button className="fl-live-room__chip fl-live-room__chip--active" type="button">Public chat</button>
              <button className="fl-live-room__chip" type="button">Private messages</button>
              {chatRequestStatus === 'accepted' ? (
                <button className="fl-live-room__chip fl-live-room__chip--active" type="button" onClick={() => void openPrivateChat()}>
                  Open private chat
                </button>
              ) : chatRequestStatus === 'requested' ? (
                <button className="fl-live-room__chip" type="button" disabled style={{ opacity: 0.6, cursor: 'default' }}>
                  Chat requested ✓
                </button>
              ) : chatRequestStatus === 'declined' ? (
                <button className="fl-live-room__chip" type="button" onClick={() => void requestPrivateChat()}>
                  Request chat again
                </button>
              ) : (
                <button className="fl-live-room__chip" type="button" onClick={() => void requestPrivateChat()}>
                  Request chat
                </button>
              )}
            </div>
            <span className="fl-hint">Chat open</span>
          </div>
          <div className="fl-live-room__chat-panel">
            {topTippers.length > 0 ? (
              <div
                className="fl-card__body fl-stack"
                style={{ borderBottom: '1px solid var(--fl-neutral-200)', gap: 'var(--fl-space-1)', padding: 'var(--fl-space-2) var(--fl-space-3)' }}
              >
                <strong style={{ fontSize: 'var(--fl-font-xs)', color: '#b45309' }}>🏆 Top tippers</strong>
                <div className="fl-row" style={{ flexWrap: 'wrap', gap: 'var(--fl-space-2)' }}>
                  {topTippers.slice(0, 3).map((t, i) => (
                    <span key={t.senderId} className="fl-badge fl-badge--neutral">
                      {['🥇', '🥈', '🥉'][i]} {t.senderName} · {t.totalTokens.toLocaleString()}
                    </span>
                  ))}
                </div>
              </div>
            ) : null}
            <div className="fl-card__body fl-toolbar" style={{ borderBottom: '1px solid var(--fl-neutral-200)' }}>
              <strong>Room messages</strong>
              <Button size="sm" variant="ghost" onClick={() => toast('Chat view cleared.', 'info')}>Clear view</Button>
            </div>
            <div className="fl-live-room__chat-list fl-chat">
            {messages.length === 0 ? (
              <span className="fl-muted" style={{ fontSize: 'var(--fl-font-sm)' }}>
                Say hello to the room.
              </span>
            ) : (
              messages.map((m) => (
                <div key={m.id} style={{ position: 'relative' }}>
                  <ChatMessage message={m} own={m.senderId === user?.id} />
                  {m.senderId !== user?.id && m.kind === 'text' ? (
                    <button
                      type="button"
                      aria-label={`Report message from ${m.senderId}`}
                      title="Report message"
                      style={{
                        position: 'absolute',
                        right: 0,
                        top: 0,
                        border: 'none',
                        background: 'transparent',
                        color: 'var(--fl-neutral-400)',
                        cursor: 'pointer',
                        fontSize: 'var(--fl-font-xs)',
                      }}
                      onClick={() => {
                        setReportTarget(m.id);
                        setReportOpen(true);
                      }}
                    >
                      ⚑
                    </button>
                  ) : null}
                </div>
              ))
            )}
            </div>
            {(rates?.giftsEnabled !== false && (rates?.customTipAmounts?.length ?? 0) > 0) ? (
              <div className="fl-live-room__sticker-row" aria-label="Quick tip stickers">
                {(rates?.customTipAmounts ?? []).map((tip) => (
                  <button
                    key={`quick-${tip.amountTokens}`}
                    type="button"
                    className="fl-live-room__sticker"
                    title={`${tip.label ?? 'Tip'} — ${tip.amountTokens} tokens`}
                    disabled={sendingGift !== null}
                    onClick={() => void handleSendCustomTip(tip.amountTokens)}
                  >
                    <span aria-hidden style={{ fontSize: 18 }}>
                      {tip.iconUrl ?? '💠'}
                    </span>
                    <span className="fl-live-room__sticker-price">{tip.amountTokens}</span>
                  </button>
                ))}
              </div>
            ) : null}
            <div className="fl-live-room__chat-composer">
            <IconButton label="Add emoji" onClick={() => setDraft((value) => `${value} :)`)}>
              <Smile size={16} strokeWidth={2} aria-hidden="true" />
            </IconButton>
            <IconButton label="Send a tip" onClick={() => setGiftsOpen(true)}>
              <GiftIcon size={16} strokeWidth={2} aria-hidden="true" />
            </IconButton>
            <input
              className="fl-input"
              aria-label="Public message"
              placeholder="Public message..."
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') submitMessage();
              }}
            />
            <IconButton label="Send message" active={Boolean(draft.trim())} onClick={submitMessage}>
              <SendHorizontal size={16} strokeWidth={2} aria-hidden="true" />
            </IconButton>
            </div>
          </div>
          <div className="fl-live-room__safety-note">
            <strong>Safety note</strong>
            <span>Use ⚑ on any message to report it. Block and mute are on profiles.</span>
          </div>
        </aside>
      </div>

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
            <Button
              loading={joining === groupInvite.groupId}
              onClick={() => joinGroupById(groupInvite.groupId)}
            >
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
      <Modal open={giftsOpen} onClose={() => setGiftsOpen(false)} title="Send a tip">
        <div className="fl-stack">
          <p style={{ margin: 0, color: 'var(--fl-neutral-600)' }}>
            Tips appear in the room chat and celebrate on the stream. Balance:{' '}
            <strong>{balance.toLocaleString()} tokens</strong>
          </p>
          {rates?.giftsEnabled === false ? (
            <span className="fl-muted">This creator has disabled tips.</span>
          ) : (() => {
            // Creator-curated platform stickers: null selection = all active.
            const catalog = (giftCatalog ?? []).filter(
              (g) =>
                !rates?.enabledGiftIds ||
                rates.enabledGiftIds.length === 0 ||
                rates.enabledGiftIds.includes(g.id),
            );
            return catalog.length === 0 && (rates?.customTipAmounts?.length ?? 0) === 0 ? (
              <span className="fl-muted">This creator offers no tip options.</span>
            ) : (
              <GiftPicker
                catalog={catalog}
                customAmounts={rates?.customTipAmounts ?? []}
                disabled={sendingGift !== null}
                onSend={(gift) => void handleSendGift(gift.id, gift.tokenPrice)}
                onSendCustom={(amountTokens) => void handleSendCustomTip(amountTokens)}
              />
            );
          })()}
          <Button size="sm" variant="ghost" onClick={() => navigate('/wallet?tab=add-funds')}>
            Need more tokens?
          </Button>
        </div>
      </Modal>
    </div>
  );
}
