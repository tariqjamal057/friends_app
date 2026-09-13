import {
  MediaPlayer,
  MediaProvider,
  Poster,
  type MediaPlayerInstance,
} from '@vidstack/react';
import {
  DefaultVideoLayout,
  defaultLayoutIcons,
} from '@vidstack/react/player/layouts/default';
import '@vidstack/react/player/styles/default/theme.css';
import '@vidstack/react/player/styles/default/layouts/video.css';
import { useEffect, useRef, type CSSProperties } from 'react';

export interface VideoPlayerProps {
  /** VOD source URL (mp4/webm/HLS). */
  src?: string;
  /** WebRTC MediaStream — takes precedence over `src`. */
  stream?: MediaStream | null;
  /** 'live' hides the seek bar/time and shows the live indicator. */
  streamType?: 'live' | 'on-demand';
  muted?: boolean;
  /** Fired whenever the user (or player) mutes/unmutes. */
  onMutedChange?: (muted: boolean) => void;
  autoPlay?: boolean;
  poster?: string;
  title?: string;
  /** Fill the parent box (cover) or letterbox (contain). */
  objectFit?: 'cover' | 'contain';
  className?: string;
  style?: CSSProperties;
}

/**
 * Shared video player used across the app. Wraps Vidstack's MediaPlayer so
 * every surface gets consistent controls, fullscreen, keyboard shortcuts and
 * autoplay handling without per-page plumbing.
 */
export function VideoPlayer({
  src,
  stream,
  streamType = 'on-demand',
  muted = false,
  onMutedChange,
  autoPlay = true,
  poster,
  title,
  objectFit = 'contain',
  className,
  style,
}: VideoPlayerProps) {
  const playerRef = useRef<MediaPlayerInstance>(null);

  const playerSrc = stream
    ? ({ src: stream, type: 'video/object' } as const)
    : src
      ? src
      : undefined;

  return (
    <MediaPlayer
      ref={playerRef}
      className={className ? `fl-vplayer ${className}` : 'fl-vplayer'}
      style={{ '--fl-video-object-fit': objectFit, ...style } as React.CSSProperties & Record<string, string>}
      src={playerSrc}
      streamType={streamType}
      muted={muted}
      autoPlay={autoPlay}
      playsInline
      title={title}
      viewType="video"
      onVolumeChange={(detail) => onMutedChange?.(detail.muted)}
    >
      <MediaProvider>
        {poster && !stream ? <Poster className="vds-poster" src={poster} alt={title ?? ''} /> : null}
      </MediaProvider>
      <DefaultVideoLayout icons={defaultLayoutIcons} noScrubGesture={streamType === 'live'} />
    </MediaPlayer>
  );
}

export interface VideoSurfaceProps {
  stream?: MediaStream | null;
  src?: string;
  muted?: boolean;
  autoPlay?: boolean;
  className?: string;
  style?: CSSProperties;
}

/**
 * Bare video element for lightweight surfaces (self-preview tiles, camera
 * checks) that don't need full player controls. Attaches a MediaStream via
 * srcObject or a URL via src.
 */
export function VideoSurface({ stream, src, muted = false, autoPlay = true, className, style }: VideoSurfaceProps) {
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    if (stream) {
      if (video.srcObject !== stream) video.srcObject = stream;
    } else if (src) {
      video.src = src;
    } else {
      video.srcObject = null;
    }
    if (autoPlay) void video.play().catch(() => undefined);
  }, [stream, src, autoPlay]);

  return <video ref={ref} muted={muted} autoPlay={autoPlay} playsInline className={className} style={style} />;
}
