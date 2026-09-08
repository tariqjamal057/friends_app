import { Injectable } from '@nestjs/common';
import { createHash } from 'crypto';
import { PrismaService } from '../prisma/prisma.module';

export interface AuditEntry {
  /** null for system-initiated entries (sweeps, reconcilers). */
  actorId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  meta?: Record<string, unknown>;
  ip?: string | null;
}

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async log(entry: AuditEntry): Promise<void> {
    await this.prisma.auditLog.create({
      data: {
        actorId: entry.actorId,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId ?? null,
        metaJson: entry.meta ? (JSON.parse(JSON.stringify(entry.meta)) as object) : undefined,
        ipHash: entry.ip ? createHash('sha256').update(entry.ip).digest('hex') : null,
      },
    });
  }

  list(params: { actorId?: string; entityType?: string; cursor?: string }) {
    return this.prisma.auditLog.findMany({
      where: {
        ...(params.actorId ? { actorId: params.actorId } : {}),
        ...(params.entityType ? { entityType: params.entityType } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 20,
      ...(params.cursor ? { skip: 1, cursor: { id: params.cursor } } : {}),
      include: { actor: { select: { displayName: true, email: true } } },
    });
  }
}
