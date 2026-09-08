import type { CallBookingStatus, CallKind, CallMode, CallStatus } from '../enums';

export interface ScheduledCall {
  id: string;
  creatorId: string;
  mode: CallMode;
  kind: CallKind;
  title: string;
  pricePerMinTokens: number;
  entryTokens: number;
  durationMin: number;
  maxSeats: number;
  scheduledAt: string;
  status: CallStatus;
  sessionId: string | null;
  roomId: string | null;
  bookedSeats?: number;
  myBooking?: { id: string; status: CallBookingStatus } | null;
  createdAt: string;
}

export interface CallBooking {
  id: string;
  callId: string;
  viewerId: string;
  status: CallBookingStatus;
  tokensPaid: number;
  createdAt: string;
}
