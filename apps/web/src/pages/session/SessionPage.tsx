import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  CallBalanceOverlay,
  CallControls,
  CallTimer,
  ErrorState,
  LiveRoomShell,
  Skeleton,
  VideoPlayer,
  VideoSurface,
  useToast,
} from '@friend-live/ui';
import { sessionsApi } from '../../api/resources';
import { useApi } from '../../lib/useApi';
import { useCall } from '../../lib/useCall';
import { useSocket } from '../../lib/useSocket';

export function SessionPage() {
  const { id, kind } = useParams<{ id: string; kind: 'voice' | 'video' }>();
  const navigate = useNavigate();
  const { toast } = useToast();
  const socket = useSocket();
  const { data: session, loading, error, refetch } = useApi(() => sessionsApi.get(id!), [id]);
  const call = useCall(id!, { video: kind === 'video' });
  const [ending, setEnding] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);
  const [liveTokens, setLiveTokens] = useState<number | null>(null);
  const [liveBalance, setLiveBalance] = useState<number | null>(null);
  const [outOfCredit, setOutOfCredit] = useState(false);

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
    </div>
  );
}
