import { useEffect, useReducer, useRef, useState } from 'react';
import { Device } from 'mediasoup-client';
import type { types as msTypes } from 'mediasoup-client';
import type { Message, CreatorStatus } from '@friend-live/contracts';
import {
  emitAck,
  getLiveSocket,
  joinLiveRoom,
  leaveLiveRoom,
  type RoomSnapshot,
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
  /** Currently pinned chat message of the room (null when nothing). */
  pinnedMessage: Message | null;
  sendMessage: (content: string) => void;
  sendGift: (giftId?: string | null, amountTokens?: number) => Promise<{ ok: boolean; error?: string; balance?: number }>;
  topTippers: import('./liveSession').Tipper[];
  tips: import('./liveSession').TipEvent[];
  expireTip: (key: string) => void;
  creatorMode: CreatorStatus;
  groupNonce: number;
  groupInvite: { groupId: string; priceTokens: number; scheduled: boolean } | null;
  clearGroupInvite: () => void;
  sessionEvent: { status: 'accepted' | 'declined'; sessionId: string; kind: 'voice' | 'video' } | null;
  clearSessionEvent: () => void;
  /** Live display stream for the stage player (null until media flows). */
  stream: MediaStream | null;
}

/**
 * Viewer side of any live room (public or paid group). Binds the shared
 * app socket to a room: atomic snapshot hydration on join, mediasoup
 * consumption, live chat backed by the cross-route cache, and full
 * transport teardown on both unmount and socket reconnect.
 */
export function useLiveRoom(roomId: string): LiveRoomState {
  const [state, dispatch] = useReducer(liveSessionReducer, roomId, (id) => ({
    ...initialLiveSessionState,
    messages: readChatCache(id),
  }));
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [groupNonce, setGroupNonce] = useState(0);
  const [groupInvite, setGroupInvite] = useState<{ groupId: string; priceTokens: number; scheduled: boolean } | null>(null);
  const [sessionEvent, setSessionEvent] = useState<{ status: 'accepted' | 'declined'; sessionId: string; kind: 'voice' | 'video' } | null>(null);

  const deviceRef = useRef<Device | null>(null);
  const pendingProducersRef = useRef<string[]>([]);
  // Everything owned by the current connection generation; torn down
  // wholesale on reconnect so consumers/transports never leak.
  const genRef = useRef<{ transports: msTypes.Transport[]; consumers: msTypes.Consumer[]; stream: MediaStream | null; tracks: MediaStreamTrack[]; recvTransport: msTypes.Transport | null; consumeChain: Promise<void>; recvTransportPromise: Promise<msTypes.Transport> | null }>({
    transports: [],
    consumers: [],
    stream: null,
    tracks: [],
    recvTransport: null,
    consumeChain: Promise.resolve(),
    recvTransportPromise: null,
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
      setStream(null);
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
        const snapshot = (await joinLiveRoom(roomId, since).catch(() => null)) as RoomSnapshot | null;
        if (disposed) return;
        if (snapshot) dispatch({ type: 'snapshot', snapshot });

        // Consume anything announced while the handshake was in flight.
        const pending = pendingProducersRef.current;
        pendingProducersRef.current = [];
        for (const producerId of pending) {
          void consumeProducer(socket, device, roomId, producerId, genRef.current, disposedRef, setStream);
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
      void consumeProducer(socket, d, roomId, producerId, genRef.current, disposedRef, setStream);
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
  }, [roomId]);

  // Keep the cross-route cache in sync with what is rendered.
  useEffect(() => {
    writeChatCache(roomId, state.messages);
  }, [roomId, state.messages]);

  // Pinned chat message (replayed by the server on stream:join, then kept
  // fresh by chat:pinned / chat:unpinned).
  const [pinnedMessage, setPinnedMessage] = useState<Message | null>(null);
  useEffect(() => {
    const socket = getLiveSocket();
    const onPinned = (p: { roomId: string; message: Message }) => {
      if (p.roomId === roomId) setPinnedMessage(p.message);
    };
    const onUnpinned = (p: { roomId: string }) => {
      if (p.roomId === roomId) setPinnedMessage(null);
    };
    socket.on('chat:pinned', onPinned);
    socket.on('chat:unpinned', onUnpinned);
    return () => {
      socket.off('chat:pinned', onPinned);
      socket.off('chat:unpinned', onUnpinned);
    };
  }, [roomId]);

  function sendMessage(content: string) {
    getLiveSocket().emit('chat:send', { roomId, content, kind: 'text' });
  }

  /** Send a catalogue gift (giftId) or a creator-configured tip amount. */
  async function sendGift(giftId?: string | null, amountTokens?: number) {
    try {
      const { balance } = await emitAck<{ balance: number }>(getLiveSocket(), 'gift:send', {
        roomId,
        ...(giftId ? { giftId } : { amountTokens }),
      });
      return { ok: true, balance };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : 'Could not send tip.' };
    }
  }

  return {
    state: state.phase,
    viewerCount: state.viewerCount,
    messages: state.messages,
    pinnedMessage,
    sendMessage,
    sendGift,
    topTippers: state.topTippers,
    tips: state.tips,
    expireTip: (key: string) => dispatch({ type: 'tipExpired', key }),
    creatorMode: state.creatorMode,
    groupNonce,
    groupInvite,
    clearGroupInvite: () => setGroupInvite(null),
    sessionEvent,
    clearSessionEvent: () => setSessionEvent(null),
    stream,
  };
}

