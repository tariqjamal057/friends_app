import { Outlet, useNavigate } from 'react-router-dom';
import { AppShellBase } from '@friend-live/ui';
import { useAuth } from '../auth/AuthContext';

const NAV: Array<{ to: string; label: string; roles: string[] }> = [
  { to: '/', label: 'Dashboard', roles: ['admin', 'moderator', 'support'] },
  { to: '/users', label: 'Users', roles: ['admin', 'moderator', 'support'] },
  { to: '/verification', label: 'Verification', roles: ['admin', 'moderator'] },
  { to: '/reports', label: 'Reports', roles: ['admin', 'moderator'] },
  { to: '/streams', label: 'Live monitor', roles: ['admin', 'moderator'] },
  { to: '/finance', label: 'Finance', roles: ['admin'] },
  { to: '/packages', label: 'Packages', roles: ['admin'] },
  { to: '/gifts', label: 'Tip stickers', roles: ['admin'] },
  { to: '/categories', label: 'Categories', roles: ['admin'] },
  { to: '/home-sections', label: 'Home sections', roles: ['admin'] },
  { to: '/tickets', label: 'Tickets', roles: ['admin', 'support'] },
  { to: '/audit', label: 'Audit logs', roles: ['admin'] },
  { to: '/settings', label: 'Settings', roles: ['admin'] },
];

export function AdminShell() {
  const { logout, role } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const navItems = NAV.filter((n) => !role || n.roles.includes(role)).map(({ to, label }) => ({
    to,
    label,
  }));

  return (
    <AppShellBase
      brand="Friend Live Admin"
      navItems={navItems}
      actions={
        <button type="button" className="fl-app-shell__logout" onClick={handleLogout} style={{ border: 'none', background: 'transparent', cursor: 'pointer' }}>
          Log out
        </button>
      }
      mobileActions={
        <button type="button" className="fl-app-shell__menu-link" onClick={handleLogout}>
          Log out
        </button>
      }
    >
      <Outlet />
    </AppShellBase>
  );
}
