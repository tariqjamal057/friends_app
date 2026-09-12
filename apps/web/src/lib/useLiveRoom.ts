import { useEffect, useReducer, useRef, useState } from 'react';
import { Device } from 'mediasoup-client';
import type { types as msTypes } from 'mediasoup-client';
import type { Message, CreatorStatus } from '@friend-live/contracts';
import {
  emitAck,
  getLiveSocket,
  joinLiveRoom,
  leaveLiveRoom,
} from './liveSocket';
import {
  initialLiveSessionState,
  liveSessionReducer,
  readChatCache,
  writeChatCache,
} from './liveSession';

interface LiveRoomState {
  state: import('@friend-live/contracts').ConnectionState;
  viewerCount: number;
  messages: Message[];
  sendMessage: (content: string) => void;
  sendGift: (giftId: string) => Promise<{ ok: boolean; error?: string; balance?: number }>;
  topTippers: import('./liveSession').Tipper[];
  tips: import('./liveSession').TipEvent[];
  expireTip: (key: string) => void;
  muted: boolean;
  playing: boolean;
  toggleMute: () => void;
  togglePlay: () => void;
  creatorMode: CreatorStatus;
  groupNonce: number;
  groupInvite: { groupId: string; priceTokens: number; scheduled: boolean } | null;
  clearGroupInvite: () => void;
  sessionEvent: { status: 'accepted' | 'declined'; sessionId: string; kind: 'voice' | 'video' } | null;
  clearSessionEvent: () => void;
}

/**
 * Viewer side of any live room (public or paid group). Binds the shared
 * app socket to a room: atomic snapshot hydration on join, mediasoup
 * consumption, live chat backed by the cross-route cache, and full
 * transport teardown on both unmount and socket reconnect.
 */
