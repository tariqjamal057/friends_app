import { Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { HttpStatus } from '@nestjs/common';
import type { ScheduledStreamDto } from '@friend-live/contracts';
import { PrismaService } from '../prisma/prisma.module';
import { NotificationsService } from '../notifications/notifications.service';
import { AppError } from '../common/app-error';
import { ErrorCode } from '../common/error-codes';

@Injectable()
export class ScheduleService {
  private readonly logger = new Logger(ScheduleService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly events: EventEmitter2,
  ) {}

  async listForCreator(creatorId: string) {
    const items = await this.prisma.scheduledStream.findMany({
      where: { creatorId },
      orderBy: { scheduledAt: 'asc' },
    });
    return items.map((s) => this.serialize(s));
  }

  async create(creatorId: string, input: { title: string; description?: string; scheduledAt: string }) {
    const when = new Date(input.scheduledAt);
    if (Number.isNaN(when.getTime()) || when.getTime() < Date.now() + 60_000) {
      throw new AppError({
        status: HttpStatus.BAD_REQUEST,
        code: ErrorCode.VALIDATION_FAILED,
        detail: 'Schedule at least a minute in the future.',
      });
    }
    const item = await this.prisma.scheduledStream.create({
      data: {
        creatorId,
        title: input.title,
        description: input.description ?? null,
        scheduledAt: when,
      },
    });

    // Notify followers that something is coming up.
    const profile = await this.prisma.creatorProfile.findUnique({ where: { userId: creatorId } });
    const followers = await this.prisma.follow.findMany({ where: { creatorId }, select: { followerId: true } });
    await Promise.all(
      followers.map((f) =>
        this.notifications.notify(f.followerId, {
          type: 'live',
          title: `${profile?.displayName ?? 'A creator you follow'} scheduled a stream`,
          body: `${input.title} — ${when.toLocaleString()}`,
          data: { scheduledStreamId: item.id },
        }),
      ),
    );

    return this.serialize(item);
  }

  async update(
    creatorId: string,
    id: string,
    input: { title?: string; description?: string; scheduledAt?: string; status?: 'scheduled' | 'cancelled' | 'completed' },
  ) {
    const existing = await this.prisma.scheduledStream.findFirst({ where: { id, creatorId } });
    if (!existing) {
      throw new AppError({ status: HttpStatus.NOT_FOUND, code: ErrorCode.SCHEDULE_NOT_FOUND, detail: 'Scheduled stream not found.' });
    }
    let when: Date | undefined;
    if (input.scheduledAt) {
      when = new Date(input.scheduledAt);
      if (Number.isNaN(when.getTime())) {
        throw new AppError({ status: HttpStatus.BAD_REQUEST, code: ErrorCode.VALIDATION_FAILED, detail: 'Invalid date.' });
      }
    }
    const updated = await this.prisma.scheduledStream.update({
      where: { id },
      data: {
        ...(input.title ? { title: input.title } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(when ? { scheduledAt: when } : {}),
        ...(input.status ? { status: input.status } : {}),
      },
    });
    return this.serialize(updated);
  }

  /** Activates due schedules: creates the public room and marks completed. */
  @Interval(30_000)
  async activateDue() {
    const due = await this.prisma.scheduledStream.findMany({
      where: { status: 'scheduled', scheduledAt: { lte: new Date() } },
      take: 10,
    });
    for (const s of due) {
      try {
        const room = await this.prisma.room.create({
          data: {
            creatorId: s.creatorId,
            type: 'public',
            title: s.title,
            description: s.description ?? undefined,
            status: 'live',
            startedAt: new Date(),
          },
        });
        await this.prisma.scheduledStream.update({
          where: { id: s.id },
          data: { status: 'completed', roomId: room.id },
        });
        this.events.emit('stream.started', { roomId: room.id });
        const followers = await this.prisma.follow.findMany({ where: { creatorId: s.creatorId }, select: { followerId: true } });
        await Promise.all(
          followers.map((f) =>
            this.notifications.notify(f.followerId, {
              type: 'live',
              title: 'A scheduled stream just went live',
              body: s.title,
              data: { roomId: room.id },
            }),
          ),
        );
      } catch (e) {
        this.logger.error(`Failed to activate schedule ${s.id}: ${(e as Error).message}`);
      }
    }
  }

  private serialize(s: {
    id: string;
    creatorId: string;
    title: string;
    description: string | null;
    scheduledAt: Date;
    status: string;
    roomId: string | null;
    createdAt: Date;
  }): ScheduledStreamDto {
    return {
      id: s.id,
      creatorId: s.creatorId,
      title: s.title,
      description: s.description,
      scheduledAt: s.scheduledAt.toISOString(),
      status: s.status as 'scheduled' | 'cancelled' | 'completed',
      roomId: s.roomId,
      createdAt: s.createdAt.toISOString(),
    };
  }
}
