import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Device } from 'mediasoup-client';
import type { types as msTypes } from 'mediasoup-client';
import type { ConnectionState, Message } from '@friend-live/contracts';
import { emitAck, getLiveSocket, joinLiveRoom, leaveLiveRoom } from '../lib/liveSocket';

interface SessionRequest {
  sessionId: string;
  type: 'voice' | 'video';
}

interface GroupJoined {
  groupId: string;
  viewerId: string;
}

export interface BroadcastContextValue {
  state: ConnectionState;
  error: string | null;
  viewerCount: number;
  messages: Message[];
  previewRef: React.RefObject<HTMLVideoElement>;
  remoteRef: React.RefObject<HTMLVideoElement>;
  activeRoomId: string | null;
  isPaused: boolean;
  switching: boolean;
  micEnabled: boolean;
  cameraEnabled: boolean;
  start: (roomId: string, opts?: { video?: boolean }) => Promise<void>;
  switchTo: (roomId: string, opts?: { video?: boolean }) => Promise<void>;
  stop: () => Promise<void>;
  togglePause: () => void;
  toggleMic: () => void;
  toggleCamera: () => void;
  sendMessage: (content: string) => void;
  sessionRequest: SessionRequest | null;
  clearSessionRequest: () => void;
  groupJoined: GroupJoined | null;
  clearGroupJoined: () => void;
}

const BroadcastContext = createContext<BroadcastContextValue | null>(null);

