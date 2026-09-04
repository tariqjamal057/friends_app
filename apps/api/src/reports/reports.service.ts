import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { HttpStatus } from '@nestjs/common';
import type {
  AdminReportView,
  ModerationActionDto,
  ModerationActionType,
  ReportStatus,
} from '@friend-live/contracts';
import { PrismaService } from '../prisma/prisma.module';
import { RedisService } from '../redis/redis.module';
import { NotificationsService } from '../notifications/notifications.service';
import { AuditService } from '../audit/audit.service';
import { AppError } from '../common/app-error';
import { ErrorCode } from '../common/error-codes';
import { InternalEvent } from '../common/events';

const BAN_KEY = (userId: string) => `ban:user:${userId}`;
const MUTE_ROOM_KEY = (roomId: string, userId: string) => `mute:room:${roomId}:user:${userId}`;

export interface ReportTargetPreview {
  kind: 'user' | 'stream' | 'message';
  title: string;
  subtitle?: string | null;
  avatarUrl?: string | null;
}

@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
    private readonly events: EventEmitter2,
  ) {}

  async create(
    reporterId: string,
    input: { targetType: 'user' | 'stream' | 'message'; targetId: string; reason: string; description?: string },
  ) {
    if (input.targetType === 'user' && input.targetId === reporterId) {
      throw new AppError({
        status: HttpStatus.BAD_REQUEST,
        code: ErrorCode.VALIDATION_FAILED,
        detail: 'You cannot report yourself.',
      });
    }

    const existing = await this.prisma.report.findFirst({
      where: { reporterId, targetType: input.targetType, targetId: input.targetId, status: { in: ['open', 'in_review'] } },
      select: { id: true },
    });
    if (existing) {
      throw new AppError({
        status: HttpStatus.CONFLICT,
        code: ErrorCode.REPORT_ALREADY_FILED,
        detail: 'You already have an open report for this.',
      });
    }

    const report = await this.prisma.report.create({
      data: {
        reporterId,
        targetType: input.targetType,
        targetId: input.targetId,
        reason: input.reason,
        description: input.description ?? null,
      },
    });

    // Notify moderators/ops for triage.
    const staff = await this.prisma.user.findMany({
      where: { role: { in: ['admin', 'moderator'] }, status: 'active' },
      select: { id: true },
    });
    await Promise.all(
      staff.map((s) =>
        this.notifications.notify(s.id, {
          type: 'action_required',
          title: 'New report filed',
          body: `${input.targetType} reported for ${input.reason.replace(/_/g, ' ')}.`,
          data: { reportId: report.id },
        }),
      ),
    );
    this.events.emit(InternalEvent.ReportFiled, { reportId: report.id });

    return this.serialize(report);
  }

  async adminList(params: { status?: ReportStatus; cursor?: string }) {
    const items = await this.prisma.report.findMany({
      where: params.status ? { status: params.status } : undefined,
      orderBy: { createdAt: 'desc' },
      take: 20,
      ...(params.cursor ? { skip: 1, cursor: { id: params.cursor } } : {}),
      include: {
        reporter: { select: { id: true, displayName: true, avatarUrl: true } },
      },
    });

    const views = await Promise.all(items.map((r) => this.toAdminView(r)));
    return { items: views, nextCursor: items.length === 20 ? items[items.length - 1]!.id : null };
  }

  async action(
    moderatorId: string,
    reportId: string,
    input: { action: ModerationActionType; durationSec?: number; reason: string },
    ip?: string,
  ) {
    const report = await this.prisma.report.findUnique({ where: { id: reportId } });
    if (!report) {
      throw new AppError({
        status: HttpStatus.NOT_FOUND,
        code: ErrorCode.REPORT_NOT_FOUND,
        detail: 'Report not found.',
      });
    }
    if (report.status === 'actioned' || report.status === 'dismissed') {
      throw new AppError({
        status: HttpStatus.CONFLICT,
        code: ErrorCode.VALIDATION_FAILED,
        detail: 'This report is already resolved.',
      });
    }

    // Resolve the offending user from the target.
    let targetUserId: string | null = null;
    if (report.targetType === 'user') {
      targetUserId = report.targetId;
    } else if (report.targetType === 'stream') {
      const room = await this.prisma.room.findUnique({ where: { id: report.targetId }, select: { creatorId: true } });
      targetUserId = room?.creatorId ?? null;
    } else {
      const message = await this.prisma.message.findUnique({ where: { id: report.targetId }, select: { senderId: true } });
      targetUserId = message?.senderId ?? null;
    }

    if (!targetUserId || !(await this.prisma.user.findUnique({ where: { id: targetUserId }, select: { id: true } }))) {
      throw new AppError({
        status: HttpStatus.CONFLICT,
        code: ErrorCode.VALIDATION_FAILED,
        detail: 'The reported target no longer exists — dismiss this report instead.',
      });
    }

    const expiresAt =
      input.durationSec && input.durationSec > 0 ? new Date(Date.now() + input.durationSec * 1000) : null;

    const result = await this.prisma.$transaction(async (tx) => {
      const action = await tx.moderationAction.create({
        data: {
          moderatorId,
          targetUserId: targetUserId ?? moderatorId,
          reportId: report.id,
          action: input.action,
          durationSec: input.durationSec ?? null,
          reason: input.reason,
          expiresAt,
        },
      });
      const updated = await tx.report.update({
        where: { id: report.id },
        data: {
          status: 'actioned',
          moderatorId,
          resolution: `${input.action}: ${input.reason}`,
        },
      });
      return { action, report: updated };
    });

    // Apply side effects outside the transaction (Redis + notifications).
    if (targetUserId) {
      await this.applyAction(moderatorId, targetUserId, input.action, expiresAt, input.reason);
      await this.audit.log({
        actorId: moderatorId,
        action: `moderation.${input.action}`,
        entityType: 'user',
        entityId: targetUserId,
        meta: { reportId: report.id, reason: input.reason, durationSec: input.durationSec ?? null },
        ip,
      });
    }

    return {
      report: this.serialize(result.report),
      action: this.serializeAction(result.action),
    };
  }

  async dismiss(moderatorId: string, reportId: string, resolution: string, ip?: string) {
    const report = await this.prisma.report.findUnique({ where: { id: reportId } });
    if (!report) {
      throw new AppError({ status: HttpStatus.NOT_FOUND, code: ErrorCode.REPORT_NOT_FOUND, detail: 'Report not found.' });
    }
    const updated = await this.prisma.report.update({
      where: { id: reportId },
      data: { status: 'dismissed', moderatorId, resolution },
    });
    await this.audit.log({
      actorId: moderatorId,
      action: 'moderation.dismiss_report',
      entityType: 'report',
      entityId: reportId,
      meta: { resolution },
      ip,
    });
    return this.serialize(updated);
  }

  /**
   * Applies a moderation action to a user: DB status + Redis ban cache +
   * session revocation for hard actions + notification to the target.
   */
  async applyAction(
    moderatorId: string,
    targetUserId: string,
    action: ModerationActionType,
    expiresAt: Date | null,
    reason: string,
  ) {
    switch (action) {
      case 'warn':
        break;
      case 'mute':
      case 'ban':
      case 'suspend': {
        const ttl = expiresAt ? Math.max(1, Math.floor((expiresAt.getTime() - Date.now()) / 1000)) : null;
        if (ttl) {
          await this.redis.client.set(BAN_KEY(targetUserId), action, 'EX', ttl);
        } else if (action !== 'mute') {
          // Permanent ban/suspend — no TTL.
          await this.redis.client.set(BAN_KEY(targetUserId), action);
        }
        if (action === 'ban' || action === 'suspend') {
          await this.prisma.user.update({ where: { id: targetUserId }, data: { status: action === 'ban' ? 'banned' : 'suspended' } });
          await this.prisma.userSession.deleteMany({ where: { userId: targetUserId } });
        }
        break;
      }
      case 'block':
        await this.prisma.user.update({ where: { id: targetUserId }, data: { status: 'restricted' } });
        break;
    }

    await this.notifications.notify(targetUserId, {
      type: 'action_required',
      title: `Moderation notice: ${action}`,
      body: reason,
      data: { action, expiresAt: expiresAt?.toISOString() ?? null },
    });
    this.events.emit(InternalEvent.ModerationNotice, {
      userId: targetUserId,
      action,
      reason,
      expiresAt: expiresAt?.toISOString() ?? null,
    });
  }

  /** Room-scoped mute used by creators/moderators inside a live room. */
  async muteInRoom(roomId: string, userId: string, durationSec: number) {
    await this.redis.client.set(MUTE_ROOM_KEY(roomId, userId), '1', 'EX', Math.max(1, durationSec));
  }

  async isMutedInRoom(roomId: string, userId: string): Promise<boolean> {
    return Boolean(await this.redis.client.get(MUTE_ROOM_KEY(roomId, userId)));
  }

  /** Fast ban check backed by the Redis cache. */
  async isBanned(userId: string): Promise<boolean> {
    return Boolean(await this.redis.client.get(BAN_KEY(userId)));
  }

  async clearBanCache(userId: string) {
    await this.redis.client.del(BAN_KEY(userId));
  }

  private async toAdminView(r: {
    id: string;
    reporterId: string;
    targetType: 'user' | 'stream' | 'message';
    targetId: string;
    reason: string;
    description: string | null;
    status: ReportStatus;
    moderatorId: string | null;
    resolution: string | null;
    createdAt: Date;
    updatedAt: Date;
    reporter: { id: string; displayName: string | null; avatarUrl: string | null } | null;
  }): Promise<AdminReportView> {
    return {
      id: r.id,
      reporterId: r.reporterId,
      targetType: r.targetType,
      targetId: r.targetId,
      reason: r.reason,
      description: r.description,
      status: r.status,
      moderatorId: r.moderatorId,
      resolution: r.resolution,
      createdAt: r.createdAt.toISOString(),
      reporter: r.reporter
        ? { id: r.reporter.id, displayName: r.reporter.displayName, avatarUrl: r.reporter.avatarUrl }
        : null,
      targetPreview: await this.targetPreview(r.targetType, r.targetId),
    };
  }

  private async targetPreview(type: 'user' | 'stream' | 'message', id: string): Promise<ReportTargetPreview | null> {
    try {
      if (type === 'user') {
        const u = await this.prisma.user.findUnique({
          where: { id },
          select: { displayName: true, email: true, avatarUrl: true },
        });
        if (!u) return null;
        return { kind: 'user', title: u.displayName ?? u.email ?? id, subtitle: u.email, avatarUrl: u.avatarUrl };
      }
      if (type === 'stream') {
        const room = await this.prisma.room.findUnique({
          where: { id },
          select: { title: true, status: true, creator: { select: { displayName: true } } },
        });
        if (!room) return null;
        return { kind: 'stream', title: room.title, subtitle: `${room.status} · by ${room.creator.displayName}` };
      }
      const message = await this.prisma.message.findUnique({
        where: { id },
        select: { content: true, sender: { select: { displayName: true } } },
      });
      if (!message) return null;
      return {
        kind: 'message',
        title: message.content.slice(0, 80),
        subtitle: `by ${message.sender.displayName}`,
      };
    } catch {
      return null;
    }
  }

  private serialize(r: {
    id: string;
    reporterId: string;
    targetType: string;
    targetId: string;
    reason: string;
    description: string | null;
    status: string;
    moderatorId: string | null;
    resolution: string | null;
    createdAt: Date;
  }) {
    return {
      id: r.id,
      reporterId: r.reporterId,
      targetType: r.targetType,
      targetId: r.targetId,
      reason: r.reason,
      description: r.description,
      status: r.status,
      moderatorId: r.moderatorId,
      resolution: r.resolution,
      createdAt: r.createdAt.toISOString(),
    };
  }

  private serializeAction(a: {
    id: string;
    moderatorId: string;
    targetUserId: string;
    reportId: string | null;
    action: string;
    durationSec: number | null;
    reason: string;
    expiresAt: Date | null;
    createdAt: Date;
  }): ModerationActionDto {
    return {
      id: a.id,
      moderatorId: a.moderatorId,
      targetUserId: a.targetUserId,
      reportId: a.reportId,
      action: a.action as ModerationActionType,
      durationSec: a.durationSec,
      reason: a.reason,
      expiresAt: a.expiresAt?.toISOString() ?? null,
      createdAt: a.createdAt.toISOString(),
    };
  }
}
