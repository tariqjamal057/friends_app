import { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Mic, MicOff, TriangleAlert, Video, Wifi, WifiOff } from 'lucide-react';
import { Button, Input, Modal, Select, VideoSurface } from '@friend-live/ui';
import type { CategoryNode } from '@friend-live/contracts';
import { api } from '../../api/client';
import { useApi } from '../../lib/useApi';

/**
 * The pre-flight modal. It is deliberately *not* a gate — one click from the
 * launchpad or the topbar still goes straight on air, because the whole
 * studio is built around that promise. What this offers is the one thing
 * one-click cannot: a place to name the show, and a place to find out that
 * the microphone is blocked before the room is already full of viewers.
 *
 * The device checks are real probes, not reassuring labels. The console owns
 * the camera — it pre-warms video on mount so the click lands on air
 * instantly, and this modal reuses that same stream for the preview rather
 * than opening a second one. The microphone is the gap in that arrangement,
 * because the console deliberately never asks for it (a creator's mic light
 * should not come on just because they opened the app), so this modal asks
 * once, on open, and reports honestly.
 */

type Probe = 'checking' | 'ok' | 'blocked';

/** The console warms the camera on mount; this is the state it reports. */
export type ConsoleCameraState = 'warming' | 'ready' | 'blocked';

export const CAMERA_LABEL: Record<ConsoleCameraState, string> = {
  warming: 'Warming camera…',
  ready: 'Camera ready',
  blocked: 'Allow camera access',
};

export interface PreFlightModalProps {
  open: boolean;
  onClose: () => void;
  /** Percent complete, for the "you can still go live" warning. */
  percent: number;
  /** Show title of the room already on air, if any. */
  liveTitle?: string | null;
  /** The console's already-warmed camera stream, reused so the preview is free. */
  previewStream: MediaStream | null;
  /** That stream's state — the modal reports it rather than re-probing. */
  cameraState: ConsoleCameraState;
  languages: string[];
  onGoLive: (overrides: { title?: string; categoryId?: string; language?: string }) => void;
  starting: boolean;
  error: string | null;
}

/** Below this the modal says so — but still broadcasts. */
const WARN_BELOW = 60;

const FALLBACK_LANGUAGES = ['English', 'Hindi', 'Bengali', 'Spanish', 'Arabic'];

