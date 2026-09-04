import { useEffect } from 'react';
import {
  Button,
  EmptyState,
  ErrorState,
  NotificationItem,
  PageHeader,
  Skeleton,
} from '@friend-live/ui';
import { notificationsApi } from '../api/resources';
import { useApi } from '../lib/useApi';
import { useSocket } from '../lib/useSocket';

export function NotificationsPage() {
  const socket = useSocket();
  const { data, loading, error, refetch } = useApi(() => notificationsApi.list());

  useEffect(() => {
    const handler = () => refetch();
    socket.on('notification:new', handler);
    return () => {
      socket.off('notification:new', handler);
    };
  }, [socket, refetch]);

  return (
    <div className="fl-page fl-page--md">
      <div className="fl-toolbar">
        <PageHeader title="Notifications" />
        <Button variant="ghost" size="sm" onClick={() => notificationsApi.readAll().then(() => refetch())}>
          Mark all read
        </Button>
      </div>
      {loading ? (
        <Skeleton height={200} />
      ) : error ? (
        <ErrorState message={error} retryLabel="Retry" onRetry={refetch} />
      ) : !data || data.length === 0 ? (
        <EmptyState title="No notifications" description="You're all caught up." />
      ) : (
        <div className="fl-stack">
          {data.map((n) => (
            <NotificationItem
              key={n.id}
              notification={n}
              onRead={(notification) => notificationsApi.read(notification.id).then(() => refetch())}
            />
          ))}
        </div>
      )}
    </div>
  );
}
