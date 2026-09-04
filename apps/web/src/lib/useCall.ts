import { useEffect, useRef, useState } from 'react';
import type { Socket } from 'socket.io-client';
import { Device } from 'mediasoup-client';
import type { types as msTypes } from 'mediasoup-client';
import type { ConnectionState } from '@friend-live/contracts';
import {
  emitAck,
  getLiveSocket,
  leaveLiveRoom,
} from './liveSocket';

export interface UseCallResult {
  state: ConnectionState;
  error: string | null;
  muted: boolean;
  videoOn: boolean;
  remoteRef: React.RefObject<HTMLVideoElement>;
  previewRef: React.RefObject<HTMLVideoElement>;
  toggleMute: () => void;
  toggleVideo: () => void;
}

/**
 * Two-way 1:1 call hook for the viewer: publishes the local mic/camera and
 * consumes the creator's media over the shared app socket (so a client never
 * receives/consumes its own producer). Reconnects rebuild the media stack
 * from scratch instead of leaking transports.
 */
export function useCall(roomId: string, opts: { video: boolean }): UseCallResult {
  const [state, setState] = useState<ConnectionState>('connecting');
  const [error, setError] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [videoOn, setVideoOn] = useState(opts.video);
  const remoteRef = useRef<HTMLVideoElement>(null);
  const previewRef = useRef<HTMLVideoElement>(null);

  const audioTrackRef = useRef<MediaStreamTrack | null>(null);
  const videoTrackRef = useRef<MediaStreamTrack | null>(null);
  const producersRef = useRef<Map<string, msTypes.Producer>>(new Map());
  const sendTransportRef = useRef<msTypes.Transport | null>(null);

  useEffect(() => {
    let cancelled = false;
    let consumeChain: Promise<void> = Promise.resolve();
    // Media stack owned by this connection generation.
    const gen = {
      recvTransports: [] as msTypes.Transport[],
      consumers: [] as msTypes.Consumer[],
      remoteStream: null as MediaStream | null,
    };
    // A fresh Device per connection attempt — mediasoup throws if a loaded
    // device is `load()`ed again after a reconnect.
    let device = new Device();
    let loaded = false;

    const socket: Socket = getLiveSocket();

    function teardownRemote() {
      for (const c of gen.consumers) c.close();
      gen.consumers = [];
      for (const t of gen.recvTransports) t.close();
      gen.recvTransports = [];
      gen.remoteStream = null;
      if (remoteRef.current) remoteRef.current.srcObject = null;
    }

    function teardownAll() {
      teardownRemote();
      sendTransportRef.current?.close();
      sendTransportRef.current = null;
      producersRef.current.forEach((p) => p.close());
      producersRef.current.clear();
      audioTrackRef.current?.stop();
      audioTrackRef.current = null;
      videoTrackRef.current?.stop();
      videoTrackRef.current = null;
      if (previewRef.current) previewRef.current.srcObject = null;
      loaded = false;
    }

    async function attemptCall() {
      if (!socket.connected) return;
      try {
        setError(null);
        teardownAll();
        device = new Device();

        const caps = await emitAck<msTypes.RtpCapabilities>(socket, 'rtc:getRouterRtpCapabilities', { roomId });
        await device.load({ routerRtpCapabilities: caps });
        if (cancelled) return;
        loaded = true;

        const joined = await emitAck<{ roomStatus: string | null }>(socket, 'stream:join', { roomId }).catch(() => null);
        if (cancelled) return;
        if (joined?.roomStatus === 'ended') {
          setState('ended');
          return;
        }

        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error(
            'Camera and microphone access requires a secure context (HTTPS or localhost). ' +
              'On a phone over LAN, enable chrome://flags/#unsafely-treat-insecure-origin-as-secure ' +
              'and add this origin, or open the app through an HTTPS tunnel.',
          );
        }
        const stream = await navigator.mediaDevices.getUserMedia({ video: opts.video, audio: true });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        for (const track of stream.getTracks()) {
          if (track.kind === 'audio') audioTrackRef.current = track;
          else videoTrackRef.current = track;
        }
        if (previewRef.current) previewRef.current.srcObject = stream;

        const tp = await emitAck<msTypes.TransportOptions>(socket, 'rtc:createTransport', {
          roomId,
          direction: 'producer',
        });
        const sendTransport = device.createSendTransport(tp);
        sendTransportRef.current = sendTransport;
        sendTransport.on('connect', ({ dtlsParameters }, cb, errback) => {
          emitAck(socket, 'rtc:connectTransport', { roomId, transportId: tp.id, dtlsParameters })
            .then(cb)
            .catch(errback);
        });
        sendTransport.on('produce', (params, cb, errback) => {
          emitAck<{ producerId: string }>(socket, 'rtc:produce', {
            roomId,
            transportId: tp.id,
            kind: params.kind,
            rtpParameters: params.rtpParameters,
          })
            .then((res) => cb({ id: res.producerId }))
            .catch(errback);
        });

        for (const track of stream.getTracks()) {
          const producer = await sendTransport.produce({ track });
          producersRef.current.set(track.kind, producer);
        }
        setState((s) => (s === 'ended' ? s : 'live'));
      } catch (e) {
        console.error('call setup failed', e);
        setError(e instanceof Error ? e.message : 'Call setup failed');
        setState((s) => (s === 'ended' ? s : 'reconnecting'));
        // Bounded auto-retry for transient failures; never re-prompt a
        // denied camera/mic (NotAllowedError).
        const denied = (e as DOMException)?.name === 'NotAllowedError';
        if (!cancelled && !denied && callAttempts < 3) {
          callAttempts += 1;
          setTimeout(() => void attemptCall().catch(() => undefined), Math.min(6000, 1000 * callAttempts));
        }
      }
    }

    let callAttempts = 0;
    const onConnect = () => {
      callAttempts = 0;
      void attemptCall().catch(() => undefined);
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('stream:paused', onPaused);
    socket.on('stream:resumed', onResumed);
    socket.on('stream:ended', onEnded);
    socket.on('rtc:newProducer', onNewProducer);
    // The shared socket is typically already connected when this hook mounts.
    if (socket.connected) onConnect();

    function onDisconnect() {
      setState((s) => (s === 'ended' ? s : 'reconnecting'));
    }

    function onPaused() {
      setState((s) => (s === 'ended' ? s : 'paused'));
    }

    function onResumed() {
      setState((s) => (s === 'ended' ? s : 'live'));
    }

    function onEnded() {
      setState('ended');
    }

    async function ensureRecvTransport(): Promise<msTypes.Transport> {
      const existing = gen.recvTransports[0];
      if (existing) return existing;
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
      gen.recvTransports.push(transport);
      return transport;
    }

    function consumeRemote(producerId: string) {
      if (!loaded) return;
      // Serialize consumes so a single recv transport is created and the
      // audio + video producers never race into duplicate SDP mids.
      consumeChain = consumeChain
        .then(() => ensureRecvTransport())
        .then(async (transport) => {
          if (cancelled) return;
          const consumerParams = await emitAck<msTypes.ConsumerOptions>(socket, 'rtc:consume', {
            roomId,
            transportId: transport.id,
            producerId,
            rtpCapabilities: device.rtpCapabilities,
          });
          const consumer = await transport.consume(consumerParams);
          gen.consumers.push(consumer);

          if (!gen.remoteStream) {
            gen.remoteStream = new MediaStream();
            if (remoteRef.current) remoteRef.current.srcObject = gen.remoteStream;
          }
          gen.remoteStream.addTrack(consumer.track);
          if (remoteRef.current) remoteRef.current.play().catch(() => undefined);
        })
        .catch((e) => {
          console.error('consume failed', e);
        });
    }

    function onNewProducer(p: { producerId: string }) {
      consumeRemote(p.producerId);
    }

    return () => {
      cancelled = true;
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('stream:paused', onPaused);
      socket.off('stream:resumed', onResumed);
      socket.off('stream:ended', onEnded);
      socket.off('rtc:newProducer', onNewProducer);
      void leaveLiveRoom(roomId); // acked before the shared socket is reused
      teardownAll();
      teardownRemote();
    };
  }, [roomId, opts.video]);

  function toggleMute() {
    const track = audioTrackRef.current;
    if (!track) return;
    const next = !muted;
    track.enabled = !next;
    setMuted(next);
    const producer = producersRef.current.get('audio');
    if (producer) {
      if (next) producer.pause();
      else producer.resume();
    }
  }

  function toggleVideo() {
    const track = videoTrackRef.current;
    if (!track) return;
    const next = !videoOn;
    track.enabled = next;
    setVideoOn(next);
    const producer = producersRef.current.get('video');
    if (producer) {
      if (next) producer.resume();
      else producer.pause();
    }
  }

  return { state, error, muted, videoOn, remoteRef, previewRef, toggleMute, toggleVideo };
}
