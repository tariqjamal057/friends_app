import { Avatar, Badge, Button, ErrorState, Skeleton } from '@friend-live/ui';
import { useNavigate } from 'react-router-dom';
import { authApi } from '../api/auth';
import { useAuth } from '../auth/AuthContext';
import { useApi } from '../lib/useApi';

export function ProfilePage() {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { data, loading, error, refetch } = useApi(() => authApi.me(), []);

  const profile = data ?? user;

  return (
    <div className="fl-page">
      {loading ? (
        <Skeleton height={160} />
      ) : error ? (
        <ErrorState message={error} retryLabel="Retry" onRetry={refetch} />
      ) : !profile ? (
        <ErrorState message="Profile not found." />
      ) : (
        <div className="fl-stack">
          <div className="fl-card">
            <div className="fl-card__body fl-toolbar">
              <div className="fl-row">
                <Avatar src={profile.avatarUrl} alt={profile.email ?? 'you'} size={72} />
                <div className="fl-stack" style={{ gap: 2 }}>
                  <h1 style={{ margin: 0, fontSize: 'var(--fl-font-lg)' }}>{profile.email}</h1>
                  <Badge variant={profile.role === 'creator' ? 'verified' : 'neutral'}>{profile.role}</Badge>
                </div>
              </div>
              <Button variant="secondary" onClick={() => navigate('/profile/edit')}>
                Edit profile
              </Button>
            </div>
          </div>
          <div className="fl-card">
            <div className="fl-card__body fl-stack">
              <strong>Settings</strong>
              {([
                ['/account/security', 'Account security'],
                ['/profile/devices', 'Devices & sessions'],
                ['/profile/preferences', 'Preferences'],
                ['/profile/privacy', 'Privacy & safety'],
                ['/profile/blocked', 'Blocked users'],
              ] as Array<[string, string]>).map(([to, label]) => (
                <button
                  key={to}
                  type="button"
                  className="fl-device-row"
                  style={{ cursor: 'pointer', background: 'transparent', border: 'none', borderBottom: '1px solid var(--fl-border)', textAlign: 'left', padding: 'var(--fl-space-3) 0', width: '100%' }}
                  onClick={() => navigate(to)}
                >
                  <span className="fl-device-row__name">{label}</span>
                  <span aria-hidden="true">›</span>
                </button>
              ))}
            </div>
          </div>
          <Button variant="ghost" onClick={async () => { await logout(); navigate('/login'); }}>
            Log out
          </Button>
        </div>
      )}
    </div>
  );
}
