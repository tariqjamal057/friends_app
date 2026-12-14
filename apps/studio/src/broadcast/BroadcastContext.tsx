import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Device } from 'mediasoup-client';
import type { types as msTypes } from 'mediasoup-client';
import type { ConnectionState, Message, ParticipantRoleMap } from '@friend-live/contracts';
import { emitAck, getLiveSocket, joinLiveRoom, leaveLiveRoom, type RoomSnapshot } from '../lib/liveSocket';

interface SessionRequest {
  sessionId: string;
  type: 'voice' | 'video';
}

interface GroupJoined {
  groupId: string;
  viewerId: string;
}

/**
 * Live outbound telemetry for the studio's stream console. Every field is
 * nullable on purpose: a browser that does not report a given metric should
 * render "—", never a fabricated zero that reads as a real problem.
 */
export interface StreamStats {
  /** Outbound video bitrate in kbps, averaged over the sampling window. */
  videoKbps: number | null;
  /** Outbound audio bitrate in kbps, averaged over the sampling window. */
  audioKbps: number | null;
  /** Outbound video resolution, e.g. "1080p · 30fps". */
  resolution: string | null;
  /** Round-trip time to the SFU in seconds. */
  latencySec: number | null;
  /** Percentage of packets the SFU never received. */
  packetLossPct: number | null;
}

/**
 * The DOM's `RTCStats` is an empty marker type, so the fields we read off
 * `outbound-rtp` / `remote-inbound-rtp` are declared here instead. Every
 * field is optional: support varies by browser and by transport.
 */
interface RtpStats {
  type?: string;
  isRemote?: boolean;
  bytesSent?: number;
  frameWidth?: number;
  frameHeight?: number;
  framesPerSecond?: number;
  packetsLost?: number;
  packetsReceived?: number;
  roundTripTime?: number;
}

export interface BroadcastContextValue {
  state: ConnectionState;
  error: string | null;
  viewerCount: number;
  /** Chat of the PRIMARY chat room (the room the broadcast's chat is anchored to). */
  messages: Message[];
  /** Chat history per joined chat room — lets a page render several chats. */
  chatMessagesByRoom: Record<string, Message[]>;
  /**
   * Who is in the active room and how their chat reads. Delivered by the
   * `stream:join` snapshot and used to tint bubbles by role.
   */
  participants: ParticipantRoleMap;
  /** Local camera preview stream for self-view tiles. */
  previewStream: MediaStream | null;
  /** Remote display stream (when consuming another room's media). */
  remoteStream: MediaStream | null;
  activeRoomId: string | null;
  /** Chat is anchored to the public room even while broadcasting a group. */
  chatRoomId: string | null;
  isPaused: boolean;
  switching: boolean;
  micEnabled: boolean;
  cameraEnabled: boolean;
  start: (
    roomId: string,
    opts?: { video?: boolean; chatRoomId?: string },
  ) => Promise<void>;
  switchTo: (roomId: string, opts?: { video?: boolean; keepChat?: boolean }) => Promise<void>;
  stop: () => Promise<void>;
  togglePause: () => void;
  toggleMic: () => void;
  toggleCamera: () => void;
  /**
   * Take ownership of a stream that was opened elsewhere — the pre-flight
   * setup page grabs camera and mic in one prompt and hands the result here,
   * so arriving in the live room needs no second permission request.
   */
  adoptStream: (stream: MediaStream) => void;
  /**
   * Drop a stream that was adopted but never broadcast (the creator backed out
   * of "Go live now"). Releases the devices without touching room state, which
   * `stop` would.
   */
  releaseStream: () => void;
  /**
   * Send a chat message. Without a target room it goes to the primary chat
   * room; panels for secondary chats pass their own room id.
   */
  sendMessage: (content: string, roomId?: string) => void;
  /**
   * Join a secondary chat room (e.g. the creator keeps the public chat alive
   * while broadcasting a private group). Messages are tracked per room.
   */
  joinChatRoom: (roomId: string) => void;
  /** Leave a secondary chat room joined via joinChatRoom. */
  leaveChatRoom: (roomId: string) => void;
  sessionRequest: SessionRequest | null;
  clearSessionRequest: () => void;
  groupJoined: GroupJoined | null;
  clearGroupJoined: () => void;
  /**
   * Sample the live producer's WebRTC stats. Returns nulls when nothing is
   * being produced (or the browser has no `getStats`), so the console can
   * show an honest "—" instead of guessing.
   */
  getStreamStats: () => Promise<StreamStats>;
}

