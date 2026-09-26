/**
 * Screen ID catalog + route map.
 *
 * This is the single source of truth for screen IDs and their canonical
 * routes. `requirment.md` defines 42 viewer-panel screens; here we extend
 * the catalog to the full platform (viewer + studio + admin).
 *
 * Each screen is tagged with the phase in which it is delivered.
 */

export type AppId = 'web' | 'studio' | 'admin';

export type Phase = 1 | 2 | 3;

export interface ScreenDef {
  /** Stable screen ID, e.g. `AUTH-01`. */
  id: string;
  /** Human-readable title. */
  title: string;
  /** Canonical route pattern (e.g. `/live/[roomId]`). */
  route: string;
  /** Which app renders this screen. */
  app: AppId;
  /** Phase in which this screen is delivered. */
  phase: Phase;
}

export const SCREENS: Record<string, ScreenDef> = {
  // --- Auth (Viewer) ---
  'AUTH-01': { id: 'AUTH-01', title: 'Sign Up', route: '/signup', app: 'web', phase: 1 },
  'AUTH-02': { id: 'AUTH-02', title: 'Login', route: '/login', app: 'web', phase: 1 },
  'AUTH-03': { id: 'AUTH-03', title: 'Verify OTP', route: '/verify', app: 'web', phase: 1 },
  'AUTH-04': { id: 'AUTH-04', title: 'Forgot Password', route: '/forgot-password', app: 'web', phase: 1 },
  'AUTH-05': { id: 'AUTH-05', title: 'Reset Password', route: '/reset-password', app: 'web', phase: 1 },
  'AUTH-06': { id: 'AUTH-06', title: 'Account Security', route: '/account/security', app: 'web', phase: 3 },

  // --- Discovery ---
  'HOME-01': { id: 'HOME-01', title: 'Home Feed', route: '/', app: 'web', phase: 1 },
  'HOME-02': { id: 'HOME-02', title: 'Live Now', route: '/live-now', app: 'web', phase: 3 },
  'HOME-03': { id: 'HOME-03', title: 'Recommended', route: '/recommended', app: 'web', phase: 3 },
  'DISC-01': { id: 'DISC-01', title: 'Discover', route: '/discover', app: 'web', phase: 1 },
  'DISC-02': { id: 'DISC-02', title: 'Search Results', route: '/search', app: 'web', phase: 1 },
  'DISC-03': { id: 'DISC-03', title: 'Category', route: '/category/[slug]', app: 'web', phase: 3 },
  'DISC-04': { id: 'DISC-04', title: 'Trending', route: '/trending', app: 'web', phase: 3 },
  'DISC-05': { id: 'DISC-05', title: 'Filter / Sort', route: '/discover/filter', app: 'web', phase: 3 },

  // --- Live ---
  'LIVE-01': { id: 'LIVE-01', title: 'Live Directory', route: '/live-directory', app: 'web', phase: 1 },
  'LIVE-02': { id: 'LIVE-02', title: 'Public Live Room', route: '/live/[roomId]', app: 'web', phase: 1 },
  'LIVE-03': { id: 'LIVE-03', title: 'Paid Group Room', route: '/live/[roomId]', app: 'web', phase: 2 },
  'LIVE-04': { id: 'LIVE-04', title: 'Private Voice Session', route: '/session/voice/[roomId]', app: 'web', phase: 2 },
  'LIVE-05': { id: 'LIVE-05', title: 'Private Video Session', route: '/session/video/[roomId]', app: 'web', phase: 2 },
  'LIVE-06': { id: 'LIVE-06', title: 'Session End / Summary', route: '/session/[roomId]/summary', app: 'web', phase: 2 },

  // --- Creator ---
  'CRE-01': { id: 'CRE-01', title: 'Creator Profile', route: '/creator/[handle]', app: 'web', phase: 1 },
  'CRE-02': { id: 'CRE-02', title: 'Past Lives', route: '/creator/[handle]/lives', app: 'web', phase: 2 },

  // --- Social ---
  'SOC-01': { id: 'SOC-01', title: 'Following Feed', route: '/following', app: 'web', phase: 1 },
  'SOC-02': { id: 'SOC-02', title: 'Followers / Following', route: '/creator/[handle]/connections', app: 'web', phase: 2 },

  // --- Profile ---
  'PRO-01': { id: 'PRO-01', title: 'My Profile', route: '/profile', app: 'web', phase: 1 },
  'PRO-02': { id: 'PRO-02', title: 'Edit Profile', route: '/profile/edit', app: 'web', phase: 1 },
  'PRO-03': { id: 'PRO-03', title: 'Preferences', route: '/profile/preferences', app: 'web', phase: 3 },
  'PRO-04': { id: 'PRO-04', title: 'Privacy / Safety', route: '/profile/privacy', app: 'web', phase: 3 },
  'PRO-05': { id: 'PRO-05', title: 'Blocked Users', route: '/profile/blocked', app: 'web', phase: 3 },
  'PRO-06': { id: 'PRO-06', title: 'Devices / Sessions', route: '/profile/devices', app: 'web', phase: 3 },

  // --- Wallet (Phase 2) ---
  // WAL-01/02/04/06 are tabs on the single wallet page; WAL-03 and WAL-05 stay
  // dedicated routes because they bracket the payment itself.
  'WAL-01': { id: 'WAL-01', title: 'Wallet Overview', route: '/wallet', app: 'web', phase: 2 },
  'WAL-02': { id: 'WAL-02', title: 'Buy Tokens', route: '/wallet?tab=add-funds', app: 'web', phase: 2 },
  'WAL-03': { id: 'WAL-03', title: 'Purchase Confirmation', route: '/wallet/confirm', app: 'web', phase: 2 },
  'WAL-04': { id: 'WAL-04', title: 'Wallet History', route: '/wallet?tab=history', app: 'web', phase: 2 },
  'WAL-05': { id: 'WAL-05', title: 'Purchase Result', route: '/wallet/result', app: 'web', phase: 2 },
  'WAL-06': { id: 'WAL-06', title: 'Creator Earnings & Payouts', route: '/wallet?tab=payouts', app: 'web', phase: 2 },

  // --- Messaging (Phase 2) ---
  'MSG-01': { id: 'MSG-01', title: 'Inbox', route: '/messages', app: 'web', phase: 2 },
  'MSG-02': { id: 'MSG-02', title: 'Conversation', route: '/messages/[conversationId]', app: 'web', phase: 2 },

  // --- Memberships (Phase 2) ---
  'MEM-01': { id: 'MEM-01', title: 'Memberships', route: '/memberships', app: 'web', phase: 2 },
  'MEM-02': { id: 'MEM-02', title: 'Membership Detail', route: '/memberships/[planId]', app: 'web', phase: 2 },

  // --- Notifications (Phase 2) ---
  'NOT-01': { id: 'NOT-01', title: 'Notifications', route: '/notifications', app: 'web', phase: 2 },

  // --- Help / Support (Phase 3) ---
  'HELP-01': { id: 'HELP-01', title: 'Help Center', route: '/help', app: 'web', phase: 3 },
  'HELP-02': { id: 'HELP-02', title: 'Report Dialog', route: '/report', app: 'web', phase: 3 },
  'HELP-03': { id: 'HELP-03', title: 'Support Ticket', route: '/help/ticket', app: 'web', phase: 3 },
};