export function useLiveRoom(roomId: string, videoRef: React.RefObject<HTMLVideoElement>): LiveRoomState {
  const [state, dispatch] = useReducer(liveSessionReducer, roomId, (id) => ({
    ...initialLiveSessionState,
    messages: readChatCache(id),
  }));
  const [muted, setMuted] = useState(true);
  const [playing, setPlaying] = useState(true);
  const [groupNonce, setGroupNonce] = useState(0);
  const [groupInvite, setGroupInvite] = useState<{ groupId: string; priceTokens: number; scheduled: boolean } | null>(null);
  const [sessionEvent, setSessionEvent] = useState<{ status: 'accepted' | 'declined'; sessionId: string; kind: 'voice' | 'video' } | null>(null);

  const deviceRef = useRef<Device | null>(null);
  const pendingProducersRef = useRef<string[]>([]);
  // Everything owned by the current connection generation; torn down
  // wholesale on reconnect so consumers/transports never leak.
  const genRef = useRef<{ transports: msTypes.Transport[]; consumers: msTypes.Consumer[]; stream: MediaStream | null; tracks: MediaStreamTrack[] }>({
    transports: [],
    consumers: [],
    stream: null,
    tracks: [],
  });

  useEffect(() => {
    let disposed = false;
    const disposedRef = { get current() { return disposed; } };
    dispatch({ type: 'phase', phase: 'connecting' });

    const socket = getLiveSocket();
    deviceRef.current = null;

    function teardownGeneration() {
      const gen = genRef.current;
      for (const c of gen.consumers) c.close();
      gen.consumers = [];
      for (const t of gen.transports) t.close();
      gen.transports = [];
      for (const t of gen.tracks) {
        t.onunmute = null;
        t.onmute = null;
        t.stop();
      }
      gen.tracks = [];
      gen.stream = null;
      if (videoRef.current) videoRef.current.srcObject = null;
      pendingProducersRef.current = [];
      deviceRef.current = null;
    }

    async function setup(quiet = false) {
      if (!quiet) dispatch({ type: 'phase', phase: 'connecting' });
      teardownGeneration();
      // A fresh Device per connection generation — mediasoup throws if a
      // loaded device is `load()`ed again after a reconnect.
      const device = new Device();
      try {
        const caps = await emitAck<msTypes.RtpCapabilities>(socket, 'rtc:getRouterRtpCapabilities', { roomId });
        await device.load({ routerRtpCapabilities: caps });
        if (disposed) return;
        deviceRef.current = device;

        // Atomic hydration: room status + creator mode + viewer count land
        // as one server-truth payload instead of racing piecemeal events.
        // The chat cursor replays only messages missed since the cache.
        const cached = readChatCache(roomId);
        const since = cached.length > 0 ? cached[cached.length - 1]!.id : undefined;
        const snapshot = await joinLiveRoom(roomId, since).catch(() => null);
        if (disposed) return;
        if (snapshot) dispatch({ type: 'snapshot', snapshot });

        // Consume anything announced while the handshake was in flight.
        const pending = pendingProducersRef.current;
        pendingProducersRef.current = [];
        for (const producerId of pending) {
          void consumeProducer(socket, device, videoRef, roomId, producerId, genRef.current, disposedRef);
        }
      } catch (e) {
        console.error('live room setup failed', e);
        dispatch({ type: 'phase', phase: 'reconnecting' });
        throw e;
      }
    }

    // Bounded auto-retry so transient failures (API restart, media blip)
    // self-heal without a page refresh.
    let attempts = 0;
    function runSetup(opts: { quiet?: boolean } = {}) {
      if (disposed) return;
      attempts += 1;
      void setup(opts.quiet ?? false).catch(() => {
        if (!disposed && attempts < 5) setTimeout(() => runSetup(opts), Math.min(8000, 1000 * attempts));
      });
    }

    const onConnect = () => {
      attempts = 0;
      runSetup();
    };
    const onDisconnect = () => dispatch({ type: 'phase', phase: 'reconnecting' });
    const onEnded = () => {
      // Ended room: stop pulling media immediately; the shell shows the
      // ended state until the viewer navigates away.
      teardownGeneration();
      dispatch({ type: 'phase', phase: 'ended' });
    };
    const onPaused = () => {
      // Creator paused (or entered a private mode): media stops flowing —
      // tear the pipeline down so nothing decodes and no frames linger.
      teardownGeneration();
      dispatch({ type: 'phase', phase: 'paused' });
    };
    const onResumed = () => {
      dispatch({ type: 'phase', phase: 'live' });
      // Producers may have been re-announced while our pipeline was torn
      // down; rebuild it quietly (the join replay re-lists producers).
      runSetup({ quiet: true });
    };
    const onError = () => dispatch({ type: 'phase', phase: 'reconnecting' });
    const onViewerCount = ({ count }: { count: number }) => dispatch({ type: 'viewerCount', count });
    const onMessage = ({ message }: { message: Message }) => dispatch({ type: 'message', message });
    const onBacklog = ({ items }: { items: Message[] }) => dispatch({ type: 'backlog', items });
    const onNewProducer = ({ producerId }: { producerId: string }) => {
      const d = deviceRef.current;
      if (!d) {
        if (!pendingProducersRef.current.includes(producerId)) pendingProducersRef.current.push(producerId);
        return;
      }
      void consumeProducer(socket, d, videoRef, roomId, producerId, genRef.current, disposedRef);
    };
    // One canonical signal for the creator's mode; legacy aliases map onto it.
    // A private engagement means zero media for this room: drop the pipeline
    // (not just pause it) so nothing decodes — the room shows status only.
    // Returning to 'live' arrives with stream:resumed + producer re-fanout.
    const onCreatorMode = ({ status }: { status: CreatorStatus }) => {
      if (status !== 'live') teardownGeneration();
      dispatch({ type: 'creatorMode', status });
    };
    const onCreatorInCall = () => dispatch({ type: 'creatorMode', status: 'one_to_one' });
    const onCreatorCallEnded = () => dispatch({ type: 'creatorMode', status: 'live' });
    const onGroupAnnounced = (p: { groupId: string; priceTokens: number; scheduledForAt: string | null }) => {
      setGroupNonce((n) => n + 1);
      setGroupInvite({ groupId: p.groupId, priceTokens: p.priceTokens, scheduled: Boolean(p.scheduledForAt) });
    };
    const onGroupStarted = (p: { groupId: string }) => {
      setGroupNonce((n) => n + 1);
      setGroupInvite({ groupId: p.groupId, priceTokens: 0, scheduled: false });
    };
    const onGroupCancelled = () => setGroupNonce((n) => n + 1);
    const onSessionAccepted = (p: { sessionId: string; type?: string }) =>
      setSessionEvent({ status: 'accepted', sessionId: p.sessionId, kind: p.type === 'voice' ? 'voice' : 'video' });
    const onSessionDeclined = (p: { sessionId: string; type?: string }) =>
      setSessionEvent({ status: 'declined', sessionId: p.sessionId, kind: p.type === 'voice' ? 'voice' : 'video' });
    const onGift = (p: {
      giftId: string;
      giftName: string;
      iconUrl: string | null;
      senderId: string;
      senderName: string;
      amountTokens: number;
    }) => {
      if (!p.giftName) return; // legacy payload without enrichment
      dispatch({
        type: 'tip',
        tip: {
          key: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          ...p,
        },
      });
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('stream:ended', onEnded);
    socket.on('stream:paused', onPaused);
    socket.on('stream:resumed', onResumed);
    socket.on('stream:error', onError);
    socket.on('stream:viewer-count', onViewerCount);
    socket.on('chat:message', onMessage);
    socket.on('chat:backlog', onBacklog);
    socket.on('rtc:newProducer', onNewProducer);
    socket.on('creator:mode', onCreatorMode);
    socket.on('creator:in-call', onCreatorInCall);
    socket.on('creator:call-ended', onCreatorCallEnded);
    socket.on('private-group:announced', onGroupAnnounced);
    socket.on('private-group:started', onGroupStarted);
    socket.on('private-group:cancelled', onGroupCancelled);
    socket.on('session:accepted', onSessionAccepted);
    socket.on('session:declined', onSessionDeclined);
    socket.on('gift:received', onGift);

    if (socket.connected) runSetup();

    return () => {
      disposed = true;
      void leaveLiveRoom(roomId); // acked before the socket may be reused
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('stream:ended', onEnded);
      socket.off('stream:paused', onPaused);
      socket.off('stream:resumed', onResumed);
      socket.off('stream:error', onError);
      socket.off('stream:viewer-count', onViewerCount);
      socket.off('chat:message', onMessage);
      socket.off('chat:backlog', onBacklog);
      socket.off('rtc:newProducer', onNewProducer);
      socket.off('creator:mode', onCreatorMode);
      socket.off('creator:in-call', onCreatorInCall);
      socket.off('creator:call-ended', onCreatorCallEnded);
      socket.off('private-group:announced', onGroupAnnounced);
      socket.off('private-group:started', onGroupStarted);
      socket.off('private-group:cancelled', onGroupCancelled);
      socket.off('session:accepted', onSessionAccepted);
      socket.off('session:declined', onSessionDeclined);
      socket.off('gift:received', onGift);
      teardownGeneration();
    };
  }, [roomId, videoRef]);

  // Keep the cross-route cache in sync with what is rendered.
  useEffect(() => {
    writeChatCache(roomId, state.messages);
  }, [roomId, state.messages]);

  function sendMessage(content: string) {
    getLiveSocket().emit('chat:send', { roomId, content, kind: 'text' });
  }

  async function sendGift(giftId: string) {
    try {
      const res = await emitAck<{ ok: true; balance: number }>(getLiveSocket(), 'gift:send', { roomId, giftId });
      return { ok: true, balance: res.balance };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : 'Could not send tip.' };
    }
  }

  function toggleMute() {
    const next = !muted;
    setMuted(next);
    if (videoRef.current) videoRef.current.muted = next;
  }

  function togglePlay() {
    const next = !playing;
    setPlaying(next);
    if (videoRef.current) {
      if (next) videoRef.current.play().catch(() => undefined);
      else videoRef.current.pause();
    }
  }

  return {
    state: state.phase,
    viewerCount: state.viewerCount,
    messages: state.messages,
    sendMessage,
    sendGift,
    topTippers: state.topTippers,
    tips: state.tips,
    expireTip: (key: string) => dispatch({ type: 'tipExpired', key }),
    muted,
    playing,
    toggleMute,
    togglePlay,
    creatorMode: state.creatorMode,
    groupNonce,
    groupInvite,
    clearGroupInvite: () => setGroupInvite(null),
    sessionEvent,
    clearSessionEvent: () => setSessionEvent(null),
  };
}

