import { useEffect, useState } from 'react';
import { Device } from 'mediasoup-client';
import type { types as msTypes } from 'mediasoup-client';
import { emitAck, getLiveSocket, leaveLiveRoom } from './liveSocket';

/**
 * Lightweight mediasoup consumer for a muted, autoplaying live preview
 * thumbnail (no chat, no viewer-count state). Pass null to disable.
 * Runs on the shared app socket — never disconnects it.
 */
export function useLivePreview(roomId: string | null) {
  const [stream, setStream] = useState<MediaStream | null>(null);

  useEffect(() => {
    if (!roomId) return;
    let cancelled = false;

    const socket = getLiveSocket();
    const device = new Device();
    let recvTransport: ReturnType<Device['createRecvTransport']> | null = null;
    let recvTransportPromise: Promise<ReturnType<Device['createRecvTransport']>> | null = null;
    let consumeChain = Promise.resolve();

    const ensureTransport = async () => {
      if (recvTransport) return recvTransport;
      if (recvTransportPromise) return recvTransportPromise;
      recvTransportPromise = (async () => {
        const transportParams = await emitAck<msTypes.TransportOptions>(socket, 'rtc:createTransport', {
          roomId,
          direction: 'consumer',
        });
        const transport = device.createRecvTransport(transportParams);
        transport.on('connect', ({ dtlsParameters }, cb, errback) => {
          emitAck(socket, 'rtc:connectTransport', {
            roomId,
            transportId: transportParams.id,
            dtlsParameters,
          })
            .then(cb)
            .catch(errback);
        });
        recvTransport = transport;
        return transport;
      })();
      return recvTransportPromise;
    };

    const onConnect = () => {
      void (async () => {
        try {
          const caps = await emitAck<msTypes.RtpCapabilities>(socket, 'rtc:getRouterRtpCapabilities', {
            roomId,
          });
          if (!device.loaded) await device.load({ routerRtpCapabilities: caps });
          if (cancelled) return;
          await emitAck(socket, 'stream:join', { roomId }).catch(() => undefined);
        } catch (e) {
          console.error('preview setup failed', e);
        }
      })();
    };

    const onNewProducer = ({ producerId, kind }: { producerId: string; kind: string }) => {
      if (kind !== 'video' || cancelled) return;
      consumeChain = consumeChain
        .then(async () => {
          if (cancelled || !device.loaded) return;
          const transport = await ensureTransport();
          const consumerParams = await emitAck<msTypes.ConsumerOptions>(socket, 'rtc:consume', {
            roomId,
            transportId: transport.id,
            producerId,
            rtpCapabilities: device.rtpCapabilities,
          });
          const consumer = await transport.consume(consumerParams);
          const mediaStream = new MediaStream([consumer.track]);
          if (!cancelled) setStream(mediaStream);
        })
        .catch((e) => {
          console.error('preview consume failed', e);
        });
    };

    socket.on('connect', onConnect);
    socket.on('rtc:newProducer', onNewProducer);
    if (socket.connected) onConnect();

    return () => {
      cancelled = true;
      socket.off('connect', onConnect);
      socket.off('rtc:newProducer', onNewProducer);
      void leaveLiveRoom(roomId); // acked; the shared socket stays connected
      recvTransport?.close();
      setStream(null);
    };
  }, [roomId]);

  return { stream };
}
