import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Badge,
  Button,
  CallBalanceOverlay,
  CallTimer,
  ErrorState,
  LiveRoomShell,
  Skeleton,
  VideoPlayer,
  VideoSurface,
} from '@friend-live/ui';
import { useBroadcast } from '../broadcast/BroadcastContext';
import { useSocket } from '../lib/useSocket';
import { useApi } from '../lib/useApi';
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
    </div>
  );
}