async function consumeProducer(
  socket: ReturnType<typeof getLiveSocket>,
  device: Device,
  videoRef: React.RefObject<HTMLVideoElement>,
  roomId: string,
  producerId: string,
  gen: { transports: msTypes.Transport[]; consumers: msTypes.Consumer[]; stream: MediaStream | null; tracks: MediaStreamTrack[] },
  disposedRef: { current: boolean },
) {
  try {
    const transportParams = await emitAck<msTypes.TransportOptions>(
      socket,
      'rtc:createTransport',
      { roomId, direction: 'consumer' },
    );
    if (disposedRef.current) return;
    const transport = device.createRecvTransport(transportParams);
    gen.transports.push(transport);

    transport.on('connect', ({ dtlsParameters }, cb, errback) => {
      emitAck(socket, 'rtc:connectTransport', { roomId, transportId: transportParams.id, dtlsParameters })
        .then(cb)
        .catch(errback);
    });

    const consumerParams = await emitAck<msTypes.ConsumerOptions>(socket, 'rtc:consume', {
      roomId,
      transportId: transportParams.id,
      producerId,
      rtpCapabilities: device.rtpCapabilities,
    });
    if (disposedRef.current) return;
    const consumer = await transport.consume(consumerParams);
    gen.consumers.push(consumer);

    // Track arbitration: rather than piling every consumer track into one
    // MediaStream (zombie first-track trap — see rebuildDisplayStream), keep
    // the pool and attach exactly one live track per kind to the element.
    const track = consumer.track;
    gen.tracks.push(track);
    const rerender = () => rebuildDisplayStream(gen, videoRef);
    track.onunmute = rerender;
    track.onmute = rerender;
    rerender();
  } catch (e) {
    console.error('consume failed', e);
  }
}

