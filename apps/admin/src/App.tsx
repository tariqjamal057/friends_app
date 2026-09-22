import { Routes, Route, Navigate } from 'react-router-dom';
import { AdminShell } from './components/AdminShell';
import { ProtectedRoute } from './components/ProtectedRoute';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { UsersPage } from './pages/UsersPage';
import { UserDetailPage } from './pages/UserDetailPage';
import { VerificationPage } from './pages/VerificationPage';
import { ReportsPage } from './pages/ReportsPage';
import { LiveMonitorPage } from './pages/LiveMonitorPage';
import { FinancePage } from './pages/FinancePage';
import { PackagesPage } from './pages/PackagesPage';
import { GiftsPage } from './pages/GiftsPage';
import { CategoriesPage } from './pages/CategoriesPage';
import { HomeSectionsPage } from './pages/HomeSectionsPage';
import { TicketsPage } from './pages/TicketsPage';
import { TicketDetailPage } from './pages/TicketDetailPage';
import { AuditPage } from './pages/AuditPage';
import { SettingsPage } from './pages/SettingsPage';

export function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<AdminShell />}>
        <Route element={<ProtectedRoute />}>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/users" element={<UsersPage />} />
          <Route path="/users/:userId" element={<UserDetailPage />} />
          <Route path="/verification" element={<VerificationPage />} />
          <Route path="/reports" element={<ReportsPage />} />
          <Route path="/streams" element={<LiveMonitorPage />} />
          <Route path="/finance" element={<FinancePage />} />
          <Route path="/packages" element={<PackagesPage />} />
          <Route path="/gifts" element={<GiftsPage />} />
          <Route path="/categories" element={<CategoriesPage />} />
          <Route path="/home-sections" element={<HomeSectionsPage />} />
          <Route path="/tickets" element={<TicketsPage />} />
          <Route path="/tickets/:ticketId" element={<TicketDetailPage />} />
          <Route path="/audit" element={<AuditPage />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
