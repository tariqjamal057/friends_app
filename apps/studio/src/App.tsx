import { Routes, Route, Navigate } from 'react-router-dom';
import { StudioShell } from './components/StudioShell';
import { ProtectedRoute } from './components/ProtectedRoute';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { GoLivePage } from './pages/GoLivePage';
import { BroadcasterRoomPage } from './pages/BroadcasterRoomPage';
import { GroupBroadcastPage } from './pages/GroupBroadcastPage';
import { SessionCallPage } from './pages/SessionCallPage';
import { StreamManagerPage } from './pages/StreamManagerPage';
import { ProfileSettingsPage } from './pages/ProfileSettingsPage';
import { OnboardingPage } from './pages/OnboardingPage';
import { SchedulePage } from './pages/SchedulePage';
import { ModerationPage } from './pages/ModerationPage';
import { RatesPage } from './pages/RatesPage';
import { MembershipsPage } from './pages/MembershipsPage';
import { SessionsPage } from './pages/SessionsPage';
import { EarningsPage } from './pages/EarningsPage';
import { NotificationsPage } from './pages/NotificationsPage';

export function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />

      <Route element={<ProtectedRoute />}>
        <Route element={<StudioShell />}>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/go-live" element={<GoLivePage />} />
          <Route path="/live/:roomId" element={<BroadcasterRoomPage />} />
          <Route path="/live/:roomId/group/:groupId" element={<GroupBroadcastPage />} />
          <Route path="/live/:roomId/session/:sessionId" element={<SessionCallPage />} />
          <Route path="/streams" element={<StreamManagerPage />} />
          <Route path="/settings/profile" element={<ProfileSettingsPage />} />
          <Route path="/settings/rates" element={<RatesPage />} />
          <Route path="/sessions" element={<SessionsPage />} />
          <Route path="/memberships" element={<MembershipsPage />} />
          <Route path="/earnings" element={<EarningsPage />} />
          <Route path="/notifications" element={<NotificationsPage />} />
          <Route path="/onboarding" element={<OnboardingPage />} />
          <Route path="/schedule" element={<SchedulePage />} />
          <Route path="/moderation" element={<ModerationPage />} />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
