import type { NotificationType } from '../enums';

export interface Notification {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  /** Deep-link payload, e.g. `{ route: "/wallet", params: {} }`. */
  data?: Record<string, unknown> | null;
  readAt?: string | null;
  createdAt: string;
}
