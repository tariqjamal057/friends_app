import { Routes, Route, Navigate } from 'react-router-dom';
import { StudioShell } from './components/StudioShell';
import { ProtectedRoute } from './components/ProtectedRoute';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { ConsolePage } from './pages/ConsolePage';
import { BroadcasterRoomPage } from './pages/BroadcasterRoomPage';
import { SessionCallPage } from './pages/SessionCallPage';
import { OnboardingPage } from './pages/OnboardingWizardPage';
import { ProfileSettingsPage } from './pages/ProfileSettingsPage';

import { PendingApprovalPage } from './pages/PendingApprovalPage';

export function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />

      <Route element={<ProtectedRoute />}>
        <Route path="/onboarding" element={<OnboardingPage />} />
        <Route path="/pending-approval" element={<PendingApprovalPage />} />
        <Route element={<StudioShell />}>
          <Route path="/" element={<ConsolePage />} />
          <Route path="/live/:roomId" element={<BroadcasterRoomPage />} />
          <Route path="/live/:roomId?/session/:sessionId" element={<SessionCallPage />} />
          <Route path="/settings/profile" element={<ProfileSettingsPage />} />

          {/* Legacy deep links land on their console tab. `/go-live` and the
              rest of the old console paths fall through to the catch-all. */}
          <Route path="/streams" element={<Navigate to="/" replace />} />
          <Route path="/schedule" element={<Navigate to="/" replace />} />
          <Route path="/notifications" element={<Navigate to="/" replace />} />
          <Route path="/settings/rates" element={<Navigate to="/?tab=controls" replace />} />
          <Route path="/memberships" element={<Navigate to="/?tab=controls" replace />} />
          <Route path="/moderation" element={<Navigate to="/?tab=controls" replace />} />
          <Route path="/earnings" element={<Navigate to="/?tab=money" replace />} />
          <Route path="/sessions" element={<Navigate to="/?tab=money" replace />} />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