/** Studio app screens (not part of the 42 viewer screens). */
export const STUDIO_SCREENS: Record<string, ScreenDef> = {
  'STU-01': { id: 'STU-01', title: 'Dashboard', route: '/', app: 'studio', phase: 1 },
  'STU-02': { id: 'STU-02', title: 'Go Live', route: '/go-live', app: 'studio', phase: 1 },
  'STU-03': { id: 'STU-03', title: 'Broadcaster Live Room', route: '/live/[roomId]', app: 'studio', phase: 1 },
  'STU-04': { id: 'STU-04', title: 'Stream Manager', route: '/streams', app: 'studio', phase: 1 },
  'STU-05': { id: 'STU-05', title: 'Profile Settings', route: '/settings/profile', app: 'studio', phase: 1 },
  'STU-06': { id: 'STU-06', title: 'Onboarding / Verification', route: '/onboarding', app: 'studio', phase: 1 },
  'STU-07': { id: 'STU-07', title: 'Moderation & Word Filters', route: '/moderation', app: 'studio', phase: 3 },
  'STU-08': { id: 'STU-08', title: 'Schedule', route: '/schedule', app: 'studio', phase: 3 },
};

/** Admin app screens. */
export const ADMIN_SCREENS: Record<string, ScreenDef> = {
  'ADM-01': { id: 'ADM-01', title: 'Login', route: '/login', app: 'admin', phase: 1 },
  'ADM-02': { id: 'ADM-02', title: 'Dashboard / Analytics', route: '/', app: 'admin', phase: 3 },
  'ADM-03': { id: 'ADM-03', title: 'User Management', route: '/users', app: 'admin', phase: 3 },
  'ADM-04': { id: 'ADM-04', title: 'User Detail', route: '/users/[userId]', app: 'admin', phase: 3 },
  'ADM-05': { id: 'ADM-05', title: 'Creator Verification Queue', route: '/verification', app: 'admin', phase: 3 },
  'ADM-06': { id: 'ADM-06', title: 'Report / Moderation Queue', route: '/reports', app: 'admin', phase: 3 },
  'ADM-07': { id: 'ADM-07', title: 'Live Stream Monitor', route: '/streams', app: 'admin', phase: 3 },
  'ADM-08': { id: 'ADM-08', title: 'Finance / Payouts', route: '/finance', app: 'admin', phase: 3 },
  'ADM-09': { id: 'ADM-09', title: 'Token Package Management', route: '/packages', app: 'admin', phase: 3 },
  'ADM-10': { id: 'ADM-10', title: 'Category Management', route: '/categories', app: 'admin', phase: 3 },
  'ADM-11': { id: 'ADM-11', title: 'Support / Helpdesk', route: '/tickets', app: 'admin', phase: 3 },
  'ADM-12': { id: 'ADM-12', title: 'Ticket Thread', route: '/tickets/[ticketId]', app: 'admin', phase: 3 },
  'ADM-13': { id: 'ADM-13', title: 'Audit Logs', route: '/audit', app: 'admin', phase: 3 },
  'ADM-14': { id: 'ADM-14', title: 'System Settings / Feature Flags', route: '/settings', app: 'admin', phase: 3 },
};

