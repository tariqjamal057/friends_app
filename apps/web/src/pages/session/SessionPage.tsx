import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import type { Message } from '@friend-live/contracts';
import { emitAck, getLiveSocket, joinLiveRoom, leaveLiveRoom } from '../../lib/liveSocket';
import {
  CallBalanceOverlay,
  CallControls,
  CallTimer,
  ErrorState,
  LiveRoomShell,
  SessionChatPanel,
  Skeleton,
  VideoPlayer,
  VideoSurface,
  useToast,
} from '@friend-live/ui';
import { sessionsApi, usersApi } from '../../api/resources';
import { useApi } from '../../lib/useApi';
import { useCall } from '../../lib/useCall';
import { useSocket } from '../../lib/useSocket';
import { useAuth } from '../../auth/AuthContext';

export function SessionPage() {
  const { id, kind } = useParams<{ id: string; kind: 'voice' | 'video' }>();
  const navigate = useNavigate();
  const { toast } = useToast();
  const socket = useSocket();
  const { user } = useAuth();
  const { data: session, loading, error, refetch } = useApi(() => sessionsApi.get(id!), [id]);
  const { data: creator } = useApi(async () => (session?.creatorId ? usersApi.get(session.creatorId) : null), [session?.creatorId]);
  const publicChatRoomId = creator?.liveRoomId ?? null;
  const call = useCall(id!, { video: kind === 'video' });
  const [ending, setEnding] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);
  const [liveTokens, setLiveTokens] = useState<number | null>(null);
  const [liveBalance, setLiveBalance] = useState<number | null>(null);
  const [outOfCredit, setOutOfCredit] = useState(false);
  const [draft, setDraft] = useState('');
  // Chat buckets for the private thread + the creator's public room.
  const [messagesByRoom, setMessagesByRoom] = useState<Record<string, Message[]>>({});
  const messagesRef = useRef(messagesByRoom);
  messagesRef.current = messagesByRoom;

  const pushMessage = useCallback((targetId: string, message: Message) => {
    setMessagesByRoom((prev) => {
      const bucket = prev[targetId] ?? [];
      if (bucket.some((m) => m.id === message.id)) return prev;
      return { ...prev, [targetId]: [...bucket, message] };
    });
  }, []);
  const mergeBacklog = useCallback((targetId: string, items: Message[]) => {
    setMessagesByRoom((prev) => {
      const bucket = prev[targetId] ?? [];
      const seen = new Set(bucket.map((m) => m.id));
      return { ...prev, [targetId]: [...items.filter((m) => !seen.has(m.id)).reverse(), ...bucket] };
    });
  }, []);
  const chatCursor = useCallback(
    (targetId: string) => messagesRef.current[targetId]?.at(-1)?.id,
    [],
  );

  useEffect(() => {
    if (!id) return;
    const sock = getLiveSocket();
    const isChatTarget = (roomId: string) => roomId === id || roomId === publicChatRoomId;
    const onMessage = (p: { roomId?: string; message: Message }) => {
      if (p.roomId && isChatTarget(p.roomId)) pushMessage(p.roomId, p.message);
    };
    const onBacklog = (p: { roomId?: string; items: Message[] }) => {
      if (p.roomId && isChatTarget(p.roomId)) mergeBacklog(p.roomId, p.items);
    };
    sock.on('chat:message', onMessage);
    sock.on('chat:backlog', onBacklog);

    const joins: Array<Promise<unknown>> = [
      emitAck(sock, 'session:join', { sessionId: id, since: chatCursor(id) }).catch(() => null),
    ];
    if (publicChatRoomId) {
      joins.push(joinLiveRoom(publicChatRoomId, chatCursor(publicChatRoomId), true).catch(() => undefined));
    }
    const onConnect = () => {
      for (const roomId of [id, publicChatRoomId].filter(Boolean) as string[]) {
        void (roomId === id
          ? emitAck(sock, 'session:join', { sessionId: roomId, since: chatCursor(roomId) }).catch(() => undefined)
          : joinLiveRoom(roomId, chatCursor(roomId), true).catch(() => undefined));
      }
    };
    sock.on('connect', onConnect);

    return () => {
      sock.off('chat:message', onMessage);
      sock.off('chat:backlog', onBacklog);
      sock.off('connect', onConnect);
      if (publicChatRoomId) void leaveLiveRoom(publicChatRoomId);
    };
  }, [id, publicChatRoomId, pushMessage, mergeBacklog, chatCursor]);

  useEffect(() => {
    const onLowBalance = () => setOutOfCredit(true);
    const onTick = (p: { tokens: number; balance: number }) => {
      setLiveTokens(p.tokens);
      setLiveBalance(p.balance);
      setOutOfCredit(p.balance < (session?.ratePerMinTokens ?? 0));
    };
    const onEnded = () => {
      if (id) navigate(`/session/${id}/summary`, { replace: true });
    };
    socket.on('session:low-balance', onLowBalance);
    socket.on('session:tick', onTick);
    socket.on('session:ended', onEnded);
    return () => {
      socket.off('session:low-balance', onLowBalance);
      socket.off('session:tick', onTick);
      socket.off('session:ended', onEnded);
    };
  }, [socket, id, navigate, session?.ratePerMinTokens]);

  async function end() {
    setEnding(true);
    try {
      await sessionsApi.end(id!);
      navigate(`/session/${id}/summary`);
    } finally {
      setEnding(false);
    }
  }

  async function reconnect() {
    setReconnecting(true);
    try {
      await sessionsApi.reconnect(id!);
      toast('Reconnected.', 'success');
    } catch {
      toast('Could not reconnect. Please try again.', 'error');
    } finally {
      setReconnecting(false);
    }
  }

  if (loading) return <Skeleton height={400} />;
  if (error) return <ErrorState message={error} retryLabel="Retry" onRetry={refetch} />;
  if (!session) return <ErrorState message="Session not found." />;

  const isVideo = kind === 'video';
  const balance = liveBalance ?? session.viewerBalance ?? 0;
  const low = outOfCredit || balance < session.ratePerMinTokens;

  return (
    <div className="fl-page fl-page--xl">
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.6fr) minmax(280px, 340px)', gap: 'var(--fl-space-4)', alignItems: 'start' }}>
        <div className="fl-stack">
          {call.error ? <ErrorState message={call.error} /> : null}
          <LiveRoomShell state={call.state} title={isVideo ? 'Private video session' : 'Private voice session'} viewerCount={0}>
            <VideoPlayer
              stream={call.remoteStream}
              streamType="live"
              muted={false}
              autoPlay
              objectFit="contain"
              style={{ display: isVideo ? 'block' : 'none', width: '100%', height: '100%' }}
            />
            <VideoSurface
              stream={call.previewStream}
              muted
              style={{
                position: 'absolute',
                bottom: 12,
                right: 12,
                width: 160,
                height: 120,
                objectFit: 'cover',
                borderRadius: 8,
                border: '1px solid var(--fl-neutral-200)',
                background: 'var(--fl-media-bg)',
                display: isVideo ? 'block' : 'none',
              }}
            />
            <CallBalanceOverlay balance={balance} ratePerMinTokens={session.ratePerMinTokens} low={low} />
          </LiveRoomShell>
          <CallTimer
            startedAt={session.startedAt ?? null}
            ratePerMinTokens={session.ratePerMinTokens}
            totalTokens={liveTokens ?? session.totalTokens}
          />
          <CallControls
            muted={call.muted}
            videoEnabled={call.videoOn}
            onToggleMute={call.toggleMute}
            onToggleVideo={isVideo ? call.toggleVideo : undefined}
            onEnd={end}
            ending={ending}
          />
          <div className="fl-row" style={{ justifyContent: 'center' }}>
            <button
              className="fl-link"
              type="button"
              style={{ background: 'none', border: 'none', color: 'var(--fl-neutral-500)', cursor: 'pointer' }}
              onClick={reconnect}
              disabled={reconnecting}
            >
              {reconnecting ? 'Reconnecting…' : 'Having trouble? Reconnect'}
            </button>
          </div>
        </div>
        <SessionChatPanel
          ownUserId={user?.id ?? null}
          messagesByRoom={messagesByRoom}
          sessionId={id!}
          publicRoomId={publicChatRoomId ?? ''}
          draft={draft}
          onDraftChange={setDraft}
          onSend={(target) => {
            getLiveSocket().emit('chat:send', { roomId: target, content: draft.trim(), kind: 'text' });
            setDraft('');
          }}
        />
      </div>
    </div>
  );
}
