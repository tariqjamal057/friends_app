import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { Spinner } from '@friend-live/ui';
import { useAuth } from '../auth/AuthContext';

/** Redirects to /login when unauthenticated; renders a spinner while checking. */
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

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return <Outlet />;
}
