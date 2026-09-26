import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Gem } from 'lucide-react';
import { AppShellBase, Avatar, Button } from '@friend-live/ui';
import { useAuth } from '../auth/AuthContext';
import { useWallet } from '../lib/useWallet';

const navItems = [
  { to: '/', label: 'Discover' },
  { to: '/following', label: 'Following' },
  { to: '/wallet', label: 'Wallet' },
  { to: '/messages', label: 'Messages' },
  { to: '/notifications', label: 'Alerts' },
  { to: '/help', label: 'Help' },
];

const tabItems = [
  { to: '/', label: 'Discover' },
  { to: '/following', label: 'Following' },
  { to: '/messages', label: 'Inbox' },
  { to: '/profile', label: 'You' },
];

export function AppShell() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  // Only mount the balance listener for signed-in users — the wallet endpoint
  // is JWT-guarded and would 401 (and sign the user out) on public pages.
  const { balance } = useWallet({ enabled: Boolean(user) });

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <AppShellBase
      brand="Friend Live"
      navItems={navItems}
      tabItems={tabItems}
      actions={
        user ? (
          <>
            <Link
              to="/wallet"
              className="fl-app-shell__balance"
              aria-label={`Wallet balance: ${balance.toLocaleString()} tokens`}
            >
              <Gem style={{ width: 14, height: 14 }} aria-hidden="true" />
              <span className="fl-num">{balance.toLocaleString()}</span>
              <span className="fl-app-shell__balance-unit">tokens</span>
            </Link>
            <Link to="/profile" aria-label="My profile">
              <Avatar src={user.avatarUrl} alt={user.email ?? 'user'} size={32} />
            </Link>
            <Button className="fl-app-shell__logout" variant="ghost" size="sm" onClick={handleLogout}>
              Log out
            </Button>
          </>
        ) : (
          <>
            <Button className="fl-app-shell__auth" variant="ghost" size="sm" onClick={() => navigate('/login')}>
              Log in
            </Button>
            <Button className="fl-app-shell__auth" size="sm" onClick={() => navigate('/signup')}>
              Sign up
            </Button>
          </>
        )
      }
      mobileActions={
        user ? (
          <button type="button" className="fl-app-shell__menu-link" onClick={handleLogout}>
            Log out
          </button>
        ) : (
          <>
            <NavLink to="/login">Log in</NavLink>
            <NavLink to="/signup">Sign up</NavLink>
          </>
        )
      }
    >
      <Outlet />
    </AppShellBase>
  );
}
