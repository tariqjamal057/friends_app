import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import type { Message } from '@friend-live/contracts';
import { emitAck, getLiveSocket, joinLiveRoom, leaveLiveRoom } from '../lib/liveSocket';
import {
  Badge,
  Button,
  CallBalanceOverlay,
  CallTimer,
  ErrorState,
  LiveRoomShell,
  SessionChatPanel,
  Skeleton,
  VideoPlayer,
  VideoSurface,
} from '@friend-live/ui';
import { useBroadcast } from '../broadcast/BroadcastContext';
import { useSocket } from '../lib/useSocket';
import { useApi } from '../lib/useApi';
import { useAuth } from '../auth/AuthContext';
import { studioApi } from '../api/resources';

export function SessionCallPage() {
  const { roomId, sessionId } = useParams<{ roomId: string; sessionId: string }>();
  const navigate = useNavigate();
  const socket = useSocket();
  const { state, error, previewStream, remoteStream, switchTo } = useBroadcast();
  const { data: session, loading, refetch } = useApi(() => studioApi.getSession(sessionId!), [sessionId]);
  const [ending, setEnding] = useState(false);
  const [liveTokens, setLiveTokens] = useState<number | null>(null);
  const [liveBalance, setLiveBalance] = useState<number | null>(null);
  const [outOfCredit, setOutOfCredit] = useState(false);
  const [draft, setDraft] = useState('');
  // The public chat companion is the room the session originated from.
  const publicChatRoomId = roomId ?? null;
  // Chat buckets for the 1:1 thread (sessionId) and the creator's public
  // room (companion public chat; chat-only membership, no viewer count).
  const [messagesByRoom, setMessagesByRoom] = useState<Record<string, Message[]>>({});
  const messagesRef = useRef(messagesByRoom);
  messagesRef.current = messagesByRoom;
  const ownUserId = useAuth().user?.id ?? null;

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
    if (!sessionId) return;
    const socket = getLiveSocket();
    const onMessage = (p: { roomId?: string; message: Message }) => {
      if (p.roomId && (p.roomId === sessionId || p.roomId === publicChatRoomId)) {
        pushMessage(p.roomId, p.message);
      }
    };
    const onBacklog = (p: { roomId?: string; items: Message[] }) => {
      if (p.roomId && (p.roomId === sessionId || p.roomId === publicChatRoomId)) {
        mergeBacklog(p.roomId, p.items);
      }
    };
    socket.on('chat:message', onMessage);
    socket.on('chat:backlog', onBacklog);

    // Private thread: dedicated session chat room.
    const joins: Array<Promise<unknown>> = [
      emitAck(socket, 'session:join', { sessionId, since: chatCursor(sessionId) }).catch(
        () => null,
      ),
    ];
    // Public companion chat: chat-only membership (no viewer count impact).
    if (publicChatRoomId) {
      joins.push(
        joinLiveRoom(publicChatRoomId, chatCursor(publicChatRoomId), true).catch(
          () => undefined,
        ),
      );
    }
    // Reconnects rejoin with cursors; each replay only fetches what's missed.
    const onConnect = () => {
      for (const id of [sessionId, publicChatRoomId].filter(Boolean) as string[]) {
        void (id === sessionId
          ? emitAck(socket, 'session:join', { sessionId: id, since: chatCursor(id) }).catch(
              () => undefined,
            )
          : joinLiveRoom(id, chatCursor(id), true).catch(() => undefined));
      }
    };
    socket.on('connect', onConnect);

    return () => {
      socket.off('chat:message', onMessage);
      socket.off('chat:backlog', onBacklog);
      socket.off('connect', onConnect);
      if (publicChatRoomId) void leaveLiveRoom(publicChatRoomId);
    };
  }, [sessionId, publicChatRoomId, pushMessage, mergeBacklog, chatCursor]);

  useEffect(() => {
    if (sessionId && session?.type) {
      void switchTo(sessionId, { video: session.type === 'video' });
    }
  }, [sessionId, session?.type, switchTo]);

  useEffect(() => {
    const onEnded = () => {
      setEnding(true);
      navigate(roomId ? `/live/${roomId}` : '/', { replace: true });
    };
    const onLowBalance = () => setOutOfCredit(true);
    const onTick = (p: { sessionId: string; tokens: number; balance: number }) => {
      if (p.sessionId !== sessionId) return;
      setLiveTokens(p.tokens);
      setLiveBalance(p.balance);
      setOutOfCredit(p.balance < (session?.ratePerMinTokens ?? 0));
    };
    socket.on('session:ended', onEnded);
    socket.on('session:low-balance', onLowBalance);
    socket.on('session:tick', onTick);
    return () => {
      socket.off('session:ended', onEnded);
      socket.off('session:low-balance', onLowBalance);
      socket.off('session:tick', onTick);
    };
  }, [socket, roomId, sessionId, navigate, session?.ratePerMinTokens]);

  async function endCall() {
    setEnding(true);
    try {
      await studioApi.endSession(sessionId!);
      navigate(roomId ? `/live/${roomId}` : '/');
    } finally {
      setEnding(false);
    }
  }

  if (loading) return <Skeleton height={400} />;
  if (error) return <ErrorState message={error} />;
  if (!session) return <ErrorState message="Session not found." retryLabel="Retry" onRetry={refetch} />;
  if (session.status === 'ended' || session.status === 'declined' || session.status === 'cancelled') {
    return (
      <ErrorState
        message={`This session is ${session.status}.`}
        retryLabel="Back to stream"
        onRetry={() => navigate(roomId ? `/live/${roomId}` : '/')}
      />
    );
  }

  const isVideo = session.type === 'video';
  const balance = liveBalance ?? session.viewerBalance ?? 0;
  const low = outOfCredit || balance < session.ratePerMinTokens;

  return (
    <div className="fl-page fl-page--xl">
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.6fr) minmax(280px, 340px)', gap: 'var(--fl-space-4)', alignItems: 'start' }}>
        <div className="fl-stack">
          <LiveRoomShell
            state={state}
            title={`Private ${session.type} session`}
            viewerCount={0}
          >
            <VideoPlayer
              stream={remoteStream}
              streamType="live"
              muted={false}
              autoPlay
              objectFit="contain"
              style={{ display: isVideo ? 'block' : 'none', width: '100%', height: '100%' }}
            />
            <VideoSurface
              stream={previewStream}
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
          <div className="fl-toolbar">
            <Badge variant="live">In call</Badge>
            <Button variant="danger" loading={ending} onClick={endCall}>
              End session
            </Button>
          </div>
        </div>
        <SessionChatPanel
          ownUserId={ownUserId}
          messagesByRoom={messagesByRoom}
          sessionId={sessionId!}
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