export const ALL_SCREENS: Record<string, ScreenDef> = {
  ...SCREENS,
  ...STUDIO_SCREENS,
  ...ADMIN_SCREENS,
};

/** Screen IDs delivered in a given phase. */
export function screensForPhase(phase: Phase): ScreenDef[] {
  return Object.values(ALL_SCREENS)
    .filter((s) => s.phase === phase)
    .sort((a, b) => a.id.localeCompare(b.id));
}

/**
 * Resolve a concrete path (with dynamic segments filled) to a screen ID.
 *
 * Matching is done on the pathname only — a screen's `?tab=` suffix is
 * documentation, not part of its identity, so the four wallet tabs collapse to
 * WAL-01 here. The tab is carried separately by the router. Queries are also
 * stripped before the pattern becomes a RegExp, otherwise `?` would be read as
 * a quantifier. Ties resolve to the screen whose route carries no query, which
 * keeps the result deterministic.
 */
export function screenIdForRoute(app: AppId, pathname: string): string | undefined {
  const clean = pathname.split('?')[0]!.replace(/\/+$/, '') || '/';
  const matches = Object.values(ALL_SCREENS)
    .filter((s) => s.app === app)
    .filter((s) => {
      const pattern = s.route
        .split('?')[0]!
        .replace(/\[[^\]]+\]/g, '[^/]+');
      return new RegExp(`^${pattern}$`).test(clean);
    })
    .sort((a, b) => {
      const tabbed = (s: ScreenDef) => (s.route.includes('?') ? 1 : 0);
      return tabbed(a) - tabbed(b) || b.route.length - a.route.length;
    });
  return matches[0]?.id;
}