/**
 * The media room can hold several producers per kind — a creator reconnecting
 * in dev (React StrictMode double-publish) or after an unfinished previous
 * session leaves zombie producers behind. Chromium only renders the FIRST
 * video track of the MediaStream attached to a <video> element, so if a stale
 * track lands first the frame stays black forever. Consumers collect the
 * whole track pool; the display stream is rebuilt from the live (RTP-flowing)
 * track of each kind whenever tracks transition.
 */
function rebuildDisplayStream(
  gen: { transports: msTypes.Transport[]; consumers: msTypes.Consumer[]; stream: MediaStream | null; tracks: MediaStreamTrack[] },
  videoRef: React.RefObject<HTMLVideoElement>,
) {
  const video = videoRef.current;
  if (!video) return;
  const pick = (kind: 'audio' | 'video'): MediaStreamTrack | null => {
    const live = gen.tracks.filter((t) => t.kind === kind && t.readyState === 'live');
    if (live.length === 0) return null;
    return live.find((t) => !t.muted) ?? live[0]!;
  };
  const chosen: MediaStreamTrack[] = [];
  const audio = pick('audio');
  if (audio) chosen.push(audio);
  const vid = pick('video');
  if (vid) chosen.push(vid);
  if (
    gen.stream &&
    gen.stream.getTracks().length === chosen.length &&
    gen.stream.getTracks().every((t) => chosen.includes(t))
  ) {
    return;
  }
  const next = new MediaStream(chosen);
  gen.stream = next;
  video.srcObject = next;
  void video.play().catch(() => undefined);
}
