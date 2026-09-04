import type { ScheduledStreamStatus } from '../enums';

export interface ScheduledStreamDto {
  id: string;
  creatorId: string;
  creatorHandle?: string | null;
  creatorName?: string | null;
  title: string;
  description?: string | null;
  scheduledAt: string;
  status: ScheduledStreamStatus;
  roomId?: string | null;
  createdAt: string;
}

export interface CreateScheduledStreamRequest {
  title: string;
  description?: string;
  scheduledAt: string;
}

export interface UpdateScheduledStreamRequest {
  title?: string;
  description?: string;
  scheduledAt?: string;
  status?: ScheduledStreamStatus;
}

export interface ModerationFiltersDto {
  wordFilters: string[];
}

export interface UpdateModerationFiltersRequest {
  wordFilters: string[];
}
