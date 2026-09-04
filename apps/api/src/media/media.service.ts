import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpStatus } from '@nestjs/common';
import { AppError } from '../common/app-error';
import { ErrorCode } from '../common/error-codes';

export interface TransportResponse {
  id: string;
  iceParameters: unknown;
  iceCandidates: unknown[];
  dtlsParameters: unknown;
  iceServers?: { urls: string | string[]; username?: string; credential?: string }[];
}

/**
 * HTTP client for the mediasoup media service (apps/media).
 * The WebSocket gateway relays RTC signaling through this client.
 */
@Injectable()
export class MediaService {
  private readonly baseUrl: string;

  constructor(config: ConfigService) {
    this.baseUrl = (config.get<string>('MEDIA_SERVICE_URL') ?? 'http://localhost:3002').replace(
      /\/$/,
      '',
    );
  }

  async createRouter(roomId: string): Promise<{ routerRtpCapabilities: unknown }> {
    return this.post(`/rooms/${roomId}/router`);
  }

  async closeRouter(roomId: string): Promise<void> {
    await this.post(`/rooms/${roomId}/close`);
  }

  async createTransport(roomId: string, direction: 'producer' | 'consumer'): Promise<TransportResponse> {
    return this.post(`/rooms/${roomId}/transports`, { direction });
  }

  async connectTransport(
    roomId: string,
    transportId: string,
    dtlsParameters: unknown,
  ): Promise<{ ok: boolean }> {
    return this.post(`/rooms/${roomId}/transports/${transportId}/connect`, { dtlsParameters });
  }

  async produce(
    roomId: string,
    transportId: string,
    kind: 'audio' | 'video',
    rtpParameters: unknown,
  ): Promise<{ producerId: string }> {
    return this.post(`/rooms/${roomId}/transports/${transportId}/producers`, {
      kind,
      rtpParameters,
    });
  }

  async consume(
    roomId: string,
    transportId: string,
    producerId: string,
    rtpCapabilities: unknown,
  ): Promise<{ id: string; producerId: string; kind: string; rtpParameters: unknown }> {
    return this.post(`/rooms/${roomId}/transports/${transportId}/consumers`, {
      producerId,
      rtpCapabilities,
    });
  }

  async listProducers(roomId: string): Promise<{ producerId: string; kind: string }[]> {
    const res = await fetch(`${this.baseUrl}/rooms/${roomId}/producers`);
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      throw new AppError({
        status: HttpStatus.BAD_GATEWAY,
        code: ErrorCode.INTERNAL,
        detail: (data as { error?: string })?.error ?? 'Media service error.',
      });
    }
    return (data as { producers: { producerId: string; kind: string }[] })?.producers ?? [];
  }

  async setPaused(roomId: string, paused: boolean): Promise<void> {
    await this.post(`/rooms/${roomId}/producers/${paused ? 'pause' : 'resume'}`);
  }

  private async post<T>(path: string, body?: unknown): Promise<T> {
    const res = await fetch(`${this.baseUrl}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      throw new AppError({
        status: HttpStatus.BAD_GATEWAY,
        code: ErrorCode.INTERNAL,
        detail: (data as { error?: string })?.error ?? 'Media service error.',
      });
    }
    return data as T;
  }
}
