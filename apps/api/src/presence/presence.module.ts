import { Global, Injectable, Module, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { CreatorStatus } from '@friend-live/contracts';
import { PrismaService } from '../prisma/prisma.module';
import { RedisService } from '../redis/redis.module';
import { InternalEvent } from '../common/events';

const PRESENCE_KEY = (userId: string) => `presence:${userId}`;
const PRESENCE_TTL_SECONDS = 90;
const SWEEP_INTERVAL_MS = 30_000;

export interface PresencePayload {
  userId: string;
  status: CreatorStatus;
  roomId?: string | null;
}

@Injectable()
export class PresenceService implements OnModuleInit, OnModuleDestroy {
  private sweep?: NodeJS.Timeout;

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly events: EventEmitter2,
  ) {}

  onModuleInit() {
    this.sweep = setInterval(() => {
      void this.reconcileStale().catch(() => undefined);
    }, SWEEP_INTERVAL_MS);
  }

  onModuleDestroy() {
    if (this.sweep) clearInterval(this.sweep);
  }

  /**
   * Persist a creator's current mode (DB authoritative + Redis cache/heartbeat)
   * and announce the change so viewers update instantly.
   */
  async setStatus(userId: string, status: CreatorStatus, roomId?: string | null) {
    await this.prisma.creatorProfile.updateMany({
      where: { userId },
      data: { presence: status },
    });
    await this.redis.client.set(PRESENCE_KEY(userId), status, 'EX', PRESENCE_TTL_SECONDS);
    this.events.emit(InternalEvent.CreatorStatusChanged, { userId, status, roomId } satisfies PresencePayload);
  }

  /** Refresh the Redis heartbeat TTL without changing the current mode. */
  async heartbeat(userId: string) {
    const current = await this.getStatus(userId);
    if (current === 'offline') return;
    await this.redis.client.set(PRESENCE_KEY(userId), current, 'EX', PRESENCE_TTL_SECONDS);
  }

  async getStatus(userId: string): Promise<CreatorStatus> {
    const cached = await this.redis.client.get(PRESENCE_KEY(userId));
    if (cached) return cached as CreatorStatus;

    const profile = await this.prisma.creatorProfile.findUnique({
      where: { userId },
      select: { presence: true },
    });
    return profile?.presence ?? 'offline';
  }

  /**
   * Detect creators whose heartbeat lapsed (studio closed / crashed) and
   * mark them offline so the viewer app doesn't show a stale live state.
   */
  private async reconcileStale() {
    const creators = await this.prisma.creatorProfile.findMany({
      where: { presence: { not: 'offline' } },
      select: { userId: true },
      take: 200,
    });
    for (const c of creators) {
      const alive = await this.redis.client.exists(PRESENCE_KEY(c.userId));
      if (!alive) {
        await this.setStatus(c.userId, 'offline');
      }
    }
  }
}

@Global()
@Module({
  providers: [PresenceService],
  exports: [PresenceService],
})
export class PresenceModule {}
