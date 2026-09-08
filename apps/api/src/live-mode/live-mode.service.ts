import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.module';
import { MediaService } from '../media/media.service';
import { PresenceService } from '../presence/presence.module';

export type PrivateMode = 'private_group' | 'one_to_one';

const ACTIVE_PUBLIC_STATUS = ['live', 'paused'] as const;

/**
 * Single home for live-mode transitions (public ↔ private group ↔ 1:1).
 *
 * Guarantees:
 * - DB rows flip atomically with status guards, so a transition can never
 *   resurrect an ended room or race a concurrent one.
 * - Media pause/resume is best-effort (a media blip degrades gracefully
 *   instead of wedging the mode machine).
 * - Presence flips last: viewers only ever hear one consistent fan-out.
 * - Idempotent: re-running a transition in the same state is a no-op.
 */
@Injectable()
export class LiveModeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly media: MediaService,
    private readonly presence: PresenceService,
  ) {}

  /**
   * Enter a private mode (group room or 1:1 session): pause the creator's
   * public room if it is live and switch presence to `mode`.
   */
  async enterPrivate(creatorId: string, mode: PrivateMode, targetRoomId: string): Promise<void> {
    const currentStatus = await this.presence.getStatus(creatorId);
    if (currentStatus === mode) return; // already there

    // Pause only a genuinely live public room; guarded update keeps this
    // safe against races and never touches ended/cancelled rooms.
    const paused = await this.prisma.room.updateMany({
      where: { creatorId, type: 'public', status: 'live' },
      data: { status: 'paused' },
    });

    if (paused.count > 0) {
      const publicRoom = await this.prisma.room.findFirst({
        where: { creatorId, type: 'public', status: 'paused' },
        select: { id: true },
      });
      if (publicRoom) {
        await this.media.setPaused(publicRoom.id, true).catch(() => undefined);
      }
    }

    await this.presence.setStatus(creatorId, mode, targetRoomId);
  }

  /**
   * Leave a private mode and resume the creator's paused public stream.
   * Returns the public room id when one was resumed (or was already live),
   * otherwise null.
   *
   * No presence gate here on purpose: callers invoke this only when
   * legitimately leaving the mode (duplicate ends early-return upstream),
   * and after a crash presence may already read `offline` — the public
   * stream must still be recovered. The status-guarded update keeps this
   * idempotent and unable to resurrect ended rooms.
   */
  async exitToPublic(
    creatorId: string,
    _fromMode: PrivateMode,
  ): Promise<string | null> {
    const publicRoom = await this.prisma.room.findFirst({
      where: { creatorId, type: 'public', status: { in: [...ACTIVE_PUBLIC_STATUS] } },
      select: { id: true },
    });

    if (publicRoom) {
      // Guarded: only a paused room flips back to live; an already-live room
      // stays untouched; ended rooms can never be resurrected.
      const resumed = await this.prisma.room.updateMany({
        where: { id: publicRoom.id, status: 'paused' },
        data: { status: 'live' },
      });
      if (resumed.count > 0) {
        await this.media.setPaused(publicRoom.id, false).catch(() => undefined);
      }
      await this.presence.setStatus(creatorId, 'live', publicRoom.id);
      return publicRoom.id;
    }

    // No public stream to resume: drop back to the availability-driven base
    // state instead of a phantom 'live' with no room behind it.
    await this.presence.revertToBase(creatorId);
    return null;
  }
}
