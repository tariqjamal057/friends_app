import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Badge, Button, LiveRoomShell } from '@friend-live/ui';
import { useBroadcast } from '../broadcast/BroadcastContext';
import { studioApi } from '../api/resources';

export function GroupBroadcastPage() {
  const { roomId, groupId } = useParams<{ roomId: string; groupId: string }>();
  const navigate = useNavigate();
  const { state, isPaused, viewerCount, togglePause, error, previewRef, switchTo, stop, switching } = useBroadcast();
  const [ending, setEnding] = useState(false);

  useEffect(() => {
    if (groupId) void switchTo(groupId, { video: true });
  }, [groupId, switchTo]);

  async function endGroup() {
    setEnding(true);
    try {
      await stop();
      await studioApi.endStream(groupId!);
      navigate(`/live/${roomId}`);
    } finally {
      setEnding(false);
    }
  }

  return (
    <div className="fl-page fl-page--xl">
      <div className="fl-stack">
        {error ? (
          <div className="fl-error" role="alert">{error}</div>
        ) : null}
        <LiveRoomShell state={state} title="Private group broadcast" viewerCount={viewerCount}>
          <video
            ref={previewRef}
            autoPlay
            muted
            playsInline
            style={{ width: '100%', height: '100%', objectFit: 'contain' }}
          />
        </LiveRoomShell>
        <div className="fl-toolbar">
          <Badge variant={isPaused ? 'neutral' : 'live'}>{isPaused ? 'Paused' : 'Live'}</Badge>
          {switching ? <Badge variant="neutral">Switching…</Badge> : null}
          <div className="fl-row">
            <Button variant="secondary" onClick={togglePause}>
              {isPaused ? 'Resume' : 'Pause'}
            </Button>
            <Button variant="danger" loading={ending} onClick={endGroup}>
              End group
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
