import { Global, Injectable, Module, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { CreatorStatus } from '@friend-live/contracts';
import { PrismaService } from '../prisma/prisma.module';
import { RedisService } from '../redis/redis.module';
import { InternalEvent } from '../common/events';

const PRESENCE_KEY = (userId: string) => `presence:${userId}`;
const PRESENCE_TTL_SECONDS = 90;
const SWEEP_INTERVAL_MS = 30_000;

/** Activity states set by the backend when the creator is engaged. */
const ACTIVITY_STATUSES: CreatorStatus[] = ['live', 'private_group', 'one_to_one'];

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
    await this.cacheStatus(userId, status);
    this.events.emit(InternalEvent.CreatorStatusChanged, { userId, status, roomId } satisfies PresencePayload);
  }

  /**
   * Creator-controlled availability ("Online" in the studio without
   * broadcasting). Only applies to base states — an active broadcast or
   * private engagement keeps its activity status.
   */
  async setAvailability(userId: string, isAvailable: boolean) {
    await this.prisma.creatorProfile.updateMany({
      where: { userId },
      data: { isAvailable },
    });
    const current = await this.getStatus(userId);
    if (ACTIVITY_STATUSES.includes(current)) return;
    await this.setStatus(userId, isAvailable ? 'online' : 'offline');
  }

  /**
   * Return to the availability-driven base state after an engagement ends
   * (stream ended, session finished, crash sweep). Online creators stay
   * visible; everyone else drops to offline.
   */
  async revertToBase(userId: string) {
    const profile = await this.prisma.creatorProfile.findUnique({
      where: { userId },
      select: { isAvailable: true },
    });
    await this.setStatus(userId, profile?.isAvailable ? 'online' : 'offline');
  }

  /** Refresh the Redis heartbeat TTL without changing the current mode. */
  async heartbeat(userId: string) {
    const current = await this.getStatus(userId);
    // Engagement statuses are owned by the mode machine (enterPrivate /
    // exitToPublic). Never rewrite them from a heartbeat: a creator inside a
    // private group or 1:1 call still has live/paused rooms, so treating any
    // room as "live" evidence would flip their status back mid-engagement
    // and un-pause the public overlay for everyone watching it.
    if (ACTIVITY_STATUSES.includes(current)) {
      await this.cacheStatus(userId, current);
      return;
    }
    // Self-heal a presence cache that drifted to a base state while the
    // creator is actually broadcasting publicly (TTL lapse, crash-sweep
    // reset): a LIVE public room is the source of truth here. A paused public
    // room alone proves nothing — that is exactly what a private engagement
    // leaves behind.
    const publicLiveRoom = await this.prisma.room.findFirst({
      where: { creatorId: userId, type: 'public', status: 'live' },
      orderBy: { createdAt: 'desc' },
      select: { id: true },
    });
    if (publicLiveRoom) {
      if (current !== 'live') await this.setStatus(userId, 'live', publicLiveRoom.id);
      else await this.cacheStatus(userId, current);
      return;
    }
    if (current === 'offline') {
      // Studio just opened: re-assert persisted availability so an
      // "Online" creator becomes visible again without a manual toggle.
      const profile = await this.prisma.creatorProfile.findUnique({
        where: { userId },
        select: { isAvailable: true },
      });
      if (profile?.isAvailable) {
        await this.setStatus(userId, 'online');
        return;
      }
      await this.cacheStatus(userId, 'offline');
      return;
    }
    await this.cacheStatus(userId, current);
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
   * Batch lookup for socket subscriptions: hydrating a live grid must return
   * the creator's CURRENT status, not the provider's offline default, so a
   * card never renders as plain "LIVE" while its creator is in a private
   * engagement. Redis first (fresh), DB fallback for expired keys.
   */
  async getManyStatuses(userIds: string[]): Promise<Record<string, CreatorStatus>> {
    const uniq = [...new Set(userIds.filter(Boolean))];
    if (uniq.length === 0) return {};
    const keys = uniq.map((id) => PRESENCE_KEY(id));
    const cached = await this.redis.client.mget(...keys);
    const missing: string[] = [];
    const out: Record<string, CreatorStatus> = {};
    uniq.forEach((id, i) => {
      if (cached[i]) out[id] = cached[i] as CreatorStatus;
      else missing.push(id);
    });
    if (missing.length > 0) {
      const profiles = await this.prisma.creatorProfile.findMany({
        where: { userId: { in: missing } },
        select: { userId: true, presence: true },
      });
      for (const p of profiles) out[p.userId] = p.presence;
    }
    return out;
  }

  /**
   * Drop a presence flag that outlived its engagement (crash between the DB
   * write and Redis, media-side abort, ...). Clears the cache first so a
   * racing heartbeat cannot resurrect the stale value, then resets the DB.
   */
  async clearStale(userId: string) {
    await this.redis.client.del(PRESENCE_KEY(userId));
    await this.prisma.creatorProfile.updateMany({
      where: { userId },
      data: { presence: 'offline' },
    });
  }

  private async cacheStatus(userId: string, status: CreatorStatus) {
    await this.redis.client.set(PRESENCE_KEY(userId), status, 'EX', PRESENCE_TTL_SECONDS);
  }

  /**
   * Detect creators whose heartbeat lapsed (studio closed / crashed) and
   * mark them offline so the viewer app doesn't show a stale live state.
   * Creators with an active engagement room keep their status — the streams
   * sweep owns those (recoverOfflineCreators) and tears them down properly.
   */
  private async reconcileStale() {
    const creators = await this.prisma.creatorProfile.findMany({
      where: { presence: { not: 'offline' } },
      select: { userId: true },
      take: 200,
    });
    for (const c of creators) {
      const alive = await this.redis.client.exists(PRESENCE_KEY(c.userId));
      if (alive) continue;
      const activeRoom = await this.prisma.room.findFirst({
        where: { creatorId: c.userId, status: { in: ['live', 'paused'] } },
        select: { id: true },
      });
      if (activeRoom) continue; // broadcasting with a lagging heartbeat — leave the mode alone
      await this.setStatus(c.userId, 'offline');
    }
  }
}

@Global()
@Module({
  providers: [PresenceService],
  exports: [PresenceService],
})
export class PresenceModule {}