export function BroadcastProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<ConnectionState>('connecting');
  const [viewerCount, setViewerCount] = useState(0);
  const [messages, setMessages] = useState<Message[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [switching, setSwitching] = useState(false);
  const [sessionRequest, setSessionRequest] = useState<SessionRequest | null>(null);
  const [groupJoined, setGroupJoined] = useState<GroupJoined | null>(null);
  const [micEnabled, setMicEnabled] = useState(true);
  const [cameraEnabled, setCameraEnabled] = useState(true);

  const previewRef = useRef<HTMLVideoElement>(null);
  const remoteRef = useRef<HTMLVideoElement>(null);
  const deviceRef = useRef<Device | null>(null);
  const sendTransportRef = useRef<msTypes.Transport | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const consumersRef = useRef<msTypes.Consumer[]>([]);
  const recvTransportRef = useRef<msTypes.Transport | null>(null);
  const activeRoomIdRef = useRef<string | null>(null);
  // Serializes mode switches: concurrent requests queue instead of being
  // silently dropped, and each one rolls back on failure.
  const switchChainRef = useRef<Promise<void>>(Promise.resolve());

  const stateRef = useRef(state);
  stateRef.current = state;
  const messagesRef = useRef<Message[]>([]);
  messagesRef.current = messages;

  const clearRemote = useCallback(() => {
    for (const c of consumersRef.current) c.close();
    consumersRef.current = [];
    recvTransportRef.current?.close();
    recvTransportRef.current = null;
    remoteStreamRef.current = null;
    if (remoteRef.current) remoteRef.current.srcObject = null;
  }, []);

  // Socket listeners bind ONCE for the provider's lifetime; room-scoped
  // handlers gate on activeRoomIdRef so they always reflect current truth.
  useEffect(() => {
    const socket = getLiveSocket();
    const isLive = () => stateRef.current !== 'ended';
    const inActiveRoom = (roomId?: string) => roomId === undefined || roomId === activeRoomIdRef.current;

    const onConnect = () => {
      if (!isLive()) return;
      setState('live');
      // Re-join so the server replays producers/count for the new socket id.
      // The chat cursor replays only messages missed since the disconnect.
      const roomId = activeRoomIdRef.current;
      if (roomId) {
        const since = messagesRef.current.length > 0 ? messagesRef.current[messagesRef.current.length - 1]!.id : undefined;
        void emitAck(socket, 'stream:join', { roomId, since }).catch(() => undefined);
      }
    };
    const onDisconnect = () => setState((s) => (s === 'ended' ? s : 'reconnecting'));
    const onPaused = () => setState((s) => (s === 'ended' ? s : 'paused'));
    const onResumed = () => setState((s) => (s === 'ended' ? s : 'live'));
    const onEnded = () => setState('ended');
    const onViewerCount = (p: { roomId: string; count: number }) => {
      if (p.roomId === activeRoomIdRef.current) setViewerCount(p.count);
    };
    const onMessage = (p: { roomId?: string; message: Message }) => {
      if (!inActiveRoom(p.roomId)) return;
      setMessages((prev) => (prev.some((m) => m.id === p.message.id) ? prev : [...prev, p.message]));
    };
    const onBacklog = (p: { roomId?: string; items: Message[] }) => {
      if (!inActiveRoom(p.roomId)) return;
      setMessages((prev) => {
        const seen = new Set(prev.map((m) => m.id));
        return [...p.items.filter((m) => !seen.has(m.id)).reverse(), ...prev];
      });
    };
    const onNewProducer = (p: { roomId: string; producerId: string }) => {
      if (p.roomId !== activeRoomIdRef.current) return;
      void consumeProducer(p.roomId, p.producerId);
    };
    const onSessionIncoming = (p: { sessionId: string; type: string }) =>
      setSessionRequest({ sessionId: p.sessionId, type: p.type === 'voice' ? 'voice' : 'video' });
    const onSessionCancelled = (p: { sessionId: string }) =>
      setSessionRequest((prev) => (prev?.sessionId === p.sessionId ? null : prev));
    const onGroupJoined = (p: { groupId: string; viewerId: string }) => setGroupJoined(p);

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('stream:paused', onPaused);
    socket.on('stream:resumed', onResumed);
    socket.on('stream:ended', onEnded);
    socket.on('stream:viewer-count', onViewerCount);
    socket.on('chat:message', onMessage);
    socket.on('chat:backlog', onBacklog);
    socket.on('rtc:newProducer', onNewProducer);
    socket.on('session:incoming', onSessionIncoming);
    socket.on('session:cancelled', onSessionCancelled);
    socket.on('private-group:joined', onGroupJoined);

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('stream:paused', onPaused);
      socket.off('stream:resumed', onResumed);
      socket.off('stream:ended', onEnded);
      socket.off('stream:viewer-count', onViewerCount);
      socket.off('chat:message', onMessage);
      socket.off('chat:backlog', onBacklog);
      socket.off('rtc:newProducer', onNewProducer);
      socket.off('session:incoming', onSessionIncoming);
      socket.off('session:cancelled', onSessionCancelled);
      socket.off('private-group:joined', onGroupJoined);
    };
  }, []);

  async function ensureRecvTransport(roomId: string, device: Device): Promise<msTypes.Transport> {
    if (recvTransportRef.current && !recvTransportRef.current.closed) return recvTransportRef.current;
    const socket = getLiveSocket();
    const tp = await emitAck<msTypes.TransportOptions>(socket, 'rtc:createTransport', {
      roomId,
      direction: 'consumer',
    });
    const transport = device.createRecvTransport(tp);
    transport.on('connect', ({ dtlsParameters }, cb, errback) => {
      emitAck(socket, 'rtc:connectTransport', { roomId, transportId: tp.id, dtlsParameters })
        .then(cb)
        .catch(errback);
    });
    recvTransportRef.current = transport;
    return transport;
  }

  async function consumeProducer(roomId: string, producerId: string) {
    const device = deviceRef.current;
    if (!device) return;
    let transport: msTypes.Transport;
    try {
      transport = await ensureRecvTransport(roomId, device);
    } catch (e) {
      console.error('recv transport failed', e);
      return;
    }
    try {
      const consumerParams = await emitAck<msTypes.ConsumerOptions>(getLiveSocket(), 'rtc:consume', {
        roomId,
        transportId: transport.id,
        producerId,
        rtpCapabilities: device.rtpCapabilities,
      });
      const consumer = await transport.consume(consumerParams);
      consumersRef.current.push(consumer);

      if (!remoteStreamRef.current) {
        remoteStreamRef.current = new MediaStream();
        if (remoteRef.current) remoteRef.current.srcObject = remoteStreamRef.current;
      }
      remoteStreamRef.current.addTrack(consumer.track);
      if (remoteRef.current) remoteRef.current.play().catch(() => undefined);
    } catch (e) {
      console.error('consume failed', e);
    }
  }

  const ensureDevice = useCallback(async (roomId: string) => {
    if (!deviceRef.current) {
      const device = new Device();
      const caps = await emitAck<msTypes.RtpCapabilities>(getLiveSocket(), 'rtc:getRouterRtpCapabilities', { roomId });
      await device.load({ routerRtpCapabilities: caps });
      deviceRef.current = device;
    }
    return deviceRef.current;
  }, []);

  const ensureStream = useCallback(async (video: boolean) => {
    if (localStreamRef.current) return localStreamRef.current;
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error(
        'Camera and microphone access requires a secure context (HTTPS or localhost). ' +
          'On a phone over LAN, enable chrome://flags/#unsafely-treat-insecure-origin-as-secure ' +
          'and add this origin, or open the app through an HTTPS tunnel.',
      );
    }
    // The console page pre-warms the camera and releases it on unmount; a
    // broadcast start that races that release can be rejected by the OS.
    // One short retry absorbs the handoff.
    const grab = () =>
      navigator.mediaDevices.getUserMedia({ video, audio: true }).then((stream) => {
        localStreamRef.current = stream;
        if (previewRef.current) previewRef.current.srcObject = stream;
        return stream;
      });
    try {
      return await grab();
    } catch (e) {
      await new Promise((r) => setTimeout(r, 350));
      try {
        return await grab();
      } catch {
        throw e;
      }
    }
  }, []);

  const createSendTransport = useCallback(async (roomId: string, device: Device) => {
    const socket = getLiveSocket();
    const transportParams = await emitAck<msTypes.TransportOptions>(
      socket,
      'rtc:createTransport',
      { roomId, direction: 'producer' },
    );
    const transport = device.createSendTransport(transportParams);
    transport.on('connect', ({ dtlsParameters }, cb, errback) => {
      emitAck(socket, 'rtc:connectTransport', {
        roomId,
        transportId: transportParams.id,
        dtlsParameters,
      })
        .then(cb)
        .catch(errback);
    });
    transport.on('produce', (params, cb, errback) => {
      emitAck<{ producerId: string }>(socket, 'rtc:produce', {
        roomId,
        transportId: transportParams.id,
        kind: params.kind,
        rtpParameters: params.rtpParameters,
      })
        .then((res) => cb({ id: res.producerId }))
        .catch(errback);
    });
    return transport;
  }, []);

  /**
   * Core room attachment, always executed on the switch chain. Builds the
   * new media pipeline BEFORE touching the old one, so any failure leaves
   * the current broadcast running and only surfaces an error.
   */
  const attachRoom = useCallback(
    async (roomId: string, video: boolean) => {
      const prevRoom = activeRoomIdRef.current;
      if (prevRoom === roomId && sendTransportRef.current) {
        if (previewRef.current && localStreamRef.current) previewRef.current.srcObject = localStreamRef.current;
        return;
      }
      if (prevRoom !== null) setSwitching(true);
      setError(null);
      setMessages([]);
      setViewerCount(0);

      let builtTransport: msTypes.Transport | null = null;
      let joinedNew = false;
      try {
        const device = await ensureDevice(roomId);
        const stream = await ensureStream(video);

        const snapshot = await joinLiveRoom(roomId, messagesRef.current.at(-1)?.id);
        joinedNew = true;
        if (snapshot.roomStatus === 'ended') setState('ended');

        builtTransport = await createSendTransport(roomId, device);
        for (const track of stream.getTracks()) {
          if (track.kind === 'video' && !video) continue;
          await builtTransport.produce({ track });
        }

        // Commit point — everything succeeded. Retire the old room now.
        clearRemote();
        sendTransportRef.current?.close();
        sendTransportRef.current = builtTransport;
        builtTransport = null;

        if (prevRoom && prevRoom !== roomId) void leaveLiveRoom(prevRoom);
        activeRoomIdRef.current = roomId;
        setActiveRoomId(roomId);
        setState((s) => (s === 'ended' ? s : snapshot.roomStatus === 'paused' ? 'paused' : 'live'));
      } catch (e) {
        // Roll back anything half-built; the previous room stays live.
        builtTransport?.close();
        if (joinedNew && prevRoom !== roomId) void leaveLiveRoom(roomId);
        const message = e instanceof Error ? e.message : 'Failed to switch stream';
        setError(message);
        setState((s) => (s === 'ended' ? s : prevRoom ? 'live' : 'reconnecting'));
        throw new Error(message);
      } finally {
        setSwitching(false);
      }
    },
    [ensureDevice, ensureStream, createSendTransport, clearRemote],
  );

  const enqueueAttach = useCallback(
    (roomId: string, video: boolean): Promise<void> => {
      const run = switchChainRef.current.then(() => attachRoom(roomId, video)).catch(() => undefined);
      switchChainRef.current = run;
      return run;
    },
    [attachRoom],
  );

  const start = useCallback(
    (roomId: string, opts?: { video?: boolean }) => enqueueAttach(roomId, opts?.video ?? true),
    [enqueueAttach],
  );

  const switchTo = useCallback(
    (roomId: string, opts?: { video?: boolean }) => enqueueAttach(roomId, opts?.video ?? true),
    [enqueueAttach],
  );

  const stop = useCallback(async () => {
    const roomId = activeRoomIdRef.current;
    if (roomId) void leaveLiveRoom(roomId);
    sendTransportRef.current?.close();
    sendTransportRef.current = null;
    clearRemote();
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    localStreamRef.current = null;
    if (previewRef.current) previewRef.current.srcObject = null;
    deviceRef.current = null;
    activeRoomIdRef.current = null;
    setActiveRoomId(null);
    setMessages([]);
    setViewerCount(0);
    setState('ended');
  }, [clearRemote]);

  const togglePause = useCallback(() => {
    const roomId = activeRoomIdRef.current;
    if (!roomId) return;
    const paused = stateRef.current !== 'paused';
    setState((s) => (s === 'ended' ? s : paused ? 'paused' : 'live'));
    getLiveSocket().emit(paused ? 'rtc:pause' : 'rtc:resume', { roomId });
  }, []);

  // Local device toggles flip the captured track; mediasoup keeps the
  // producer and simply stops sending frames while a track is disabled.
  const toggleMic = useCallback(() => {
    const track = localStreamRef.current?.getAudioTracks()[0];
    if (!track) return;
    track.enabled = !track.enabled;
    setMicEnabled(track.enabled);
  }, []);

  const toggleCamera = useCallback(() => {
    const track = localStreamRef.current?.getVideoTracks()[0];
    if (!track) return;
    track.enabled = !track.enabled;
    setCameraEnabled(track.enabled);
  }, []);

  const sendMessage = useCallback((content: string) => {
    const roomId = activeRoomIdRef.current;
    if (roomId) getLiveSocket().emit('chat:send', { roomId, content, kind: 'text' });
  }, []);

  useEffect(() => {
    return () => {
      // Shared socket stays alive for the app lifetime; just release media.
      sendTransportRef.current?.close();
      sendTransportRef.current = null;
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
      clearRemote();
    };
  }, [clearRemote]);

  const value: BroadcastContextValue = {
    state,
    error,
    viewerCount,
    messages,
    previewRef,
    remoteRef,
    activeRoomId,
    isPaused: state === 'paused',
    switching,
    micEnabled,
    cameraEnabled,
    start,
    switchTo,
    stop,
    togglePause,
    toggleMic,
    toggleCamera,
    sendMessage,
    sessionRequest,
    clearSessionRequest: () => setSessionRequest(null),
    groupJoined,
    clearGroupJoined: () => setGroupJoined(null),
  };

  return <BroadcastContext.Provider value={value}>{children}</BroadcastContext.Provider>;
}

export function useBroadcast(): BroadcastContextValue {
  const ctx = useContext(BroadcastContext);
  if (!ctx) throw new Error('useBroadcast must be used within BroadcastProvider');
  return ctx;
}
