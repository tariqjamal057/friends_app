import { useCallback, useEffect, useRef, useState } from 'react';
import { Button, Spinner } from '@friend-live/ui';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';

const POLL_INTERVAL_MS = 15_000;

export function PendingApprovalPage() {
  const navigate = useNavigate();
  const { user, logout, refresh } = useAuth();
  const [checking, setChecking] = useState(false);
  const [lastCheckedAt, setLastCheckedAt] = useState<Date | null>(null);
  const signedOut = useRef(false);
  const checkingRef = useRef(false);
  const redirected = useRef(false);

  // Poll account status: once the admin approves (status -> active), drop the
  // user straight into the dashboard without a manual reload.
  const checkStatus = useCallback(async () => {
    if (checkingRef.current || signedOut.current || redirected.current) return;
    checkingRef.current = true;
    setChecking(true);
    try {
      await refresh();
      setLastCheckedAt(new Date());
    } finally {
      checkingRef.current = false;
      setChecking(false);
    }
  }, [refresh]);

  useEffect(() => {
    const id = window.setInterval(() => void checkStatus(), POLL_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [checkStatus]);

  // Approval landed → straight to the dashboard.
  useEffect(() => {
    if (!signedOut.current && !redirected.current && user?.role === 'creator' && user?.status === 'active') {
      redirected.current = true;
      navigate('/', { replace: true });
    }
  }, [user, navigate]);

  return (
    <div className="onboarding-state">
      <div className="onboarding-pending">
        <div className="onboarding-pending__icon" aria-hidden>⏳</div>
        <h1>Awaiting admin approval</h1>
        <p>
          Thanks {user?.email ? user.email.split('@')[0] : ''}! Your application has been submitted and is
          being reviewed by our team. You'll get access to your creator console as soon as it's approved.
        </p>
        <p className="fl-muted" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          {checking ? <Spinner /> : null}
          {lastCheckedAt ? `Checked ${lastCheckedAt.toLocaleTimeString()}` : "We'll email you once there's an update."}
        </p>
        <div className="fl-row" style={{ justifyContent: 'center', marginTop: 'var(--fl-space-4)' }}>
          <Button
            variant="ghost"
            onClick={() => {
              signedOut.current = true;
              void logout().then(() => navigate('/login', { replace: true }));
            }}
          >
            Log out
          </Button>
        </div>
      </div>
    </div>
  );
}
