import { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Mic, MicOff, TriangleAlert, Video, Wifi, WifiOff } from 'lucide-react';
import { Button, Input, Modal, Select, VideoSurface } from '@friend-live/ui';
import type { CategoryNode } from '@friend-live/contracts';
import { api } from '../../api/client';
import { useApi } from '../../lib/useApi';
import { useBroadcast } from '../../broadcast/BroadcastContext';

/**
 * The pre-flight modal. It is deliberately *not* a gate — one click from the
 * launchpad or the topbar still goes straight on air, because the whole
 * studio is built around that promise. What this offers is the one thing
 * one-click cannot: a place to name the show, and a place to find out that
 * the camera or microphone is blocked before the room is already full of
 * viewers.
 *
 * It is also the studio's only place that touches the camera. The console
 * deliberately never asks — a creator's camera light must not come on because
 * they opened the app — so this modal opens the capture once, on open, from a
 * single video+audio request, previews it, and hands the very same stream to
 * the broadcast engine. Arriving in the live room therefore needs no second
 * permission prompt.
 */

type Probe = 'checking' | 'ok' | 'blocked';

export interface PreFlightModalProps {
  open: boolean;
  onClose: () => void;
  /** Percent complete, for the "you can still go live" warning. */
  percent: number;
  /** Show title of the room already on air, if any. */
  liveTitle?: string | null;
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
  languages,
  onGoLive,
  starting,
  error,
}: PreFlightModalProps) {
  const categories = useApi(() => api.get<CategoryNode[]>('/categories/tree'));
  const { adoptStream, releaseStream } = useBroadcast();
  const [title, setTitle] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [language, setLanguage] = useState('');
  const [mic, setMic] = useState<Probe>('checking');
  const [camera, setCamera] = useState<Probe>('checking');
  const [online, setOnline] = useState(() => navigator.onLine);
  const wasOpen = useRef(false);
  const [capture, setCapture] = useState<MediaStream | null>(null);
  // Ownership of the capture, in one place: this modal's effect stops it on
  // close, and the broadcast engine owns it from the moment it is adopted.
  const adoptedRef = useRef(false);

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

  // The studio's one and only camera request: on open, both devices at once,
  // so the browser shows a single prompt instead of two.
  useEffect(() => {
    if (!open) return undefined;
    const media = navigator.mediaDevices;
    if (!media?.getUserMedia) {
      setCamera('blocked');
      setMic('blocked');
      return undefined;
    }
    let stream: MediaStream | null = null;
    let cancelled = false;
    adoptedRef.current = false;
    setCamera('checking');
    setMic('checking');
    media
      .getUserMedia({ video: true, audio: true })
      .then((s) => {
        if (cancelled) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = s;
        setCapture(s);
        const live = (kind: 'video' | 'audio') =>
          s.getTracks().some((t) => t.kind === kind && t.readyState === 'live');
        setCamera(live('video') ? 'ok' : 'blocked');
        setMic(live('audio') ? 'ok' : 'blocked');
      })
      .catch(() => {
        if (cancelled) return;
        setCapture(null);
        setCamera('blocked');
        setMic('blocked');
      });
    return () => {
      cancelled = true;
      // Adopted means the broadcast engine holds these tracks now; leaving
      // them running is its business, and stopping them here would take the
      // live room's own camera down.
      if (adoptedRef.current) {
        adoptedRef.current = false;
        return;
      }
      stream?.getTracks().forEach((t) => t.stop());
      setCapture(null);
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

  const blocked = camera === 'blocked' || mic === 'blocked';
  const missing = [camera === 'blocked' && 'video', mic === 'blocked' && 'audio'].filter(Boolean).join(' or ');

  // Hand the capture over before navigating, so the live room's first attach
  // finds the stream already in place and prompts for nothing.
  const goLive = () => {
    if (capture) {
      adoptStream(capture);
      adoptedRef.current = true;
    }
    onGoLive({
      title: title.trim() || undefined,
      categoryId: categoryId || undefined,
      language: language || undefined,
    });
  };

  // Backing out of an adopted capture must give the devices back, or the
  // creator walks away from a camera nobody is watching.
  const close = () => {
    if (adoptedRef.current) {
      adoptedRef.current = false;
      releaseStream();
      setCapture(null);
      setCamera('checking');
      setMic('checking');
    }
    onClose();
  };

  return (
    <Modal open={open} onClose={close} title="Set up your broadcast">
      <div className="fl-stack" style={{ gap: 'var(--fl-space-4)' }}>
        <div className="studio-bc-preflight">
          <VideoSurface stream={capture} muted autoPlay className="studio-bc-preflight__video" />
          <span className="studio-bc-preflight__tag">Camera preview</span>
        </div>

        <div className="studio-bc-probes">
          <ProbeChip
            Icon={Video}
            state={camera}
            okText="Camera ready"
            blockedText="Allow camera access"
            checkingText="Starting camera…"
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
          <Button onClick={goLive} loading={starting} block>
            Go live now
          </Button>
          <Button variant="ghost" onClick={close}>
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
