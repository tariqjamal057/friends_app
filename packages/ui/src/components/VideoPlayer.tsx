import {
  MediaPlayer,
  MediaProvider,
  Poster,
  type MediaPlayerInstance,
} from '@vidstack/react';
import {
  DefaultVideoLayout,
  defaultLayoutIcons,
  type DefaultVideoLayoutSlots,
} from '@vidstack/react/player/layouts/default';
import '@vidstack/react/player/styles/default/theme.css';
import '@vidstack/react/player/styles/default/layouts/video.css';
import { useEffect, useRef, type CSSProperties } from 'react';

/**
 * 'default' — the full layout, for VOD surfaces and the creator media modal.
 * 'live'    — the browser chrome only: play, volume and fullscreen. Every
 *              control that a stream cannot honour is removed, so a live room
 *              does not grow a second control layer on top of this one.
 */
export type VideoPlayerControls = 'default' | 'live';

/**
 * Slots dropped for a live stream. A scrub bar, PiP, chapter/caption pickers
 * and a download button have no meaning without a seekable timeline. `title`
 * goes because a live surface draws its own creator line over the top of the
 * frame, and `liveButton` goes because seeking back to a live edge does not
 * exist for a WebRTC stream — leaving it would put a second, inert "LIVE"
 * badge next to the status pill the surface already shows.
 */
const LIVE_SLOTS: DefaultVideoLayoutSlots = {
  title: null,
  chapterTitle: null,
  timeSlider: null,
  liveButton: null,
  pipButton: null,
  airPlayButton: null,
  googleCastButton: null,
  captionButton: null,
  captions: null,
  downloadButton: null,
  chaptersMenu: null,
  settingsMenu: null,
};

export interface VideoPlayerProps {
  /** VOD source URL (mp4/webm/HLS). */
  src?: string;
  /** WebRTC MediaStream — takes precedence over `src`. */
  stream?: MediaStream | null;
  /** 'live' hides the seek bar/time and shows the live indicator. */
  streamType?: 'live' | 'on-demand';
  /** Which control layout to mount. Defaults to the full one. */
  controls?: VideoPlayerControls;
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
 *
 * The layout is the *only* control layer: callers overlay information, not
 * transport controls, so a viewer's volume and fullscreen buttons are never
 * rendered twice.
 */
export function VideoPlayer({
  src,
  stream,
  streamType = 'on-demand',
  controls = 'default',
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
      <DefaultVideoLayout
        icons={defaultLayoutIcons}
        noScrubGesture={streamType === 'live'}
        slots={controls === 'live' ? LIVE_SLOTS : undefined}
      />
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
  /** Fired when video track starts/stops producing frames (videoWidth changes). */
  onVideoTrackChange?: (active: boolean) => void;
}

/**
 * Bare video element for lightweight surfaces (self-preview tiles, camera
 * checks) that don't need full player controls. Attaches a MediaStream via
 * srcObject or a URL via src.
 */
export function VideoSurface({ stream, src, muted = false, autoPlay = true, className, style, onVideoTrackChange }: VideoSurfaceProps) {
  const ref = useRef<HTMLVideoElement>(null);
  const prevActive = useRef(false);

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

  // Poll videoWidth so the parent knows when the producer actually starts or
  // stops sending frames (track.muted / readyState don't always update).
  useEffect(() => {
    if (!onVideoTrackChange) return;
    const video = ref.current;
    if (!video) return;
    const id = setInterval(() => {
      const active = video.videoWidth > 0 && video.videoHeight > 0;
      if (active !== prevActive.current) {
        prevActive.current = active;
        onVideoTrackChange(active);
      }
    }, 500);
    return () => clearInterval(id);
  }, [onVideoTrackChange]);

  return <video ref={ref} muted={muted} autoPlay={autoPlay} playsInline className={className} style={style} />;
}
