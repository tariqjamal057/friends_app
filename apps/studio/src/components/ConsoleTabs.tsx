import { CalendarClock, Images, SlidersHorizontal, UserRound, Wallet, type LucideIcon } from 'lucide-react';
import { ProfileSettingsPage } from '../pages/ProfileSettingsPage';
import { OnboardingPage } from '../pages/OnboardingPage';
import { RatesPage } from '../pages/RatesPage';
import { MediaPage } from '../pages/MediaPage';
import { MembershipsPage } from '../pages/MembershipsPage';
import { ModerationPage } from '../pages/ModerationPage';
import { SchedulePage } from '../pages/SchedulePage';
import { NotificationsPage } from '../pages/NotificationsPage';
import { EarningsPage } from '../pages/EarningsPage';
import { SessionsPage } from '../pages/SessionsPage';

const TABS: { id: ConsoleTab; label: string; icon: LucideIcon }[] = [
  { id: 'details', label: 'My details', icon: UserRound },
  { id: 'controls', label: 'Show controls', icon: SlidersHorizontal },
  { id: 'content', label: 'My content', icon: Images },
  { id: 'feed', label: 'Feed', icon: CalendarClock },
  { id: 'money', label: 'Money', icon: Wallet },
];

export type ConsoleTab = 'details' | 'controls' | 'content' | 'feed' | 'money';

export function normalizeTab(value: string | null): ConsoleTab {
  return TABS.some((tab) => tab.id === value) ? (value as ConsoleTab) : 'details';
}

export function ConsoleTabs({ value, onChange }: { value: ConsoleTab; onChange: (tab: ConsoleTab) => void }) {
  return (
    <div className="studio-tabs studio-console-tabs" role="tablist" aria-label="Studio sections">
      {TABS.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={tab.id === value}
          className={tab.id === value ? 'is-active' : ''}
          onClick={() => onChange(tab.id)}
        >
          <tab.icon size={14} strokeWidth={1.8} aria-hidden="true" />
          <span>{tab.label}</span>
        </button>
      ))}
    </div>
  );
}

export function ConsolePanels({ tab }: { tab: ConsoleTab }) {
  return (
    <div className="studio-console__panel" role="tabpanel">
      {tab === 'details' ? (
        <div className="studio-console__grid studio-console__grid--details">
          <ProfileSettingsPage />
          <OnboardingPage />
        </div>
      ) : null}
      {tab === 'content' ? (
        <div className="studio-console__grid">
          <MediaPage />
        </div>
      ) : null}
      {tab === 'controls' ? (
        <div className="studio-console__grid">
          <RatesPage />
          <MembershipsPage />
          <ModerationPage />
        </div>
      ) : null}
      {tab === 'feed' ? (
        <div className="studio-console__grid">
          <SchedulePage />
          <NotificationsPage />
        </div>
      ) : null}
      {tab === 'money' ? (
        <div className="studio-console__grid">
          <EarningsPage />
          <SessionsPage />
        </div>
      ) : null}
    </div>
  );
}
