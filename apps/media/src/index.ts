import 'dotenv/config';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { networkInterfaces } from 'node:os';
import { createWorker, types } from 'mediasoup';

const PORT = Number(process.env.PORT ?? 3002);

/**
 * Resolves the IP announced in ICE candidates. When ANNOUNCED_IP is unset or
 * a loopback address, auto-detect the first non-internal IPv4 so clients on
 * the same LAN (e.g. a phone on Wi-Fi) can reach the SFU.
 */
function resolveAnnouncedIp(): string {
  const configured = (process.env.ANNOUNCED_IP ?? '').trim();
  if (configured && configured !== '127.0.0.1' && configured !== '0.0.0.0' && configured !== '::1') {
    return configured;
  }
  const ifaces = networkInterfaces();
  for (const name of Object.keys(ifaces)) {
    for (const net of ifaces[name] ?? []) {
      if (net.family === 'IPv4' && !net.internal) return net.address;
    }
  }
  return configured || '127.0.0.1';
}

const ANNOUNCED_IP = resolveAnnouncedIp();

interface IceServer {
  urls: string | string[];
  username?: string;
  credential?: string;
}

/**
 * Builds the STUN/TURN ICE servers advertised to clients. Clients pass these
 * to mediasoup-client transports so browsers can gather host/srflx/relay
 * candidates (relay requires a TURN server such as coturn).
 */
