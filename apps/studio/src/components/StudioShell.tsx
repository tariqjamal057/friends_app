import { useEffect } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Avatar, Button, ThemeToggle, useToast } from '@friend-live/ui';
import { useAuth } from '../auth/AuthContext';
import { useSocket } from '../lib/useSocket';

const navGroups = [
  {
    label: 'Broadcast',
    items: [
      { to: '/', label: 'Broadcast center', icon: '◉' },
      { to: '/go-live', label: 'Go live', icon: '◈' },
      { to: '/streams', label: 'Streams', icon: '▣' },
      { to: '/schedule', label: 'Schedule', icon: '□' },
    ],
  },
  {
    label: 'Audience',
    items: [
      { to: '/sessions', label: 'Sessions', icon: '◌' },
      { to: '/memberships', label: 'Memberships', icon: '◇' },
      { to: '/moderation', label: 'Moderation', icon: '⊙' },
      { to: '/notifications', label: 'Notifications', icon: '▱' },
    ],
  },
  {
    label: 'Revenue',
    items: [
      { to: '/earnings', label: 'Earnings', icon: '¢' },
      { to: '/settings/rates', label: 'Pricing', icon: '≡' },
    ],
  },
  {
    label: 'Profile',
    items: [
      { to: '/settings/profile', label: 'My details', icon: '◎' },
      { to: '/onboarding', label: 'Verification', icon: '✓' },
    ],
  },
];

export function StudioShell() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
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
    <div className="studio-shell">
      <aside className="studio-sidebar">
        <div className="studio-sidebar__brand">
          <span className="studio-brand-mark" aria-hidden="true">f</span>
          <span>creator studio</span>
        </div>
        <div className="studio-sidebar__rule" />
        <nav aria-label="Studio navigation" className="studio-nav">
          {navGroups.map((group) => (
            <div className="studio-nav__group" key={group.label}>
              <p className="studio-nav__label">{group.label}</p>
              {group.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  className={({ isActive }) => `studio-nav__item${isActive ? ' is-active' : ''}`}
                >
                  <span className="studio-nav__icon" aria-hidden="true">{item.icon}</span>
                  <span>{item.label}</span>
                  {item.to === '/notifications' ? <span className="studio-nav__count">3</span> : null}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="studio-sidebar__bottom">
          <NavLink to="/settings/profile" className="studio-profile-mini">
            <Avatar src={user?.avatarUrl} alt={user?.email ?? 'creator'} size={34} />
            <span>
              <strong>{user?.email?.split('@')[0] ?? 'Creator'}</strong>
              <small>View profile</small>
            </span>
            <span aria-hidden="true">›</span>
          </NavLink>
        </div>
      </aside>
      <div className="studio-main">
        <header className="studio-topbar">
          <div className="studio-breadcrumb">
            <span className="studio-breadcrumb__dim">Studio</span>
            <span aria-hidden="true">/</span>
            <strong>{location.pathname === '/' ? 'Broadcast center' : location.pathname.split('/').filter(Boolean).pop()?.replace('-', ' ')}</strong>
          </div>
          <div className="studio-topbar__actions">
            <span className="studio-status"><i /> Studio online</span>
            <ThemeToggle includeSystem={false} />
            <button type="button" className="studio-icon-button" aria-label="Help">?</button>
            <Button variant="secondary" size="sm" onClick={handleLogout}>Log out</Button>
          </div>
        </header>
        <main className="studio-content"><Outlet /></main>
      </div>
    </div>
  );
}
