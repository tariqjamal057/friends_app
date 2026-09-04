import { useEffect } from 'react';
import { Outlet, useNavigate } from 'react-router-dom';
import { AppShellBase, Avatar, Button, useToast } from '@friend-live/ui';
import { useAuth } from '../auth/AuthContext';
import { useSocket } from '../lib/useSocket';

const navItems = [
  { to: '/', label: 'Dashboard' },
  { to: '/go-live', label: 'Go Live' },
  { to: '/streams', label: 'Streams' },
  { to: '/sessions', label: 'Sessions' },
  { to: '/memberships', label: 'Memberships' },
  { to: '/earnings', label: 'Earnings' },
  { to: '/notifications', label: 'Notifications' },
  { to: '/settings/rates', label: 'Rates' },
  { to: '/schedule', label: 'Schedule' },
  { to: '/moderation', label: 'Moderation' },
  { to: '/onboarding', label: 'Onboarding' },
  { to: '/settings/profile', label: 'Profile' },
];

export function StudioShell() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const socket = useSocket();
  const { toast } = useToast();

  useEffect(() => {
    const onNotification = () => toast('New notification', 'info');
    socket.on('notification:new', onNotification);
    return () => {
      socket.off('notification:new', onNotification);
    };
  }, [socket, toast]);

  useEffect(() => {
    const heartbeat = () => socket.emit('presence:heartbeat');
    heartbeat();
    const id = setInterval(heartbeat, 30_000);
    return () => clearInterval(id);
  }, [socket]);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <AppShellBase
      brand="Creator Studio"
      navItems={navItems}
      actions={
        user ? (
          <>
            <Avatar src={user.avatarUrl} alt={user.email ?? 'creator'} size={32} />
            <Button className="fl-app-shell__logout" variant="ghost" size="sm" onClick={handleLogout}>
              Log out
            </Button>
          </>
        ) : null
      }
      mobileActions={
        user ? (
          <button type="button" className="fl-app-shell__menu-link" onClick={handleLogout}>
            Log out
          </button>
        ) : null
      }
    >
      <Outlet />
    </AppShellBase>
  );
}
