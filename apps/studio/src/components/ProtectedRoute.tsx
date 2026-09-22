import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { Spinner } from '@friend-live/ui';
import { useAuth } from '../auth/AuthContext';

export function ProtectedRoute() {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="fl-state">
        <Spinner />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  // Model accounts pending admin approval are held at the pending page.
  if (user.role === 'creator' && user.status === 'pending_approval' && !location.pathname.startsWith('/pending-approval')) {
    return <Navigate to="/pending-approval" replace />;
  }
  return <Outlet />;
}
