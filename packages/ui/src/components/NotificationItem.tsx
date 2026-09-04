import { cn } from '../cn';
import type { Notification } from '@friend-live/contracts';

export interface NotificationItemProps {
  notification: Notification;
  onRead: (notification: Notification) => void;
}

export function NotificationItem({ notification, onRead }: NotificationItemProps) {
  const unread = !notification.readAt;
  return (
    <button
      type="button"
      onClick={() => onRead(notification)}
      className={cn('fl-card')}
      style={{
        display: 'flex',
        gap: 'var(--fl-space-3)',
        alignItems: 'flex-start',
        textAlign: 'left',
        font: 'inherit',
        cursor: 'pointer',
        padding: 'var(--fl-space-4)',
        width: '100%',
        background: unread ? 'var(--fl-neutral-0)' : 'var(--fl-neutral-50)',
        borderColor: unread ? 'var(--fl-brand-500)' : 'var(--fl-neutral-200)',
      }}
    >
      <span
        style={{
          width: 8,
          height: 8,
          marginTop: 6,
          flexShrink: 0,
          borderRadius: 'var(--fl-radius-full)',
          background: unread ? 'var(--fl-brand-500)' : 'transparent',
        }}
      />
      <div style={{ flex: 1 }}>
        <div style={{ fontWeight: 600, fontSize: 'var(--fl-font-sm)' }}>{notification.title}</div>
        <div style={{ fontSize: 'var(--fl-font-sm)', color: 'var(--fl-neutral-600)' }}>{notification.body}</div>
        <div style={{ fontSize: 'var(--fl-font-xs)', color: 'var(--fl-neutral-400)' }}>
          {new Date(notification.createdAt).toLocaleString()}
        </div>
      </div>
    </button>
  );
}
