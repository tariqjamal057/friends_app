import { useCallback, useEffect, useRef, useState } from 'react';
import { Maximize, Minimize, Pause, Play, Volume2, VolumeX } from 'lucide-react';

interface VideoControlsProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  containerRef: React.RefObject<HTMLDivElement | null>;
  muted: boolean;
  onToggleMute: () => void;
}

export function VideoControls({ videoRef, containerRef, muted, onToggleMute }: VideoControlsProps) {
  const [playing, setPlaying] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);
  const [visible, setVisible] = useState(true);
  const [volume, setVolume] = useState(1);
  const [showVolume, setShowVolume] = useState(false);
  const hideTimer = useRef<number | null>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    const onVolume = () => {
      setVolume(video.muted ? 0 : video.volume);
    };
    video.addEventListener('play', onPlay);
    video.addEventListener('pause', onPause);
    video.addEventListener('volumechange', onVolume);
    setPlaying(!video.paused);
    setVolume(video.volume);
    return () => {
      video.removeEventListener('play', onPlay);
      video.removeEventListener('pause', onPause);
      video.removeEventListener('volumechange', onVolume);
    };
  }, [videoRef]);

  useEffect(() => {
    const onChange = () => setFullscreen(document.fullscreenElement === containerRef.current);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, [containerRef]);

  const armHide = useCallback(() => {
    if (hideTimer.current) window.clearTimeout(hideTimer.current);
    setVisible(true);
    hideTimer.current = window.setTimeout(() => {
      const video = videoRef.current;
      if (video && !video.paused && !document.fullscreenElement) setVisible(false);
    }, 3000);
  }, [videoRef]);

  useEffect(() => {
    armHide();
    const container = containerRef.current;
    if (!container) return;
    const onMove = () => armHide();
    container.addEventListener('pointermove', onMove);
    container.addEventListener('pointerleave', armHide);
    return () => {
      container.removeEventListener('pointermove', onMove);
      container.removeEventListener('pointerleave', armHide);
      if (hideTimer.current) window.clearTimeout(hideTimer.current);
    };
  }, [armHide, containerRef]);

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) void video.play().catch(() => {});
    else video.pause();
    armHide();
  };

  const toggleFullscreen = async () => {
    const container = containerRef.current;
    if (!container) return;
    if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
    else await container.requestFullscreen().catch(() => {});
    armHide();
  };

  const changeVolume = (value: number) => {
    const video = videoRef.current;
    if (!video) return;
    video.volume = value;
    video.muted = value === 0;
    setVolume(value);
    if (value > 0 && muted) onToggleMute();
  };

  return (
    <div
      className={`fl-videoctl${visible ? ' is-visible' : ''}`}
      onMouseEnter={() => setShowVolume(true)}
      onMouseLeave={() => setShowVolume(false)}
    >
      <button type="button" className="fl-videoctl__btn" aria-label={playing ? 'Pause' : 'Play'} onClick={togglePlay}>
        {playing ? <Pause size={16} strokeWidth={2} aria-hidden="true" /> : <Play size={16} strokeWidth={2} aria-hidden="true" />}
      </button>
      <button type="button" className="fl-videoctl__btn" aria-label={muted ? 'Unmute' : 'Mute'} onClick={onToggleMute}>
        {muted ? <VolumeX size={16} strokeWidth={2} aria-hidden="true" /> : <Volume2 size={16} strokeWidth={2} aria-hidden="true" />}
      </button>
      <input
        type="range"
        className={`fl-videoctl__volume${showVolume || muted ? ' is-open' : ''}`}
        min={0}
        max={1}
        step={0.05}
        value={volume}
        aria-label="Volume"
        onChange={(e) => changeVolume(Number(e.target.value))}
      />
      <button type="button" className="fl-videoctl__btn" aria-label={fullscreen ? 'Exit fullscreen' : 'Fullscreen'} onClick={toggleFullscreen}>
        {fullscreen ? <Minimize size={16} strokeWidth={2} aria-hidden="true" /> : <Maximize size={16} strokeWidth={2} aria-hidden="true" />}
      </button>
    </div>
  );
}