function buildIceServers(): IceServer[] {
  const servers: IceServer[] = [];
  const stun = (process.env.STUN_URLS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  for (const url of stun) servers.push({ urls: url });

  const turn = (process.env.TURN_URLS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (turn.length > 0) {
    servers.push({
      urls: turn,
      username: process.env.TURN_USERNAME ?? '',
      credential: process.env.TURN_CREDENTIAL ?? '',
    });
  }
  return servers;
}

const ICE_SERVERS = buildIceServers();

const mediaCodecs: types.RtpCodecCapability[] = [
  { kind: 'audio', mimeType: 'audio/opus', clockRate: 48000, channels: 2, preferredPayloadType: 127 },
  { kind: 'video', mimeType: 'video/VP8', clockRate: 90000, preferredPayloadType: 126 },
  { kind: 'video', mimeType: 'video/VP9', clockRate: 90000, preferredPayloadType: 125 },
  {
    kind: 'video',
    mimeType: 'video/H264',
    clockRate: 90000,
    parameters: { 'packetization-mode': 1 },
    preferredPayloadType: 124,
  },
];

interface RoomState {
  router: types.Router;
  transports: Map<string, types.WebRtcTransport>;
  producers: Map<string, types.Producer>;
  consumers: Map<string, types.Consumer>;
}

async function main() {
  const worker = await createWorker({
    logLevel: 'warn',
    // WebRTC transports each hold a UDP port for their lifetime; dev reloads
    // and reconnects churn through them fast, so default to a wide range.
    rtcMinPort: Number(process.env.RTC_MIN_PORT ?? 40000),
    rtcMaxPort: Number(process.env.RTC_MAX_PORT ?? 49999),
  });

  const rooms = new Map<string, RoomState>();

  async function roomState(roomId: string): Promise<RoomState> {
    let state = rooms.get(roomId);
    if (!state) {
      const router = await worker.createRouter({ mediaCodecs });
      state = { router, transports: new Map(), producers: new Map(), consumers: new Map() };
      rooms.set(roomId, state);
    }
    return state;
  }

  const server = createServer(async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');

    // Ignore benign client-disconnect errors instead of crashing on EPIPE.
    res.on('error', (err: NodeJS.ErrnoException) => {
      if (err.code === 'EPIPE' || err.code === 'ECONNRESET' || err.code === 'ERR_STREAM_PREMATURE_CLOSE') return;
      console.error('media response error:', err);
    });
    req.on('error', () => undefined);

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      return res.end();
    }

    const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);

    try {
      if (req.method === 'GET' && url.pathname === '/health') {
        return json(res, 200, { ok: true });
      }

      const parts = url.pathname.split('/').filter(Boolean);

      // /rooms/:roomId/router
      if (req.method === 'POST' && parts[0] === 'rooms' && parts[2] === 'router') {
        const state = await roomState(parts[1]!);
        return json(res, 200, { routerRtpCapabilities: state.router.rtpCapabilities });
      }

      // /rooms/:roomId/producers — list existing producers (for late joiners)
      if (req.method === 'GET' && parts[0] === 'rooms' && parts[2] === 'producers') {
        const state = rooms.get(parts[1]!);
        const producers = state
          ? [...state.producers.values()].map((p) => ({ producerId: p.id, kind: p.kind }))
          : [];
        return json(res, 200, { producers });
      }

      // /rooms/:roomId/producers/pause|resume — pause/resume all producers
      if (
        req.method === 'POST' &&
        parts[0] === 'rooms' &&
        parts[2] === 'producers' &&
        (parts[3] === 'pause' || parts[3] === 'resume')
      ) {
        const state = rooms.get(parts[1]!);
        if (!state) return json(res, 404, { error: 'room not found' });
        const paused = parts[3] === 'pause';
        for (const producer of state.producers.values()) {
          if (paused) await producer.pause();
          else await producer.resume();
        }
        return json(res, 200, { ok: true, paused });
      }

      // /rooms/:roomId/close
      if (req.method === 'POST' && parts[0] === 'rooms' && parts[2] === 'close') {
        const state = rooms.get(parts[1]!);
        if (state) {
          await state.router.close();
          rooms.delete(parts[1]!);
        }
        return json(res, 200, { ok: true });
      }

      // /rooms/:roomId/transports
      if (
        req.method === 'POST' &&
        parts[0] === 'rooms' &&
        parts[2] === 'transports' &&
        parts.length === 3
      ) {
        const body = await readJson(req);
        const direction = (body as { direction?: string }).direction;
        if (direction !== 'producer' && direction !== 'consumer') {
          return json(res, 400, { error: 'direction must be producer or consumer' });
        }
        const state = await roomState(parts[1]!);
        const transport = await state.router.createWebRtcTransport({
          listenIps: [{ ip: '0.0.0.0', announcedIp: ANNOUNCED_IP }],
          enableUdp: true,
          enableTcp: true,
          preferUdp: true,
        });
        state.transports.set(transport.id, transport);
        transport.on('@close', () => state.transports.delete(transport.id));
        return json(res, 200, {
          id: transport.id,
          iceParameters: transport.iceParameters,
          iceCandidates: transport.iceCandidates,
          dtlsParameters: transport.dtlsParameters,
          iceServers: ICE_SERVERS,
        });
      }

      // /rooms/:roomId/transports/:transportId/connect
      if (
        req.method === 'POST' &&
        parts[0] === 'rooms' &&
        parts[2] === 'transports' &&
        parts[4] === 'connect'
      ) {
        const state = rooms.get(parts[1]!);
        const transport = state?.transports.get(parts[3]!);
        if (!state || !transport) return json(res, 404, { error: 'transport not found' });
        const body = await readJson(req);
        await transport.connect({
          dtlsParameters: (body as { dtlsParameters: types.DtlsParameters }).dtlsParameters,
        });
        return json(res, 200, { ok: true });
      }

      // /rooms/:roomId/transports/:transportId/producers
      if (
        req.method === 'POST' &&
        parts[0] === 'rooms' &&
        parts[2] === 'transports' &&
        parts[4] === 'producers'
      ) {
        const state = rooms.get(parts[1]!);
        const transport = state?.transports.get(parts[3]!);
        if (!state || !transport) return json(res, 404, { error: 'transport not found' });
        const body = (await readJson(req)) as {
          kind: 'audio' | 'video';
          rtpParameters: types.RtpParameters;
        };
        const producer = await transport.produce({
          kind: body.kind,
          rtpParameters: body.rtpParameters,
        });
        state.producers.set(producer.id, producer);
        producer.on('@close', () => state.producers.delete(producer.id));
        return json(res, 200, { producerId: producer.id });
      }

      // /rooms/:roomId/transports/:transportId/consumers
      if (
        req.method === 'POST' &&
        parts[0] === 'rooms' &&
        parts[2] === 'transports' &&
        parts[4] === 'consumers'
      ) {
        const state = rooms.get(parts[1]!);
        const transport = state?.transports.get(parts[3]!);
        if (!state || !transport) return json(res, 404, { error: 'transport not found' });
        const body = (await readJson(req)) as {
          producerId: string;
          rtpCapabilities: types.RtpCapabilities;
        };
        const producer = state.producers.get(body.producerId);
        if (!producer) return json(res, 404, { error: 'producer not found' });

        if (
          !state.router.canConsume({
            producerId: producer.id,
            rtpCapabilities: body.rtpCapabilities,
          })
        ) {
          return json(res, 400, { error: 'cannot consume this producer' });
        }

        const consumer = await transport.consume({
          producerId: producer.id,
          rtpCapabilities: body.rtpCapabilities,
          paused: false,
        });
        state.consumers.set(consumer.id, consumer);
        consumer.on('@close', () => state.consumers.delete(consumer.id));

        return json(res, 200, {
          id: consumer.id,
          producerId: consumer.producerId,
          kind: consumer.kind,
          rtpParameters: consumer.rtpParameters,
        });
      }

      return json(res, 404, { error: 'not found' });
    } catch (e) {
      console.error('media service error:', e);
      return json(res, 500, { error: (e as Error).message });
    }
  });

  server.on('clientError', (err: NodeJS.ErrnoException, socket) => {
    if (err.code === 'ECONNRESET' || err.code === 'EPIPE' || !socket.writable) {
      socket.destroy();
      return;
    }
    socket.end('HTTP/1.1 400 Bad Request\r\n\r\n');
  });

  server.listen(PORT, () => {
    console.log(`Media service listening on http://localhost:${PORT}`);
  });

  process.on('uncaughtException', (err) => {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === 'EPIPE' || code === 'ECONNRESET' || code === 'ERR_STREAM_PREMATURE_CLOSE') return;
    console.error('media uncaught exception:', err);
    process.exit(1);
  });

  process.on('SIGTERM', () => {
    void worker.close();
    server.close();
  });
}

function readJson(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (e) {
        reject(e);
      }
    });
    req.on('error', reject);
  });
}

function json(res: ServerResponse, status: number, data: unknown) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(data));
}

void main();
