import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Avatar, Badge, Button, ChatMessage, CurrencyInput, LiveRoomShell, Modal, useToast } from '@friend-live/ui';
import { useBroadcast } from '../broadcast/BroadcastContext';
import { useApi } from '../lib/useApi';
import { useAuth } from '../auth/AuthContext';
import { studioApi } from '../api/resources';

export function BroadcasterRoomPage() {
  const { roomId } = useParams<{ roomId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const {
    state,
    isPaused,
    viewerCount,
    messages,
    sendMessage,
    togglePause,
    error,
    previewRef,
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
  const { data: groups, refetch: refetchGroups } = useApi(() => studioApi.listGroups(roomId!), [roomId]);
  const [draft, setDraft] = useState('');
  const [price, setPrice] = useState<number | undefined>(undefined);
  const [creating, setCreating] = useState(false);
  const [groupError, setGroupError] = useState<string | null>(null);
  const [responding, setResponding] = useState(false);
  const [ending, setEnding] = useState(false);

  useEffect(() => {
    if (roomId) void start(roomId, { video: true });
  }, [roomId, start]);

  const groupPrice = price ?? rates?.groupRoomPriceTokens ?? 100;

  async function startGroup(schedule: boolean) {
    setCreating(true);
    setGroupError(null);
    try {
      await studioApi.createGroup(roomId!, { priceTokens: groupPrice, schedule });
      refetchGroups();
    } catch (e) {
      setGroupError(e instanceof Error ? e.message : 'Could not start group.');
    } finally {
      setCreating(false);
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
    sendMessage(message);
    setDraft('');
  }

  return (
    <div className="fl-live-room studio-live-page">
      {error ? (
        <div className="fl-error" role="alert" style={{ margin: 'var(--fl-space-2) 0' }}>
          {error}
          <Button size="sm" variant="secondary" style={{ marginLeft: 'var(--fl-space-2)' }} onClick={() => roomId && void start(roomId, { video: true })}>
            Retry
          </Button>
        </div>
      ) : null}
      <header className="fl-live-room__header studio-live-header">
        <div className="fl-live-room__creator">
          <Avatar src={user?.avatarUrl} alt={user?.email ?? 'Creator'} size={40} status="live" />
          <div className="fl-live-room__creator-copy">
            <div className="fl-row studio-live-header__identity" style={{ gap: 'var(--fl-space-2)' }}>
              <strong>{user?.email ?? 'Creator broadcast'}</strong>
              <Badge variant={isPaused ? 'neutral' : 'live'}>{isPaused ? 'Paused' : 'Live'}</Badge>
              <span className="fl-hint">{viewerCount} watching</span>
            </div>
            <div className="fl-hint">Broadcast control room</div>
          </div>
        </div>
        <div className="fl-live-room__header-actions">
          <span className="fl-badge fl-badge--neutral">Stream health: {state === 'reconnecting' ? 'Recovering' : 'Good'}</span>
          <Button size="sm" variant="secondary" onClick={() => navigate('/streams')}>Manage streams</Button>
        </div>
      </header>

      <div className="fl-live-room__main studio-live-main">
        <section className="fl-live-room__media-column studio-live-media-column">
          <div className="fl-live-room__chips studio-live-toolbar" aria-label="Broadcast controls">
            <span className="fl-live-room__chip fl-live-room__chip--active">Live broadcast</span>
            {switching ? <span className="fl-live-room__chip">Switching…</span> : null}
            <span className="fl-live-room__chip">{viewerCount.toLocaleString()} viewers</span>
            <span className="fl-live-room__chip">Public room</span>
            <span className="fl-live-room__chips-spacer" />
            <Button size="sm" variant="secondary" onClick={togglePause}>{isPaused ? 'Resume stream' : 'Pause stream'}</Button>
             <Button size="sm" variant="danger" loading={ending} disabled={ending} onClick={endStream}>End stream</Button>
          </div>

          <div className="fl-live-room__media studio-live-media">
            <div style={{ position: 'relative' }}>
              <LiveRoomShell state={state} title="Broadcast preview" viewerCount={viewerCount}>
                <video ref={previewRef} autoPlay muted playsInline style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
              </LiveRoomShell>
            </div>
          </div>

          <div className="fl-live-room__action-bar studio-live-action-bar">
            <div className="fl-live-room__action-group">
              <span className="fl-badge fl-badge--neutral">Broadcast status: {state}</span>
              <span className="fl-badge fl-badge--neutral">Private groups: {(groups ?? []).length}</span>
            </div>
            <div className="fl-live-room__action-group">
              <Button size="sm" onClick={() => startGroup(false)} loading={creating}>Start group room</Button>
              <Button size="sm" variant="secondary" onClick={() => startGroup(true)} loading={creating}>Schedule group</Button>
            </div>
          </div>

          <div className="fl-card fl-stack studio-group-card" style={{ padding: 'var(--fl-space-4)' }}>
            <div>
              <h1 className="fl-card__title">Private group rooms</h1>
              <p style={{ margin: 0, color: 'var(--fl-neutral-600)' }}>Create and manage paid rooms without leaving the broadcast.</p>
            </div>
            <CurrencyInput label="Entry price (tokens, one-time)" currency="tokens" value={groupPrice} min={1} onChange={setPrice} />
            {groupError ? <span className="fl-error">{groupError}</span> : null}
            {(groups ?? []).map((group) => (
              <div key={group.id} className="fl-toolbar">
                <div className="fl-row">
                  <Badge variant={group.status === 'live' ? 'live' : 'neutral'}>
                    {group.status === 'live' ? 'Live' : group.status === 'scheduled' ? 'Scheduled' : group.status}
                  </Badge>
                  <span>{group.priceTokens.toLocaleString()} tokens · {group.currentParticipants}/{group.participantLimit} joined</span>
                </div>
                <div className="fl-row">
                  {group.status === 'live' ? <Button size="sm" onClick={() => navigate(`/live/${roomId}/group/${group.id}`)}>Broadcast</Button> : null}
                  {group.status === 'scheduled' ? <Button size="sm" variant="danger" onClick={() => cancelGroup(group.id)}>Cancel</Button> : null}
                </div>
              </div>
            ))}
          </div>
        </section>

        <aside className="fl-live-room__chat-column studio-live-chat-column">
          <div className="fl-live-room__chat-header studio-live-chat-header">
            <div className="fl-live-room__chat-tabs">
              <button className="fl-live-room__chip fl-live-room__chip--active" type="button">Public chat</button>
              <button className="fl-live-room__chip" type="button">Moderation</button>
            </div>
            <span className="fl-hint">Creator view</span>
          </div>
          <div className="fl-live-room__chat-panel studio-live-chat-panel">
            <div className="fl-card__body fl-toolbar" style={{ borderBottom: '1px solid var(--fl-neutral-200)' }}>
              <strong>Room messages</strong>
              <Button size="sm" variant="ghost">Moderate</Button>
            </div>
            <div className="fl-live-room__chat-list fl-chat">
              {messages.length === 0 ? <span className="fl-hint">No messages yet.</span> : messages.map((m) => <ChatMessage key={m.id} message={m} own={m.senderId === user?.id} />)}
            </div>
            <div className="fl-live-room__chat-composer">
              <Button size="sm" variant="secondary">Pin</Button>
              <input className="fl-input" aria-label="Broadcast message" placeholder="Message viewers..." value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') submitMessage(); }} />
              <Button size="sm" onClick={submitMessage} disabled={!draft.trim()}>Send</Button>
            </div>
          </div>
          <div className="fl-live-room__safety-note">
            <strong>Creator tools</strong>
            <span>Keep moderation actions close to the conversation while you broadcast.</span>
          </div>
        </aside>
      </div>

      <Modal open={Boolean(sessionRequest)} onClose={() => undefined} title="Private session request">
        <div className="fl-stack">
          <span>A viewer wants a private {sessionRequest?.type} session.</span>
          <div className="fl-row" style={{ justifyContent: 'flex-end', gap: 'var(--fl-space-2)' }}>
            <Button variant="secondary" loading={responding} onClick={() => respondToSession(false)}>
              Decline
            </Button>
            <Button loading={responding} onClick={() => respondToSession(true)}>
              Accept
            </Button>
          </div>
        </div>
      </Modal>

      <Modal open={Boolean(groupJoined)} onClose={clearGroupJoined} title="Group join">
        <div className="fl-stack">
          <span>A viewer joined your private group.</span>
          <Button variant="secondary" onClick={clearGroupJoined}>
            Got it
          </Button>
        </div>
      </Modal>
    </div>
  );
}
