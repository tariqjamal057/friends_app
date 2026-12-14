import { useEffect, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Bell, LogOut, Radio, RotateCcw, Square, UserRound } from 'lucide-react';
import { Button, ThemeToggle, useToast } from '@friend-live/ui';
import { useAuth } from '../auth/AuthContext';
import { useSocket } from '../lib/useSocket';
import { useGoLive } from '../lib/useGoLive';
import { useApi } from '../lib/useApi';
import { studioApi } from '../api/resources';
import { useBroadcast } from '../broadcast/BroadcastContext';

function formatElapsed(from: string | null): string {
  if (!from) return '00:00';
  const total = Math.max(0, Math.floor((Date.now() - new Date(from).getTime()) / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

export function StudioShell() {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const socket = useSocket();
  const { toast } = useToast();
  const { data: overview, setData: setOverview, refetch: refetchOverview } = useApi(
    () => studioApi.overview(),
  );
  const { goLive, starting } = useGoLive(refetchOverview);
  const { activeRoomId, stop, state } = useBroadcast();
  const liveRoom = overview?.liveRoom ?? null;
  const [availabilityBusy, setAvailabilityBusy] = useState(false);
  const [ending, setEnding] = useState(false);
  const [elapsed, setElapsed] = useState('00:00');

  // On air: the header carries the running clock and the one control that
  // must never be hunted for. The clock counts the creator's public room, so
  // it reads as "how long have I been on air" — which stays true even while
  // they are inside a private group, and keeps counting when the deck is
  // scrolled out of view.
  const onAir = state === 'live' || state === 'paused' || state === 'reconnecting';
  // Use the room's startedAt whenever we have a live room — the socket state
  // can lag behind (connecting / reconnecting), which would otherwise freeze
  // the timer at 00:00 until the broadcast context attaches.
  const startedAt = (liveRoom?.status === 'live' || liveRoom?.status === 'paused')
    ? liveRoom.startedAt ?? null
    : null;
  useEffect(() => {
    if (!startedAt) {
      setElapsed('00:00');
      return undefined;
    }
    setElapsed(formatElapsed(startedAt));
    const id = setInterval(() => setElapsed(formatElapsed(startedAt)), 1000);
    return () => clearInterval(id);
  }, [startedAt]);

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
    const onStreamStarted = () => refetchOverview();
    const onStreamEnded = () => refetchOverview();
    socket.on('notification:new', onNotification);
    socket.on('stream:started', onStreamStarted);
    socket.on('stream:ended', onStreamEnded);
    return () => {
      socket.off('notification:new', onNotification);
      socket.off('stream:started', onStreamStarted);
      socket.off('stream:ended', onStreamEnded);
    };
  }, [socket, toast, refetchOverview]);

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

  /**
   * Ends whatever room is actually broadcasting — the public room, or the
   * private group the creator stepped into. `activeRoomId` is the honest
   * answer, not the overview's public room, which can differ mid-group.
   */
  const endBroadcast = async () => {
    if (ending) return;
    const roomId = activeRoomId ?? liveRoom?.id;
    if (!roomId) return;
    if (!window.confirm('End your live stream? Your room will close for everyone.')) return;
    setEnding(true);
    try {
      await studioApi.endStream(roomId);
      refetchOverview();
      toast('Broadcast ended.', 'success');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not end broadcast.', 'error');
    } finally {
      try {
        await stop();
      } catch {
        // Local media cleanup must not block navigation.
      }
      setEnding(false);
      navigate('/');
    }
  };

  return (
    <div className="studio-shell">
      <div className="studio-topline" aria-hidden="true" />
      <header className="studio-topbar">
        <button
          type="button"
          className="studio-topbar__brand"
          onClick={() => navigate('/')}
          aria-label="Open creator studio"
        >
          <span className="studio-brand-mark" aria-hidden="true">f</span>
          <span className="studio-topbar__name">creator studio</span>
          <span className="studio-topbar__badge">Creator Studio</span>
        </button>
        <div className="studio-topbar__actions">
          {onAir ? (
            <span className="studio-live-pill">
              <i aria-hidden="true" />
              {state === 'paused' ? 'PAUSED' : 'LIVE'}
              {/* The clock drops on narrow screens — the deck carries a
                  status chip, and the seconds are the least useful part
                  when there is no room for them. */}
              <span className="studio-live-pill__clock"> · {elapsed}</span>
            </span>
          ) : null}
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
          {onAir ? (
            <Button size="sm" onClick={() => void endBroadcast()} loading={ending}>
              <Square size={12} strokeWidth={2.5} aria-hidden="true" />
              <span className="fl-button__label">End stream</span>
            </Button>
          ) : (
            <button
              type="button"
              className="studio-go-live"
              onClick={() => void goLive()}
              disabled={starting}
              aria-busy={starting || undefined}
            >
              {liveRoom ? <RotateCcw size={14} strokeWidth={2} aria-hidden="true" /> : <Radio size={14} strokeWidth={2} aria-hidden="true" />}
              <span>
                {starting
                  ? 'Going live…'
                  : liveRoom?.status === 'live' || liveRoom?.status === 'paused'
                    ? 'Return to room'
                    : 'Go live'}
              </span>
            </button>
          )}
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
