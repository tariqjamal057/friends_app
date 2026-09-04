import { Routes, Route } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { ProtectedRoute } from './components/ProtectedRoute';
import { SignUpPage } from './pages/auth/SignUpPage';
import { LoginPage } from './pages/auth/LoginPage';
import { VerifyPage } from './pages/auth/VerifyPage';
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage';
import { ResetPasswordPage } from './pages/auth/ResetPasswordPage';
import { DiscoverPage } from './pages/DiscoverPage';
import { SearchPage } from './pages/SearchPage';
import { LiveDirectoryPage } from './pages/LiveDirectoryPage';
import { LiveRoomPage } from './pages/LiveRoomPage';
import { CreatorProfilePage } from './pages/CreatorProfilePage';
import { FollowingPage } from './pages/FollowingPage';
import { ProfilePage } from './pages/ProfilePage';
import { EditProfilePage } from './pages/EditProfilePage';
import { PaidRoomPreviewPage } from './pages/live/PaidRoomPreviewPage';
import { SessionPage } from './pages/session/SessionPage';
import { SessionSummaryPage } from './pages/session/SessionSummaryPage';
import { WalletOverviewPage } from './pages/wallet/WalletOverviewPage';
import { BuyTokensPage } from './pages/wallet/BuyTokensPage';
import { ConfirmPurchasePage } from './pages/wallet/ConfirmPurchasePage';
import { WalletHistoryPage } from './pages/wallet/WalletHistoryPage';
import { WalletResultPage } from './pages/wallet/WalletResultPage';
import { MessagesInboxPage } from './pages/messages/MessagesInboxPage';
import { ConversationPage } from './pages/messages/ConversationPage';
import { MembershipsListPage } from './pages/memberships/MembershipsListPage';
import { MembershipDetailPage } from './pages/memberships/MembershipDetailPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { FollowersPage, FollowingPageForUser } from './pages/ConnectionsPage';
import { PastLivesPage } from './pages/PastLivesPage';
import { RecommendedPage } from './pages/discovery/RecommendedPage';
import { SecurityPage } from './pages/security/SecurityPage';
import { DevicesPage } from './pages/security/DevicesPage';
import { BlockedUsersPage } from './pages/safety/BlockedUsersPage';
import { PrivacyPage } from './pages/safety/PrivacyPage';
import { PreferencesPage } from './pages/safety/PreferencesPage';
import { HelpCenterPage } from './pages/help/HelpCenterPage';
import { HelpArticlePage } from './pages/help/HelpArticlePage';
import { SupportTicketsPage } from './pages/help/SupportTicketsPage';
import { TicketDetailPage } from './pages/help/TicketDetailPage';

export function App() {
  return (
    <Routes>
      <Route path="/signup" element={<SignUpPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/verify" element={<VerifyPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />

      <Route element={<AppShell />}>
        <Route path="/" element={<DiscoverPage />} />
        <Route path="/search" element={<SearchPage />} />
        <Route path="/live-directory" element={<LiveDirectoryPage />} />
        <Route path="/creator/:handle" element={<CreatorProfilePage />} />
        <Route path="/creator/:handle/content" element={<PastLivesPage />} />
        <Route path="/following" element={<FollowingPage />} />
        <Route path="/recommended" element={<RecommendedPage />} />

        <Route element={<ProtectedRoute />}>
          <Route path="/live/:roomId" element={<LiveRoomPage />} />
          <Route path="/live/:roomId/preview" element={<PaidRoomPreviewPage />} />
          <Route path="/session/:kind/:id" element={<SessionPage />} />
          <Route path="/session/:id/summary" element={<SessionSummaryPage />} />
          <Route path="/wallet" element={<WalletOverviewPage />} />
          <Route path="/wallet/buy" element={<BuyTokensPage />} />
          <Route path="/wallet/confirm" element={<ConfirmPurchasePage />} />
          <Route path="/wallet/history" element={<WalletHistoryPage />} />
          <Route path="/wallet/result" element={<WalletResultPage />} />
          <Route path="/messages" element={<MessagesInboxPage />} />
          <Route path="/messages/:conversationId" element={<ConversationPage />} />
          <Route path="/memberships" element={<MembershipsListPage />} />
          <Route path="/memberships/:id" element={<MembershipDetailPage />} />
          <Route path="/notifications" element={<NotificationsPage />} />
          <Route path="/user/:id/followers" element={<FollowersPage />} />
          <Route path="/user/:id/following" element={<FollowingPageForUser />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/profile/edit" element={<EditProfilePage />} />
          <Route path="/account/security" element={<SecurityPage />} />
          <Route path="/profile/devices" element={<DevicesPage />} />
          <Route path="/profile/blocked" element={<BlockedUsersPage />} />
          <Route path="/profile/privacy" element={<PrivacyPage />} />
          <Route path="/profile/preferences" element={<PreferencesPage />} />
          <Route path="/help" element={<HelpCenterPage />} />
          <Route path="/help/articles/:slug" element={<HelpArticlePage />} />
          <Route path="/help/ticket" element={<SupportTicketsPage />} />
          <Route path="/help/ticket/:ticketId" element={<TicketDetailPage />} />
        </Route>
      </Route>
    </Routes>
  );
}
