import { Button } from './Button';

export interface CallControlsProps {
  muted: boolean;
  videoEnabled?: boolean;
  onToggleMute: () => void;
  onToggleVideo?: () => void;
  onEnd: () => void;
  ending?: boolean;
}

export function CallControls({ muted, videoEnabled, onToggleMute, onToggleVideo, onEnd, ending }: CallControlsProps) {
  return (
    <div className="fl-row" style={{ justifyContent: 'center', gap: 'var(--fl-space-3)' }}>
      <Button variant="secondary" onClick={onToggleMute}>
        {muted ? 'Unmute' : 'Mute'}
      </Button>
      {onToggleVideo ? (
        <Button variant="secondary" onClick={onToggleVideo}>
          {videoEnabled ? 'Camera off' : 'Camera on'}
        </Button>
      ) : null}
      <Button variant="danger" onClick={onEnd} loading={ending}>
        End session
      </Button>
    </div>
  );
}