async function consumeProducer(
  socket: ReturnType<typeof getLiveSocket>,
  device: Device,
  roomId: string,
  producerId: string,
  gen: { transports: msTypes.Transport[]; consumers: msTypes.Consumer[]; stream: MediaStream | null; tracks: MediaStreamTrack[]; recvTransport: msTypes.Transport | null; consumeChain: Promise<void>; recvTransportPromise: Promise<msTypes.Transport> | null },
  disposedRef: { current: boolean },
  setStream: (stream: MediaStream | null) => void,
) {
  // Serialize consumes so concurrent producer announcements don't race into
  // creating multiple recv transports (which yields duplicate SDP mids).
  gen.consumeChain = gen.consumeChain
    .then(async () => {
      if (disposedRef.current || !device.loaded) return;
      let transport = gen.recvTransport;
      if (!transport || transport.closed) {
        if (!gen.recvTransportPromise) {
          gen.recvTransportPromise = (async () => {
            const transportParams = await emitAck<msTypes.TransportOptions>(
              socket,
              'rtc:createTransport',
              { roomId, direction: 'consumer' },
            );
            if (disposedRef.current) throw new Error('disposed');
            const t = device.createRecvTransport(transportParams);
            t.on('connect', ({ dtlsParameters }, cb, errback) => {
              emitAck(socket, 'rtc:connectTransport', { roomId, transportId: transportParams.id, dtlsParameters })
                .then(cb)
                .catch(errback);
            });
            gen.transports.push(t);
            gen.recvTransport = t;
            return t;
          })().finally(() => { gen.recvTransportPromise = null; });
        }
        transport = await gen.recvTransportPromise;
      }
      if (disposedRef.current || !transport || transport.closed) return;

      const consumerParams = await emitAck<msTypes.ConsumerOptions>(socket, 'rtc:consume', {
        roomId,
        transportId: transport.id,
        producerId,
        rtpCapabilities: device.rtpCapabilities,
      });
      if (disposedRef.current) return;
      const consumer = await transport.consume(consumerParams);
      gen.consumers.push(consumer);

      const track = consumer.track;
      gen.tracks.push(track);
      const rerender = () => rebuildDisplayStream(gen, setStream);
      track.onunmute = rerender;
      track.onmute = rerender;
      rerender();
    })
    .catch((e) => {
      if (!disposedRef.current) console.error('consume failed', e);
    });
  return gen.consumeChain;
}

function rebuildDisplayStream(
  gen: { transports: msTypes.Transport[]; consumers: msTypes.Consumer[]; stream: MediaStream | null; tracks: MediaStreamTrack[] },
  setStream: (stream: MediaStream | null) => void,
) {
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
  const next = chosen.length > 0 ? new MediaStream(chosen) : null;
  gen.stream = next;
  setStream(next);
}
