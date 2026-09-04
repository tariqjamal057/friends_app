import { useEffect, useRef } from 'react';
import { Device } from 'mediasoup-client';
import type { types as msTypes } from 'mediasoup-client';
import { emitAck, getLiveSocket, leaveLiveRoom } from './liveSocket';

/**
 * Lightweight mediasoup consumer for a muted, autoplaying live preview
 * thumbnail (no chat, no viewer-count state). Pass null to disable.
 * Runs on the shared app socket — never disconnects it.
 */
export function useLivePreview(roomId: string | null) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (!roomId) return;
    let cancelled = false;

    const socket = getLiveSocket();
    const device = new Device();
    let recvTransport: ReturnType<Device['createRecvTransport']> | null = null;

    const onConnect = () => {
      void (async () => {
        try {
          const caps = await emitAck<msTypes.RtpCapabilities>(socket, 'rtc:getRouterRtpCapabilities', {
            roomId,
          });
          await device.load({ routerRtpCapabilities: caps });
          if (cancelled) return;
          await emitAck(socket, 'stream:join', { roomId }).catch(() => undefined);
        } catch (e) {
          console.error('preview setup failed', e);
        }
      })();
    };

    const onNewProducer = ({ producerId, kind }: { producerId: string; kind: string }) => {
      void (async () => {
        if (kind !== 'video' || cancelled) return;
        try {
          const transportParams = await emitAck<msTypes.TransportOptions>(
            socket,
            'rtc:createTransport',
            { roomId, direction: 'consumer' },
          );
          recvTransport = device.createRecvTransport(transportParams);
          recvTransport.on('connect', ({ dtlsParameters }, cb, errback) => {
            emitAck(socket, 'rtc:connectTransport', {
              roomId,
              transportId: transportParams.id,
              dtlsParameters,
            })
              .then(cb)
              .catch(errback);
          });

          const consumerParams = await emitAck<msTypes.ConsumerOptions>(socket, 'rtc:consume', {
            roomId,
            transportId: transportParams.id,
            producerId,
            rtpCapabilities: device.rtpCapabilities,
          });
          const consumer = await recvTransport.consume(consumerParams);
          const stream = new MediaStream([consumer.track]);
          if (!cancelled && videoRef.current) {
            videoRef.current.srcObject = stream;
            videoRef.current.play().catch(() => undefined);
          }
        } catch (e) {
          console.error('preview consume failed', e);
        }
      })();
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
      if (videoRef.current) videoRef.current.srcObject = null;
    };
  }, [roomId]);

  return { videoRef };
}