export function PreFlightModal({
  open,
  onClose,
  percent,
  liveTitle,
  previewStream,
  cameraState,
  languages,
  onGoLive,
  starting,
  error,
}: PreFlightModalProps) {
  const categories = useApi(() => api.get<CategoryNode[]>('/categories/tree'));
  const [title, setTitle] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [language, setLanguage] = useState('');
  const [mic, setMic] = useState<Probe>('checking');
  const [online, setOnline] = useState(() => navigator.onLine);
  const wasOpen = useRef(false);

  // Seed the form on the closed → open transition only. The panel behind this
  // modal refetches when the tab regains focus, and a dependency on
  // `languages` would otherwise wipe a title the creator is mid-way through
  // typing just because they alt-tabbed.
  useEffect(() => {
    if (open && !wasOpen.current) {
      setTitle(liveTitle ?? '');
      setCategoryId('');
      setLanguage(languages[0] ?? FALLBACK_LANGUAGES[0] ?? 'English');
    }
    wasOpen.current = open;
  }, [open, liveTitle, languages]);

  // The one device the console has not asked for. Audio only, on open only.
  useEffect(() => {
    if (!open) return undefined;
    const media = navigator.mediaDevices;
    if (!media?.getUserMedia) {
      setMic('blocked');
      return undefined;
    }
    let stream: MediaStream | null = null;
    let cancelled = false;
    setMic('checking');
    media
      .getUserMedia({ video: false, audio: true })
      .then((s) => {
        if (cancelled) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = s;
        setMic(s.getAudioTracks().some((t) => t.readyState === 'live') ? 'ok' : 'blocked');
      })
      .catch(() => {
        if (!cancelled) setMic('blocked');
      });
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, [open]);

  const categoryOptions = useMemo(
    () => [
      { value: '', label: 'No category' },
      ...(categories.data ?? [])
        .filter((c) => c.active)
        .map((c) => ({ value: c.id, label: c.name })),
    ],
    [categories.data],
  );

  const languageOptions = useMemo(() => {
    const pool = languages.length > 0 ? languages : FALLBACK_LANGUAGES;
    return pool.map((l) => ({ value: l, label: l }));
  }, [languages]);

  const camera: Probe = cameraState === 'warming' ? 'checking' : cameraState === 'ready' ? 'ok' : 'blocked';
  const blocked = camera === 'blocked' || mic === 'blocked';
  const missing = [camera === 'blocked' && 'video', mic === 'blocked' && 'audio'].filter(Boolean).join(' or ');

  return (
    <Modal open={open} onClose={onClose} title="Set up your broadcast">
      <div className="fl-stack" style={{ gap: 'var(--fl-space-4)' }}>
        <div className="studio-bc-preflight">
          <VideoSurface stream={previewStream} muted autoPlay className="studio-bc-preflight__video" />
          <span className="studio-bc-preflight__tag">Camera preview</span>
        </div>

        <div className="studio-bc-probes">
          <ProbeChip
            Icon={Video}
            state={camera}
            okText={CAMERA_LABEL.ready}
            blockedText={CAMERA_LABEL.blocked}
            checkingText={CAMERA_LABEL.warming}
          />
          <ProbeChip
            Icon={mic === 'blocked' ? MicOff : Mic}
            state={mic}
            okText="Mic ready"
            blockedText="Allow mic access"
            checkingText="Checking mic…"
          />
          <ProbeChip
            Icon={online ? Wifi : WifiOff}
            state={online ? 'ok' : 'blocked'}
            okText="Network good"
            blockedText="You are offline"
            checkingText="Checking network…"
          />
        </div>

        <Input
          label="Show title"
          value={title}
          maxLength={80}
          placeholder="Tonight's show"
          onChange={(e) => setTitle(e.target.value)}
          hint="Leave it empty and we title the room for you."
        />

        <div className="studio-bc-preflight__row">
          <Select
            label="Category"
            value={categoryId}
            options={categoryOptions}
            onChange={(e) => setCategoryId(e.target.value)}
          />
          <Select
            label="Language"
            value={language}
            options={languageOptions}
            onChange={(e) => setLanguage(e.target.value)}
          />
        </div>

        {percent < WARN_BELOW ? (
          <p className="studio-bc-warn">
            <TriangleAlert aria-hidden="true" />
            <span>
              {percent}% of your setup is done. You can go live now — creators who finish the
              checklist below first tend to earn more from their first show.
            </span>
          </p>
        ) : null}

        {blocked ? (
          <p className="studio-bc-warn studio-bc-warn--danger">
            <TriangleAlert aria-hidden="true" />
            <span>
              Your browser is blocking {missing}. Grant access and reopen this check, or you will be
              on air without {missing}.
            </span>
          </p>
        ) : null}

        {error ? <p className="fl-error" role="alert">{error}</p> : null}

        <div className="studio-bc-preflight__actions">
          <Button
            onClick={() =>
              onGoLive({
                title: title.trim() || undefined,
                categoryId: categoryId || undefined,
                language: language || undefined,
              })
            }
            loading={starting}
            block
          >
            Go live now
          </Button>
          <Button variant="ghost" onClick={onClose}>
            Later
          </Button>
        </div>
      </div>
    </Modal>
  );
}

function ProbeChip({
  Icon,
  state,
  okText,
  blockedText,
  checkingText,
}: {
  Icon: typeof Video;
  state: Probe;
  okText: string;
  blockedText: string;
  checkingText: string;
}) {
  const text = state === 'ok' ? okText : state === 'checking' ? checkingText : blockedText;
  return (
    <div className={`studio-bc-probe is-${state}`}>
      <Icon aria-hidden="true" />
      <span>{text}</span>
      {state === 'ok' ? <CheckCircle2 className="studio-bc-probe__ok" aria-hidden="true" /> : null}
    </div>
  );
}
