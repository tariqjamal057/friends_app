import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { CircleStop, Maximize, Mic, MicOff, Pause, Play, Video, VideoOff } from 'lucide-react';
import { Badge, IconButton, LiveRoomShell } from '@friend-live/ui';
import { useBroadcast } from '../broadcast/BroadcastContext';
import { studioApi } from '../api/resources';

export function GroupBroadcastPage() {
  const { roomId, groupId } = useParams<{ roomId: string; groupId: string }>();
  const navigate = useNavigate();
  const {
    state,
    isPaused,
    viewerCount,
    togglePause,
    micEnabled,
    cameraEnabled,
    toggleMic,
    toggleCamera,
    error,
    previewRef,
    switchTo,
    stop,
    switching,
  } = useBroadcast();
  const [ending, setEnding] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);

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
        <div className="studio-stage" ref={stageRef}>
          <LiveRoomShell state={state} title="Private group broadcast" viewerCount={viewerCount}>
            <video
              ref={previewRef}
              autoPlay
              muted
              playsInline
              style={{ width: '100%', height: '100%', objectFit: 'contain' }}
            />
          </LiveRoomShell>
          <div className="studio-media-controls" role="toolbar" aria-label="Video controls">
            <IconButton label={micEnabled ? 'Mute microphone' : 'Unmute microphone'} active={micEnabled} onClick={toggleMic}>
              {micEnabled ? <Mic size={15} strokeWidth={2} aria-hidden="true" /> : <MicOff size={15} strokeWidth={2} aria-hidden="true" />}
            </IconButton>
            <IconButton label={cameraEnabled ? 'Turn camera off' : 'Turn camera on'} active={cameraEnabled} onClick={toggleCamera}>
              {cameraEnabled ? <Video size={15} strokeWidth={2} aria-hidden="true" /> : <VideoOff size={15} strokeWidth={2} aria-hidden="true" />}
            </IconButton>
            <IconButton label={isPaused ? 'Resume broadcast' : 'Pause broadcast'} active={isPaused} onClick={togglePause}>
              {isPaused ? <Play size={15} strokeWidth={2} aria-hidden="true" /> : <Pause size={15} strokeWidth={2} aria-hidden="true" />}
            </IconButton>
            <IconButton label="Fullscreen" onClick={() => stageRef.current?.requestFullscreen?.()}>
              <Maximize size={15} strokeWidth={2} aria-hidden="true" />
            </IconButton>
            <IconButton label="End group" danger disabled={ending} onClick={() => void endGroup()}>
              <CircleStop size={15} strokeWidth={2} aria-hidden="true" />
            </IconButton>
          </div>
        </div>
        <div className="fl-toolbar">
          <Badge variant={isPaused ? 'neutral' : 'live'}>{isPaused ? 'Paused' : 'Live'}</Badge>
          {switching ? <Badge variant="neutral">Switching…</Badge> : null}
        </div>
      </div>
    </div>
  );
}