const BroadcastContext = createContext<BroadcastContextValue | null>(null);

export function BroadcastProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<ConnectionState>('connecting');
  const [viewerCount, setViewerCount] = useState(0);
  const [messages, setMessages] = useState<Message[]>([]);
  const [chatMessagesByRoom, setChatMessagesByRoom] = useState<Record<string, Message[]>>({});
  const [participants, setParticipants] = useState<ParticipantRoleMap>({});
  const [error, setError] = useState<string | null>(null);
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [switching, setSwitching] = useState(false);
  const [sessionRequest, setSessionRequest] = useState<SessionRequest | null>(null);
  const [groupJoined, setGroupJoined] = useState<GroupJoined | null>(null);
  const [micEnabled, setMicEnabled] = useState(true);
  const [cameraEnabled, setCameraEnabled] = useState(true);
  const [previewStream, setPreviewStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);

  const deviceRef = useRef<Device | null>(null);
  const sendTransportRef = useRef<msTypes.Transport | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  /** Live outbound producers, kept only so the stream console can read stats. */
  const producerRef = useRef<msTypes.Producer[]>([]);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const consumersRef = useRef<msTypes.Consumer[]>([]);
  const recvTransportRef = useRef<msTypes.Transport | null>(null);
  const activeRoomIdRef = useRef<string | null>(null);
  // Chat stays anchored to the public room while the broadcast switches to a
  // group room; media room and chat room only ever coincide in public mode.
  const chatRoomIdRef = useRef<string | null>(null);
  // Secondary chat rooms joined on top of the primary anchor (the creator's
  // group page keeps the public room chat alive alongside the group chat).
  const extraChatRoomsRef = useRef<Set<string>>(new Set());
  // Serializes mode switches: concurrent requests queue instead of being
  // silently dropped, and each one rolls back on failure.
  const switchChainRef = useRef<Promise<void>>(Promise.resolve());

  const stateRef = useRef(state);
  stateRef.current = state;
  const switchingRef = useRef(false);
  switchingRef.current = switching;
  const chatMessagesRef = useRef<Record<string, Message[]>>({});
  chatMessagesRef.current = chatMessagesByRoom;
  /** Chat replay cursor for a room (backlog dedupe + reconnect replay). */
  const chatCursor = useCallback(
    (roomId: string) => chatMessagesRef.current[roomId]?.at(-1)?.id,
    [],
  );

  /** Record a chat message into its room bucket; mirror the primary chat. */
  const pushChatMessage = useCallback((roomId: string, message: Message) => {
    setChatMessagesByRoom((prev) => {
      const room = prev[roomId];
      if (room?.some((m) => m.id === message.id)) return prev;
      const next = { ...prev, [roomId]: [...(room ?? []), message] };
      chatMessagesRef.current = next;
      return next;
    });
    if (roomId === chatRoomIdRef.current) {
      setMessages((prev) => (prev.some((m) => m.id === message.id) ? prev : [...prev, message]));
    }
  }, []);

  /** Merge a backlog replay into a room bucket; mirror the primary chat. */
  const mergeChatBacklog = useCallback((roomId: string, items: Message[]) => {
    setChatMessagesByRoom((prev) => {
      const room = prev[roomId] ?? [];
      const seen = new Set(room.map((m) => m.id));
      const next = {
        ...prev,
        [roomId]: [...items.filter((m) => !seen.has(m.id)).reverse(), ...room],
      };
      chatMessagesRef.current = next;
      return next;
    });
    if (roomId === chatRoomIdRef.current) {
      setMessages((prev) => {
        const seen = new Set(prev.map((m) => m.id));
        return [...items.filter((m) => !seen.has(m.id)).reverse(), ...prev];
      });
    }
  }, []);

  const clearRemote = useCallback(() => {
    for (const c of consumersRef.current) c.close();
    consumersRef.current = [];
    recvTransportRef.current?.close();
    recvTransportRef.current = null;
    remoteStreamRef.current = null;
    setRemoteStream(null);
  }, []);

  // Socket listeners bind ONCE for the provider's lifetime; room-scoped
  // handlers gate on activeRoomIdRef so they always reflect current truth.
  useEffect(() => {
    const socket = getLiveSocket();
    const isLive = () => stateRef.current !== 'ended';
    const inActiveRoom = (roomId?: string) => roomId === undefined || roomId === activeRoomIdRef.current;
    // Chat is accepted from any room this provider has deliberately joined:
    // the primary anchor, the media room, or a secondary room (public chat
    // kept alive while broadcasting a private group).
    const inChatRoom = (roomId?: string) => {
      if (roomId === undefined) return true;
      return (
        roomId === chatRoomIdRef.current ||
        roomId === activeRoomIdRef.current ||
        extraChatRoomsRef.current.has(roomId)
      );
    };
    const switchingRefNow = () => switchingRef.current;

    const onConnect = () => {
      if (!isLive()) return;
      setState('live');
      // Re-join so the server replays producers/count for the new socket id.
      const roomId = activeRoomIdRef.current;
      if (roomId) {
        void emitAck(socket, 'stream:join', { roomId }).catch(() => undefined);
      }
      // Re-anchor every joined chat room; each cursor replays only what the
      // client missed since the disconnect.
      const joined = new Set<string>();
      const chatRoomId = chatRoomIdRef.current;
      if (chatRoomId) {
        joined.add(chatRoomId);
        void emitAck(socket, 'stream:join', { roomId: chatRoomId, since: chatCursor(chatRoomId) }).catch(
          () => undefined,
        );
      }
      for (const extra of extraChatRoomsRef.current) {
        if (joined.has(extra)) continue;
        joined.add(extra);
        void emitAck(socket, 'stream:join', { roomId: extra, since: chatCursor(extra) }).catch(() => undefined);
      }
    };
    const onDisconnect = () => setState((s) => (s === 'ended' ? s : 'reconnecting'));
    // Room lifecycle events only count when they come from the room the
    // broadcast is actually attached to — the public room pausing as the
    // creator enters a private group must not flip the group broadcast UI,
    // and neither should stale events land mid-switch.
    const onPaused = (p?: { roomId?: string }) => {
      if (!isLive() || switchingRefNow() || !inActiveRoom(p?.roomId)) return;
      setState('paused');
    };
    const onResumed = (p?: { roomId?: string }) => {
      if (!isLive() || switchingRefNow() || !inActiveRoom(p?.roomId)) return;
      setState('live');
    };
    const onEnded = (p?: { roomId?: string }) => {
      if (!inActiveRoom(p?.roomId)) return;
      setState('ended');
    };
    const onViewerCount = (p: { roomId: string; count: number }) => {
      if (p.roomId !== activeRoomIdRef.current) return;
      setViewerCount(p.count);
    };
    // The server republishes the room's roles whenever somebody joins, so a
    // creator picks up the viewers who arrive after they went live instead of
    // showing them as plain viewers until the next reload.
    const onParticipants = (p: { roomId: string; participants: ParticipantRoleMap }) => {
      if (p.roomId !== activeRoomIdRef.current) return;
      setParticipants((prev) => ({ ...prev, ...p.participants }));
    };
    const onMessage = (p: { roomId?: string; message: Message }) => {
      if (!inChatRoom(p.roomId)) return;
      const target = p.roomId ?? chatRoomIdRef.current ?? activeRoomIdRef.current;
      if (target) pushChatMessage(target, p.message);
    };
    const onBacklog = (p: { roomId?: string; items: Message[] }) => {
      if (!inChatRoom(p.roomId)) return;
      const target = p.roomId ?? chatRoomIdRef.current ?? activeRoomIdRef.current;
      if (target) mergeChatBacklog(target, p.items);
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
    socket.on('stream:participants', onParticipants);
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
      socket.off('stream:participants', onParticipants);
      socket.off('chat:message', onMessage);
      socket.off('chat:backlog', onBacklog);
      socket.off('rtc:newProducer', onNewProducer);
      socket.off('session:incoming', onSessionIncoming);
      socket.off('session:cancelled', onSessionCancelled);
      socket.off('private-group:joined', onGroupJoined);
    };
  }, [chatCursor, pushChatMessage, mergeChatBacklog]);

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
        setRemoteStream(remoteStreamRef.current);
      }
      remoteStreamRef.current.addTrack(consumer.track);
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
    const existing = localStreamRef.current;
    if (existing) {
      // An adopted stream can be dead by the time we attach (the OS revoked
      // the grant), and an audio-only room must not leave the camera light on.
      // Never re-enable: a creator who muted their camera keeps it muted across
      // a room switch.
      const tracks = existing.getTracks();
      const live = tracks.filter((t) => t.readyState === 'live');
      if (live.length > 0) {
        if (!video) existing.getVideoTracks().forEach((t) => { t.enabled = false; });
        setCameraEnabled(existing.getVideoTracks().some((t) => t.enabled));
        return existing;
      }
      tracks.forEach((t) => t.stop());
      localStreamRef.current = null;
      setPreviewStream(null);
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error(
        'Camera and microphone access requires a secure context (HTTPS or localhost). ' +
          'On a phone over LAN, enable chrome://flags/#unsafely-treat-insecure-origin-as-secure ' +
          'and add this origin, or open the app through an HTTPS tunnel.',
      );
    }
    // One short retry absorbs a device still held by the tab we are handing off
    // from, which the OS rejects a fresh request for.
    const grab = () =>
      navigator.mediaDevices.getUserMedia({ video, audio: true }).then((stream) => {
        localStreamRef.current = stream;
        setPreviewStream(stream);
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
   *
   * `keepChat` anchors the chat panel to the room we are leaving (the public
   * room) so the creator keeps the public conversation while broadcasting a
   * private group; the old socket membership is retained in that case.
   *
   * NOTE: with the URL-based group handoff, pages attach by navigating to
   * `/live/{roomId}`; the boot path reuses the transport-less early exit
   * below when the pipeline is already attached to that room.
   */
  const attachRoom = useCallback(
    async (
      roomId: string,
      video: boolean,
      keepChat = false,
      chatRoomId?: string,
    ) => {
      let stage = 'start';
      const prevRoom = activeRoomIdRef.current;
      if (prevRoom === roomId && sendTransportRef.current) {
        if (localStreamRef.current) setPreviewStream(localStreamRef.current);
        return;
      }
      const nextChatRoom =
        keepChat && prevRoom ? prevRoom : chatRoomId ?? roomId;
      const resetChat = nextChatRoom !== (chatRoomIdRef.current ?? prevRoom);
      if (prevRoom !== null) setSwitching(true);
      setError(null);
      // Switching the primary chat room: clear the flat view (per-room
      // buckets survive so secondary chats and later re-entries keep history).
      if (resetChat) setMessages([]);
      setViewerCount(0);

      let builtTransport: msTypes.Transport | null = null;
      const builtProducers: msTypes.Producer[] = [];
      let joinedNew = false;
      // The server replays the room's chat backlog AS PART OF the join and
      // before the ack resolves, so the chat anchor has to be in place first
      // — otherwise `inChatRoom` rejects the backlog and the room opens with
      // an empty chat. Remembered so a failed join can put it back.
      const prevChatRoomId = chatRoomIdRef.current;
      try {
        stage = 'device';
        const device = await ensureDevice(roomId);
        stage = 'media';
        const stream = await ensureStream(video);

        stage = 'join';
        chatRoomIdRef.current = nextChatRoom;
        const snapshot = (await joinLiveRoom(roomId, chatCursor(roomId))) as RoomSnapshot;
        joinedNew = true;
        if (snapshot.viewerCount > 0) setViewerCount(snapshot.viewerCount);
        if (snapshot.participants) setParticipants(snapshot.participants);

        stage = 'transport';
        builtTransport = await createSendTransport(roomId, device);
        stage = 'produce';
        for (const track of stream.getTracks()) {
          if (track.kind === 'video' && !video) continue;
          builtProducers.push(await builtTransport.produce({ track }));
        }

        // Commit point — everything succeeded. Retire the old room now.
        stage = 'commit';
        clearRemote();
        sendTransportRef.current?.close();
        sendTransportRef.current = builtTransport;
        builtTransport = null;
        producerRef.current = builtProducers;

        // Keep the old membership when it doubles as the chat anchor or as a
        // secondary chat room (the group page keeps the public chat alive).
        if (
          prevRoom &&
          prevRoom !== roomId &&
          nextChatRoom !== prevRoom &&
          !extraChatRoomsRef.current.has(prevRoom)
        ) {
          void leaveLiveRoom(prevRoom);
        }
        // Booting directly into a room other than the chat anchor (e.g. a
        // live private group on the public room's page): join the anchor
        // room now so the chat panel is wired from the start. Reconnects
        // re-join it via the `connect` handler.
        if (
          nextChatRoom !== roomId &&
          nextChatRoom !== prevRoom &&
          prevRoom === null
        ) {
          const since = chatCursor(nextChatRoom);
          void emitAck(getLiveSocket(), 'stream:join', {
            roomId: nextChatRoom,
            since,
          }).catch(() => undefined);
        }
        chatRoomIdRef.current = nextChatRoom;
        extraChatRoomsRef.current.delete(roomId);
        activeRoomIdRef.current = roomId;
        setActiveRoomId(roomId);
        // Derive the state from the snapshot rather than the previous state —
        // the old room may have reported `ended` mid-transition (e.g. the
        // group ending while the creator heads back to the public room).
        setState(
          snapshot.roomStatus === 'ended'
            ? 'ended'
            : snapshot.roomStatus === 'paused'
              ? 'paused'
              : 'live',
        );
      } catch (e) {
        console.error('[broadcast] attach failed', { roomId, stage }, e);
        // Roll back anything half-built; the previous room stays live.
        chatRoomIdRef.current = prevChatRoomId;
        builtTransport?.close();
        for (const p of builtProducers) { try { p.close(); } catch { /* already closed with the transport */ } }
        if (joinedNew && prevRoom !== roomId) void leaveLiveRoom(roomId);
        const message = e instanceof Error ? e.message : 'Failed to switch stream';
        setError(message);
        setState((s) => (s === 'ended' ? s : prevRoom ? 'live' : 'reconnecting'));
        throw new Error(message);
      } finally {
        setSwitching(false);
      }
    },
    [ensureDevice, ensureStream, createSendTransport, clearRemote, chatCursor],
  );

  const enqueueAttach = useCallback(
    (
      roomId: string,
      video: boolean,
      keepChat = false,
      chatRoomId?: string,
    ): Promise<void> => {
      // Failures propagate to the awaiting caller (pages can react), while
      // the chain itself stays healthy for the next switch.
      const run = switchChainRef.current.then(() => attachRoom(roomId, video, keepChat, chatRoomId));
      run.catch(() => undefined);
      switchChainRef.current = run.then(
        () => undefined,
        () => undefined,
      );
      return run;
    },
    [attachRoom],
  );

  const start = useCallback(
    (roomId: string, opts?: { video?: boolean; chatRoomId?: string }) =>
      enqueueAttach(roomId, opts?.video ?? true, false, opts?.chatRoomId),
    [enqueueAttach],
  );

  const switchTo = useCallback(
    (roomId: string, opts?: { video?: boolean; keepChat?: boolean }) =>
      enqueueAttach(roomId, opts?.video ?? true, opts?.keepChat ?? false),
    [enqueueAttach],
  );

  const stop = useCallback(async () => {
    const roomId = activeRoomIdRef.current;
    if (roomId) void leaveLiveRoom(roomId);
    const chatRoomId = chatRoomIdRef.current;
    if (chatRoomId && chatRoomId !== roomId) void leaveLiveRoom(chatRoomId);
    for (const extra of extraChatRoomsRef.current) void leaveLiveRoom(extra);
    extraChatRoomsRef.current.clear();
    chatRoomIdRef.current = null;
    sendTransportRef.current?.close();
    sendTransportRef.current = null;
    for (const p of producerRef.current) { try { p.close(); } catch { /* transport already closed */ } }
    producerRef.current = [];
    clearRemote();
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    localStreamRef.current = null;
    setPreviewStream(null);
    deviceRef.current = null;
    activeRoomIdRef.current = null;
    setActiveRoomId(null);
    setMessages([]);
    setChatMessagesByRoom({});
    chatMessagesRef.current = {};
    setParticipants({});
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

  // Local device toggles flip the captured track; when turning off we stop the
  // track entirely so the camera/mic hardware actually stops (the OS indicator
  // light goes off). When turning back on we re-acquire via getUserMedia and
  // re-create the producer on the existing send transport.
  const toggleMic = useCallback(async () => {
    const stream = localStreamRef.current;
    if (!stream) return;
    if (micEnabled) {
      stream.getAudioTracks().forEach((t) => {
        t.stop();
        stream.removeTrack(t);
      });
      producerRef.current.forEach((p) => { if (p.kind === 'audio') p.close(); });
      producerRef.current = producerRef.current.filter((p) => p.kind !== 'audio');
      setPreviewStream(stream);
    } else {
      try {
        const newStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        const newAudio = newStream.getAudioTracks()[0];
        if (!newAudio) return;
        stream.addTrack(newAudio);
        setPreviewStream(stream);
        const transport = sendTransportRef.current;
        if (transport && !transport.closed) {
          const producer = await transport.produce({ track: newAudio });
          producerRef.current.push(producer);
        }
      } catch {
        return;
      }
    }
    setMicEnabled(!micEnabled);
  }, [micEnabled]);

  const toggleCamera = useCallback(async () => {
    const stream = localStreamRef.current;
    if (!stream) return;
    if (cameraEnabled) {
      stream.getVideoTracks().forEach((t) => {
        t.stop();
        stream.removeTrack(t);
      });
      producerRef.current.forEach((p) => { if (p.kind === 'video') p.close(); });
      producerRef.current = producerRef.current.filter((p) => p.kind !== 'video');
      setPreviewStream(stream);
    } else {
      try {
        const newStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        const newVideo = newStream.getVideoTracks()[0];
        if (!newVideo) return;
        stream.addTrack(newVideo);
        setPreviewStream(stream);
        const transport = sendTransportRef.current;
        if (transport && !transport.closed) {
          const producer = await transport.produce({ track: newVideo });
          producerRef.current.push(producer);
        }
      } catch {
        return;
      }
    }
    setCameraEnabled(!cameraEnabled);
  }, [cameraEnabled]);

  // The setup page opened the devices so the creator could see themselves and
  // be told, before going live, whether the browser is blocking anything. Hand
  // that capture over rather than asking again — one prompt, then on air.
  const adoptStream = useCallback((stream: MediaStream) => {
    const previous = localStreamRef.current;
    if (previous && previous !== stream) previous.getTracks().forEach((t) => t.stop());
    localStreamRef.current = stream;
    setPreviewStream(stream);
    setMicEnabled(stream.getAudioTracks().some((t) => t.enabled));
    setCameraEnabled(stream.getVideoTracks().some((t) => t.enabled));
    setError(null);
  }, []);

  const releaseStream = useCallback(() => {
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    localStreamRef.current = null;
    setPreviewStream(null);
  }, []);

  const sendMessage = useCallback((content: string, targetRoomId?: string) => {
    const roomId =
      targetRoomId ?? chatRoomIdRef.current ?? activeRoomIdRef.current;
    if (roomId) getLiveSocket().emit('chat:send', { roomId, content, kind: 'text' });
  }, []);

  /**
   * Join a secondary chat room on the shared socket. The room's messages are
   * tracked per room (`chatMessagesByRoom`) and survive broadcast room
   * switches; the reconnect handler re-joins with the room's cursor.
   */
  const joinChatRoom = useCallback((roomId: string) => {
    if (!roomId || extraChatRoomsRef.current.has(roomId)) return;
    extraChatRoomsRef.current.add(roomId);
    void emitAck(getLiveSocket(), 'stream:join', { roomId, since: chatCursor(roomId) }).catch(
      () => undefined,
    );
  }, [chatCursor]);

  const leaveChatRoom = useCallback((roomId: string) => {
    if (!extraChatRoomsRef.current.delete(roomId)) return;
    void leaveLiveRoom(roomId);
  }, []);

  useEffect(() => {
    return () => {
      // Shared socket stays alive for the app lifetime; just release media.
      sendTransportRef.current?.close();
      sendTransportRef.current = null;
      for (const p of producerRef.current) { try { p.close(); } catch { /* already closed */ } }
      producerRef.current = [];
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
      clearRemote();
    };
  }, [clearRemote]);

  /**
   * Read the live producer's WebRTC stats. `outbound-rtp` gives us bytes,
   * frame size and codec; `remote-inbound-rtp` (the SFU's report back) gives
   * packets lost and round-trip time. Bitrate needs two samples, so we keep
   * the previous reading in a ref and divide the byte delta by the elapsed
   * time. Anything the browser does not report stays null.
   */
  const lastBytesRef = useRef<{ at: number; video: number; audio: number } | null>(null);
  const getStreamStats = useCallback(async (): Promise<StreamStats> => {
    const stats: StreamStats = {
      videoKbps: null,
      audioKbps: null,
      resolution: null,
      latencySec: null,
      packetLossPct: null,
    };
    const video = producerRef.current.find((p) => p.kind === 'video');
    const audio = producerRef.current.find((p) => p.kind === 'audio');
    if (!video && !audio) return stats;

    const read = async (producer: msTypes.Producer | undefined) => {
      const sender = producer?.rtpSender as
        | (RTCRtpSender & { getStats?: () => Promise<RTCStatsReport> })
        | undefined;
      if (!sender || typeof sender.getStats !== 'function') return null;
      try {
        return (await sender.getStats()) as RTCStatsReport;
      } catch {
        return null;
      }
    };
    const [videoStats, audioStats] = [await read(video), await read(audio)];

    // Pull the fields we need out of a stats report. `outbound-rtp` on the
    // producer is outbound; the paired `remote-inbound-rtp` is the SFU's
    // report back to us and carries the loss / RTT numbers.
    const collect = (report: RtpStats | undefined) => {
      const out = { bytes: 0, width: 0, height: 0, fps: 0, lost: 0, received: 0, rtt: null as number | null };
      if (!report) return out;
      if (report.type === 'outbound-rtp' && !report.isRemote) {
        out.bytes = Number(report.bytesSent ?? 0);
        out.width = Number(report.frameWidth ?? 0);
        out.height = Number(report.frameHeight ?? 0);
        out.fps = Math.round(Number(report.framesPerSecond ?? 0));
      }
      if (report.type === 'remote-inbound-rtp') {
        out.lost = Number(report.packetsLost ?? 0);
        out.received = Number(report.packetsReceived ?? 0);
        if (typeof report.roundTripTime === 'number') out.rtt = report.roundTripTime;
      }
      return out;
    };
    const pick = (report: RTCStatsReport | null, type: string) => {
      if (!report) return undefined;
      let found: RtpStats | undefined;
      report.forEach((r) => {
        const candidate = r as RtpStats;
        if (candidate.type === type) found = candidate;
      });
      return found;
    };
    const vOut = pick(videoStats, 'outbound-rtp');
    const vBack = pick(videoStats, 'remote-inbound-rtp');
    const aOut = pick(audioStats, 'outbound-rtp');
    const videoData = collect(vOut);
    const videoBack = collect(vBack);
    const audioData = collect(aOut);

    // Bitrate needs two readings; the first sample only primes the baseline.
    const now = performance.now();
    const prev = lastBytesRef.current;
    lastBytesRef.current = { at: now, video: videoData.bytes, audio: audioData.bytes };
    if (prev && now > prev.at) {
      const seconds = (now - prev.at) / 1000;
      const kbps = (delta: number) => Math.max(0, Math.round((delta * 8) / 1000 / seconds));
      if (videoData.bytes >= prev.video) stats.videoKbps = kbps(videoData.bytes - prev.video);
      if (audioData.bytes >= prev.audio) stats.audioKbps = kbps(audioData.bytes - prev.audio);
    }
    if (videoData.width && videoData.height) {
      stats.resolution = `${videoData.height}p${videoData.fps ? ` · ${videoData.fps}fps` : ''}`;
    }
    const packets = videoBack.lost + videoBack.received;
    if (packets > 0) stats.packetLossPct = Math.round((videoBack.lost / packets) * 1000) / 10;
    if (videoBack.rtt !== null) stats.latencySec = Math.round(videoBack.rtt * 100) / 100;
    return stats;
  }, []);

  const value: BroadcastContextValue = {
    state,
    error,
    viewerCount,
    messages,
    chatMessagesByRoom,
    participants,
    previewStream,
    remoteStream,
    activeRoomId,
    chatRoomId: chatRoomIdRef.current,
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
    adoptStream,
    releaseStream,
    sendMessage,
    joinChatRoom,
    leaveChatRoom,
    sessionRequest,
    clearSessionRequest: () => setSessionRequest(null),
    groupJoined,
    clearGroupJoined: () => setGroupJoined(null),
    getStreamStats,
  };

  return <BroadcastContext.Provider value={value}>{children}</BroadcastContext.Provider>;
}

export function useBroadcast(): BroadcastContextValue {
  const ctx = useContext(BroadcastContext);
  if (!ctx) throw new Error('useBroadcast must be used within BroadcastProvider');
  return ctx;
}
