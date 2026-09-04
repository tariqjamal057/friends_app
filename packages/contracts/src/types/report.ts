import type {
  ModerationActionType,
  ReportStatus,
  ReportTargetType,
} from '../enums';

export interface CreateReportRequest {
  targetType: ReportTargetType;
  targetId: string;
  reason: string;
  description?: string;
}

export interface ReportDto {
  id: string;
  reporterId: string;
  targetType: ReportTargetType;
  targetId: string;
  reason: string;
  description?: string | null;
  status: ReportStatus;
  moderatorId?: string | null;
  resolution?: string | null;
  createdAt: string;
}

export interface AdminReportView extends ReportDto {
  reporter?: { id: string; displayName?: string | null; avatarUrl?: string | null } | null;
  targetPreview?: {
    kind: 'user' | 'stream' | 'message';
    title: string;
    subtitle?: string | null;
    avatarUrl?: string | null;
  } | null;
}

export interface ModerationActionDto {
  id: string;
  moderatorId: string;
  targetUserId: string;
  reportId?: string | null;
  action: ModerationActionType;
  durationSec?: number | null;
  reason: string;
  expiresAt?: string | null;
  createdAt: string;
}

export interface ReportActionRequest {
  action: ModerationActionType;
  durationSec?: number;
  reason: string;
}
