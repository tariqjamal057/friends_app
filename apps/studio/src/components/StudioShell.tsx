import { useEffect, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Bell, LogOut, Radio, RotateCcw, UserRound } from 'lucide-react';
import { ThemeToggle, useToast } from '@friend-live/ui';
import { useAuth } from '../auth/AuthContext';
import { useSocket } from '../lib/useSocket';
import { useGoLive } from '../lib/useGoLive';
import { useApi } from '../lib/useApi';
import { studioApi } from '../api/resources';

export function StudioShell() {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const socket = useSocket();
  const { toast } = useToast();
  const { goLive, starting } = useGoLive();
  const { data: overview, setData: setOverview } = useApi(() => studioApi.overview());
  const liveRoom = overview?.liveRoom ?? null;
  const [availabilityBusy, setAvailabilityBusy] = useState(false);

  const toggleAvailability = async () => {
    if (!overview || availabilityBusy) return;
    const next = !overview.isAvailable;
    setAvailabilityBusy(true);
    setOverview((prev) => (prev ? { ...prev, isAvailable: next } : prev));
    try {
      await studioApi.setAvailability(next);
    } catch (e) {
      setOverview((prev) => (prev ? { ...prev, isAvailable: !next } : prev));
      toast(e instanceof Error ? e.message : 'Could not update availability.', 'error');
    } finally {
      setAvailabilityBusy(false);
    }
  };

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
      <header className="studio-topbar">
        <button
          type="button"
          className="studio-topbar__brand"
          onClick={() => navigate('/')}
          aria-label="Open creator studio"
        >
          <span className="studio-brand-mark" aria-hidden="true">f</span>
          <span>creator studio</span>
        </button>
        <div className="studio-topbar__actions">
          <span className="studio-status"><i /> Studio online</span>
          <button
            type="button"
            className={`studio-availability${overview?.isAvailable ? ' is-on' : ''}`}
            onClick={() => void toggleAvailability()}
            disabled={availabilityBusy}
            aria-pressed={overview?.isAvailable ?? false}
            title={overview?.isAvailable ? 'You are visible as Online' : 'Go Online without broadcasting'}
          >
            <i aria-hidden="true" />
            <span>{overview?.isAvailable ? 'Online' : 'Offline'}</span>
          </button>
          <button
            type="button"
            className="studio-go-live"
            onClick={() => void goLive()}
            disabled={starting}
            aria-busy={starting || undefined}
          >
            {liveRoom ? <RotateCcw size={14} strokeWidth={2} aria-hidden="true" /> : <Radio size={14} strokeWidth={2} aria-hidden="true" />}
            <span>{starting ? 'Going live…' : liveRoom ? 'Return to room' : 'Go live'}</span>
          </button>
          <ThemeToggle includeSystem={false} className="studio-theme-toggle" />
          <button
            type="button"
            className={`studio-profile-button${location.pathname === '/settings/profile' ? ' is-active' : ''}`}
            onClick={() => navigate('/settings/profile')}
            aria-current={location.pathname === '/settings/profile' ? 'page' : undefined}
          >
            <UserRound size={15} strokeWidth={1.8} aria-hidden="true" />
            <span>Profile</span>
          </button>
          <button type="button" className="studio-icon-button studio-secondary-action" aria-label="Notifications" onClick={() => navigate('/')}>
            <Bell size={14} strokeWidth={1.8} />
          </button>
          <button type="button" className="studio-icon-button" aria-label="Log out" onClick={() => void handleLogout()}>
            <LogOut size={14} strokeWidth={1.8} />
          </button>
        </div>
      </header>
      <main className="studio-content"><Outlet /></main>
    </div>
  );
}
