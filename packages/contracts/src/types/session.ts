import type { PrivateSessionStatus, PrivateSessionType } from '../enums';

export interface PrivateSession {
  id: string;
  creatorId: string;
  viewerId: string;
  type: PrivateSessionType;
  status: PrivateSessionStatus;
  ratePerMinTokens: number;
  startedAt?: string | null;
  endedAt?: string | null;
  durationSec: number;
  totalTokens: number;
  mediasoupRoomId?: string | null;
  createdAt: string;
  /** Current wallet balance of the paying viewer (live billing readout). */
  viewerBalance?: number;
}
